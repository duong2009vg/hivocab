// tests/subscription-tiers.test.js
// Direct tests verifying strict separation between Admin Role and Free/Pro/Premium/Lifetime tiers,
// expiration enforcement, status enforcement, and parity between client plans.js and Worker _tier.js.

import {
  resolveEffectiveTier,
  isProOrHigher,
  isPremiumOrHigher,
  evaluateSubscriptionState,
} from '../src/config/plans.js';
import {
  resolveEffectiveTier as workerResolveEffectiveTier,
  isProOrHigher as workerIsProOrHigher,
  isPremiumOrHigher as workerIsPremiumOrHigher,
} from '../functions/api/_tier.js';

export async function runSubscriptionTiersTests() {
  let totalTests = 0;
  let passedTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
    }
  }

  const now = new Date();
  const future = new Date(now.getTime() + 90 * 86400 * 1000).toISOString();
  const past = new Date(now.getTime() - 4 * 86400 * 1000).toISOString();

  // 1. Admin account whose subscription expired/revoked MUST resolve to free
  const expiredAdmin = {
    role: 'admin',
    tier: 'free',
    subscription_plan: 'free',
    subscription_status: 'expired',
    subscription_expires_at: past,
  };
  assert(
    resolveEffectiveTier(expiredAdmin, now) === 'free' && !isProOrHigher(expiredAdmin) && !isPremiumOrHigher(expiredAdmin),
    'Expired Admin account with Free tier strictly resolves to free (no automatic Premium)'
  );
  assert(
    workerResolveEffectiveTier(expiredAdmin, now) === 'free' && !workerIsProOrHigher(expiredAdmin, now),
    'Worker _tier.js matches: expired Admin resolves to free'
  );

  // 2. Admin account with active Pro only gets Pro (not forced Premium), while still Admin in AuthProvider
  const activeProAdmin = {
    role: 'admin',
    tier: 'pro',
    subscription_plan: 'pro_6m',
    subscription_status: 'active',
    subscription_expires_at: future,
  };
  assert(
    resolveEffectiveTier(activeProAdmin, now) === 'pro' && !isPremiumOrHigher(activeProAdmin),
    'Admin with active Pro plan resolves to pro (not inflated to premium)'
  );

  // 3. Stale subscription_plan when tier === 'free' or expires_at === null NEVER grants free Pro/Lifetime
  const staleFreeWithPlan = {
    role: 'user',
    tier: 'free',
    subscription_plan: 'pro_1m',
    subscription_status: 'active',
    subscription_expires_at: null,
  };
  assert(
    resolveEffectiveTier(staleFreeWithPlan, now) === 'free' &&
      workerResolveEffectiveTier(staleFreeWithPlan, now) === 'free',
    'User with tier="free" and stale subscription_plan="pro_1m" + null expiry resolves to free'
  );

  // 4. Non-lifetime pro/premium WITHOUT subscription_expires_at MUST resolve to free
  const datelessPremium = {
    role: 'user',
    tier: 'premium',
    subscription_plan: 'premium_1m',
    subscription_status: 'active',
    subscription_expires_at: null,
  };
  assert(
    resolveEffectiveTier(datelessPremium, now) === 'free' &&
      !evaluateSubscriptionState(datelessPremium, now).isLifetime,
    'Timed Premium with missing subscription_expires_at cannot masquerade as Lifetime'
  );

  // 5. Explicit revoked/expired status overrides even future expires_at
  const revokedUser = {
    role: 'user',
    tier: 'premium',
    subscription_plan: 'premium_6m',
    subscription_status: 'expired',
    subscription_expires_at: future,
  };
  assert(
    resolveEffectiveTier(revokedUser, now) === 'free' &&
      workerResolveEffectiveTier(revokedUser, now) === 'free',
    'subscription_status="expired" strictly blocks access even if expires_at is future'
  );

  // 6. Past expires_at resolves to free and evaluateSubscriptionState flags isExpired=true
  const pastProUser = {
    role: 'user',
    tier: 'pro',
    subscription_plan: 'pro_1m',
    subscription_status: 'active',
    subscription_expires_at: past,
  };
  const pastEval = evaluateSubscriptionState(pastProUser, now);
  assert(
    pastEval.effectiveTier === 'free' && !pastEval.isActivePro && pastEval.isExpired,
    'Expired Pro account resolves to free with isExpired=true'
  );

  // 7. Valid Pro, Premium, and Lifetime behave cleanly
  const validPro = { role: 'user', tier: 'pro', subscription_plan: '6m', subscription_status: 'active', subscription_expires_at: future };
  const validPrem = { role: 'user', tier: 'premium', subscription_plan: 'premium_6m', subscription_status: 'active', subscription_expires_at: future };
  const validLifetime = { role: 'user', tier: 'lifetime', subscription_plan: 'pro_lifetime', subscription_status: 'active', subscription_expires_at: null };

  assert(
    resolveEffectiveTier(validPro, now) === 'pro' && workerIsProOrHigher(validPro, now) && !workerIsPremiumOrHigher(validPro, now),
    'Active Pro resolves to pro across client and Worker'
  );
  assert(
    resolveEffectiveTier(validPrem, now) === 'premium' && workerIsPremiumOrHigher(validPrem, now),
    'Active Premium resolves to premium across client and Worker'
  );
  assert(
    resolveEffectiveTier(validLifetime, now) === 'lifetime' && evaluateSubscriptionState(validLifetime, now).isLifetime,
    'Explicit lifetime resolves to lifetime even with null expires_at'
  );

  return { totalTests, passedTests };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('subscription-tiers.test.js')) {
  const res = await runSubscriptionTiersTests();
  if (res.passedTests !== res.totalTests) {
    process.exit(1);
  }
}
