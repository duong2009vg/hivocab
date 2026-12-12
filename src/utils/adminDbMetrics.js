// src/utils/adminDbMetrics.js
// Shared formatters, quota constants, and local plan preference for Admin Supabase DB monitoring.

export const DB_PLAN_STORAGE_KEY = 'hivocab_admin_supabase_plan';

export const SUPABASE_PLAN_QUOTAS = {
  free: {
    id: 'free',
    label: 'Gói Free',
    dbLimitBytes: 500 * 1024 * 1024, // 500 MB
    dbLimitLabel: '500 MB',
    storageLimitBytes: 1 * 1024 * 1024 * 1024, // 1 GB
    storageLimitLabel: '1 GB',
  },
  pro: {
    id: 'pro',
    label: 'Gói Pro',
    dbLimitBytes: 8 * 1024 * 1024 * 1024, // 8 GB
    dbLimitLabel: '8 GB',
    storageLimitBytes: 100 * 1024 * 1024 * 1024, // 100 GB
    storageLimitLabel: '100 GB',
  },
};

export function loadSavedDbPlan() {
  if (typeof window === 'undefined') return 'free';
  try {
    const val = window.localStorage.getItem(DB_PLAN_STORAGE_KEY);
    return val === 'pro' ? 'pro' : 'free';
  } catch {
    return 'free';
  }
}

export function saveDbPlan(planId) {
  const safe = planId === 'pro' ? 'pro' : 'free';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DB_PLAN_STORAGE_KEY, safe);
    } catch {
      // ignore storage quota errors
    }
  }
  return safe;
}

export function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = num;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const digits = value >= 100 || unitIdx === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[unitIdx]}`;
}

export function formatCompactNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (Math.abs(num) >= 10_000) return `${(num / 1_000).toFixed(1)}K`;
  return Math.round(num).toLocaleString('vi-VN');
}

export function formatRelativeTimeVi(isoString) {
  if (!isoString) return 'Chưa có';
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Chưa có';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}

export function getQuotaStatus(pct) {
  const safe = Number.isFinite(pct) ? pct : 0;
  if (safe >= 85) {
    return {
      level: 'critical',
      label: 'Sắp đầy',
      barClass: 'bg-[#DE5D53]',
      badgeClass: 'bg-[#FDECE8] text-[#A8321F] border-[#DE5D53]',
      dotClass: 'bg-[#DE5D53]',
    };
  }
  if (safe >= 65) {
    return {
      level: 'warning',
      label: 'Cần theo dõi',
      barClass: 'bg-[#D9822B]',
      badgeClass: 'bg-[#FFF5DC] text-[#8A4F0B] border-[#D9822B]',
      dotClass: 'bg-[#D9822B]',
    };
  }
  return {
    level: 'healthy',
    label: 'Ổn định',
    barClass: 'bg-[#557A46]',
    badgeClass: 'bg-[#EAF3E7] text-[#355A3B] border-[#8FB383]',
    dotClass: 'bg-[#557A46]',
  };
}
