// functions/api/admin/game/[[path]].js
// Admin-only Cloudflare Pages Function gateway for HiVocab Battle Arena management.
// Verifies Supabase JWT + profiles.role === 'admin' before forwarding to Battle Arena Worker.
import { checkRateLimit, getRateLimitSubject, rateLimitResponse } from '../../../_rateLimit.js';
import { getCorsHeaders, requireSupabaseUser } from '../../../_security.js';
import { findProfile, isSupabaseConfigured } from '../../telegram/_supabase.js';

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

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'GET, POST, PUT, OPTIONS'),
  });
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const corsHeaders = getCorsHeaders(request, 'GET, POST, PUT, OPTIONS');

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const battleService = env?.HIVOCAB_BATTLE_SERVICE;
  const internalSecret = String(env?.BATTLE_INTERNAL_SECRET || env?.HIVOCAB_RATE_LIMIT_SECRET || '').trim();
  if (!battleService || !internalSecret) {
    return jsonResponse({ ok: false, error: 'Dịch vụ Đấu trường chưa được cấu hình.' }, 503, corsHeaders);
  }

  if (!isSupabaseConfigured(env)) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình Supabase.' }, 500, corsHeaders);
  }

  const preLimit = await checkRateLimit({ request, env, ruleName: 'public' });
  if (!preLimit.allowed) return rateLimitResponse(preLimit, corsHeaders);

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;

  const adminCheck = await findProfile(env, auth.user.id);
  if (adminCheck?.profile?.role !== 'admin') {
    return jsonResponse({ ok: false, error: 'Chỉ tài khoản Admin mới được phép quản trị Đấu trường.' }, 403, corsHeaders);
  }

  const userLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'public',
    subject: getRateLimitSubject(request, auth.user.id, env),
  });
  if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

  const adminActor = adminCheck?.profile?.email || auth.user.email || auth.user.id;
  const pathParts = Array.isArray(params?.path) ? params.path : [];
  const subPath = `/${pathParts.join('/')}`;
  const url = new URL(request.url);

  const callWorker = async (workerPath, payload = {}) => {
    const res = await battleService.fetch(`https://battle-worker${workerPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Battle-Internal-Secret': internalSecret,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, data };
  };

  if (request.method === 'GET' && subPath === '/overview') {
    const query = url.searchParams.get('q') || '';
    const limit = Number(url.searchParams.get('limit')) || 60;
    const wRes = await callWorker('/admin/game/overview', { query, limit });
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'GET' && subPath === '/players') {
    const query = url.searchParams.get('q') || '';
    const limit = Number(url.searchParams.get('limit')) || 60;
    const wRes = await callWorker('/admin/game/players', { query, limit });
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'PUT' && subPath === '/bot-profiles') {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ ok: false, error: 'Dữ liệu cấu hình Bot không hợp lệ.' }, 400, corsHeaders);
    }
    const wRes = await callWorker('/admin/game/bot-profiles', {
      botProfiles: body.botProfiles || body,
      updatedBy: adminActor,
    });
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'POST' && subPath === '/bot-profiles/reset') {
    const wRes = await callWorker('/admin/game/bot-profiles/reset', {});
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'PUT' && subPath === '/settings') {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ ok: false, error: 'Dữ liệu cài đặt Game không hợp lệ.' }, 400, corsHeaders);
    }
    const wRes = await callWorker('/admin/game/settings', {
      gameSettings: body.gameSettings || body,
      updatedBy: adminActor,
    });
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'PUT' && subPath === '/player') {
    const body = await request.json().catch(() => null);
    if (!body?.userId) {
      return jsonResponse({ ok: false, error: 'Thiếu userId người chơi.' }, 400, corsHeaders);
    }
    const wRes = await callWorker('/admin/game/player-update', body);
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  if (request.method === 'POST' && subPath === '/queue/flush') {
    const wRes = await callWorker('/admin/game/queue/flush', {});
    return jsonResponse(wRes.data || { ok: false }, wRes.status, corsHeaders);
  }

  return jsonResponse({ ok: false, error: 'Not found' }, 404, corsHeaders);
}
