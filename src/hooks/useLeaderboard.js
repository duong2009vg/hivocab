// src/hooks/useLeaderboard.js
// Reactive hook powering the Dashboard EXP Leaderboard Card (Weekly / Monthly / All-Time)

import { useState, useEffect, useCallback } from 'react';
import { getExpLeaderboard, invalidateLeaderboardCache } from '../services/xpService.js';

export function useLeaderboard(initialPeriod = 'weekly', limit = 20) {
  const [period, setPeriod] = useState(initialPeriod);
  const [data, setData] = useState({
    period: initialPeriod,
    totalParticipants: 0,
    periodResetAt: null,
    entries: [],
    myRank: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLeaderboard = useCallback(
    async (targetPeriod = period, { force = false } = {}) => {
      setLoading(true);
      setError('');
      try {
        const res = await getExpLeaderboard(targetPeriod, limit, { force });
        setData(res);
      } catch (err) {
        console.warn('[useLeaderboard] fetch error:', err);
        setError(err?.message || 'Không thể tải bảng xếp hạng.');
      } finally {
        setLoading(false);
      }
    },
    [period, limit]
  );

  useEffect(() => {
    fetchLeaderboard(period);
  }, [period, fetchLeaderboard]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleRefresh = () => {
      invalidateLeaderboardCache();
      fetchLeaderboard(period, { force: true });
    };
    window.addEventListener('hivocab:xp-awarded', handleRefresh);
    window.addEventListener('hivocab:study-session-completed', handleRefresh);
    return () => {
      window.removeEventListener('hivocab:xp-awarded', handleRefresh);
      window.removeEventListener('hivocab:study-session-completed', handleRefresh);
    };
  }, [period, fetchLeaderboard]);

  return {
    period,
    setPeriod,
    entries: data.entries,
    myRank: data.myRank,
    totalParticipants: data.totalParticipants,
    periodResetAt: data.periodResetAt,
    loading,
    error,
    refresh: () => fetchLeaderboard(period, { force: true }),
  };
}

export default useLeaderboard;
