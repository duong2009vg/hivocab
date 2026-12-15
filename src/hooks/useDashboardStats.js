// src/hooks/useDashboardStats.js
// Reactive hook to manage Dashboard stats, SRS memory distribution, Hero state, Flame calendar & IELTS goal
import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getDashboardStats as apiGetDashboardStats,
  getCachedDashboardStats,
  getNextReviewTime as apiGetNextReviewTime,
  invalidateDashboardStatsCache,
  getMonthlyStudySessions as apiGetMonthlyStudySessions,
  getIELTSGoal as apiGetIELTSGoal,
} from '../services/db.js';
import { useAuth } from '../providers/AuthProvider.jsx';

const DEFAULT_LEVELS = { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 };

function sumMemoryLevels(mem = DEFAULT_LEVELS) {
  return (
    (mem.lv0 || 0) +
    (mem.lv1 || 0) +
    (mem.lv2 || 0) +
    (mem.lv3 || 0) +
    (mem.lv4 || 0) +
    (mem.lv5 || 0)
  );
}

function readSyncCachedStats(userId) {
  const cached = getCachedDashboardStats(userId);
  if (!cached) return null;
  const mem = cached.memoryLevels || DEFAULT_LEVELS;
  const total = sumMemoryLevels(mem);
  const due = cached.wordsDueCount || 0;
  return {
    stats: {
      wordsDueCount: due,
      streak: cached.streak || 0,
      memoryLevels: mem,
      totalWordsLearned: total,
    },
    heroState: total === 0 ? 'empty' : due > 0 ? 'ready' : 'countdown',
    nextReviewTime: cached.nextReviewAt ? new Date(cached.nextReviewAt) : null,
  };
}

