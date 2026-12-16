// src/components/modals/PromoGiftModal.jsx
// Cozy Crayon Welcome Pro Gift Popup for newly logged-in Free users.
// Built on <CrayonDialog> (bottom sheet + swipe-down on mobile, centered dialog on PC).
// Supports instant 1-tap unlock without required tasks (and remains backward-compatible if tasks are configured).
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Gift,
  Lock,
  PartyPopper,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { CrayonButton, CrayonDialog, triggerHaptic } from '../ui/crayon/index.jsx';
import { SocialPlatformIcon } from '../common/SocialPlatformIcons.jsx';
import {
  fetchUserPromoStatus,
  getCompletedPromoTaskIds,
  saveCompletedPromoTaskIds,
  isPromoSkippedLocally,
  setPromoSkippedLocally,
  setPromoClaimedLocally,
} from '../../config/promoCampaign.js';

const EXCLUDED_ROUTES = new Set([
  'landing',
  'features',
  'reviews',
  'faq',
  'support',
  'login',
  'admin',
]);

const PRO_HIGHLIGHTS = [
  'Không giới hạn bộ từ vựng & lịch ôn thông minh FSRS-6',
  'Mở khóa trọn bộ Đề THPT QG, 29 Chuyên đề 9+ & IELTS Song ngữ',
  'Luyện Shadowing / Dictation AI & tra cứu từ điển chuyên sâu',
];

