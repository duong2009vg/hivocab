// Shared Cloudflare Rate Limiting API helper.
// Production must provide the configured RateLimit bindings from wrangler.toml
// or the Cloudflare Pages dashboard. The in-memory fallback is local-only.
import { timingSafeEqual } from './_security.js';

const localCounters = new Map();

export const RATE_LIMIT_RULES = Object.freeze({
  public: { binding: 'HIVOCAB_PUBLIC_RATE_LIMITER', limit: 60, period: 60 },
  corpus: { binding: 'HIVOCAB_PUBLIC_RATE_LIMITER', limit: 30, period: 60 },
  ai: { binding: 'HIVOCAB_AI_RATE_LIMITER', limit: 30, period: 60 },
  dictionary: { binding: 'HIVOCAB_DICTIONARY_RATE_LIMITER', limit: 45, period: 60 },
  translate: { binding: 'HIVOCAB_TRANSLATE_RATE_LIMITER', limit: 35, period: 60 },
  youtubeCaptions: { binding: 'HIVOCAB_TRANSLATE_RATE_LIMITER', limit: 6, period: 60 },
  tts: { binding: 'HIVOCAB_TTS_RATE_LIMITER', limit: 30, period: 60 },
  auth: { binding: 'HIVOCAB_AUTH_RATE_LIMITER', limit: 12, period: 60 },
  payment: { binding: 'HIVOCAB_PAYMENT_RATE_LIMITER', limit: 3, period: 60 },
  paymentStatus: { binding: 'HIVOCAB_PAYMENT_STATUS_RATE_LIMITER', limit: 60, period: 60 },
  webhook: { binding: 'HIVOCAB_WEBHOOK_RATE_LIMITER', limit: 120, period: 60 },
  report: { binding: 'HIVOCAB_PUBLIC_RATE_LIMITER', limit: 6, period: 60 },
  promo: { binding: 'HIVOCAB_PUBLIC_RATE_LIMITER', limit: 15, period: 60 },
  keepalive: { binding: 'HIVOCAB_KEEPALIVE_RATE_LIMITER', limit: 10, period: 60 },
});

const MAX_LOCAL_COUNTERS = 5000;

function isProduction(env) {
  return Boolean(env?.CF_PAGES || env?.ENVIRONMENT === 'production' || env?.NODE_ENV === 'production');
}

function normalizeIp(rawIp) {
  const ip = String(rawIp || '').trim();
  if (!ip) return '';
  // Group IPv6 addresses by /64 prefix to prevent trivial single-user IP rotation across a subnet.
  if (ip.includes(':')) {
    const clean = ip.split('%')[0];
    const parts = clean.split('::');
    if (parts.length === 1) {
      const hextets = clean.split(':').slice(0, 4).map((h) => h.padStart(4, '0'));
      return `${hextets.join(':')}::/64`;
    }
    const left = parts[0] ? parts[0].split(':') : [];
    const right = parts[1] ? parts[1].split(':') : [];
    const missing = Math.max(0, 8 - (left.length + right.length));
    const expanded = [...left, ...Array(missing).fill('0'), ...right];
    return `${expanded.slice(0, 4).map((h) => h.padStart(4, '0')).join(':')}::/64`;
  }
  return ip;
}

function getClientIp(request, env) {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return normalizeIp(cfIp) || 'unknown-ip';
  if (!isProduction(env)) {
    const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (xff) return normalizeIp(xff) || 'unknown-ip';
  }
  return 'unknown-ip';
}

export function getRateLimitSubject(request, subject = '', env = undefined) {
  const value = String(subject || getClientIp(request, env)).trim();
  return value.slice(0, 160) || 'unknown';
}

function localRateLimit(key, rule) {
  const now = Date.now();
  if (localCounters.size >= MAX_LOCAL_COUNTERS) {
    for (const [k, v] of localCounters.entries()) {
      if (now >= v.resetAt || localCounters.size >= MAX_LOCAL_COUNTERS) {
        localCounters.delete(k);
        if (localCounters.size < MAX_LOCAL_COUNTERS - 200) break;
      }
    }
  }
  const current = localCounters.get(key);
  if (!current || now >= current.resetAt) {
    localCounters.set(key, { count: 1, resetAt: now + rule.period * 1000 });
    return { allowed: true, retryAfter: rule.period, source: 'local' };
  }

  current.count += 1;
  return {
    allowed: current.count <= rule.limit,
    retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    source: 'local',
  };
}

