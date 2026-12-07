// src/config/promoCampaign.js
// Canonical defaults, normalizers, localStorage task-progress helpers, and Supabase config loaders
// for the Mascot Social Promo Campaign & System Notice Toast.
import { supabase } from '../lib/supabaseClient.js';

export const PROMO_CAMPAIGN_SETTINGS_KEY = 'promo_campaign_config';
export const APP_NOTICE_SETTINGS_KEY = 'app_notice_config';

export const MASCOT_OPTIONS = [
  { id: 'mascot_waving.png', label: 'Bé Hổ Vẫy Tay' },
  { id: 'mascot_celebrating.png', label: 'Bé Hổ Ăn Mừng' },
  { id: 'mascot_cozy.png', label: 'Bé Hổ Ôm Tách Trà' },
];

export const PLATFORM_OPTIONS = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'link', label: 'Link / Khác' },
];

export const DEFAULT_PROMO_CAMPAIGN = Object.freeze({
  campaignId: 'social_launch_2026_12',
  enabled: true,
  tier: 'pro',
  months: 2,
  mascot: 'mascot_waving.png',
  badgeText: 'QUÀ TẶNG ĐẶC BIỆT',
  title: 'Tặng bạn Pro 2 tháng chỉ với 2 bước đơn giản đây',
  subtitle: 'Hoàn thành 2 nhiệm vụ bên dưới để mở khóa ngay gói Pro miễn phí cho tài khoản học của bạn nhé!',
  claimButtonText: 'Claim 2 tháng',
  skipButtonText: 'Để sau (thu gọn vào Hồ sơ)',
  tasks: [
    {
      id: 'follow_facebook',
      platform: 'facebook',
      label: 'Follow Page Facebook HiVocab',
      sublabel: 'Theo dõi fanpage chính thức để cập nhật mẹo học & ưu đãi',
      url: 'https://www.facebook.com/profile.php?id=61597463422564',
    },
    {
      id: 'follow_tiktok',
      platform: 'tiktok',
      label: 'Follow kênh TikTok @hivocabapp',
      sublabel: 'Xem video từ vựng & luyện nghe mỗi ngày cùng bé hổ',
      url: 'https://www.tiktok.com/@hivocabapp?is_from_webapp=1&sender_device=pc',
    },
  ],
});

export const DEFAULT_APP_NOTICE = Object.freeze({
  enabled: true,
  version: '2026-12-06-v1',
  tone: 'warning',
  badgeText: 'Thông báo hệ thống',
  title: 'App đang nâng cấp',
  message: 'Một số tính năng có thể gặp lỗi trong quá trình cập nhật. Mong các bạn thông cảm!',
  footerText: 'Đội ngũ đang tối ưu hệ thống',
});

export function inferPlatformFromUrl(url = '', fallback = 'link') {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'facebook';
  if (lower.includes('tiktok.com')) return 'tiktok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('instagram.com')) return 'instagram';
  return fallback || 'link';
}

export function sanitizeExternalUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

export function normalizePromoCampaign(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }
  const src = parsed && typeof parsed === 'object' ? parsed : {};
  const tier = src.tier === 'premium' ? 'premium' : 'pro';
  const rawMonths = Number(src.months);
  const months = Number.isFinite(rawMonths) ? Math.min(36, Math.max(1, Math.round(rawMonths))) : 2;
  const mascot = MASCOT_OPTIONS.some((m) => m.id === src.mascot)
    ? src.mascot
    : DEFAULT_PROMO_CAMPAIGN.mascot;

  const rawTasks = Array.isArray(src.tasks) ? src.tasks : DEFAULT_PROMO_CAMPAIGN.tasks;
  const tasks = rawTasks
    .filter((t) => t && typeof t === 'object' && String(t.label || '').trim() && String(t.url || '').trim())
    .slice(0, 10)
    .map((t, idx) => {
      const url = sanitizeExternalUrl(t.url);
      const platform = PLATFORM_OPTIONS.some((p) => p.id === t.platform)
        ? t.platform
        : inferPlatformFromUrl(url);
      return {
        id: String(t.id || `task_${idx + 1}`).trim().slice(0, 64),
        platform,
        label: String(t.label || '').trim().slice(0, 160),
        sublabel: String(t.sublabel || '').trim().slice(0, 200),
        url,
      };
    });

  const tierLabel = tier === 'premium' ? 'Premium' : 'Pro';
  return {
    campaignId: String(src.campaignId || DEFAULT_PROMO_CAMPAIGN.campaignId).trim().slice(0, 80) || DEFAULT_PROMO_CAMPAIGN.campaignId,
    enabled: src.enabled !== false,
    tier,
    months,
    mascot,
    badgeText: String(src.badgeText ?? DEFAULT_PROMO_CAMPAIGN.badgeText).trim().slice(0, 60) || DEFAULT_PROMO_CAMPAIGN.badgeText,
    title: String(src.title ?? `Tặng bạn ${tierLabel} ${months} tháng chỉ với ${Math.max(1, tasks.length)} bước đơn giản đây`).trim().slice(0, 200),
    subtitle: String(src.subtitle ?? DEFAULT_PROMO_CAMPAIGN.subtitle).trim().slice(0, 400),
    claimButtonText: String(src.claimButtonText ?? `Claim ${months} tháng`).trim().slice(0, 80) || `Claim ${months} tháng`,
    skipButtonText: String(src.skipButtonText ?? DEFAULT_PROMO_CAMPAIGN.skipButtonText).trim().slice(0, 80) || DEFAULT_PROMO_CAMPAIGN.skipButtonText,
    tasks,
  };
}

