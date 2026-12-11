// src/components/modals/PromoGiftModal.jsx
// Cozy Crayon Mascot Promo Popup for logged-in users: follow tasks with platform logos, green checkmarks,
// animated tiger mascot, one-click Claim unlock, and Skip -> collapsed bar in PageProfile.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Check, CheckCircle2, ExternalLink, Gift, Lock, Sparkles, X, PartyPopper } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { CrayonButton } from '../ui/crayon/index.jsx';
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

export function PromoGiftModal() {
  const { user, loading, refreshProfile } = useAuth();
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

  const loadPromo = useCallback(async ({ forceOpen = false } = {}) => {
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
  }, [userId, currentRoute]);

  useEffect(() => {
    setClaimResult(null);
    setErrorMsg('');
    if (loading || !userId) {
      setIsOpen(false);
      return;
    }
    if (EXCLUDED_ROUTES.has(currentRoute)) {
      setIsOpen(false);
      return;
    }
    loadPromo({ forceOpen: false });
  }, [loading, userId, currentRoute, loadPromo]);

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

  useEffect(() => {
    if (!isOpen || !userId || !campaign?.campaignId || claimed) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const accessToken = session?.access_token;
        if (!accessToken || cancelled) return;
        const res = await fetch('/api/promo/claim', {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && data?.ok && data?.claimToken) {
          setClaimToken(data.claimToken);
        }
      } catch {
        // Ignore transient token fetch error; server will validate on submit
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, campaign?.campaignId, claimed]);

  const tasks = useMemo(() => (Array.isArray(campaign?.tasks) ? campaign.tasks : []), [campaign]);
  const doneSet = useMemo(() => new Set(completedTaskIds), [completedTaskIds]);
  const completedCount = useMemo(
    () => tasks.filter((t) => doneSet.has(t.id)).length,
    [tasks, doneSet]
  );
  const allTasksCompleted = tasks.length > 0 && completedCount === tasks.length;

  if (!userId || !isOpen || !campaign || (claimed && !claimResult)) return null;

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
    setIsClaiming(true);
    setErrorMsg('');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) {
        throw new Error('Phiên đăng nhập đã hết hạn, vui lòng tải lại trang.');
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
          claimToken,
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
        throw new Error(data?.error || 'Không thể nhận quà lúc này, vui lòng thử lại.');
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
  const mascotSrc = claimResult || allTasksCompleted
    ? '/mascot/mascot_celebrating.png'
    : `/mascot/${campaign.mascot || 'mascot_waving.png'}`;

  return (
    <div
      id="modal-promo-gift"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-gift-title"
      className="fixed inset-0 z-[10020] flex items-center justify-center p-3 sm:p-4 bg-[#3D352E]/60 backdrop-blur-xs animate-fade-in font-['Quicksand',sans-serif] text-[#3D352E]"
    >
      <div
        className="relative w-full max-w-lg rounded-[28px] border-[2.5px] border-[#3D352E] bg-[#FAF5EB] shadow-[0_8px_0px_#3D352E] overflow-hidden max-h-[92vh] flex flex-col"
        style={{
          backgroundImage:
            'radial-gradient(#F4D8A8 1.4px, transparent 1.4px), radial-gradient(#F8C8C0 1.4px, transparent 1.4px)',
          backgroundSize: '26px 26px',
          backgroundPosition: '0 0, 13px 13px',
        }}
      >
        {/* Top Crayon Ribbon */}
        <div className="relative bg-gradient-to-r from-[#FFE59E] via-[#FFF0C2] to-[#FADCD3] border-b-2 border-[#3D352E] px-5 pt-4 pb-4">
          {/* Playful crayon doodles */}
          <span className="pointer-events-none absolute top-3 left-6 w-3 h-3 rounded-full bg-[#DE5D53]/40" />
          <span className="pointer-events-none absolute bottom-2 right-16 w-4 h-2 rounded-full bg-[#557A46]/35 rotate-12" />

          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5B745] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[11px] font-black uppercase tracking-wider text-[#3D352E]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{campaign.badgeText}</span>
            </span>

            {!claimResult && (
              <button
                type="button"
                onClick={handleSkip}
                aria-label="Đóng và thu gọn vào Hồ sơ"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center text-[#3D352E] cursor-pointer active:translate-y-0.5 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3.5 sm:gap-4">
            {/* Mascot Sticker */}
            <div className="relative shrink-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] flex items-center justify-center p-1.5 -rotate-2">
                <img
                  src={mascotSrc}
                  alt="Bé Hổ HiVocab"
                  className="w-full h-full object-contain drop-shadow-xs"
                  onError={(e) => {
                    e.currentTarget.src = '/mascot/mascot_cozy.png';
                  }}
                />
              </div>
              <span className="absolute -bottom-1.5 -right-1.5 px-2 py-0.5 rounded-full bg-[#DE5D53] text-white border-2 border-[#3D352E] text-[10px] font-black uppercase shadow-[0_2px_0px_#3D352E]">
                {tierLabel} {campaign.months}T
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="promo-gift-title"
                className="font-heading text-lg sm:text-xl font-black text-[#3D352E] leading-snug"
              >
                {claimResult
                  ? `🎉 Chúc mừng! Bạn đã nhận ${tierLabel} ${campaign.months} tháng`
                  : campaign.title}
              </h2>
              <p className="text-xs sm:text-[13px] font-bold text-[#6A5C51] mt-1 leading-relaxed">
                {claimResult
                  ? `Gói ${tierLabel} đã được cộng trực tiếp vào tài khoản của bạn. Hãy trải nghiệm không giới hạn ngay nhé!`
                  : campaign.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto bg-[#FAF5EB]/95">
          {claimResult ? (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-[#557A46] bg-[#EAF5E4] p-4 shadow-[0_3px_0px_#3D352E] space-y-2">
                <div className="flex items-center gap-2 font-black text-[#2F5225] text-sm">
                  <PartyPopper className="w-5 h-5 shrink-0 text-[#557A46]" />
                  <span>Gói quà tặng đã kích hoạt!</span>
                </div>
                <div className="text-xs font-bold text-[#415D37] space-y-1">
                  <p>• Quyền lợi: <b>HiVocab {tierLabel} ({campaign.months} tháng / {claimResult.daysGranted} ngày)</b></p>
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
                className="w-full py-3 text-sm font-black"
                onClick={() => setIsOpen(false)}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Tuyệt vời, vào học ngay!</span>
              </CrayonButton>
            </div>
          ) : (
            <>
              {/* Progress indicator */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="text-[#6A5C51]">
                    Tiến độ nhiệm vụ ({completedCount}/{tasks.length} bước)
                  </span>
                  <span className={allTasksCompleted ? 'text-[#447034]' : 'text-[#DE5D53]'}>
                    {allTasksCompleted ? 'Đã sẵn sàng nhận quà! ✨' : 'Chưa mở khóa'}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-white border-2 border-[#3D352E] overflow-hidden p-0.5">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      allTasksCompleted ? 'bg-[#557A46]' : 'bg-[#F5B745]'
                    }`}
                    style={{
                      width: `${tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              {/* Tasks list */}
              <div className="space-y-2.5">
                {tasks.map((task, idx) => {
                  const isDone = doneSet.has(task.id);
                  return (
                    <div
                      key={task.id}
                      className={`flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl border-2 transition-all ${
                        isDone
                          ? 'bg-[#EAF5E4] border-[#557A46] shadow-[0_3px_0px_#557A46]'
                          : 'bg-[#FFFDF9] border-[#3D352E] shadow-[0_3px_0px_#3D352E]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <SocialPlatformIcon platform={task.platform} size={42} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded-md bg-[#FAF5EB] border border-[#3D352E]/30 text-[#6A5C51]">
                              Bước {idx + 1}
                            </span>
                            <p className="font-extrabold text-sm text-[#3D352E] leading-snug">
                              {task.label}
                            </p>
                          </div>
                          {task.sublabel && (
                            <p className="text-[11px] font-semibold text-[#786F66] mt-0.5 line-clamp-2">
                              {task.sublabel}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {isDone ? (
                          <a
                            href={task.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2E8B57] text-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-black hover:opacity-95"
                            title="Đã hoàn thành (bấm để mở lại trang)"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Đã xong</span>
                          </a>
                        ) : (
                          <a
                            href={task.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleTaskAction(task.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFE8C2] hover:bg-[#F5B745] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 text-xs font-black transition-all cursor-pointer"
                          >
                            <span>Follow</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {errorMsg && (
                <div className="rounded-xl border-2 border-[#DE5D53] bg-[#FDEEE9] px-3.5 py-2.5 text-xs font-bold text-[#B3392F]">
                  {errorMsg}
                </div>
              )}

              {/* Actions */}
              <div className="pt-1 space-y-2.5">
                <button
                  type="button"
                  disabled={!allTasksCompleted || isClaiming}
                  onClick={handleClaim}
                  className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl border-2 border-[#3D352E] font-heading font-black text-sm sm:text-base transition-all ${
                    allTasksCompleted
                      ? 'bg-[#DE5D53] hover:bg-[#cc4c42] text-white shadow-[0_4px_0px_#3D352E] active:translate-y-0.5 cursor-pointer'
                      : 'bg-[#EDE5D8] text-[#8E8175] cursor-not-allowed opacity-85'
                  }`}
                >
                  {isClaiming ? (
                    <span>Đang kích hoạt quà tặng…</span>
                  ) : allTasksCompleted ? (
                    <>
                      <Gift className="w-5 h-5 shrink-0" />
                      <span>{campaign.claimButtonText}</span>
                      <Check className="w-4 h-4 shrink-0" />
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>{campaign.claimButtonText} (cần {tasks.length - completedCount} bước nữa)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="w-full py-2 text-xs font-extrabold text-[#786F66] hover:text-[#3D352E] underline underline-offset-4 cursor-pointer transition-colors"
                >
                  {campaign.skipButtonText}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default PromoGiftModal;
