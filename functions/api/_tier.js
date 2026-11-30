// functions/api/_tier.js
// Shared Cloudflare Pages Functions subscription tier resolver.
// Mirrors src/config/plans.js resolveEffectiveTier() and Postgres get_effective_tier().

export function resolveEffectiveTier(profile, now = new Date()) {
  if (!profile) return 'free';

  const rawTier = String(profile.tier || 'free').trim().toLowerCase();
  const plan = String(profile.subscription_plan || '').trim().toLowerCase();
  const status = String(profile.subscription_status || '').trim().toLowerCase();

  if (['expired', 'inactive', 'cancelled', 'canceled', 'revoked'].includes(status)) {
    return 'free';
  }
  if (rawTier === 'free') {
    return 'free';
  }

  const isLifetime = rawTier === 'lifetime' || plan === 'lifetime' || plan === 'pro_lifetime';
  if (isLifetime) return 'lifetime';

  const expiresAt = profile.subscription_expires_at ? new Date(profile.subscription_expires_at) : null;
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  if (!expiresAt || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= nowMs) {
    return 'free';
  }

  if (rawTier === 'premium' || plan.startsWith('premium')) {
    return 'premium';
  }
  if (rawTier === 'pro' || plan.startsWith('pro') || Boolean(profile.is_pro)) {
    return 'pro';
  }
  return 'free';
}

export function isProOrHigher(profile, now = new Date()) {
  const t = resolveEffectiveTier(profile, now);
  return t === 'pro' || t === 'premium' || t === 'lifetime';
}

export function isPremiumOrHigher(profile, now = new Date()) {
  const t = resolveEffectiveTier(profile, now);
  return t === 'premium' || t === 'lifetime';
}
