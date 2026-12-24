// src/providers/AuthProvider.jsx
// Centralized Authentication Provider for HiVocab React
// Synchronizes Auth state, Profile, PRO Subscription & Admin Role
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { registerReportContext } from '../utils/browserLogger.js';

function clearDbCachesLazy({ topics = false, pro = false } = {}) {
  return import('../services/db.js')
    .then((mod) => {
      if (pro) mod.clearProCache?.();
      if (topics) mod.clearTopicCache?.();
    })
    .catch(() => {});
}
import {
  resolveEffectiveTier,
  isProOrHigher,
  isPremiumOrHigher,
  getPlanLimits,
} from '../config/plans.js';

export function checkIsPro(profile) {
  return isProOrHigher(profile);
}

export function checkIsPremium(profile) {
  return isPremiumOrHigher(profile);
}

const AuthContext = createContext({
  user: null,
  session: null,
  profile: null,
  tier: 'free',
  isPro: false,
  isPaidPro: false,
  isPremium: false,
  planLimits: getPlanLimits('free'),
  canPrewarmStudioAi: false,
  globalGatingMode: 'pro',
  isGlobalFree: false,
  isAdmin: false,
  loading: true,
  error: null,
  refreshProfile: async () => {},
  signInWithEmail: async () => {},
  signUpWithEmail: async () => {},
  signInWithGoogle: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchProfile = useCallback(async (userId) => {
    void clearDbCachesLazy({ pro: true });
    if (!userId) {
      setProfile(null);
      return null;
    }
    try {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, tier, subscription_plan, subscription_status, subscription_started_at, subscription_expires_at, fsrs_desired_retention, total_xp, rank_tier, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (err) {
        console.warn('[AuthProvider] fetchProfile error:', err.message);
        return null;
      }
      setProfile(data);
      if (data?.fsrs_desired_retention !== null && data?.fsrs_desired_retention !== undefined) {
        const syncedRetention = Number(data.fsrs_desired_retention);
        if (Number.isFinite(syncedRetention) && syncedRetention >= 0.7 && syncedRetention <= 0.97) {
          try {
            const prev = typeof localStorage !== 'undefined' ? localStorage.getItem('hi_fsrs_desired_retention') : null;
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem('hi_fsrs_desired_retention', String(syncedRetention));
            }
            if (typeof window !== 'undefined' && prev !== String(syncedRetention)) {
              window.dispatchEvent(
                new CustomEvent('hivocab:fsrs-retention-changed', {
                  detail: { desiredRetention: syncedRetention, fromProfileSync: true },
                })
              );
            }
          } catch (_) {}
        }
      }
      return data;
    } catch (e) {
      console.warn('[AuthProvider] fetchProfile exception:', e);
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      return fetchProfile(user.id);
    }
    return null;
  }, [user?.id, fetchProfile]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleXpAwarded = (e) => {
      const detail = e?.detail;
      if (!detail || detail.guest) return;
      if (Number.isFinite(Number(detail.totalXp))) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                total_xp: Number(detail.totalXp),
                rank_tier: detail.rankTier || prev.rank_tier,
              }
            : prev
        );
      }
    };
    window.addEventListener('hivocab:xp-awarded', handleXpAwarded);
    return () => window.removeEventListener('hivocab:xp-awarded', handleXpAwarded);
  }, []);

  useEffect(() => {
    // 1. Get current session immediately from localStorage (synchronous in practice)
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s ?? null);
      const u = s?.user ?? null;
      setUser(u);

      if (u) {
        fetchProfile(u.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }

      // Sync to DOM & legacy scripts
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('user-logged-in', !!u);
      }
      if (typeof window !== 'undefined') window._currentUser = u;
    });

    // 2. Subscribe to future auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      const newUser = newSession?.user ?? null;
      setSession(newSession ?? null);
      setUser(newUser);

      if (newUser) {
        fetchProfile(newUser.id).finally(() => setLoading(false));
      } else {
        setProfile(null);
        setLoading(false);
      }

      // Sync to DOM & legacy scripts
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('user-logged-in', !!newUser);
      }
      if (typeof window !== 'undefined') {
        window._currentUser = newUser;
      }

      if (event === 'PASSWORD_RECOVERY') {
        window._isPasswordRecoveryMode = true;
        if (typeof window.openResetPasswordModal === 'function') {
          window.openResetPasswordModal();
        }
      }

      if (event === 'SIGNED_IN' && newUser) {
        if (typeof window !== 'undefined' && typeof window.navigateTo === 'function') {
          const hash = (window.location.hash || '').replace(/^#/, '');
          const path = (window.location.pathname || '').replace(/^\/+/, '');
          if (!hash || hash === 'landing' || hash === 'login' || path === 'login' || path === '') {
            window.navigateTo('dashboard');
          }
        }
      }

    });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signInWithEmail = useCallback(async (email, password, captchaToken) => {
    setError(null);
    const authParams = { email, password };
    if (captchaToken) {
      authParams.options = { captchaToken };
    }
    const { data, error: e } = await supabase.auth.signInWithPassword(authParams);
    if (e) throw e;
    if (data?.user) {
      setUser(data.user);
      setSession(data.session);
      await fetchProfile(data.user.id);
    }
    return data;
  }, [fetchProfile]);

  const signUpWithEmail = useCallback(async (email, password, captchaToken, meta = {}) => {
    setError(null);
    const signUpOptions = { 
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      data: meta || {}
    };
    if (captchaToken) {
      signUpOptions.captchaToken = captchaToken;
    }
    const { data, error: e } = await supabase.auth.signUp({ email, password, options: signUpOptions });
    if (e) throw e;
    return data;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    return supabase.auth.signInWithOAuth({ provider: 'google' });
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('hivocab_guest_entered');
      }
      // Clear the current user's scoped cache while the auth UID is still available.
      await clearDbCachesLazy({ topics: true, pro: true });
      await supabase.auth.signOut();
    } finally {
      void clearDbCachesLazy({ topics: true, pro: true });
      setUser(null);
      setSession(null);
      setProfile(null);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('user-logged-in');
      }
      if (typeof window !== 'undefined') {
        window._currentUser = null;
        if (typeof window.navigateTo === 'function') {
          window.navigateTo('landing');
        }
      }
    }
  }, []);

  // Global Content Gating Mode ('pro' | 'free') quản lý tập trung từ Supabase system_settings
  const [globalGatingMode, setGlobalGatingMode] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = sessionStorage.getItem('hivocab_gating_mode');
        if (cached === 'free' || cached === 'pro') return cached;
      }
    } catch (_) {}
    return 'pro';
  });

  useEffect(() => {
    let cancelled = false;

    let lastLoadedAt = 0;
    const GATING_REFRESH_MS = 5 * 60 * 1000;

    async function loadSystemGating(force = false) {
      const now = Date.now();
      if (!force && now - lastLoadedAt < GATING_REFRESH_MS) return;
      lastLoadedAt = now;
      try {
        const { getSystemSettingValue } = await import('../services/systemSettingsService.js');
        const val = await getSystemSettingValue('content_gating_mode', { force });
        if (val && !cancelled) {
          const mode = val === 'free' ? 'free' : 'pro';
          setGlobalGatingMode(mode);
          try {
            sessionStorage.setItem('hivocab_gating_mode', mode);
          } catch (_) {}
        }
      } catch (err) {
        console.warn('Load system_settings error:', err);
      }
    }

    loadSystemGating(true);

    // Làm mới khi người dùng quay lại tab (tối đa 5 phút/lần) thay vì mở kênh WebSocket Realtime cố định trên mọi tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadSystemGating(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const isGlobalFree = globalGatingMode === 'free';
  const tier = resolveEffectiveTier(profile);
  const isPaidPro = checkIsPro(profile);
  const isPremium = checkIsPremium(profile);
  const isPro = isGlobalFree || isPaidPro;
  const isAdmin = Boolean(profile?.role === 'admin');
  const planLimits = getPlanLimits(tier);
  const canPrewarmStudioAi = Boolean(planLimits.prewarmStudioAi);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window._userTier = tier;
      window._isUserPro = isPro;
      window._isUserPremium = isPremium;
      window._hivocabGlobalFree = isGlobalFree;
      window._systemGatingMode = globalGatingMode;
    }
  }, [tier, isPro, isPremium, isGlobalFree, globalGatingMode]);

  useEffect(() => {
    return registerReportContext('auth', () => ({
      loggedIn: Boolean(user?.id),
      tier: tier || 'free',
      isPro: Boolean(isPro),
      isPremium: Boolean(isPremium),
      gatingMode: globalGatingMode || null,
    }));
  }, [user?.id, tier, isPro, isPremium, globalGatingMode]);

  const value = {
    user,
    session,
    profile,
    tier,
    isPro,
    isPaidPro,
    isPremium,
    planLimits,
    canPrewarmStudioAi,
    globalGatingMode,
    isGlobalFree,
    isAdmin,
    loading,
    error,
    refreshProfile,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthProvider;
