// functions/api/studio-ai/[[path]].js
// Cloudflare Pages Function: authenticated, tier-gated, rate-limited proxy to Modal.com Studio AI.
// Hides the Modal origin URL from browser JS bundles & CSP, enforces server-side Pro/Premium
// gating on /pronunciation, applies global daily spend circuit breaker, and forwards an
// optional X-Studio-Internal-Secret header so Modal FastAPI can reject direct internet traffic.
import {
  checkRateLimit,
  checkGlobalSpendCircuit,
  rateLimitResponse,
} from '../../_rateLimit.js';
import { getCorsHeaders, requireSupabaseUser } from '../../_security.js';
import { resolveEffectiveTier } from '../_tier.js';

const DEFAULT_MODAL_ORIGIN = 'https://duong2009vg--hivocab-peakfour-studio-fastapi-app.modal.run';
const MAX_AUDIO_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 MB max WAV/WebM upload
const MAX_TTS_BODY_BYTES = 32 * 1024; // 32 KB max form payload
const ALLOWED_ROUTES = new Set(['health', 'voices', 'tts', 'pronunciation']);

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

function getModalOrigin(env) {
  const configured = String(env?.STUDIO_MODAL_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https:\/\/[a-z0-9.-]+\.modal\.run$/i.test(configured)) {
    return configured;
  }
  return DEFAULT_MODAL_ORIGIN;
}

async function fetchUserEffectiveTier(env, userId, token) {
  const supabaseUrl = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = String(env?.SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !anonKey || !userId || !token) return 'free';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/profiles?select=role,tier,subscription_plan,subscription_status,subscription_expires_at&id=eq.${encodeURIComponent(userId)}&limit=1`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
          'Cache-Control': 'no-store',
        },
        signal: ctrl.signal,
      }
    );
    if (!res.ok) return 'free';
    const rows = await res.json().catch(() => []);
    return resolveEffectiveTier(Array.isArray(rows) ? rows[0] : null);
  } catch {
    return 'free';
  } finally {
    clearTimeout(timer);
  }
}

async function forwardToModal({ upstreamUrl, method, request, env, timeoutMs }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const upstreamHeaders = new Headers();
    const contentType = request.headers.get('content-type');
    if (contentType) upstreamHeaders.set('Content-Type', contentType);
    const accept = request.headers.get('accept');
    if (accept) upstreamHeaders.set('Accept', accept);

    const internalSecret = String(env?.STUDIO_INTERNAL_SECRET || '').trim();
    if (internalSecret) {
      upstreamHeaders.set('X-Studio-Internal-Secret', internalSecret);
    }

    const init = {
      method,
      headers: upstreamHeaders,
      signal: ctrl.signal,
    };

    if (method === 'POST') {
      const bodyBuf = await request.arrayBuffer();
      init.body = bodyBuf;
    }

    return await fetch(upstreamUrl, init);
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'GET, POST, OPTIONS'),
  });
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();
  const corsHeaders = getCorsHeaders(request, 'GET, POST, OPTIONS');

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const rawPath = Array.isArray(params?.path) ? params.path.join('/') : String(params?.path || '');
  const route = rawPath.replace(/^\/+|\/+$/g, '').toLowerCase();

  if (!ALLOWED_ROUTES.has(route)) {
    return jsonResponse({ ok: false, error: 'Studio AI endpoint not found.' }, 404, corsHeaders);
  }

  const modalOrigin = getModalOrigin(env);
  const upstreamUrl = `${modalOrigin}/${route}`;

  // ── GET /health & GET /voices (lightweight status/metadata) ────────────────
  if (route === 'health' || route === 'voices') {
    if (method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, corsHeaders);
    }
    const rl = await checkRateLimit({ request, env, ruleName: 'public' });
    if (!rl.allowed) return rateLimitResponse(rl, corsHeaders);

    try {
      const upstream = await forwardToModal({
        upstreamUrl,
        method: 'GET',
        request,
        env,
        timeoutMs: 30000,
      });
      const headers = new Headers(corsHeaders);
      headers.set('Content-Type', upstream.headers.get('content-type') || 'application/json');
      headers.set('Cache-Control', route === 'voices' && upstream.ok ? 'public, max-age=300' : 'no-store');
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      return jsonResponse(
        { ok: false, error: isTimeout ? 'Studio AI đang khởi động (timeout).' : 'Không kết nối được Studio AI.' },
        isTimeout ? 504 : 502,
        corsHeaders
      );
    }
  }

  // ── POST /tts & POST /pronunciation (paid GPU/CPU compute — strictly guarded) ──
  if (method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, corsHeaders);
  }

  const maxBytes = route === 'pronunciation' ? MAX_AUDIO_UPLOAD_BYTES : MAX_TTS_BODY_BYTES;
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return jsonResponse(
      { ok: false, error: route === 'pronunciation' ? 'File ghi âm quá lớn (tối đa 6MB).' : 'Dữ liệu TTS quá lớn.' },
      413,
      corsHeaders
    );
  }

  const ruleName = route === 'pronunciation' ? 'ai' : 'tts';
  const ipLimit = await checkRateLimit({ request, env, ruleName });
  if (!ipLimit.allowed) return rateLimitResponse(ipLimit, corsHeaders);

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;

  const userLimit = await checkRateLimit({ request, env, ruleName, subject: auth.user.id });
  if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

  // Server-side entitlement check for paid OpenPronounce AI scoring (cannot be bypassed from client)
  if (route === 'pronunciation') {
    const tier = await fetchUserEffectiveTier(env, auth.user.id, auth.token);
    if (tier === 'free') {
      return jsonResponse(
        {
          ok: false,
          code: 'AI_SHADOWING_PRO_REQUIRED',
          error: 'Chấm sâu AI chỉ dành cho tài khoản HiVocab Pro / Premium.',
        },
        403,
        corsHeaders
      );
    }
  }

  // Global daily spend circuit breaker for Modal compute
  const spendGuard = await checkGlobalSpendCircuit({
    request,
    env,
    ruleName: 'studioAiDailyCap',
    label: `Studio AI (${route})`,
  });
  if (!spendGuard.allowed) {
    return jsonResponse(
      { ok: false, error: 'Hệ thống Studio AI tạm bảo vệ hạn mức an toàn trong ngày.' },
      503,
      corsHeaders
    );
  }

  try {
    const upstream = await forwardToModal({
      upstreamUrl,
      method: 'POST',
      request,
      env,
      timeoutMs: route === 'pronunciation' ? 58000 : 42000,
    });

    const headers = new Headers(corsHeaders);
    headers.set(
      'Content-Type',
      upstream.headers.get('content-type') || (route === 'tts' ? 'audio/wav' : 'application/json')
    );
    headers.set('Cache-Control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return jsonResponse(
      {
        ok: false,
        detail: isTimeout ? 'Server chấm phát âm đang khởi động hoặc quá tải, vui lòng thử lại sau vài giây.' : 'Không kết nối được server Studio AI.',
      },
      isTimeout ? 504 : 502,
      corsHeaders
    );
  }
}