export function normalizeAppNotice(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }
  const src = parsed && typeof parsed === 'object' ? parsed : {};
  const tone = ['warning', 'promo', 'info'].includes(src.tone) ? src.tone : DEFAULT_APP_NOTICE.tone;
  return {
    enabled: src.enabled !== false,
    version: String(src.version || DEFAULT_APP_NOTICE.version).trim().slice(0, 64) || DEFAULT_APP_NOTICE.version,
    tone,
    badgeText: String(src.badgeText ?? DEFAULT_APP_NOTICE.badgeText).trim().slice(0, 60) || DEFAULT_APP_NOTICE.badgeText,
    title: String(src.title ?? DEFAULT_APP_NOTICE.title).trim().slice(0, 160) || DEFAULT_APP_NOTICE.title,
    message: String(src.message ?? DEFAULT_APP_NOTICE.message).trim().slice(0, 500) || DEFAULT_APP_NOTICE.message,
    footerText: String(src.footerText ?? DEFAULT_APP_NOTICE.footerText).trim().slice(0, 120) || DEFAULT_APP_NOTICE.footerText,
  };
}

function getStorageKey(prefix, userId, campaignId) {
  return `${prefix}:${userId || 'anon'}:${campaignId || 'default'}`;
}

export function getCompletedPromoTaskIds(userId, campaignId) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey('hivocab_promo_tasks', userId, campaignId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedPromoTaskIds(userId, campaignId, taskIds) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      getStorageKey('hivocab_promo_tasks', userId, campaignId),
      JSON.stringify([...new Set(taskIds)])
    );
  } catch {
    // ignore storage errors
  }
}

export function isPromoSkippedLocally(userId, campaignId) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return false;
  try {
    return localStorage.getItem(getStorageKey('hivocab_promo_skip', userId, campaignId)) === '1';
  } catch {
    return false;
  }
}

export function setPromoSkippedLocally(userId, campaignId, skipped = true) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return;
  try {
    const key = getStorageKey('hivocab_promo_skip', userId, campaignId);
    if (skipped) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function isPromoClaimedLocally(userId, campaignId) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return false;
  try {
    return localStorage.getItem(getStorageKey('hivocab_promo_claimed', userId, campaignId)) === '1';
  } catch {
    return false;
  }
}

export function setPromoClaimedLocally(userId, campaignId) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !userId) return;
  try {
    localStorage.setItem(getStorageKey('hivocab_promo_claimed', userId, campaignId), '1');
  } catch {
    // ignore
  }
}

export async function fetchPromoCampaignConfig() {
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', PROMO_CAMPAIGN_SETTINGS_KEY)
      .maybeSingle();
    if (!error && data?.value) {
      return normalizePromoCampaign(data.value);
    }
  } catch {
    // fallback cleanly
  }
  return normalizePromoCampaign(DEFAULT_PROMO_CAMPAIGN);
}

export async function fetchUserPromoStatus(userId) {
  const campaign = await fetchPromoCampaignConfig();
  if (!userId) {
    return { campaign, claimed: false, claimedRecord: null };
  }
  if (isPromoClaimedLocally(userId, campaign.campaignId)) {
    return { campaign, claimed: true, claimedRecord: null };
  }
  try {
    const { data, error } = await supabase
      .from('promo_claims')
      .select('id, campaign_id, claimed_at, new_expires_at')
      .eq('campaign_id', campaign.campaignId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data?.id) {
      setPromoClaimedLocally(userId, campaign.campaignId);
      return { campaign, claimed: true, claimedRecord: data };
    }
  } catch {
    // ignore network failure
  }
  return { campaign, claimed: false, claimedRecord: null };
}

export async function fetchAppNoticeConfig() {
  try {
    const { data, error } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', APP_NOTICE_SETTINGS_KEY)
      .maybeSingle();
    if (!error && data?.value) {
      return normalizeAppNotice(data.value);
    }
  } catch {
    // fallback cleanly
  }
  return normalizeAppNotice(DEFAULT_APP_NOTICE);
}
