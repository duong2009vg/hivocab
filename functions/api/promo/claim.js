// functions/api/promo/claim.js
// Cloudflare Pages Function: POST /api/promo/claim
// Validates authenticated user, verifies campaign config & completed tasks,
// atomically records 1-time promo claim in promo_claims, and grants Pro/Premium duration via service_role.
import { checkRateLimit, getClientSubnetKey, getRateLimitSubject, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, requireSupabaseUser, timingSafeEqual } from '../../_security.js';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com', '10minutemail.net', 'guerrillamail.com', 'guerrillamail.org',
  'guerrillamail.net', 'guerrillamailblock.com', 'sharklasers.com', 'grr.la',
  'mailinator.com', 'yopmail.com', 'yopmail.fr', 'yopmail.net', 'tempmail.com',
  'temp-mail.org', 'temp-mail.io', 'tempail.com', 'trashmail.com', 'trashmail.de',
  'getnada.com', 'nada.email', 'mohmal.com', 'dispostable.com', 'maildrop.cc',
  'fakeinbox.com', 'throwawaymail.com', 'burnermail.io', 'mintemail.com',
  'emailondeck.com', 'tempr.email', 'discard.email', 'mailnesia.com',
]);

function isDisposableEmail(email) {
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  if (!domain) return false;
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) return true;
  return /(^|\.)(tempmail|10minutemail|guerrillamail|mailinator|yopmail|trashmail)\./i.test(domain);
}
import { resolveEffectiveTier } from '../_tier.js';
import {
  findProfile,
  grantPlanToProfile,
  isSupabaseConfigured,
  parseGrantPlanInput,
  sbRequest,
} from '../telegram/_supabase.js';

const TIER_RANK = { free: 0, pro: 1, premium: 2, lifetime: 3 };
const MIN_TASK_DWELL_MS = 8000;

function toBase64Url(bytes) {
  let binary = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const base64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getPromoSigningSecret(env) {
  return String(env?.PROMO_SIGNING_SECRET || env?.BATTLE_INTERNAL_SECRET || env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

async function signPromoToken(payload, secret) {
  const enc = new TextEncoder();
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyPromoToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expectedSig = toBase64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))));
  if (!timingSafeEqual(sigB64, expectedSig)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (!data?.userId || !data?.campaignId || !data?.issuedAt || !data?.exp || Date.now() > Number(data.exp)) return null;
    return data;
  } catch {
    return null;
  }
}

