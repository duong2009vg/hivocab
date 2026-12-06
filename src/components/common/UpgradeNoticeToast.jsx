// src/components/common/UpgradeNoticeToast.jsx
// Colored Cozy Crayon floating toast shown once per user on first entry into the app.
import React, { useState, useEffect } from 'react';
import { Wrench, Sparkles, X, Check } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';

export const UPGRADE_NOTICE_STORAGE_KEY = 'hivocab_upgrade_notice_seen_version';
export const UPGRADE_NOTICE_VERSION = '2026-12-06-v1';

const EXCLUDED_ROUTES = new Set([
  'landing',
  'features',
  'reviews',
  'faq',
  'support',
  'login',
  'admin',
]);

function hasSeenUpgradeNotice() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(UPGRADE_NOTICE_STORAGE_KEY) === UPGRADE_NOTICE_VERSION;
  } catch {
    return false;
  }
}

function markUpgradeNoticeSeen() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(UPGRADE_NOTICE_STORAGE_KEY, UPGRADE_NOTICE_VERSION);
  } catch {
    // Ignore storage quota / private-mode failures
  }
}

export function UpgradeNoticeToast() {
  const { loading } = useAuth();
  const { currentRoute } = useRoute();
  const [visible, setVisible] = useState(false);
  const [dismissedInSession, setDismissedInSession] = useState(false);

  useEffect(() => {
    if (loading || dismissedInSession) return;
    if (EXCLUDED_ROUTES.has(currentRoute)) {
      setVisible(false);
      return;
    }
    if (!hasSeenUpgradeNotice()) {
      setVisible(true);
    }
  }, [loading, currentRoute, dismissedInSession]);

  if (!visible) return null;

  const handleDismiss = () => {
    markUpgradeNoticeSeen();
    setDismissedInSession(true);
    setVisible(false);
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Thông báo nâng cấp hệ thống"
      className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-5 sm:w-[400px] lg:bottom-6 lg:right-6 z-[9990] font-['Quicksand',sans-serif] text-[#3D352E] transition-all duration-200 ease-out"
    >
      <div className="relative overflow-hidden rounded-3xl border-2 border-[#3D352E] bg-[#FFF3D6] shadow-[0_5px_0px_#3D352E] p-4 sm:p-5">
        {/* Top colorful crayon ribbon */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B745] border-2 border-[#3D352E] px-2.5 py-0.5 shadow-[0_2px_0px_#3D352E]">
            <Sparkles className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-wider text-[#3D352E]">
              Thông báo hệ thống
            </span>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Đóng thông báo nâng cấp"
            className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center text-[#3D352E] transition-transform active:translate-y-0.5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main message card */}
        <div className="flex items-start gap-3 bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl p-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FDEEE9] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0 mt-0.5">
            <Wrench className="w-5 h-5 text-[#DE5D53]" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-sm sm:text-[15px] font-black text-[#3D352E] leading-snug">
              App đang nâng cấp
            </h3>
            <p className="text-xs sm:text-[13px] font-bold text-[#6E6259] leading-relaxed">
              Một số tính năng có thể gặp lỗi trong quá trình cập nhật. Mong các bạn thông cảm!
            </p>
          </div>
        </div>

        {/* Footer action */}
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#4D6B53]">
            <span className="w-2 h-2 rounded-full bg-[#557A46] animate-pulse shrink-0" />
            Đội ngũ đang tối ưu hệ thống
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