export function PromoGiftModal() {
  const { user, profile, tier, loading, refreshProfile } = useAuth();
  const { currentRoute } = useRoute();

  const [campaign, setCampaign] = useState(null);
  const [claimed, setClaimed] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [completedTaskIds, setCompletedTaskIds] = useState([]);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimResult, setClaimResult] = useState(null);
  const [claimToken, setClaimToken] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const userId = user?.id || '';

  const loadPromo = useCallback(
    async ({ forceOpen = false } = {}) => {
      if (!userId) {
        setIsOpen(false);
        return;
      }

      const status = await fetchUserPromoStatus(userId);
      setCampaign(status.campaign);
      setClaimed(status.claimed);

      if (!status.campaign?.enabled || status.claimed) {
        if (!forceOpen) setIsOpen(false);
        return;
      }

      // Auto-open immediately only for eligible Free accounts on first entry (not paid Pro/Premium/Lifetime users)
      if (!forceOpen && tier !== 'free') {
        setIsOpen(false);
        return;
      }

      const savedDone = getCompletedPromoTaskIds(userId, status.campaign.campaignId);
      setCompletedTaskIds(savedDone);

      const skipped = isPromoSkippedLocally(userId, status.campaign.campaignId);
      if (forceOpen) {
        setClaimResult(null);
        setErrorMsg('');
        setIsOpen(true);
      } else if (!skipped && !EXCLUDED_ROUTES.has(currentRoute)) {
        setIsOpen(true);
      }
    },
    [userId, tier, currentRoute]
  );

  useEffect(() => {
    setClaimResult(null);
    setErrorMsg('');
    if (loading || !userId || !profile) {
      if (!userId) setIsOpen(false);
      return;
    }
    if (EXCLUDED_ROUTES.has(currentRoute)) {
      setIsOpen(false);
      return;
    }
    loadPromo({ forceOpen: false });
  }, [loading, userId, profile, currentRoute, loadPromo]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOpenRequest = () => {
      loadPromo({ forceOpen: true });
    };
    const handleConfigChange = () => {
      loadPromo({ forceOpen: false });
    };
    window.addEventListener('hivocab:open-promo-modal', handleOpenRequest);
    window.addEventListener('hivocab:promo-config-changed', handleConfigChange);
    return () => {
      window.removeEventListener('hivocab:open-promo-modal', handleOpenRequest);
      window.removeEventListener('hivocab:promo-config-changed', handleConfigChange);
    };
  }, [loadPromo]);

  const fetchServerClaimToken = useCallback(async (accessToken) => {
    const res = await fetch('/api/promo/claim', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok && data?.claimToken) {
      return data.claimToken;
    }
    return '';
  }, []);

  useEffect(() => {
    if (!isOpen || !userId || !campaign?.campaignId || claimed) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const accessToken = session?.access_token;
        if (!accessToken || cancelled) return;
        const token = await fetchServerClaimToken(accessToken);
        if (!cancelled && token) {
          setClaimToken(token);
        }
      } catch {
        // Ignore transient token fetch error; handleClaim fetches on demand
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, campaign?.campaignId, claimed, fetchServerClaimToken]);

  const tasks = useMemo(() => (Array.isArray(campaign?.tasks) ? campaign.tasks : []), [campaign]);
  const hasTasks = tasks.length > 0;
  const doneSet = useMemo(() => new Set(completedTaskIds), [completedTaskIds]);
  const completedCount = useMemo(
    () => tasks.filter((t) => doneSet.has(t.id)).length,
    [tasks, doneSet]
  );
  const allTasksCompleted = !hasTasks || completedCount === tasks.length;

  const shouldRenderDialog = Boolean(userId && isOpen && campaign && (!claimed || claimResult));
  if (!shouldRenderDialog) return null;

  const handleTaskAction = (taskId) => {
    if (!userId || !campaign?.campaignId) return;
    if (!doneSet.has(taskId)) {
      const next = [...completedTaskIds, taskId];
      setCompletedTaskIds(next);
      saveCompletedPromoTaskIds(userId, campaign.campaignId, next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:promo-updated'));
      }
    }
    setErrorMsg('');
  };

  const handleSkip = () => {
    if (claimResult) {
      setIsOpen(false);
      return;
    }
    if (userId && campaign?.campaignId) {
      setPromoSkippedLocally(userId, campaign.campaignId, true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:promo-updated'));
      }
    }
    setIsOpen(false);
  };

  const handleClaim = async () => {
    if (!allTasksCompleted || isClaiming) return;
    triggerHaptic(12);
    setIsClaiming(true);
    setErrorMsg('');

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) {
        throw new Error('Phiên đăng nhập đã hết hạn, vui lòng tải lại trang.');
      }

      let activeToken = claimToken;
      if (!activeToken) {
        activeToken = await fetchServerClaimToken(accessToken);
        if (activeToken) setClaimToken(activeToken);
      }

      const res = await fetch('/api/promo/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          campaignId: campaign.campaignId,
          completedTaskIds,
          claimToken: activeToken,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        if (data?.alreadyClaimed) {
          setPromoClaimedLocally(userId, campaign.campaignId);
          setClaimed(true);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('hivocab:promo-claimed'));
          }
          setIsOpen(false);
          window.showHiToast?.(data.error || 'Bạn đã nhận ưu đãi này rồi!', 'info');
          return;
        }
        throw new Error(data?.error || 'Không thể kích hoạt ưu đãi lúc này, vui lòng thử lại.');
      }

      setPromoClaimedLocally(userId, campaign.campaignId);
      setClaimed(true);
      if (typeof refreshProfile === 'function') {
        await refreshProfile().catch(() => {});
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:promo-claimed'));
      }
      setClaimResult(data);
    } catch (err) {
      setErrorMsg(err?.message || 'Có lỗi xảy ra, vui lòng thử lại sau.');
    } finally {
      setIsClaiming(false);
    }
  };

  const tierLabel = campaign.tier === 'premium' ? 'Premium' : 'Pro';
  const mascotSrc =
    claimResult || allTasksCompleted
      ? `/mascot/${campaign.mascot || 'mascot_celebrating.png'}`
      : '/mascot/mascot_waving.png';

  return (
    <CrayonDialog
      id="modal-promo-gift"
      open={shouldRenderDialog}
      onClose={handleSkip}
      closedBy="any"
      labelledBy="promo-gift-title"
      className="max-w-md p-0"
    >
      <div className="bg-[#FAF5EB] text-[#382E2B] font-['Quicksand',sans-serif]">
        {/* Top Minimal Cozy Crayon Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFE8C2] border-[1.5px] border-[#382E2B] text-[10.5px] font-black uppercase tracking-wider text-[#8C5311]">
            <Sparkles className="w-3 h-3 text-[#D98A1C] shrink-0" />
            <span>{campaign.badgeText || 'QUÀ CHÀO MỪNG'}</span>
          </span>

          {!claimResult && (
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Đóng pop-up"
              className="w-8 h-8 rounded-full bg-[#FFFDF9] hover:bg-[#EFE6D6] border border-[#E3D7C5] flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] cursor-pointer active:scale-95 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Hero Gift Banner */}
        <div className="px-5 pb-4">
          <div className="rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] p-4 flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-[#FFF6E5] border-[1.5px] border-[#E6D4B8] flex items-center justify-center p-1.5">
                <img
                  src={mascotSrc}
                  alt="Bé Hổ HiVocab"
                  className="w-full h-full object-contain drop-shadow-xs select-none"
                  onError={(e) => {
                    e.currentTarget.src = '/mascot/mascot_cozy.png';
                  }}
                />
              </div>
              <span className="absolute -bottom-1.5 -right-1.5 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#4D6B53] text-white border-[1.5px] border-[#382E2B] text-[10px] font-black uppercase shadow-[0_2px_0px_#382E2B]">
                <Crown className="w-2.5 h-2.5 shrink-0" />
                <span>
                  {tierLabel} {campaign.months}T
                </span>
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="promo-gift-title"
                className="font-heading text-lg sm:text-xl font-black text-[#382E2B] leading-snug tracking-tight"
              >
                {claimResult
                  ? `Đã mở khóa ${tierLabel} ${campaign.months} tháng!`
                  : campaign.title}
              </h2>
              <p className="text-xs font-semibold text-[#6E6259] mt-1 leading-relaxed">
                {claimResult
                  ? `Tài khoản của bạn đã nâng cấp lên HiVocab ${tierLabel}. Chúc bạn học thật hiệu quả!`
                  : campaign.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 pb-5 space-y-4">
          {claimResult ? (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-[#4D6B53] bg-[#EAF3E7] p-4 space-y-2">
                <div className="flex items-center gap-2 font-black text-[#2C4F20] text-sm">
                  <PartyPopper className="w-5 h-5 shrink-0 text-[#4D6B53]" />
                  <span>Kích hoạt thành công</span>
                </div>
                <div className="text-xs font-bold text-[#3D5934] space-y-1">
                  <p>
                    • Gói quà tặng: <b>HiVocab {tierLabel} ({campaign.months} tháng / {claimResult.daysGranted} ngày)</b>
                  </p>
                  {claimResult.newExpiresAt && (
                    <p>
                      • Hiệu lực đến:{' '}
                      <b>{new Date(claimResult.newExpiresAt).toLocaleDateString('vi-VN')}</b>
                    </p>
                  )}
                </div>
              </div>

              <CrayonButton
                variant="primary"
                className="w-full min-h-[48px] text-sm font-black justify-center"
                onClick={() => setIsOpen(false)}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Tuyệt vời, vào học ngay!</span>
              </CrayonButton>
            </div>
          ) : (
            <>
              {!hasTasks ? (
                /* Zero-task instant unlock benefit list */
                <div className="rounded-2xl bg-[#FFFDF9] border border-[#E3D7C5] p-3.5 space-y-2.5">
                  {PRO_HIGHLIGHTS.map((item) => (
                    <div key={item} className="flex items-start gap-2.5 text-xs font-bold text-[#382E2B]">
                      <span className="w-5 h-5 rounded-full bg-[#E8F1E8] text-[#4D6B53] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <span className="leading-relaxed">{item}</span>
                    </div>
                  ))}
                </div>
              ) : (
                /* Backward-compatible optional tasks checklist when configured by admin */
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black px-0.5">
                    <span className="text-[#6E6259]">
                      Tiến độ ({completedCount}/{tasks.length} bước)
                    </span>
                    <span className={allTasksCompleted ? 'text-[#4D6B53]' : 'text-[#D95D39]'}>
                      {allTasksCompleted ? 'Đã sẵn sàng!' : 'Còn bước chưa xong'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {tasks.map((task, idx) => {
                      const isDone = doneSet.has(task.id);
                      return (
                        <div
                          key={task.id}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border-[1.5px] transition-all ${
                            isDone
                              ? 'bg-[#EAF3E7] border-[#4D6B53]'
                              : 'bg-[#FFFDF9] border-[#E3D7C5]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <SocialPlatformIcon platform={task.platform} size={36} />
                            <div className="min-w-0 flex-1">
                              <p className="font-extrabold text-xs sm:text-sm text-[#382E2B] leading-snug">
                                {idx + 1}. {task.label}
                              </p>
                              {task.sublabel && (
                                <p className="text-[11px] font-semibold text-[#6E6259] mt-0.5 line-clamp-1">
                                  {task.sublabel}
                                </p>
                              )}
                            </div>
                          </div>

                          <a
                            href={task.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleTaskAction(task.id)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-black shrink-0 ${
                              isDone
                                ? 'bg-[#4D6B53] text-white border-[#382E2B]'
                                : 'bg-[#FFE8C2] hover:bg-[#F5B745] text-[#382E2B] border-[#382E2B]'
                            }`}
                          >
                            {isDone ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Xong</span>
                              </>
                            ) : (
                              <>
                                <span>Mở</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </>
                            )}
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl border border-[#D95D39]/60 bg-[#FBECE7] px-3.5 py-2.5 text-xs font-bold text-[#B43E1D]">
                  {errorMsg}
                </div>
              )}

              {/* Primary CTA + Secondary dismiss */}
              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  disabled={!allTasksCompleted || isClaiming}
                  onClick={handleClaim}
                  className={`w-full min-h-[48px] flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border-2 border-[#382E2B] font-heading font-black text-sm sm:text-base transition-all ${
                    allTasksCompleted
                      ? 'bg-[#D95D39] hover:bg-[#C64D2B] text-white shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 cursor-pointer'
                      : 'bg-[#EDE5D8] text-[#8E8175] cursor-not-allowed opacity-85'
                  }`}
                >
                  {isClaiming ? (
                    <span>Đang kích hoạt gói {tierLabel}...</span>
                  ) : allTasksCompleted ? (
                    <>
                      <Gift className="w-5 h-5 shrink-0" />
                      <span>{campaign.claimButtonText}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        {campaign.claimButtonText} (cần {tasks.length - completedCount} bước)
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full py-1.5 text-xs font-bold text-[#6E6259] hover:text-[#382E2B] cursor-pointer transition-colors"
                >
                  {campaign.skipButtonText || 'Để sau'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </CrayonDialog>
  );
}

export default PromoGiftModal;
