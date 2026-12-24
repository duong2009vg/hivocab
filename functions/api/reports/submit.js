// functions/api/reports/submit.js
// Cloudflare Pages Function: POST /api/reports/submit
// Lưu báo lỗi / góp ý kèm Flight Recorder vào Supabase user_bug_reports và bắn thông báo Telegram chi tiết cho Admin.
import { checkRateLimit, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, verifySupabaseUserIfPresent } from '../../_security.js';
import { escapeHtml, notifyTelegramAdmins } from '../telegram/_client.js';

const MAX_BODY_BYTES = 96 * 1024;
const MAX_CONTEXT_BYTES = 20 * 1024;
const MAX_DEVICE_INFO_BYTES = 36 * 1024;
const ATTACHMENT_BUCKET = 'bug-report-attachments';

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

function sanitizeJsonField(value, maxBytes, fallback = null) {
  if (value === undefined || value === null || typeof value !== 'object') return fallback;
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length <= maxBytes) return value;
    return { truncated: true, preview: serialized.slice(0, 1200) };
  } catch {
    return fallback;
  }
}

function sanitizeDeviceInfo(raw, maxBytes = MAX_DEVICE_INFO_BYTES) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  try {
    if (JSON.stringify(raw).length <= maxBytes) return raw;
    // Smart progressive trimming: keep core metadata, appBuild, appContext, capabilities intact
    const copy = { ...raw };
    const trimSteps = [
      () => { if (Array.isArray(copy.recentWarnings)) copy.recentWarnings = copy.recentWarnings.slice(0, 5); },
      () => { if (Array.isArray(copy.breadcrumbs)) copy.breadcrumbs = copy.breadcrumbs.slice(0, 15); },
      () => { if (Array.isArray(copy.networkIssues)) copy.networkIssues = copy.networkIssues.slice(0, 8); },
      () => { if (Array.isArray(copy.recentErrors)) copy.recentErrors = copy.recentErrors.slice(0, 8); },
      () => { if (Array.isArray(copy.breadcrumbs)) copy.breadcrumbs = copy.breadcrumbs.slice(0, 6); },
      () => { copy.recentWarnings = []; },
    ];
    for (const step of trimSteps) {
      step();
      if (JSON.stringify(copy).length <= maxBytes) {
        copy._trimmed = true;
        return copy;
      }
    }
    return sanitizeJsonField(copy, maxBytes, null);
  } catch {
    return null;
  }
}

function sanitizeAttachment(rawAttachment, supabaseUrl) {
  if (!rawAttachment || typeof rawAttachment !== 'object') return null;
  const rawUrl = clampString(rawAttachment.url, 400);
  const rawPath = clampString(rawAttachment.path, 220);
  if (!rawUrl || !supabaseUrl) return null;
  const expectedPrefix = `${supabaseUrl}/storage/v1/object/public/${ATTACHMENT_BUCKET}/reports/`;
  if (!rawUrl.startsWith(expectedPrefix)) return null;
  return {
    url: rawUrl,
    path: rawPath.startsWith('reports/') ? rawPath : null,
    width: Number.isFinite(Number(rawAttachment.width)) ? Number(rawAttachment.width) : null,
    height: Number.isFinite(Number(rawAttachment.height)) ? Number(rawAttachment.height) : null,
    sizeBytes: Number.isFinite(Number(rawAttachment.sizeBytes)) ? Number(rawAttachment.sizeBytes) : null,
  };
}

