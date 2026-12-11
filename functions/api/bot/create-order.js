// functions/api/bot/create-order.js
// Cloudflare Pages Function: POST /api/bot/create-order
// Nhận yêu cầu từ Botcake (External Request), tạo đơn PayOS bằng PAYOS_* đã có trên Cloudflare,
// lưu vào bảng orders (PENDING) và trả về qrImageUrl + checkoutUrl để Botcake gửi cho khách trong Messenger.
// Khi khách chuyển khoản xong, webhook PayOS sẵn có (/api/payment/webhook) sẽ tự động kích hoạt gói.
import { checkRateLimit, rateLimitResponse } from '../../_rateLimit.js';
import { timingSafeEqual } from '../../_security.js';
import { getServerPlan } from '../payment/_plans.js';

function getBotSecret(request) {
  const headerSecret = request.headers.get('x-bot-secret') || '';
  if (headerSecret.trim()) return headerSecret.trim();
  const auth = request.headers.get('authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function hmacSha256(key, message) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function logBotFailure(env, context, { reason, email = '', planId = '', psid = '' }) {
  const SUPABASE_URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!SUPABASE_URL || !serviceKey) return;
  const task = fetch(`${SUPABASE_URL}/rest/v1/system_error_logs`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      user_email: String(email || '').slice(0, 120) || null,
      error_message: `[botcake-create-order] ${reason} | planId=${String(planId).slice(0, 40)} | psid=${String(psid).slice(0, 40)}`,
      component: 'functions/api/bot/create-order',
      url: '/api/bot/create-order',
    }),
  }).catch(() => {});
  if (typeof context?.waitUntil === 'function') {
    context.waitUntil(task);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const jsonHeaders = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

  const rateLimit = await checkRateLimit({ request, env, ruleName: 'payment' });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit, jsonHeaders);

  const expectedSecret = String(env.BOTCAKE_WEBHOOK_SECRET || '').trim();
  const SUPABASE_URL = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_SERVICE_ROLE_KEY = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const PAYOS_CLIENT_ID = String(env.PAYOS_CLIENT_ID || '').trim();
  const PAYOS_API_KEY = String(env.PAYOS_API_KEY || '').trim();
  const PAYOS_CHECKSUM_KEY = String(env.PAYOS_CHECKSUM_KEY || '').trim();

  if (
    !expectedSecret ||
    !SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !PAYOS_CLIENT_ID ||
    !PAYOS_API_KEY ||
    !PAYOS_CHECKSUM_KEY
  ) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Bot PayOS order endpoint is not configured on server.' }),
      { status: 500, headers: jsonHeaders }
    );
  }

  const providedSecret = getBotSecret(request);
  if (!timingSafeEqual(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
      status: 401,
      headers: jsonHeaders,
    });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON body' }), {
      status: 400,
      headers: jsonHeaders,
    });
  }

  const rawEmail = String(body?.email || body?.user_email || '').trim().toLowerCase();
  const rawPlanId = String(body?.planId || body?.plan_id || '').trim().toLowerCase();
  const psid = String(body?.psid || body?.customer_id || '').trim().slice(0, 80);

  if (!rawEmail || !/^[^\s@%*]+@[^\s@%*]+\.[^\s@%*]+$/.test(rawEmail)) {
    logBotFailure(env, context, { reason: 'Invalid email', email: rawEmail, planId: rawPlanId, psid });
    return new Response(
      JSON.stringify({ ok: false, error: 'Email không hợp lệ. Vui lòng nhập đúng email đăng nhập HiVocab.' }),
      { status: 400, headers: jsonHeaders }
    );
  }

  const plan = getServerPlan(rawPlanId);
  if (!plan) {
    logBotFailure(env, context, { reason: 'Invalid planId', email: rawEmail, planId: rawPlanId, psid });
    return new Response(
      JSON.stringify({ ok: false, error: 'Mã gói không hợp lệ.' }),
      { status: 400, headers: jsonHeaders }
    );
  }

  try {
    const escapedIlikeEmail = rawEmail.replace(/[\\%_*]/g, (ch) => `\\${ch}`);
    const profileRes = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?email=ilike.${encodeURIComponent(escapedIlikeEmail)}&select=id,email&limit=1`,
      {
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          'Cache-Control': 'no-store',
        },
      }
    );

    if (!profileRes.ok) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Không thể kiểm tra tài khoản lúc này.' }),
        { status: 502, headers: jsonHeaders }
      );
    }

    const profiles = await profileRes.json().catch(() => []);
    const profile = Array.isArray(profiles) ? profiles[0] : null;
    if (!profile?.id) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Chưa tìm thấy tài khoản HiVocab với email ${rawEmail}. Bạn kiểm tra lại email đã đăng ký trên hivocab.site nhé!`,
        }),
        { status: 404, headers: jsonHeaders }
      );
    }

    const orderCode = Math.floor(Date.now() / 1000) * 1000 + Math.floor(Math.random() * 1000);
    const description = `HV${orderCode.toString().slice(-7)}`;
    const origin = String(env.APP_ORIGIN || 'https://hivocab.site').replace(/\/+$/, '');
    const returnUrl = `${origin}/`;
    const cancelUrl = `${origin}/`;

    const rawSignData = `amount=${plan.amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
    const signature = await hmacSha256(PAYOS_CHECKSUM_KEY, rawSignData);

    const payosCtrl = new AbortController();
    const payosTimer = setTimeout(() => payosCtrl.abort(), 15000);
    let payosRes;
    try {
      payosRes = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
        method: 'POST',
        headers: {
          'x-client-id': PAYOS_CLIENT_ID,
          'x-api-key': PAYOS_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          orderCode,
          amount: plan.amount,
          description,
          returnUrl,
          cancelUrl,
          signature,
          items: [{ name: plan.name, quantity: 1, price: plan.amount }],
        }),
        signal: payosCtrl.signal,
      });
    } finally {
      clearTimeout(payosTimer);
    }

    const payosResult = await payosRes.json().catch(() => null);
    if (!payosRes.ok || payosResult?.code !== '00') {
      console.error('[Bot PayOS Create Error]', payosResult);
      return new Response(
        JSON.stringify({ ok: false, error: payosResult?.desc || 'Không thể tạo mã thanh toán PayOS.' }),
        { status: 502, headers: jsonHeaders }
      );
    }

    const payosData = payosResult.data || {};
    const insertPayload = {
      order_code: orderCode,
      user_id: profile.id,
      user_email: profile.email || rawEmail,
      plan_id: plan.id,
      plan_name: plan.name,
      amount: plan.amount,
      currency: 'VND',
      status: 'PENDING',
      payment_method: 'BOTCAKE_PAYOS',
      payos_payment_link_id: payosData.paymentLinkId || null,
      checkout_url: payosData.checkoutUrl || null,
      qr_code: payosData.qrCode || null,
      description: payosData.description || description,
      admin_note: psid ? `botcake_psid:${psid}` : 'botcake_payos',
    };

    const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(insertPayload),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text().catch(() => '');
      console.error('[Bot Create Order] Supabase insert failed:', errText);
      return new Response(
        JSON.stringify({ ok: false, error: 'Không thể lưu đơn hàng lúc này.' }),
        { status: 502, headers: jsonHeaders }
      );
    }

    const bin = payosData.bin || '970422';
    const orderDescription = payosData.description || description;
    const qrImageUrl = payosData.accountNumber
      ? `https://img.vietqr.io/image/${bin}-${payosData.accountNumber}-compact2.png?amount=${plan.amount}&addInfo=${encodeURIComponent(orderDescription)}&accountName=${encodeURIComponent(payosData.accountName || '')}`
      : payosData.qrCode
        ? `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(payosData.qrCode)}`
        : null;

    const qrImagePath = String(qrImageUrl || '').replace(/^https?:\/\//i, '');
    const checkoutUrl = payosData.checkoutUrl || null;
    const checkoutPath = String(checkoutUrl || '').replace(/^https?:\/\//i, '');

    return new Response(
      JSON.stringify({
        ok: true,
        orderCode,
        description: orderDescription,
        amount: plan.amount,
        amountFormatted: `${plan.amount.toLocaleString('vi-VN')} ₫`,
        planId: plan.id,
        planName: plan.name,
        userEmail: profile.email || rawEmail,
        qrImageUrl,
        qrImagePath,
        checkoutUrl,
        checkoutPath,
        accountNumber: payosData.accountNumber || '',
        accountName: payosData.accountName || '',
      }),
      { status: 200, headers: jsonHeaders }
    );
  } catch (err) {
    console.error('[Bot Create Order] Exception:', err?.message || err);
    return new Response(
      JSON.stringify({ ok: false, error: 'Lỗi hệ thống khi tạo đơn PayOS.' }),
      { status: 500, headers: jsonHeaders }
    );
  }
}

export async function onRequest(context) {
  if (context.request.method.toUpperCase() === 'POST') return onRequestPost(context);
  return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
    status: 405,
    headers: { 'Content-Type': 'application/json' },
  });
}
