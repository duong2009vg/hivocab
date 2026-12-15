// src/components/common/CrayonProfileProCard.jsx
// Minimalist HiVocab Pro / Premium Membership Card (Synced 1:1 on Mobile & PC)
// Shows only: Tier Logo (Pro/Premium) · Plan Name · Expiration Date (+ compact renew trigger)
import React from 'react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { getPlanDisplayName } from '../../config/plans.js';
import { Crown, GraduationCap, ArrowRight } from 'lucide-react';
import { CrayonButton } from '../ui/crayon/index.jsx';

function formatVietnameseDate(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '—';
  return dateObj.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function CrayonProfileProCard({ className = '' }) {
  const { profile, tier, isPaidPro: isPro, isPremium, refreshProfile } = useAuth();
  const { openModal } = useModal();

  const handleOpenPricing = (planId = 'pro_6m', defaultTier = undefined) => {
    openModal('pricingModal', {
      ...(planId ? { defaultPlanId: planId } : {}),
      ...(defaultTier ? { defaultTier } : {}),
      onSuccess: async () => {
        if (typeof refreshProfile === 'function') {
          await refreshProfile();
        }
      },
    });
  };

  const planId = String(profile?.subscription_plan || '').toLowerCase();
  const isLifetime = tier === 'lifetime';
  const expiresAt = profile?.subscription_expires_at ? new Date(profile.subscription_expires_at) : null;

  let daysRemaining = 0;
  if (expiresAt) {
    const diffMs = expiresAt.getTime() - Date.now();
    daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  // 1. LIFETIME MEMBER (Minimalist: Logo + Plan Name + Vĩnh viễn)
  if (isPro && isLifetime) {
    return (
      <section
        className={`bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] rounded-2xl sm:rounded-3xl px-4 py-3.5 sm:px-5 sm:py-4 select-none ${className}`}
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#F3E8FF] border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5 text-[#6B21A8]" strokeWidth={2.3} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-heading font-bold text-[15px] sm:text-[16px] text-[#382E2B] leading-snug truncate">
                HiVocab {isPremium ? 'PREMIUM' : 'PRO'} Trọn Đời
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6B21A8] text-[10.5px] font-extrabold uppercase tracking-wide shrink-0">
                {isPremium ? 'PREMIUM' : 'PRO'}
              </span>
            </div>
            <p className="text-[12.5px] font-semibold text-[#6E6259] mt-0.5">
              Hết hạn: <span className="text-[#4D6B53] font-bold">Vĩnh viễn</span>
            </p>
          </div>
        </div>
      </section>
    );
  }

  // 2. TIMED PRO / PREMIUM MEMBER (Minimalist: Logo + Plan Name + Expiration Date)
  if (isPro && expiresAt) {
    const isUrgent = daysRemaining <= 15;
    const planDisplayName = getPlanDisplayName(planId, tier);

    return (
      <section
        className={`bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] rounded-2xl sm:rounded-3xl px-4 py-3.5 sm:px-5 sm:py-4 select-none ${className}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0 ${
                isPremium ? 'bg-[#F3E8FF]' : 'bg-[#FFE8C2]'
              }`}
            >
              <Crown
                className={`w-5 h-5 ${isPremium ? 'text-[#6B21A8]' : 'text-[#8C5311]'}`}
                strokeWidth={2.3}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-heading font-bold text-[15px] sm:text-[16px] text-[#382E2B] leading-snug truncate">
                  {planDisplayName}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wide shrink-0 ${
                    isPremium ? 'bg-[#F3E8FF] text-[#6B21A8]' : 'bg-[#FFE8C2] text-[#8C5311]'
                  }`}
                >
                  {isPremium ? 'PREMIUM' : 'PRO'}
                </span>
              </div>
              <p className="text-[12.5px] font-semibold text-[#6E6259] mt-0.5 tabular-nums">
                Hết hạn:{' '}
                <strong className={isUrgent ? 'text-[#D95D39]' : 'text-[#382E2B]'}>
                  {formatVietnameseDate(expiresAt)}
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleOpenPricing(isPremium ? 'premium_6m' : 'pro_6m')}
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FAF5EB] hover:bg-[#F5EFE3] border border-[#E3D7C5] text-[12px] font-bold text-[#382E2B] shrink-0 cursor-pointer transition-colors"
          >
            Gia hạn
          </button>
        </div>
      </section>
    );
  }

  // 3. FREE TIER (Clean & Concise)
  return (
    <section
      className={`bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] rounded-2xl sm:rounded-3xl px-4 py-4 sm:px-5 sm:py-4 select-none ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F1E8] border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-[#4D6B53]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-heading font-bold text-[15px] sm:text-[16px] text-[#382E2B] leading-snug">
              Gói Miễn Phí (Free)
            </h3>
            <p className="text-[12.5px] font-semibold text-[#6E6259] mt-0.5 truncate">
              Nâng cấp Pro / Premium để mở khóa toàn bộ AI &amp; học liệu
            </p>
          </div>
        </div>

        <CrayonButton
          variant="primary"
          size="sm"
          onClick={() => handleOpenPricing('pro_6m')}
          className="w-full sm:w-auto min-h-[40px] px-4 gap-1.5 shrink-0 justify-center"
        >
          <span>Nâng cấp</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </CrayonButton>
      </div>
    </section>
  );
}

export default CrayonProfileProCard;