export function useDashboardStats() {
  const { user, loading: authLoading } = useAuth();
  const initialCached = readSyncCachedStats(user?.id);

  const [stats, setStats] = useState(
    () =>
      initialCached?.stats || {
        wordsDueCount: 0,
        streak: 0,
        memoryLevels: DEFAULT_LEVELS,
        totalWordsLearned: 0,
      }
  );

  const [heroState, setHeroState] = useState(() => initialCached?.heroState || 'ready'); // 'ready' | 'countdown' | 'empty'
  const [countdown, setCountdown] = useState({
    hours: '00',
    minutes: '00',
    seconds: '00',
    displayText: '',
    label: '',
  });
  const [nextReviewTime, setNextReviewTime] = useState(() => initialCached?.nextReviewTime || null);

  // Flame calendar state
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [calendarSessions, setCalendarSessions] = useState({});
  const [calendarHint, setCalendarHint] = useState('');

  // IELTS Goal state
  const [ieltsGoal, setIeltsGoal] = useState({
    isSet: false,
    overall: '7.0',
    listening: '7.0',
    reading: '7.0',
    writing: '6.5',
    speaking: '6.5',
    daysLeft: 0,
    examDateText: '',
    motto: 'Học tập kiên trì, tự tin chinh phục mục tiêu IELTS!',
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const authReady = Boolean(user?.id) || !authLoading;

  const countdownIntervalRef = useRef(null);
  const countdownRefreshTimeoutRef = useRef(null);
  const lastTriggeredTargetRef = useRef(0);
  const clockOffsetMsRef = useRef(0);
  const hintTimeoutRef = useRef(null);
  const fetchSeqRef = useRef(0);

  // Immediately hydrate cached stats as soon as user?.id resolves (prevents 0-word flash)
  useEffect(() => {
    if (!user?.id) return;
    const cached = readSyncCachedStats(user.id);
    if (cached) {
      setStats(cached.stats);
      setHeroState(cached.heroState);
      if (cached.nextReviewTime && !Number.isNaN(cached.nextReviewTime.getTime())) {
        setNextReviewTime(cached.nextReviewTime);
      }
    }
  }, [user?.id]);

  // 1. Fetch Main Stats
  const fetchStats = useCallback(async () => {
    if (!authReady) return;
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const rawStats = await apiGetDashboardStats();
      if (seq !== fetchSeqRef.current) return;
      if (rawStats) {
        if (rawStats.serverNow) {
          const serverMs = new Date(rawStats.serverNow).getTime();
          if (Number.isFinite(serverMs)) {
            clockOffsetMsRef.current = serverMs - Date.now();
          }
        }

        const mem = rawStats.memoryLevels || DEFAULT_LEVELS;
        const total = sumMemoryLevels(mem);
        const due = rawStats.wordsDueCount || 0;

        setStats({
          wordsDueCount: due,
          streak: rawStats.streak || 0,
          memoryLevels: mem,
          totalWordsLearned: total,
        });

        // Determine Hero State
        if (total === 0) {
          setHeroState('empty');
          setNextReviewTime(null);
        } else if (due > 0) {
          setHeroState('ready');
          setNextReviewTime(null);
        } else {
          setHeroState('countdown');
          let nextDate = null;
          if (rawStats.nextReviewAt !== undefined) {
            nextDate = rawStats.nextReviewAt ? new Date(rawStats.nextReviewAt) : null;
          } else {
            try {
              const nextT = await apiGetNextReviewTime();
              nextDate = nextT ? new Date(nextT) : null;
            } catch (_) {}
          }
          if (seq === fetchSeqRef.current) {
            setNextReviewTime(nextDate && !Number.isNaN(nextDate.getTime()) ? nextDate : null);
          }
        }
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      console.warn('[useDashboardStats] Failed to fetch stats:', err);
      setError(err.message || 'Không thể tải thống kê');
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [authReady]);

  // 2. Fetch Flame Calendar Sessions
  const fetchCalendarSessions = useCallback(async (date) => {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    try {
      const sessions = await apiGetMonthlyStudySessions(y, m);
      setCalendarSessions(sessions || {});
    } catch (err) {
      console.warn('[useDashboardStats] Calendar sessions error:', err);
    }
  }, []);

  // 3. Fetch IELTS Goal
  const fetchIeltsGoal = useCallback(async () => {
    try {
      const goal = await apiGetIELTSGoal();

      if (goal) {
        let days = 0;
        let dateFormatted = '';

        if (goal.examDate) {
          const examDateObj = new Date(goal.examDate);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          examDateObj.setHours(0, 0, 0, 0);

          const diffTime = examDateObj - today;
          days = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

          const [y, m, d] = goal.examDate.split('-');
          dateFormatted = d && m && y ? `${d}/${m}/${y}` : goal.examDate;
        }

        setIeltsGoal({
          isSet: true,
          overall: goal.overall || '7.0',
          listening: goal.listening || '7.0',
          reading: goal.reading || '7.0',
          writing: goal.writing || '6.5',
          speaking: goal.speaking || '6.5',
          examDate: goal.examDate || '',
          daysLeft: days,
          examDateText: dateFormatted,
          motto: goal.motto || '“Học tập kiên trì, tự tin chinh phục mục tiêu IELTS!”',
        });
      }
    } catch (err) {
      console.warn('[useDashboardStats] IELTS goal error:', err);
    }
  }, []);

  // Init & Re-fetch whenever Auth resolves user.id or user signs in/out
  useEffect(() => {
    if (!authReady) return;
    fetchStats();
    fetchCalendarSessions(calendarDate);
    fetchIeltsGoal();
  }, [authReady, user?.id, fetchStats, fetchCalendarSessions, fetchIeltsGoal, calendarDate]);

  // Automatic single retry if initial fetch failed on slow mobile network
  useEffect(() => {
    if (!error || !authReady) return undefined;
    const t = setTimeout(() => {
      fetchStats();
    }, 2500);
    return () => clearTimeout(t);
  }, [error, authReady, fetchStats]);

  // Keep dashboard streak and level distribution current after any learning mutation.
  useEffect(() => {
    const refreshStatsAfterMutation = () => fetchStats();
    const events = [
      'hivocab:word-added',
      'hivocab:words-bulk-added',
      'hivocab:word-reviewed',
      'hivocab:fsrs-retention-changed',
    ];
    events.forEach((eventName) => window.addEventListener(eventName, refreshStatsAfterMutation));
    return () => {
      events.forEach((eventName) => window.removeEventListener(eventName, refreshStatsAfterMutation));
    };
  }, [fetchStats]);

  // Countdown Timer Logic (synchronized with Postgres server clock; re-fetches real due count at 0)
  useEffect(() => {
    clearInterval(countdownIntervalRef.current);
    clearTimeout(countdownRefreshTimeoutRef.current);

    if (heroState !== 'countdown') {
      return undefined;
    }

    if (!nextReviewTime) {
      setCountdown({
        hours: '00',
        minutes: '00',
        seconds: '00',
        displayText: 'chưa có lịch mới',
        label: '',
      });
      return undefined;
    }

    const target = new Date(nextReviewTime);
    const targetMs = target.getTime();
    if (!Number.isFinite(targetMs)) return undefined;

    const updateTimer = () => {
      const nowServerMs = Date.now() + clockOffsetMsRef.current;
      const diff = targetMs - nowServerMs;

      if (diff <= 0) {
        clearInterval(countdownIntervalRef.current);
        setCountdown({
          hours: '00',
          minutes: '00',
          seconds: '00',
          displayText: 'đang cập nhật...',
          label: '',
        });
        if (lastTriggeredTargetRef.current !== targetMs) {
          lastTriggeredTargetRef.current = targetMs;
          countdownRefreshTimeoutRef.current = setTimeout(() => {
            invalidateDashboardStatsCache();
            fetchStats();
          }, 800);
        }
        return;
      }

      const totalSec = Math.ceil(diff / 1000);
      const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const s = String(totalSec % 60).padStart(2, '0');

      const displayText =
        totalSec >= 3600
          ? `${h}g ${m}p`
          : totalSec >= 60
            ? `${m}p ${s}s`
            : `${totalSec} giây`;

      setCountdown({
        hours: h,
        minutes: m,
        seconds: s,
        displayText,
        label: `Lần ôn tiếp theo lúc ${target.getHours()}:${String(target.getMinutes()).padStart(2, '0')}`,
      });
    };

    updateTimer();
    countdownIntervalRef.current = setInterval(updateTimer, 1000);
    return () => {
      clearInterval(countdownIntervalRef.current);
      clearTimeout(countdownRefreshTimeoutRef.current);
    };
  }, [heroState, nextReviewTime, fetchStats]);

  // Calendar Navigation
  const prevMonth = useCallback(() => {
    setCalendarDate((prev) => {
      const next = new Date(prev);
      next.setMonth(next.getMonth() - 1);
      return next;
    });
  }, []);

  const nextMonth = useCallback(() => {
    setCalendarDate((prev) => {
      const next = new Date(prev);
      next.setMonth(next.getMonth() + 1);
      return next;
    });
  }, []);

  const showDayDetail = useCallback((dateStrOrDay, count) => {
    let dateStr = dateStrOrDay;
    let cnt = count;
    if (typeof dateStrOrDay === 'object' && dateStrOrDay !== null) {
      dateStr = dateStrOrDay.dateStr || dateStrOrDay.date;
      cnt = dateStrOrDay.count;
    }
    if (!dateStr) return;
    const [y, m, d] = dateStr.split('-');
    const formatted = `${d}/${m}/${y}`;
    const msg =
      (cnt || 0) > 0
        ? `🔥 Ngày ${formatted}: Bạn đã ôn luyện chăm chỉ và hoàn thành ${cnt} từ vựng!`
        : `⚪ Ngày ${formatted}: Chưa có phiên học nào trong ngày này.`;

    setCalendarHint(msg);
    clearTimeout(hintTimeoutRef.current);
    hintTimeoutRef.current = setTimeout(() => {
      setCalendarHint('');
    }, 4000);
  }, []);

  // Compute Calendar Grid Days
  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth() + 1;
  const firstDayOfMonth = new Date(calYear, calMonth - 1, 1);
  const lastDateOfMonth = new Date(calYear, calMonth, 0).getDate();

  let startDayIndex = firstDayOfMonth.getDay() - 1;
  if (startDayIndex === -1) startDayIndex = 6;

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === calYear && today.getMonth() + 1 === calMonth;
  const todayDate = today.getDate();

  let activeDaysCount = 0;
  let totalWordsThisMonth = 0;

  const daysList = [];
  for (let day = 1; day <= lastDateOfMonth; day++) {
    const dateStr = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const count = Number(calendarSessions[dateStr] || 0);
    if (count > 0) {
      activeDaysCount++;
      totalWordsThisMonth += count;
    }
    daysList.push({
      day,
      date: dateStr,
      dateStr,
      count,
      isToday: isCurrentMonth && day === todayDate,
    });
  }

  // Compute weeks array for 7-column calendar
  const weeks = [];
  let currentWeek = [];
  for (let i = 0; i < startDayIndex; i++) {
    currentWeek.push({ day: null, date: null, dateStr: null, count: 0, isToday: false });
  }
  for (const dayItem of daysList) {
    currentWeek.push(dayItem);
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }
  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push({ day: null, date: null, dateStr: null, count: 0, isToday: false });
    }
    weeks.push(currentWeek);
  }

  return {
    stats,
    loading: loading || !authReady,
    error,
    heroState,
    countdown,
    calendar: {
      year: calYear,
      month: calMonth,
      monthYear: `Tháng ${calMonth}, ${calYear}`,
      startDayIndex,
      days: daysList,
      weeks,
      activeDaysCount,
      totalWordsThisMonth,
      totalWordsLearned: totalWordsThisMonth,
      hint: calendarHint,
    },
    ieltsGoal,
    prevMonth,
    nextMonth,
    showDayDetail,
    refresh: () => {
      fetchStats();
      fetchCalendarSessions(calendarDate);
      fetchIeltsGoal();
    },
  };
}

export default useDashboardStats;
