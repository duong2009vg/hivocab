// functions/api/reports/upload.js
// Cloudflare Pages Function: POST /api/reports/upload
// Rate-limited, magic-byte-verified screenshot upload proxy for BugReportModal.
// Prevents direct anon Storage spam by uploading strictly with server service_role behind Cloudflare Rate Limiter.
import { checkRateLimit, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, isAllowedOrigin } from '../../_security.js';

const ATTACHMENT_BUCKET = 'bug-report-attachments';
const MAX_UPLOAD_BYTES = 500 * 1024; // 500 KB hard ceiling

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

/**
 * Inspect actual binary magic bytes so attackers cannot spoof image MIME headers
 * to host HTML/SVG/JS or arbitrary payloads on Supabase Storage.
 */
function detectImageTypeFromBytes(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'POST, OPTIONS', 'Content-Type, Authorization, X-Image-Width, X-Image-Height'),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(
    request,
    'POST, OPTIONS',
    'Content-Type, Authorization, X-Image-Width, X-Image-Height'
  );

  // Strict origin check so third-party sites / automated cross-origin bots cannot abuse upload proxy
  const origin = request.headers.get('Origin') || '';
  if (origin && !isAllowedOrigin(origin)) {
    return jsonResponse({ ok: false, error: 'Origin không được phép.' }, 403, corsHeaders);
  }

  // Per-IP rate limit (shares report rule: max 6/min) + global hourly upload cap
  const ipLimit = await checkRateLimit({ request, env, ruleName: 'report' });
  if (!ipLimit.allowed) return rateLimitResponse(ipLimit, corsHeaders);

  const globalUploadLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'reportUploadGlobal',
    subject: 'global:report-upload',
  }).catch(() => ({ allowed: true }));
  if (!globalUploadLimit.allowed) {
    return jsonResponse(
      { ok: false, error: 'Hệ thống đang nhận nhiều ảnh báo lỗi, vui lòng gửi báo lỗi không kèm ảnh.' },
      429,
      corsHeaders
    );
  }

  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kho lưu trữ ảnh.' }, 500, corsHeaders);
  }

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
    return jsonResponse({ ok: false, error: 'Ảnh vượt quá giới hạn 500KB.' }, 413, corsHeaders);
  }

  let buf;
  try {
    buf = await request.arrayBuffer();
  } catch {
    return jsonResponse({ ok: false, error: 'Không đọc được dữ liệu ảnh.' }, 400, corsHeaders);
  }

  if (!buf || buf.byteLength === 0) {
    return jsonResponse({ ok: false, error: 'File ảnh trống.' }, 400, corsHeaders);
  }
  if (buf.byteLength > MAX_UPLOAD_BYTES) {
    return jsonResponse({ ok: false, error: 'Ảnh vượt quá giới hạn 500KB.' }, 413, corsHeaders);
  }

  const bytes = new Uint8Array(buf);
  const detected = detectImageTypeFromBytes(bytes);
  if (!detected) {
    return jsonResponse(
      { ok: false, error: 'Chỉ chấp nhận file ảnh thật định dạng WebP, JPEG hoặc PNG.' },
      415,
      corsHeaders
    );
  }

  const ym = new Date().toISOString().slice(0, 7);
  const token =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const filePath = `reports/${ym}/${token}.${detected.ext}`;

  const uploadRes = await fetch(
    `${supabaseUrl}/storage/v1/object/${ATTACHMENT_BUCKET}/${filePath}`,
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': detected.mime,
        'x-upsert': 'false',
        'cache-control': '3600',
      },
      body: bytes,
    }
  );

  if (!uploadRes.ok) {
    const errTxt = await uploadRes.text().catch(() => '');
    console.error('[ReportsUpload] Storage upload failed:', uploadRes.status, errTxt.slice(0, 200));
    return jsonResponse({ ok: false, error: 'Không thể lưu ảnh đính kèm lúc này.' }, 502, corsHeaders);
  }

  const width = Number.parseInt(request.headers.get('X-Image-Width') || '', 10);
  const height = Number.parseInt(request.headers.get('X-Image-Height') || '', 10);
  const publicUrl = `${supabaseUrl}/storage/v1/object/public/${ATTACHMENT_BUCKET}/${filePath}`;

  return jsonResponse(
    {
      ok: true,
      attachment: {
        url: publicUrl,
        path: filePath,
        width: Number.isFinite(width) && width > 0 ? width : null,
        height: Number.isFinite(height) && height > 0 ? height : null,
        sizeBytes: bytes.byteLength,
      },
    },
    200,
    corsHeaders
  );
}

export async function onRequest(context) {
  const method = context.request.method.toUpperCase();
  if (method === 'OPTIONS') return onRequestOptions(context);
  if (method === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, getCorsHeaders(context.request, 'POST, OPTIONS'));
}
