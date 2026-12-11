// functions/api/reports/submit.js
// Cloudflare Pages Function: POST /api/reports/submit
// Lưu báo lỗi / góp ý vào Supabase user_bug_reports và bắn thông báo Telegram ngay cho Admin.
import { checkRateLimit, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, verifySupabaseUserIfPresent } from '../../_security.js';
import { escapeHtml, notifyTelegramAdmins } from '../telegram/_client.js';

const MAX_BODY_BYTES = 64 * 1024;
const MAX_JSON_FIELD_BYTES = 20 * 1024;

async function insertBugReportAsCaller(env, reportRow, callerToken = '') {
  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(env?.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('SUPABASE_URL or SUPABASE_ANON_KEY missing');
  }
  const res = await fetch(`${supabaseUrl}/rest/v1/user_bug_reports`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${callerToken || supabaseAnonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(reportRow),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`PostgREST insert failed (${res.status}): ${text.slice(0, 200)}`);
    err.status = res.status;
    err.body = text;
    throw err;
  }
  return { id: null };
}

function jsonResponse(payload, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function clampString(value, maxLen, fallback = '') {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function sanitizeJsonField(value, maxBytes = MAX_JSON_FIELD_BYTES, fallback = null) {
  if (value === undefined || value === null || typeof value !== 'object') return fallback;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length <= maxBytes) return value;
    return { truncated: true, preview: serialized.slice(0, 1000) };
  } catch {
    return fallback;
  }
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'POST, OPTIONS'),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  const rateLimit = await checkRateLimit({ request, env, ruleName: 'report' });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit, corsHeaders);

  if (!String(env?.SUPABASE_URL || '').trim() || !String(env?.SUPABASE_ANON_KEY || '').trim()) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'Không thể đọc dữ liệu gửi lên.' }, 400, corsHeaders);
  }

  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Nội dung báo cáo quá lớn (tối đa 64KB).' }, 413, corsHeaders);
  }

  let body = null;
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400, corsHeaders);
  }

  const description = clampString(body?.description, 4000);
  if (!description) {
    return jsonResponse({ ok: false, error: 'Vui lòng nhập nội dung mô tả chi tiết.' }, 400, corsHeaders);
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const callerToken = bearerMatch ? bearerMatch[1].trim() : '';
  const authUser = await verifySupabaseUserIfPresent(request, env).catch(() => null);
  const rawReportType = clampString(body?.report_type, 32, 'Báo lỗi');
  const reportType = rawReportType === 'Góp ý' ? 'Góp ý' : 'Báo lỗi';
  const featureContext = clampString(body?.feature_context, 160, 'Chung');
  // Authenticated users cannot spoof another user's email; guests may supply a valid email format only.
  const rawGuestEmail = clampString(body?.user_email, 160);
  const validGuestEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawGuestEmail) ? rawGuestEmail : null;
  const userEmail = authUser ? (clampString(authUser.email, 160) || null) : validGuestEmail;
  const contextData = sanitizeJsonField(body?.context_data, 16 * 1024, {});
  const deviceInfo = sanitizeJsonField(body?.device_info, MAX_JSON_FIELD_BYTES, null);

  const reportRow = {
    user_id: authUser?.id || null,
    user_email: userEmail,
    report_type: reportType,
    feature_context: featureContext,
    description,
    context_data: contextData,
    device_info: deviceInfo,
    status: 'pending',
  };

  let created = null;
  try {
    created = await insertBugReportAsCaller(env, reportRow, authUser ? callerToken : '');
  } catch (err) {
    const isRateLimited =
      err?.status === 400 &&
      String(err?.body || '').toLowerCase().includes('rate');
    if (isRateLimited) {
      return jsonResponse({ ok: false, error: 'Bạn đã gửi quá nhiều báo cáo trong thời gian ngắn. Vui lòng thử lại sau.' }, 429, corsHeaders);
    }
    console.error('[ReportsSubmit] DB insert failed:', err?.message || err);
    return jsonResponse({ ok: false, error: 'Không thể lưu báo cáo lúc này, vui lòng thử lại sau.' }, 502, corsHeaders);
  }

  const isFeedback = reportType === 'Góp ý';
  const pageUrl = clampString(contextData?.targetUrl || contextData?.url, 200);
  const targetWord = clampString(contextData?.targetWord, 120);
  const alertLines = [
    isFeedback ? '💡 <b>GÓP Ý / CSKH MỚI TỪ USER!</b>' : '🐛 <b>BÁO LỖI MỚI TỪ NGƯỜI DÙNG!</b>',
    '',
    `• Mục: <b>${escapeHtml(featureContext)}</b>`,
    `• Người gửi: <code>${escapeHtml(userEmail || 'Khách (chưa đăng nhập)')}</code>`,
  ];
  if (targetWord) alertLines.push(`• Từ/Mục: <code>${escapeHtml(targetWord)}</code>`);
  if (pageUrl) alertLines.push(`• Trang: <code>${escapeHtml(pageUrl)}</code>`);
  alertLines.push('', escapeHtml(description.slice(0, 1200)));

  const extra = created?.id
    ? {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Đã xử lý', callback_data: `rep_ok:${created.id}` },
            { text: '🗑 Xóa bản ghi', callback_data: `rep_del:${created.id}` },
          ]],
        },
      }
    : {};

  const globalTgLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'report',
    subject: 'global:telegram-report-alert',
  }).catch(() => ({ allowed: false }));

  if (globalTgLimit.allowed) {
    const tgTask = notifyTelegramAdmins(env, alertLines.join('\n'), extra).catch((err) =>
      console.warn('[ReportsSubmit] Telegram notify error:', err?.message || err)
    );
    if (typeof context.waitUntil === 'function') {
      context.waitUntil(tgTask);
    } else {
      await tgTask;
    }
  }

  return jsonResponse({ ok: true, id: created?.id || null }, 200, corsHeaders);
}

export async function onRequest(context) {
  const method = context.request.method.toUpperCase();
  if (method === 'OPTIONS') return onRequestOptions(context);
  if (method === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, getCorsHeaders(context.request, 'POST, OPTIONS'));
}