function jsonResponse(payload, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeServerCampaign(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const src = parsed;
  const tier = src.tier === 'premium' ? 'premium' : 'pro';
  const rawMonths = Number(src.months);
  const months = Number.isFinite(rawMonths) ? Math.min(36, Math.max(1, Math.round(rawMonths))) : 2;
  const tasks = Array.isArray(src.tasks)
    ? src.tasks.filter((t) => t && typeof t === 'object' && String(t.id || '').trim() && String(t.url || '').trim())
    : [];
  return {
    campaignId: String(src.campaignId || 'social_launch_2026_12').trim() || 'social_launch_2026_12',
    enabled: src.enabled === true,
    tier,
    months,
    tasks,
  };
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'GET, POST, OPTIONS'),
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, POST, OPTIONS');

  const preLimit = await checkRateLimit({ request, env, ruleName: 'promo' });
  if (!preLimit.allowed) return rateLimitResponse(preLimit, corsHeaders);

  if (!isSupabaseConfigured(env)) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;

  const cfgRes = await sbRequest(
    env,
    '/rest/v1/system_settings?key=eq.promo_campaign_config&select=value&limit=1'
  );
  if (!cfgRes.ok) {
    return jsonResponse({ ok: false, error: 'Không thể tải cấu hình chiến dịch.' }, 502, corsHeaders);
  }
  const cfgRows = await cfgRes.json().catch(() => []);
  const campaign = normalizeServerCampaign(cfgRows?.[0]?.value || null);
  if (!campaign || !campaign.enabled) {
    return jsonResponse({ ok: false, error: 'Chương trình tặng quà hiện đã tạm dừng.' }, 400, corsHeaders);
  }

  const secret = getPromoSigningSecret(env);
  if (!secret) {
    return jsonResponse({ ok: false, error: 'Server promo signing secret not configured.' }, 500, corsHeaders);
  }
  const now = Date.now();
  const claimToken = await signPromoToken(
    {
      userId: auth.user.id,
      campaignId: campaign.campaignId,
      issuedAt: now,
      exp: now + 30 * 60 * 1000,
    },
    secret
  );
  return jsonResponse({ ok: true, claimToken, campaignId: campaign.campaignId }, 200, corsHeaders);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  const preLimit = await checkRateLimit({ request, env, ruleName: 'promo' });
  if (!preLimit.allowed) return rateLimitResponse(preLimit, corsHeaders);

  if (!isSupabaseConfigured(env)) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const userLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'promo',
    subject: getRateLimitSubject(request, user.id, env),
  });
  if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

  let body = null;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }, 400, corsHeaders);
  }

  // Load live campaign config from system_settings (fail closed if DB unavailable or missing)
  const cfgRes = await sbRequest(
    env,
    '/rest/v1/system_settings?key=eq.promo_campaign_config&select=value&limit=1'
  );
  if (!cfgRes.ok) {
    return jsonResponse({ ok: false, error: 'Không thể xác minh cấu hình chương trình lúc này.' }, 502, corsHeaders);
  }
  const cfgRows = await cfgRes.json().catch(() => []);
  const campaign = normalizeServerCampaign(cfgRows?.[0]?.value || null);

  if (!campaign || !campaign.enabled) {
    return jsonResponse({ ok: false, error: 'Chương trình tặng quà hiện đã tạm dừng.' }, 400, corsHeaders);
  }

  // Require verified email to block disposable unconfirmed account farming
  if (!user.email_confirmed_at && !user.confirmed_at) {
    return jsonResponse(
      { ok: false, error: 'Vui lòng xác thực email tài khoản trước khi nhận quà ưu đãi.' },
      403,
      corsHeaders
    );
  }

  // Block disposable/burner email domains commonly used by AI account-farming bots
  if (isDisposableEmail(user.email)) {
    return jsonResponse(
      { ok: false, error: 'Email tạm thời (disposable) không áp dụng cho chương trình tặng quà.' },
      403,
      corsHeaders
    );
  }

  // Enforce per-IP-subnet daily claim ceiling (max 3 accounts / /24 IPv4 or /64 IPv6 / campaign)
  const subnetCap = await checkRateLimit({
    request,
    env,
    ruleName: 'promoSubnetCap',
    subject: `promo:${campaign.campaignId}:${getClientSubnetKey(request, env)}`,
  });
  if (!subnetCap.allowed && !subnetCap.unavailable) {
    return jsonResponse(
      { ok: false, error: 'Mạng/IP này đã đạt giới hạn số lượt nhận ưu đãi trong chiến dịch.' },
      429,
      corsHeaders
    );
  }

  // Verify server-issued promo session token & enforce minimum task dwell time only when campaign has tasks
  const secret = getPromoSigningSecret(env);
  const verifiedToken = secret ? await verifyPromoToken(body?.claimToken, secret) : null;
  if (!verifiedToken || verifiedToken.userId !== user.id || verifiedToken.campaignId !== campaign.campaignId) {
    return jsonResponse(
      { ok: false, error: 'Phiên nhận quà không hợp lệ hoặc đã hết hạn. Vui lòng mở lại hộp thoại ưu đãi.' },
      403,
      corsHeaders
    );
  }
  if (campaign.tasks.length > 0 && Date.now() - Number(verifiedToken.issuedAt) < MIN_TASK_DWELL_MS) {
    return jsonResponse(
      { ok: false, error: 'Vui lòng hoàn thành các nhiệm vụ trên trang xã hội trước khi bấm nhận quà.' },
      400,
      corsHeaders
    );
  }

  const clientCampaignId = String(body?.campaignId || '').trim();
  if (clientCampaignId && clientCampaignId !== campaign.campaignId) {
    return jsonResponse(
      { ok: false, error: 'Chiến dịch ưu đãi vừa được cập nhật, vui lòng tải lại trang để nhận bản mới nhất.' },
      409,
      corsHeaders
    );
  }

  const completedTaskIds = Array.isArray(body?.completedTaskIds)
    ? [...new Set(body.completedTaskIds.map((id) => String(id || '').trim()).filter(Boolean))]
    : [];

  const requiredTaskIds = campaign.tasks.map((t) => String(t.id).trim()).filter(Boolean);
  const missingTasks = requiredTaskIds.filter((id) => !completedTaskIds.includes(id));
  if (missingTasks.length > 0) {
    return jsonResponse(
      { ok: false, error: `Bạn cần hoàn thành đủ ${requiredTaskIds.length} nhiệm vụ trước khi nhận quà.` },
      400,
      corsHeaders
    );
  }

  const found = await findProfile(env, user.id);
  if (!found?.profile) {
    return jsonResponse({ ok: false, error: 'Không tìm thấy hồ sơ học viên.' }, 404, corsHeaders);
  }

  // Never downgrade Lifetime or strictly higher active tier (e.g. Premium -> Pro)
  const currentTier = resolveEffectiveTier(found.profile);
  if ((TIER_RANK[currentTier] ?? 0) > (TIER_RANK[campaign.tier] ?? 0)) {
    return jsonResponse(
      { ok: false, error: `Tài khoản của bạn đang ở gói ${currentTier.toUpperCase()} cao hơn gói quà tặng.` },
      409,
      corsHeaders
    );
  }

  const planSpec = parseGrantPlanInput(`${campaign.tier}_${campaign.months}m`);
  if (!planSpec || !planSpec.days) {
    return jsonResponse({ ok: false, error: 'Cấu hình thời hạn gói tặng không hợp lệ.' }, 500, corsHeaders);
  }

  // Atomically claim the 1-per-campaign slot first so parallel clicks cannot double-grant
  const claimInsertRes = await sbRequest(env, '/rest/v1/promo_claims', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: {
      campaign_id: campaign.campaignId,
      user_id: user.id,
      user_email: found.profile.email || user.email || null,
      tier: campaign.tier,
      months: campaign.months,
      days_granted: planSpec.days,
      completed_task_ids: completedTaskIds,
    },
  });

  if (!claimInsertRes.ok) {
    const errText = await claimInsertRes.text().catch(() => '');
    if (claimInsertRes.status === 409 || errText.includes('23505') || errText.toLowerCase().includes('duplicate')) {
      return jsonResponse(
        { ok: false, alreadyClaimed: true, error: 'Tài khoản của bạn đã nhận phần quà này trước đó rồi!' },
        409,
        corsHeaders
      );
    }
    console.error('[PromoClaim] Insert promo_claims failed:', claimInsertRes.status, errText);
    return jsonResponse({ ok: false, error: 'Không thể ghi nhận lượt nhận quà lúc này.' }, 502, corsHeaders);
  }

  const insertedRows = await claimInsertRes.json().catch(() => []);
  const claimRow = Array.isArray(insertedRows) ? insertedRows[0] : null;

  try {
    const { newExpiresAt } = await grantPlanToProfile(env, found.profile, planSpec, {
      paymentMethod: 'PROMO_SOCIAL_CLAIM',
    });

    if (claimRow?.id && newExpiresAt) {
      await sbRequest(env, `/rest/v1/promo_claims?id=eq.${encodeURIComponent(claimRow.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: { new_expires_at: newExpiresAt },
      }).catch(() => {});
    }

    return jsonResponse(
      {
        ok: true,
        alreadyClaimed: true,
        campaignId: campaign.campaignId,
        tier: campaign.tier,
        months: campaign.months,
        daysGranted: planSpec.days,
        planLabel: planSpec.label,
        newExpiresAt,
      },
      200,
      corsHeaders
    );
  } catch (err) {
    // Rollback claim row if profile update fails so user can retry cleanly
    if (claimRow?.id) {
      await sbRequest(env, `/rest/v1/promo_claims?id=eq.${encodeURIComponent(claimRow.id)}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      }).catch(() => {});
    }
    console.error('[PromoClaim] grantPlanToProfile failed:', err?.message || err);
    return jsonResponse({ ok: false, error: 'Không thể kích hoạt gói quà tặng, vui lòng thử lại sau.' }, 502, corsHeaders);
  }
}

export async function onRequest(context) {
  const method = context.request.method.toUpperCase();
  if (method === 'OPTIONS') return onRequestOptions(context);
  if (method === 'GET') return onRequestGet(context);
  if (method === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, getCorsHeaders(context.request, 'GET, POST, OPTIONS'));
}