function summarizeAppContext(appContext) {
  if (!appContext || typeof appContext !== 'object') return '';
  const parts = [];
  if (appContext.learning) {
    const l = appContext.learning;
    const pieces = [l.exerciseType, l.word ? `word="${l.word}"` : null, l.progress].filter(Boolean);
    if (pieces.length) parts.push(`Learning(${pieces.join(' · ')})`);
  }
  if (appContext.arena) {
    const a = appContext.arena;
    const pieces = [a.phase, a.mode, a.roomCode ? `room=${a.roomCode}` : null].filter(Boolean);
    if (pieces.length) parts.push(`Arena(${pieces.join(' · ')})`);
  }
  if (appContext.studio) {
    const s = appContext.studio;
    const pieces = [s.activeTab, s.shadowingVideoOpen ? 'videoOpen' : null].filter(Boolean);
    if (pieces.length) parts.push(`Studio(${pieces.join(' · ')})`);
  }
  if (appContext.auth?.tier) {
    parts.push(`Tier=${appContext.auth.tier}`);
  }
  return parts.join(' | ').slice(0, 220);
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

  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(env?.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'Không thể đọc dữ liệu gửi lên.' }, 400, corsHeaders);
  }

  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Nội dung báo cáo quá lớn (tối đa 96KB).' }, 413, corsHeaders);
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

  const rawContext = body?.context_data && typeof body.context_data === 'object' ? { ...body.context_data } : {};
  if (rawContext.attachment !== undefined) {
    rawContext.attachment = sanitizeAttachment(rawContext.attachment, supabaseUrl);
  }
  const contextData = sanitizeJsonField(rawContext, MAX_CONTEXT_BYTES, {});
  const deviceInfo = sanitizeDeviceInfo(body?.device_info, MAX_DEVICE_INFO_BYTES);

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
  const routeStr = clampString(
    `${deviceInfo?.pathname || ''}${deviceInfo?.hash || ''}` || contextData?.targetUrl,
    200
  );
  const targetWord = clampString(contextData?.targetWord, 120);
  const buildCommit = clampString(deviceInfo?.appBuild?.commit, 20);
  const envLine = [
    deviceInfo?.os,
    deviceInfo?.browser,
    deviceInfo?.webView ? `[${deviceInfo.webView}]` : null,
    deviceInfo?.viewport,
    buildCommit ? `build:${buildCommit}` : null,
  ].filter(Boolean).join(' · ');
  const ctxSummary = summarizeAppContext(deviceInfo?.appContext);
  const errCount = Array.isArray(deviceInfo?.recentErrors) ? deviceInfo.recentErrors.length : 0;
  const netCount = Array.isArray(deviceInfo?.networkIssues) ? deviceInfo.networkIssues.length : 0;
  const firstErrMsg = errCount > 0 ? clampString(deviceInfo.recentErrors[0]?.message, 180) : '';
  const firstNet = netCount > 0 ? deviceInfo.networkIssues[0] : null;
  const pickedEl = contextData?.pickedElement;
  const attachmentUrl = contextData?.attachment?.url || '';

  const alertLines = [
    isFeedback ? '💡 <b>GÓP Ý / CSKH MỚI TỪ USER!</b>' : '🐛 <b>BÁO LỖI MỚI TỪ NGƯỜI DÙNG!</b>',
    '',
    `• Mục: <b>${escapeHtml(featureContext)}</b>`,
    `• Người gửi: <code>${escapeHtml(userEmail || 'Khách (chưa đăng nhập)')}</code>`,
  ];
  if (envLine) alertLines.push(`• Môi trường: <code>${escapeHtml(envLine)}</code>`);
  if (routeStr) alertLines.push(`• Route: <code>${escapeHtml(routeStr)}</code>`);
  if (ctxSummary) alertLines.push(`• Trạng thái: <code>${escapeHtml(ctxSummary)}</code>`);
  if (targetWord) alertLines.push(`• Từ/Mục: <code>${escapeHtml(targetWord)}</code>`);
  if (pickedEl?.selector) {
    const pickedLabel = `${pickedEl.tag}${pickedEl.text ? ` "${pickedEl.text.slice(0, 40)}"` : ''} (${pickedEl.selector})`;
    alertLines.push(`• 🎯 Vùng chấm lỗi: <code>${escapeHtml(pickedLabel)}</code>`);
  }
  if (errCount > 0 || netCount > 0) {
    alertLines.push(`• Telemetry: <b>${errCount} lỗi JS/Console · ${netCount} lỗi API/mạng</b>`);
    if (firstErrMsg) alertLines.push(`  ↳ JS: <code>${escapeHtml(firstErrMsg)}</code>`);
    if (firstNet) {
      alertLines.push(
        `  ↳ API: <code>${escapeHtml(`${firstNet.method || 'GET'} ${firstNet.status ?? 0} ${firstNet.url || ''} (${firstNet.durationMs || 0}ms)`)}</code>`
      );
    }
  }
  if (attachmentUrl) {
    alertLines.push(`• 🖼 <a href="${escapeHtml(attachmentUrl)}">Xem ảnh chụp màn hình</a>`);
  }
  alertLines.push('', escapeHtml(description.slice(0, 1100)));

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
