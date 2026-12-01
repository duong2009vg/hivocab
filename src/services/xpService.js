// src/services/xpService.js
// Client interface to Supabase server-authoritative EXP & Leaderboard RPCs.

import { supabase } from '../lib/supabaseClient.js';
import { getCurrentUser } from './db.js';
import {
  XP_SOURCES,
  XP_SOURCE_LABELS,
  getRankTierById,
  getRankTierInfo,
} from '../utils/xpConfig.js';

const VALID_SOURCE_SET = new Set(Object.values(XP_SOURCES));
const LEADERBOARD_CACHE = new Map();
const LEADERBOARD_TTL_MS = 30000;
const IPA_COOLDOWN_MS = 30000;
let lastIpaAwardAt = 0;

export function invalidateLeaderboardCache() {
  LEADERBOARD_CACHE.clear();
}

function readGuestXp() {
  if (typeof localStorage === 'undefined') return 0;
  try {
    return Math.max(0, Number(localStorage.getItem('hi_guest_total_xp')) || 0);
  } catch {
    return 0;
  }
}

function writeGuestXp(totalXp) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem('hi_guest_total_xp', String(Math.max(0, Math.floor(totalXp))));
  } catch {
    /* ignore storage errors */
  }
}

/**
 * Award EXP for a non-game learning activity via Supabase `award_xp` RPC.
 * Silently no-ops for invalid sources, zero amounts, or duplicate refs.
 */
export async function awardActivityXp({
  source,
  amount,
  sourceRef = null,
  meta = {},
  silentToast = false,
} = {}) {
  const safeSource = String(source || '').trim().toLowerCase();
  const safeAmount = Math.floor(Number(amount) || 0);

  if (!VALID_SOURCE_SET.has(safeSource) || safeAmount <= 0) {
    return { awarded: 0, skipped: true };
  }

  if (safeSource === XP_SOURCES.STUDIO_IPA) {
    const now = Date.now();
    if (now - lastIpaAwardAt < IPA_COOLDOWN_MS) {
      return { awarded: 0, throttled: true };
    }
    lastIpaAwardAt = now;
  }

  const user = await getCurrentUser();
  const label = XP_SOURCE_LABELS[safeSource] || 'Học tập';

  // Guest fallback: track locally without erroring
  if (!user) {
    const prevXp = readGuestXp();
    const prevTier = getRankTierInfo(prevXp).current.id;
    const nextXp = prevXp + safeAmount;
    const nextTier = getRankTierInfo(nextXp).current.id;
    writeGuestXp(nextXp);

    const guestResult = {
      awarded: safeAmount,
      totalXp: nextXp,
      weeklyXp: nextXp,
      rankTier: nextTier,
      previousTier: prevTier,
      leveledUp: nextTier !== prevTier,
      guest: true,
      source: safeSource,
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hivocab:xp-awarded', { detail: guestResult }));
      if (!silentToast && typeof window.showHiToast === 'function') {
        window.showHiToast(`+${safeAmount} EXP · ${label}`, 'success');
      }
    }
    return guestResult;
  }

  try {
    const { data, error } = await supabase.rpc('award_xp', {
      p_source: safeSource,
      p_amount: safeAmount,
      p_source_ref: sourceRef ? String(sourceRef) : null,
      p_meta: meta && typeof meta === 'object' ? meta : {},
    });

    if (error) {
      console.warn('[xpService.awardActivityXp] RPC error:', error.message || error);
      return { awarded: 0, error: error.message || 'award_xp_failed' };
    }

    const awarded = Number(data?.awarded) || 0;
    const result = {
      awarded,
      totalXp: Number(data?.totalXp) || 0,
      weeklyXp: Number(data?.weeklyXp) || 0,
      rankTier: data?.rankTier || 'seedling',
      previousTier: data?.previousTier || data?.rankTier || 'seedling',
      leveledUp: Boolean(data?.leveledUp),
      dailyRemaining: Number(data?.dailyRemaining ?? 0),
      dailyCapped: Boolean(data?.dailyCapped),
      duplicate: Boolean(data?.duplicate),
      source: safeSource,
      guest: false,
    };

    if (awarded > 0) {
      invalidateLeaderboardCache();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:xp-awarded', { detail: result }));
        if (!silentToast && typeof window.showHiToast === 'function') {
          if (result.leveledUp) {
            const tierObj = getRankTierById(result.rankTier);
            window.showHiToast(
              `🎉 +${awarded} EXP! Chúc mừng thăng hạng ${tierObj.emoji} ${tierObj.name}!`,
              'success'
            );
          } else {
            window.showHiToast(`+${awarded} EXP · ${label}`, 'success');
          }
        }
      }
    }

    return result;
  } catch (err) {
    console.warn('[xpService.awardActivityXp] exception:', err);
    return { awarded: 0, error: err?.message || 'award_xp_exception' };
  }
}

/**
 * Fetch Dashboard Leaderboard entries + current user's rank position.
 */
export async function getExpLeaderboard(period = 'weekly', limit = 20, { force = false } = {}) {
  const safePeriod =
    period === 'monthly' || period === 'all_time' ? period : 'weekly';
  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 20)));
  const cacheKey = `${safePeriod}:${safeLimit}`;

  if (!force && LEADERBOARD_CACHE.has(cacheKey)) {
    const cached = LEADERBOARD_CACHE.get(cacheKey);
    if (Date.now() - cached.at < LEADERBOARD_TTL_MS) {
      return cached.data;
    }
  }

  const { data, error } = await supabase.rpc('get_exp_leaderboard', {
    p_period: safePeriod,
    p_limit: safeLimit,
  });

  if (error) {
    throw new Error(error.message || 'Không thể tải bảng xếp hạng lúc này.');
  }

  const normalized = {
    period: data?.period || safePeriod,
    totalParticipants: Number(data?.totalParticipants) || 0,
    periodResetAt: data?.periodResetAt || null,
    entries: Array.isArray(data?.entries) ? data.entries : [],
    myRank: data?.myRank || null,
  };

  LEADERBOARD_CACHE.set(cacheKey, { data: normalized, at: Date.now() });
  return normalized;
}

export default {
  awardActivityXp,
  getExpLeaderboard,
  invalidateLeaderboardCache,
};
