// src/components/common/UpgradeNoticeToast.jsx
// Colored Cozy Crayon floating toast driven by Admin app_notice_config (system_settings) with safe fallback.
import React, { useState, useEffect, useCallback } from 'react';
import { Wrench, Sparkles, Megaphone, X, Check } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';
import { DEFAULT_APP_NOTICE, fetchAppNoticeConfig } from '../../config/promoCampaign.js';

export const UPGRADE_NOTICE_STORAGE_KEY = 'hivocab_upgrade_notice_seen_version';
export const UPGRADE_NOTICE_VERSION = DEFAULT_APP_NOTICE.version;

const EXCLUDED_ROUTES = new Set([
  'landing',
  'features',
  'reviews',
  'faq',
  'support',
  'login',
  'admin',
  'learning',
  'arena',
]);

function hasSeenUpgradeNotice(version) {
  if (typeof window === 'undefined') return true;
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(UPGRADE_NOTICE_STORAGE_KEY) === version;
  } catch {
    return false;
  }
}

function markUpgradeNoticeSeen(version) {
  if (typeof window === 'undefined') return;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(UPGRADE_NOTICE_STORAGE_KEY, version);
  } catch {
    // Ignore storage quota / private-mode failures
  }
}

export function UpgradeNoticeToast() {
  const { loading } = useAuth();
  const { currentRoute } = useRoute();
  const [notice, setNotice] = useState(null);
  const [visible, setVisible] = useState(false);

  const loadNotice = useCallback(async () => {
    const cfg = await fetchAppNoticeConfig();
    setNotice(cfg);
    if (!cfg.enabled || EXCLUDED_ROUTES.has(currentRoute) || hasSeenUpgradeNotice(cfg.version)) {
      setVisible(false);
    } else {
      setVisible(true);
    }
  }, [currentRoute]);

  useEffect(() => {
    if (loading) return;
    if (EXCLUDED_ROUTES.has(currentRoute)) {
      setVisible(false);
      return;
    }
    loadNotice();
  }, [loading, currentRoute, loadNotice]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onNoticeChanged = () => loadNotice();
    window.addEventListener('hivocab:app-notice-changed', onNoticeChanged);
    return () => window.removeEventListener('hivocab:app-notice-changed', onNoticeChanged);
  }, [loadNotice]);

  if (!visible || !notice?.enabled) return null;

  const handleDismiss = () => {
    markUpgradeNoticeSeen(notice.version);
    setVisible(false);
  };

  const toneTheme =
    notice.tone === 'promo'
      ? { cardBg: 'bg-[#FDEEE9]', badgeBg: 'bg-[#DE5D53] text-white', Icon: Sparkles, iconColor: 'text-[#DE5D53]', iconBox: 'bg-[#FFF3D6]' }
      : notice.tone === 'info'
        ? { cardBg: 'bg-[#EAF5E4]', badgeBg: 'bg-[#557A46] text-white', Icon: Megaphone, iconColor: 'text-[#557A46]', iconBox: 'bg-[#FFFDF9]' }
        : { cardBg: 'bg-[#FFF3D6]', badgeBg: 'bg-[#F5B745] text-[#3D352E]', Icon: Wrench, iconColor: 'text-[#DE5D53]', iconBox: 'bg-[#FDEEE9]' };

  const ToneIcon = toneTheme.Icon;

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Thông báo hệ thống"
      className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-5 sm:w-[400px] lg:bottom-6 lg:right-6 z-[9990] font-['Quicksand',sans-serif] text-[#3D352E] transition-all duration-200 ease-out"
    >
      <div className={`relative overflow-hidden rounded-3xl border-2 border-[#3D352E] ${toneTheme.cardBg} shadow-[0_5px_0px_#3D352E] p-4 sm:p-5`}>
        {/* Top colorful crayon ribbon */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className={`inline-flex items-center gap-1.5 rounded-full ${toneTheme.badgeBg} border-2 border-[#3D352E] px-2.5 py-0.5 shadow-[0_2px_0px_#3D352E]`}>
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-wider">
              {notice.badgeText}
            </span>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng thông báo"
            className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center text-[#3D352E] transition-transform active:translate-y-0.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main message card */}
        <div className="flex items-start gap-3 bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl p-3">
          <div className={`w-10 h-10 rounded-2xl ${toneTheme.iconBox} border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0 mt-0.5`}>
            <ToneIcon className={`w-5 h-5 ${toneTheme.iconColor}`} />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-sm sm:text-[15px] font-black text-[#3D352E] leading-snug">
              {notice.title}
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-[#6E6259] leading-relaxed">
              {notice.message}
            </p>
          </div>
        </div>

        {/* Footer action */}
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#4D6B53]">
            <span className="w-2 h-2 rounded-full bg-[#557A46] animate-pulse shrink-0" />
            {notice.footerText}
          </span>

          <CrayonButton
            variant="secondary"
            size="sm"
            onClick={handleDismiss}
            className="px-4 shrink-0"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Đã hiểu</span>
          </CrayonButton>
        </div>
      </div>
    </aside>
  );
}

export default UpgradeNoticeToast;