function isLoadTestBypassAllowed(request, env, ruleName) {
  if (ruleName === 'payment' || ruleName === 'webhook') return false;
  const secret = String(env?.LOADTEST_BYPASS_SECRET || '').trim();
  if (secret.length < 24) return false;

  let hostname = '';
  try {
    hostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return false;
  }

  // Never allow bypass on primary production domains.
  if (!hostname || hostname === 'hivocab.site' || hostname === 'www.hivocab.site') {
    return false;
  }

  const isPreviewOrLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    /^[a-z0-9-]+\.hivocab\.pages\.dev$/i.test(hostname);
  if (!isPreviewOrLocal) return false;

  const provided = String(request.headers.get('x-loadtest-bypass') || '').trim();
  if (!provided) return false;
  return timingSafeEqual(provided, secret);
}

export async function checkRateLimit({ request, env, ruleName, subject }) {
  const rule = RATE_LIMIT_RULES[ruleName];
  if (!rule) throw new Error(`Unknown rate-limit rule: ${ruleName}`);

  if (isLoadTestBypassAllowed(request, env, ruleName)) {
    return { allowed: true, retryAfter: 0, source: 'loadtest-preview-bypass' };
  }

  const key = `${ruleName}:${getRateLimitSubject(request, subject, env)}`;

  // Preferred production path for Pages Functions: a separately deployed
  // Durable Object Worker exposed through a Service Binding.
  const service = env?.HIVOCAB_RATE_LIMIT_SERVICE;
  if (service && typeof service.fetch === 'function') {
    try {
      const response = await service.fetch('https://hivocab-rate-limiter/check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Rate-Limit-Secret': String(env.HIVOCAB_RATE_LIMIT_SECRET || ''),
        },
        body: JSON.stringify({ key, limit: rule.limit, period: rule.period }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.allowed !== 'boolean') {
        throw new Error(`rate limiter returned HTTP ${response.status}`);
      }
      return {
        allowed: result.allowed,
        retryAfter: Number(result.retryAfter) || rule.period,
        source: 'durable-object',
      };
    } catch (error) {
      console.error(`[RateLimit:${ruleName}] Durable Object service failed`, error?.message || error);
      return { allowed: false, unavailable: true, retryAfter: rule.period, source: 'durable-object' };
    }
  }

  // Optional native Worker Rate Limiting API binding for a future Worker
  // migration. This is not the primary Pages Functions path.
  const limiter = env?.[rule.binding] || env?.HIVOCAB_RATE_LIMITER;

  if (limiter && typeof limiter.limit === 'function') {
    try {
      const result = await limiter.limit({ key });
      return {
        allowed: result?.success !== false,
        retryAfter: rule.period,
        source: 'cloudflare',
      };
    } catch (error) {
      console.error(`[RateLimit:${ruleName}] Cloudflare binding failed`, error?.message || error);
      return { allowed: false, unavailable: true, retryAfter: rule.period, source: 'cloudflare' };
    }
  }

  // Never silently downgrade a real deployment to a per-isolate limiter.
  if (isProduction(env) && env?.ALLOW_LOCAL_RATE_LIMIT !== 'true') {
    console.error(`[RateLimit:${ruleName}] Missing Cloudflare binding ${rule.binding}`);
    return { allowed: false, unavailable: true, retryAfter: rule.period, source: 'missing-binding' };
  }

  return localRateLimit(key, rule);
}

export function rateLimitResponse(result, corsHeaders = {}) {
  if (result.unavailable) {
    return new Response(JSON.stringify({ ok: false, error: 'Rate limit service unavailable' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(result.retryAfter || 60) },
    });
  }

  return new Response(JSON.stringify({ ok: false, error: 'Too many requests. Please try again later.' }), {
    status: 429,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(result.retryAfter || 60) },
  });
}
