// functions/api/reviews.js
// Cloudflare Pages Function: GET & POST /api/reviews
// Cho phép đọc đánh giá thật của người dùng và gửi bảng khảo sát mới vào Supabase public.user_reviews.
import { checkRateLimit, rateLimitResponse } from '../_rateLimit.js';
import { getCorsHeaders, verifySupabaseUserIfPresent } from '../_security.js';
import { escapeHtml, notifyTelegramAdmins } from './telegram/_client.js';

const MAX_BODY_BYTES = 16 * 1024;

function jsonResponse(payload, status = 200, corsHeaders = {}, cacheControl = 'no-store') {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
    },
  });
}

function clampString(val, maxLen) {
  return String(val || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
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

  const rateLimit = await checkRateLimit({ request, env, ruleName: 'public' });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit, corsHeaders);

  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(env?.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ ok: false, error: 'Chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/user_reviews?select=id,author_name,role_or_goal,favorite_feature,rating,comment,created_at&is_published=eq.true&order=created_at.desc&limit=50`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      }
    );
    if (!res.ok) {
      return jsonResponse({ ok: false, error: 'Không thể tải danh sách đánh giá.' }, 502, corsHeaders);
    }
    const rows = await res.json().catch(() => []);
    const reviews = Array.isArray(rows) ? rows : [];
    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    const average = total > 0 ? Number((sum / total).toFixed(1)) : 0;

    return jsonResponse(
      { ok: true, reviews, summary: { total, average } },
      200,
      corsHeaders,
      'public, max-age=30, s-maxage=60'
    );
  } catch (err) {
    console.error('[Reviews:GET]', err);
    return jsonResponse({ ok: false, error: 'Lỗi tải đánh giá.' }, 500, corsHeaders);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, POST, OPTIONS');

  const rateLimit = await checkRateLimit({ request, env, ruleName: 'report' });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit, corsHeaders);

  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = String(env?.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'Không thể đọc dữ liệu gửi lên.' }, 400, corsHeaders);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Nội dung gửi lên quá dài.' }, 413, corsHeaders);
  }

  let body = null;
  try {
    body = rawText ? JSON.parse(rawText) : {};
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400, corsHeaders);
  }

  const rating = Number.parseInt(body?.rating, 10);
  const authorName = clampString(body?.author_name, 80);
  const roleOrGoal = clampString(body?.role_or_goal, 100);
  const favoriteFeature = clampString(body?.favorite_feature, 80);
  const comment = clampString(body?.comment, 1000);

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return jsonResponse({ ok: false, error: 'Vui lòng chọn số sao từ 1 đến 5.' }, 400, corsHeaders);
  }
  if (!authorName) {
    return jsonResponse({ ok: false, error: 'Vui lòng nhập tên hoặc biệt danh của bạn.' }, 400, corsHeaders);
  }
  if (comment.length < 5) {
    return jsonResponse({ ok: false, error: 'Nội dung cảm nhận cần ít nhất 5 ký tự.' }, 400, corsHeaders);
  }

  const verifiedUser = await verifySupabaseUserIfPresent(request, env);
  const authHeader = request.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const callerToken = verifiedUser && match ? match[1].trim() : '';

  const row = {
    user_id: verifiedUser?.id || null,
    author_name: authorName,
    role_or_goal: roleOrGoal,
    favorite_feature: favoriteFeature,
    rating,
    comment,
    is_published: true,
  };

  try {
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/user_reviews`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${callerToken || supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(row),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text().catch(() => '');
      console.error('[Reviews:POST] Supabase error:', insertRes.status, errText.slice(0, 200));
      return jsonResponse({ ok: false, error: 'Không thể lưu khảo sát lúc này.' }, 502, corsHeaders);
    }

    const inserted = await insertRes.json().catch(() => []);
    const created = Array.isArray(inserted) ? inserted[0] : row;

    const notifyPromise = notifyTelegramAdmins(
      env,
      [
        `⭐ <b>Khảo sát đánh giá mới (${rating}/5)</b>`,
        `• Người gửi: <b>${escapeHtml(authorName)}</b>${roleOrGoal ? ` (${escapeHtml(roleOrGoal)})` : ''}`,
        favoriteFeature ? `• Yêu thích: ${escapeHtml(favoriteFeature)}` : '',
        `• Nội dung: ${escapeHtml(comment.slice(0, 350))}`,
      ]
        .filter(Boolean)
        .join('\n')
    ).catch((e) => console.warn('[Reviews] Telegram notify failed:', e?.message || e));

    if (typeof context.waitUntil === 'function') {
      context.waitUntil(notifyPromise);
    }

    return jsonResponse({ ok: true, review: created }, 201, corsHeaders);
  } catch (err) {
    console.error('[Reviews:POST]', err);
    return jsonResponse({ ok: false, error: 'Lỗi hệ thống khi lưu khảo sát.' }, 500, corsHeaders);
  }
}
