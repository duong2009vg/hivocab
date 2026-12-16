// src/components/modals/PricingModal.jsx
// HiVocab 3-Tier Membership (Free / Pro / Premium) & PayOS / VietQR Checkout
// Styled in HiVocab Cozy Crayon Study Room ("Sáp màu") design system
import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Check,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Copy,
  ExternalLink,
  Sparkles,
  ShieldCheck,
  Crown,
  Zap,
  MessageCircle,
  Infinity as InfinityIcon,
  Sprout,
  Flame,
  Gift,
} from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import {
  fetchUserPromoStatus,
  setPromoClaimedLocally,
} from '../../config/promoCampaign.js';
import {
  PAYOS_CHECKOUT_ENABLED,
  SUPPORT_FACEBOOK_URL,
  SUPPORT_ZALO_URL,
} from '../../config/runtime.js';
import {
  BILLING_CYCLES,
  SUBSCRIPTION_PLANS,
  getPlanById,
  getPlanForTierAndCycle,
  formatVnd,
  formatVndNumber,
} from '../../config/plans.js';

function CrayonTierTile({ tier = 'free' }) {
  if (tier === 'pro') {
    return (
      <div className="w-11 h-11 rounded-2xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
        <Flame className="w-5 h-5 text-[#D95D39] fill-[#D95D39]/15" />
      </div>
    );
  }
  if (tier === 'premium') {
    return (
      <div className="w-11 h-11 rounded-2xl bg-[#F3E8FF] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
        <Crown className="w-5 h-5 text-[#6B21A8] fill-[#6B21A8]/15" />
      </div>
    );
  }
  return (
    <div className="w-11 h-11 rounded-2xl bg-[#E3EDE2] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
      <Sprout className="w-5 h-5 text-[#4D6B53]" />
    </div>
  );
}

const REASON_BANNERS = {
  word_limit: {
    title: 'Bạn đã chạm mốc 1.000 từ vựng cá nhân của gói Free',
    desc: 'Nâng cấp HiVocab Pro chỉ từ 16.600 ₫/tháng để lưu trữ và ôn tập từ vựng không giới hạn!',
  },
  ai_shadowing_limit: {
    title: 'Chấm sâu AI dành riêng cho HiVocab Pro & Premium',
    desc: 'Nâng cấp lên Pro (1.000 lượt/ngày) hoặc Premium (không giới hạn) để chấm phát âm IPA chi tiết từng âm.',
  },
  youtube_limit: {
    title: 'Bạn đã chạm giới hạn 5 video YouTube cá nhân',
    desc: 'Nâng cấp lên HiVocab Premium để tải lên không giới hạn video YouTube cá nhân và mở khóa toàn bộ AI.',
  },
};

const FREE_FEATURES = [
  'Truy cập rộng các khu học tập (Flashcard FSRS, Quiz, Studio, Đấu trường)',
  'Kho 294+ video Shadowing song ngữ (miễn phí hoàn toàn)',
  'Lưu tối đa 1.000 từ vựng cá nhân',
  'Tải lên tối đa 5 video YouTube cá nhân',
  'Chấm phát âm miễn phí (nhận diện giọng nói trực tiếp trên trình duyệt)',
  'Tra cứu từ điển song ngữ & kho học liệu miễn phí',
];

const PRO_FEATURES = [
  'Kho 294+ video Shadowing song ngữ (miễn phí hoàn toàn)',
  'Không giới hạn từ vựng lưu & ôn tập cá nhân',
  '1.000 lượt / ngày Chấm sâu AI phân tích từng âm IPA & mẹo sửa miệng',
  'Tốc độ chấm AI ưu tiên, ổn định mượt mà suốt buổi học',
  'Tải lên tối đa 5 video YouTube cá nhân (giống bản Free)',
  'Mở khóa toàn bộ kho IELTS Cambridge & 48+ đề thi THPT Quốc Gia',
  'Đồng bộ tiến độ FSRS-6 trên mọi thiết bị, không quảng cáo',
];

const PREMIUM_FEATURES = [
  'Bao gồm toàn bộ quyền lợi Pro & kho 294+ video Shadowing song ngữ:',
  'Không giới hạn lượt Chấm sâu AI phân tích phát âm mỗi ngày',
  'Không giới hạn tải lên video YouTube cá nhân',
  'Không giới hạn toàn bộ tính năng AI, từ điển & học liệu mới',
  'Ưu tiên xử lý AI tốc độ cao & truy cập sớm tính năng mới',
  'Huy hiệu HiVocab PREMIUM & hỗ trợ ưu tiên 1:1',
];

function getQrImageUrl(data, selectedPlanAmount) {
  if (!data) return null;
  if (data.qrImageUrl && /^https?:\/\//i.test(data.qrImageUrl)) {
    return data.qrImageUrl;
  }
  if (data.qrCode && (/^https?:\/\//i.test(data.qrCode) || /^data:image/i.test(data.qrCode))) {
    return data.qrCode;
  }
  const bin = data.bin || '970422';
  const acc = data.accountNumber;
  const amount = data.amount || selectedPlanAmount || 0;
  const desc = encodeURIComponent(data.description || `HV${data.orderCode || ''}`);
  const accName = encodeURIComponent(data.accountName || '');
  if (acc) {
    return `https://img.vietqr.io/image/${bin}-${acc}-compact2.png?amount=${amount}&addInfo=${desc}&accountName=${accName}`;
  }
  if (data.qrCode && typeof data.qrCode === 'string') {
    return `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(data.qrCode)}`;
  }
  return null;
}

export function PricingModal({ onSuccess: propOnSuccess }) {
  const { modals, closeModal } = useModal();
  const { success, error: toastError } = useToast();
  const { user, tier: currentTier, refreshProfile } = useAuth();

  const modalData = modals?.pricingModal;
  const isOpen = Boolean(modalData?.open);

  const [billingCycle, setBillingCycle] = useState('6m'); // '1m' | '3m' | '6m' | '1y'
  const [selectedPlanId, setSelectedPlanId] = useState('pro_6m');
  const [view, setView] = useState('selection'); // 'selection' | 'checkout' | 'success'
  const [orderData, setOrderData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingPlanId, setLoadingPlanId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [promoStatus, setPromoStatus] = useState(null);
  const [showFreeProConfirm, setShowFreeProConfirm] = useState(false);
  const [isClaimingFreePro, setIsClaimingFreePro] = useState(false);
  const [freeProError, setFreeProError] = useState('');

  const pollingRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    fetchUserPromoStatus(user?.id || '')
      .then((status) => {
        if (!cancelled) setPromoStatus(status);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, user?.id]);

  useEffect(() => {
    if (!isOpen) {
      if (pollingRef.current) clearInterval(pollingRef.current);
      setShowFreeProConfirm(false);
      setFreeProError('');
      setIsClaimingFreePro(false);
      return;
    }

    const rawDefaultPlan = modalData?.defaultPlanId ? getPlanById(modalData.defaultPlanId) : null;
    if (rawDefaultPlan) {
      setBillingCycle(rawDefaultPlan.cycleId);
      setSelectedPlanId(rawDefaultPlan.id);
    } else {
      const targetTier = modalData?.defaultTier === 'premium' ? 'premium' : 'pro';
      const cycle = ['1m', '3m', '6m', '1y'].includes(modalData?.defaultCycle) ? modalData.defaultCycle : '6m';
      setBillingCycle(cycle);
      setSelectedPlanId(`${targetTier}_${cycle}`);
    }

    setView('selection');
    setOrderData(null);
    setErrorMessage('');
    setIsLoading(false);
    setLoadingPlanId('');
    setCopiedField('');
  }, [isOpen, modalData?.defaultPlanId, modalData?.defaultTier, modalData?.defaultCycle]);

  useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const proPlan = getPlanForTierAndCycle('pro', billingCycle);
  const premiumPlan = getPlanForTierAndCycle('premium', billingCycle);
  const activeCheckoutPlan = getPlanById(selectedPlanId) || proPlan;
  const activeCycleMeta = BILLING_CYCLES.find((c) => c.id === billingCycle) || BILLING_CYCLES[2];
  const reasonBanner = modalData?.reason ? REASON_BANNERS[modalData.reason] : null;
  const emphasizePremium = modalData?.defaultTier === 'premium' || modalData?.reason === 'youtube_limit';
  const promoMonths = promoStatus?.campaign?.months || 2;
  const canClaimFreePro = Boolean(
    promoStatus?.campaign?.enabled &&
      promoStatus?.campaign?.tier === 'pro' &&
      !promoStatus?.claimed &&
      (!user?.id || currentTier === 'free')
  );

  const handleConfirmFreeProUpgrade = async () => {
    if (isClaimingFreePro) return;
    if (!user?.id) {
      setShowFreeProConfirm(false);
      closeModal('pricingModal');
      if (typeof window !== 'undefined' && typeof window.navigateTo === 'function') {
        window.navigateTo('login');
      }
      return;
    }

    setIsClaimingFreePro(true);
    setFreeProError('');
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) {
        throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      }

      const tokenRes = await fetch('/api/promo/claim', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const tokenData = await tokenRes.json().catch(() => null);
      const claimToken = tokenRes.ok && tokenData?.ok ? tokenData.claimToken : '';

      const campaignId = promoStatus?.campaign?.campaignId || tokenData?.campaignId || 'social_launch_2026_12';
      const claimRes = await fetch('/api/promo/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          campaignId,
          completedTaskIds: [],
          claimToken,
        }),
      });
      const claimData = await claimRes.json().catch(() => null);

      if (!claimRes.ok || !claimData?.ok) {
        if (claimData?.alreadyClaimed) {
          setPromoClaimedLocally(user.id, campaignId);
          setPromoStatus((prev) => (prev ? { ...prev, claimed: true } : prev));
          setShowFreeProConfirm(false);
          toastError(claimData.error || 'Tài khoản của bạn đã nhận ưu đãi này rồi!');
          return;
        }
        throw new Error(claimData?.error || 'Không thể kích hoạt gói Pro miễn phí lúc này.');
      }

      setPromoClaimedLocally(user.id, campaignId);
      setPromoStatus((prev) => (prev ? { ...prev, claimed: true } : prev));
      if (typeof window !== 'undefined') {
        window._isUserPro = true;
        window.dispatchEvent(new CustomEvent('hivocab:promo-claimed'));
      }
      if (typeof refreshProfile === 'function') {
        await refreshProfile().catch(() => {});
      }

      setSelectedPlanId('pro_1m');
      setShowFreeProConfirm(false);
      setView('success');
      success(`Đã nâng cấp HiVocab Pro ${promoMonths} tháng miễn phí thành công!`);
    } catch (err) {
      setFreeProError(err?.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      setIsClaimingFreePro(false);
    }
  };

  const handleClose = () => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    if (view === 'success') {
      const callback = modalData?.onSuccess || propOnSuccess;
      if (typeof callback === 'function') {
        try {
          callback();
        } catch (cbErr) {
          console.warn('[PricingModal] Callback error:', cbErr);
        }
      }
    }
    closeModal('pricingModal');
  };

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard?.writeText(String(text));
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const copyPlanContactNote = (planMeta) => {
    if (!planMeta) return;
    const cycleLabel = BILLING_CYCLES.find((c) => c.id === planMeta.cycleId)?.label || planMeta.cycleId;
    const tierLabel = planMeta.tier === 'premium' ? 'HiVocab Premium' : 'HiVocab Pro';
    const accountHint = user?.email ? ` | Email tài khoản: ${user.email}` : '';
    const prefillMessage = `Chào HiVocab, mình muốn đăng ký gói ${tierLabel} (${cycleLabel} - ${formatVnd(planMeta.amount)})${accountHint}.`;

    try {
      navigator.clipboard?.writeText(prefillMessage);
      success('Đã sao chép thông tin gói! Bạn gửi tin nhắn cho Fanpage để được kích hoạt nhé.');
    } catch (_) {}
  };

  const handleOpenContactPage = (planMeta, targetUrl = SUPPORT_FACEBOOK_URL) => {
    copyPlanContactNote(planMeta);
    if (typeof window !== 'undefined' && targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleStartCheckout = async (targetPlanId) => {
    if (!PAYOS_CHECKOUT_ENABLED) {
      const planMeta = SUBSCRIPTION_PLANS[targetPlanId || selectedPlanId];
      if (planMeta) handleOpenContactPage(planMeta, SUPPORT_FACEBOOK_URL);
      return;
    }
    const planToBuy = targetPlanId || selectedPlanId;
    const planMeta = SUBSCRIPTION_PLANS[planToBuy];
    if (!planMeta) return;

    setSelectedPlanId(planToBuy);
    setLoadingPlanId(planToBuy);
    setIsLoading(true);
    setErrorMessage('');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      if (!token) {
        toastError('Vui lòng đăng nhập tài khoản để nâng cấp gói học!');
        handleClose();
        if (typeof window !== 'undefined' && window.navigateTo) {
          window.navigateTo('login');
        }
        return;
      }

      const res = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId: planToBuy }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Không thể khởi tạo thanh toán với cổng PayOS.');
      }

      setOrderData(data);
      setView('checkout');

      if (data.orderCode) {
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(async () => {
          try {
            const checkRes = await fetch(`/api/payment/check-status?orderCode=${data.orderCode}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (checkRes.ok) {
              const statusData = await checkRes.json();
              if (statusData.paid || statusData.status === 'PAID') {
                clearInterval(pollingRef.current);

                if (typeof window !== 'undefined') {
                  window._isUserPro = true;
                  if (planMeta.tier === 'premium') {
                    window._isUserPremium = true;
                  }
                }

                try {
                  if (typeof refreshProfile === 'function') {
                    await refreshProfile();
                  }
                } catch (refErr) {
                  console.warn('[PricingModal] refreshProfile exception:', refErr);
                }

                setView('success');
                success(`Nâng cấp ${planMeta.tier === 'premium' ? 'PREMIUM' : 'PRO'} thành công! Cảm ơn bạn`);

                const callback = modalData?.onSuccess || propOnSuccess;
                if (typeof callback === 'function') {
                  try {
                    callback(statusData);
                  } catch (cbErr) {
                    console.warn('[PricingModal] onSuccess callback error:', cbErr);
                  }
                }
              }
            }
          } catch (_) {}
        }, 3000);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Lỗi khi tạo đơn thanh toán.');
      toastError(err?.message || 'Lỗi kết nối cổng thanh toán.');
    } finally {
      setIsLoading(false);
      setLoadingPlanId('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-2.5 sm:p-5 bg-[#3D352E]/55 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200 font-quicksand"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="relative w-full max-w-6xl max-h-[95vh] overflow-y-auto rounded-[28px] sm:rounded-[32px] bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[5px_6px_0px_#3D352E] p-5 sm:p-8 lg:p-10 my-auto text-[#3D352E]">
        {/* Close Button */}
        <button
          onClick={handleClose}
          type="button"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 rounded-full bg-white hover:bg-[#FBECE7] border-2 border-[#3D352E] shadow-crayonSm hover:-translate-y-0.5 active:translate-y-0.5 text-[#3D352E] flex items-center justify-center transition-all cursor-pointer z-20"
          aria-label="Đóng bảng giá"
        >
          <X className="w-5 h-5" />
        </button>

        {/* ── VIEW 1: 3-TIER PLAN SELECTION (FREE / PRO / PREMIUM) ── */}
        {view === 'selection' && (
          <div className="space-y-6 sm:space-y-8">
            {/* Header & Billing Cycle Switcher */}
            <div className="text-center max-w-3xl mx-auto space-y-3.5 pr-8 sm:pr-0">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFE8C2] border-2 border-[#3D352E] shadow-crayonSm text-[#8C5311] text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Gói càng dài · Giá càng rẻ · Tiết kiệm tới 34%</span>
              </div>

              <h2 className="text-2xl sm:text-4xl text-[#3D352E] tracking-tight font-heading font-black">
                Chọn gói học phù hợp với bạn
              </h2>
              <p className="text-xs sm:text-sm text-[#6E6259] font-semibold leading-relaxed max-w-xl mx-auto">
                Khởi đầu miễn phí với đầy đủ công cụ, nâng cấp{' '}
                <strong className="text-[#D95D39] font-black">Pro chỉ 25.000 ₫/tháng</strong> để mở khóa từ vựng không giới hạn &amp; 1.000 lượt Chấm sâu AI mỗi ngày.
              </p>

              {/* Context-aware trigger banner */}
              {reasonBanner && (
                <div className="mx-auto max-w-2xl px-4 py-3 rounded-2xl bg-[#FFF3D1] border-2 border-[#3D352E] shadow-crayonSm text-left flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-xl bg-[#FFE8C2] border border-[#3D352E] flex items-center justify-center shrink-0 mt-0.5">
                    <Zap className="w-4 h-4 text-[#B45309]" />
                  </div>
                  <div className="text-xs leading-snug">
                    <div className="font-black text-[#3D352E]">{reasonBanner.title}</div>
                    <div className="font-semibold text-[#7C2D12] mt-0.5">{reasonBanner.desc}</div>
                  </div>
                </div>
              )}

              {/* 4-Cycle Billing Switcher (Cozy Crayon Tabs) */}
              <div className="pt-1 flex flex-col items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Chọn thời hạn gói cước"
                  className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 bg-[#EFE7DA] rounded-full border-2 border-[#3D352E] shadow-crayonSm select-none"
                >
                  {BILLING_CYCLES.map((cycle) => {
                    const active = billingCycle === cycle.id;
                    const proCyclePlan = getPlanForTierAndCycle('pro', cycle.id);
                    return (
                      <button
                        key={cycle.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setBillingCycle(cycle.id)}
                        className={`relative px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-[13px] font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#3D352E] text-white shadow-[0_2px_0px_#211A14]'
                            : 'text-[#554D42] hover:bg-white/80 hover:text-[#3D352E]'
                        }`}
                      >
                        <span>{cycle.label}</span>
                        {proCyclePlan.savingsPercent > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none border ${
                              active
                                ? 'bg-[#E3EDE2] text-[#2C4F20] border-[#4D6B53]/50'
                                : cycle.id === '1y'
                                ? 'bg-[#E3EDE2] text-[#2C4F20] border-[#4D6B53]/40'
                                : 'bg-white text-[#4D6B53] border-[#3D352E]/25'
                            }`}
                          >
                            -{proCyclePlan.savingsPercent}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11.5px] font-bold text-[#4D6B53] min-h-[1.25rem]">
                  {billingCycle === '1m' ? (
                    <span className="text-[#6E6259]">
                      Mẹo: Chọn gói 3 tháng, 6 tháng hoặc 1 năm để tiết kiệm ngay từ <strong>13% đến 34%</strong>!
                    </span>
                  ) : (
                    <span>
                      Đang chọn <strong>{activeCycleMeta.label}</strong> · Tiết kiệm ngay{' '}
                      <strong>{proPlan.savingsPercent}%</strong> (Pro) và{' '}
                      <strong>{premiumPlan.savingsPercent}%</strong> (Premium) so với đóng lẻ 1 tháng!
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* 3-COLUMN CRAYON GRID: FREE · PRO (HERO) · PREMIUM */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch pt-3">
              {/* ── CARD 1: FREE (Sage & Cream Sketchbook Card) ── */}
              <article className="relative rounded-3xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-crayon p-6 sm:p-7 flex flex-col justify-between transition-all">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-4">
                    <CrayonTierTile tier="free" />
                    {currentTier === 'free' && (
                      <span className="px-2.5 py-1 rounded-full bg-[#E3EDE2] text-[#355A3B] border-[1.5px] border-[#3D352E] text-[10.5px] font-black uppercase tracking-wide">
                        Gói hiện tại
                      </span>
                    )}
                  </div>

                  <h3 className="text-xl font-heading font-black text-[#3D352E] tracking-tight">
                    Free
                  </h3>
                  <p className="text-xs font-semibold text-[#6E6259] mt-1 min-h-[2.25rem]">
                    Truy cập rộng các tính năng của web để trải nghiệm &amp; xây thói quen học mỗi ngày.
                  </p>

                  {/* Price */}
                  <div className="mt-4 rounded-2xl bg-[#FAF5EB] border-[1.5px] border-[#E3D7C5] p-3.5">
                    <div className="flex items-baseline gap-1 text-[#3D352E]">
                      <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums">0</span>
                      <span className="text-base font-bold text-[#6E6259]">₫</span>
                      <span className="text-xs font-bold text-[#6E6259] ml-1">/ mãi mãi</span>
                    </div>
                    <p className="text-[11px] font-bold text-[#6E6259] mt-1.5 min-h-[1.75rem]">
                      Miễn phí không cần thẻ thanh toán
                    </p>
                  </div>

                  {/* CTA */}
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full h-11 rounded-full bg-[#FAF5EB] hover:bg-[#EFE7DA] text-[#3D352E] font-black text-sm border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      {currentTier === 'free' ? 'Đang dùng miễn phí' : 'Tiếp tục học'}
                    </button>
                    <p className="text-[10.5px] text-[#786F66] text-center mt-2 font-semibold">
                      Nâng cấp bất kỳ lúc nào khi cần mở rộng
                    </p>
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-[#DECDBB] my-5" />

                <div className="space-y-3 flex-1">
                  <p className="text-xs font-black text-[#4D6B53] uppercase tracking-wide">
                    Quyền lợi &amp; Hạn mức:
                  </p>
                  <ul className="space-y-2.5">
                    {FREE_FEATURES.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs font-semibold text-[#554D42] leading-snug">
                        <span className="w-5 h-5 rounded-full bg-[#E3EDE2] border border-[#4D6B53]/40 text-[#4D6B53] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[2.75]" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>

              {/* ── CARD 2: PRO (HERO CRAYON TERRACOTTA CARD) ── */}
              <article
                className={`relative rounded-3xl bg-[#FFFDF9] p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  !emphasizePremium
                    ? 'border-[2.5px] border-[#3D352E] shadow-[5px_6px_0px_#3D352E] lg:-translate-y-1.5 ring-4 ring-[#D95D39]/15'
                    : 'border-2 border-[#3D352E] shadow-crayon'
                }`}
              >
                {/* Top Popular Crayon Badges */}
                <div className="absolute -top-3.5 left-5 flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#D95D39] text-white border-2 border-[#3D352E] px-3 py-0.5 text-[11px] font-black shadow-crayonSm">
                    <Zap className="w-3 h-3 fill-current" />
                    <span>PHỔ BIẾN NHẤT</span>
                  </span>
                  {proPlan.savingsPercent > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#E3EDE2] text-[#2C4F20] border-2 border-[#3D352E] px-2.5 py-0.5 text-[10.5px] font-black shadow-crayonSm tabular-nums">
                      Tiết kiệm {proPlan.savingsPercent}%
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 pt-1 pb-4">
                    <CrayonTierTile tier="pro" />
                    {currentTier === 'pro' && (
                      <span className="px-2.5 py-1 rounded-full bg-[#FFE8C2] text-[#8C5311] border-[1.5px] border-[#3D352E] text-[10.5px] font-black uppercase tracking-wide">
                        Đang sử dụng
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-heading font-black text-[#3D352E] tracking-tight">
                      HiVocab Pro
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFE8C2] border border-[#3D352E]/35 text-[#8C5311] text-[10px] font-black uppercase">
                      Đáng mua nhất
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#6E6259] mt-1 min-h-[2.25rem]">
                    Học từ không giới hạn &amp; 1.000 lượt Chấm sâu AI mỗi ngày — giá chỉ bằng 1/3 gói Premium.
                  </p>

                  {/* Dynamic Price Block */}
                  <div className="mt-4 rounded-2xl bg-[#FFF5EA] border-[1.5px] border-[#E6C7A8] p-3.5">
                    <div className="flex items-baseline gap-1 text-[#3D352E]">
                      <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-[#D95D39]">
                        {formatVndNumber(proPlan.monthlyEquivalent)}
                      </span>
                      <span className="text-base font-black text-[#3D352E]">₫</span>
                      <span className="text-xs font-bold text-[#6E6259] ml-0.5">/ tháng</span>
                    </div>

                    <div className="mt-1.5 min-h-[2.25rem] space-y-1">
                      {proPlan.months > 1 ? (
                        <>
                          <div className="flex items-center gap-2 flex-wrap text-xs tabular-nums">
                            <span className="font-black text-[#3D352E]">
                              Tổng: {formatVnd(proPlan.amount)}
                            </span>
                            <span className="line-through text-[#8C7E71] font-semibold">
                              {formatVnd(proPlan.originalAmount)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-[#E3EDE2] text-[#2C4F20] border border-[#4D6B53]/30 font-black text-[10.5px]">
                              -{proPlan.savingsPercent}% ({formatVnd(proPlan.savingsAmount)})
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-[#6E6259]">
                            {proPlan.periodNote}
                          </p>
                        </>
                      ) : (
                        <p className="text-[11px] font-bold text-[#6E6259]">
                          Thanh toán linh hoạt 25.000 ₫ mỗi 30 ngày
                        </p>
                      )}
                    </div>
                  </div>

                  {/* CTA */}
                  <div className="mt-5">
                    {canClaimFreePro ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setFreeProError('');
                            setShowFreeProConfirm(true);
                          }}
                          className="w-full h-11 rounded-full bg-[#4D6B53] hover:bg-[#3F5944] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Gift className="w-4 h-4 shrink-0" />
                          <span>Nhận free {promoMonths} tháng</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </button>
                        <p className="text-[10.5px] text-[#4D6B53] text-center mt-2 font-bold">
                          Ưu đãi thành viên mới · Miễn phí 0đ, mở khóa ngay
                        </p>
                      </>
                    ) : PAYOS_CHECKOUT_ENABLED ? (
                      <>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleStartCheckout(proPlan.id)}
                          className="w-full h-11 rounded-full bg-[#D95D39] hover:bg-[#C24D2B] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {isLoading && loadingPlanId === proPlan.id ? (
                            <>
                              <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                              <span>Đang tạo mã VietQR...</span>
                            </>
                          ) : (
                            <>
                              <span className="tabular-nums">
                                {currentTier === 'pro'
                                  ? `Gia hạn Pro (${activeCycleMeta.label})`
                                  : `Nâng cấp Pro · ${formatVnd(proPlan.amount)}`}
                              </span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </>
                          )}
                        </button>
                        <p className="text-[10.5px] text-[#6E6259] text-center mt-2 font-semibold">
                          Kích hoạt tự động sau 3 giây · VietQR PayOS
                        </p>
                      </>
                    ) : (
                      <>
                        <a
                          href={SUPPORT_FACEBOOK_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => copyPlanContactNote(proPlan)}
                          className="w-full h-11 rounded-full bg-[#D95D39] hover:bg-[#C24D2B] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>Liên hệ ngay</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
                        </a>
                        <p className="text-[10.5px] text-[#6E6259] text-center mt-2 font-semibold">
                          Hỗ trợ &amp; kích hoạt qua Fanpage Facebook ·{' '}
                          <a
                            href={SUPPORT_ZALO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => copyPlanContactNote(proPlan)}
                            className="underline hover:text-[#3D352E]"
                          >
                            Hoặc Zalo
                          </a>
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-[#E6C7A8] my-5" />

                <div className="space-y-3 flex-1">
                  <p className="text-xs font-black text-[#D95D39] uppercase tracking-wide">
                    Mở khóa cùng HiVocab Pro:
                  </p>
                  <ul className="space-y-2.5">
                    {PRO_FEATURES.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs font-bold text-[#3D352E] leading-snug">
                        <span className="w-5 h-5 rounded-full bg-[#FBECE7] border border-[#D95D39]/45 text-[#D95D39] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[2.75]" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>

              {/* ── CARD 3: PREMIUM (SOFT LAVENDER CRAYON CARD) ── */}
              <article
                className={`relative rounded-3xl bg-[#FFFDF9] p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  emphasizePremium
                    ? 'border-[2.5px] border-[#3D352E] shadow-[5px_6px_0px_#3D352E] lg:-translate-y-1.5 ring-4 ring-[#6B21A8]/15'
                    : 'border-2 border-[#3D352E] shadow-crayon'
                }`}
              >
                {/* Top Premium Crayon Badges */}
                <div className="absolute -top-3.5 left-5 flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#6B21A8] text-white border-2 border-[#3D352E] px-3 py-0.5 text-[11px] font-black shadow-crayonSm">
                    <InfinityIcon className="w-3.5 h-3.5" />
                    <span>KHÔNG GIỚI HẠN</span>
                  </span>
                  {premiumPlan.savingsPercent > 0 && (
                    <span className="inline-flex items-center rounded-full bg-[#F3E8FF] text-[#6B21A8] border-2 border-[#3D352E] px-2.5 py-0.5 text-[10.5px] font-black shadow-crayonSm tabular-nums">
                      -{premiumPlan.savingsPercent}%
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 pt-1 pb-4">
                    <CrayonTierTile tier="premium" />
                    {(currentTier === 'premium' || currentTier === 'lifetime') && (
                      <span className="px-2.5 py-1 rounded-full bg-[#F3E8FF] text-[#6B21A8] border-[1.5px] border-[#3D352E] text-[10.5px] font-black uppercase tracking-wide">
                        Đang sử dụng
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-heading font-black text-[#3D352E] tracking-tight">
                      HiVocab Premium
                    </h3>
                    <Crown className="w-4 h-4 text-[#6B21A8] shrink-0" />
                  </div>
                  <p className="text-xs font-semibold text-[#6E6259] mt-1 min-h-[2.25rem]">
                    Mở khóa 100% không giới hạn AI, từ vựng &amp; video YouTube cho người học chuyên sâu.
                  </p>

                  {/* Dynamic Price Block */}
                  <div className="mt-4 rounded-2xl bg-[#FAF5FF] border-[1.5px] border-[#DEC8F5] p-3.5">
                    <div className="flex items-baseline gap-1 text-[#3D352E]">
                      <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-[#6B21A8]">
                        {formatVndNumber(premiumPlan.monthlyEquivalent)}
                      </span>
                      <span className="text-base font-black text-[#3D352E]">₫</span>
                      <span className="text-xs font-bold text-[#6E6259] ml-0.5">/ tháng</span>
                    </div>

                    <div className="mt-1.5 min-h-[2.25rem] space-y-1">
                      {premiumPlan.months > 1 ? (
                        <>
                          <div className="flex items-center gap-2 flex-wrap text-xs tabular-nums">
                            <span className="font-black text-[#3D352E]">
                              Tổng: {formatVnd(premiumPlan.amount)}
                            </span>
                            <span className="line-through text-[#8C7E71] font-semibold">
                              {formatVnd(premiumPlan.originalAmount)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-[#F3E8FF] text-[#6B21A8] border border-[#6B21A8]/25 font-black text-[10.5px]">
                              -{premiumPlan.savingsPercent}% ({formatVnd(premiumPlan.savingsAmount)})
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-[#6E6259]">
                            {premiumPlan.periodNote}
                          </p>
                        </>
                      ) : (
                        <p className="text-[11px] font-bold text-[#6E6259]">
                          Thanh toán 69.000 ₫ mỗi 30 ngày · Toàn quyền không giới hạn
                        </p>
                      )}
                    </div>
                  </div>

                  {/* CTA */}
                  <div className="mt-5">
                    {PAYOS_CHECKOUT_ENABLED ? (
                      <>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => handleStartCheckout(premiumPlan.id)}
                          className="w-full h-11 rounded-full bg-[#3D352E] hover:bg-[#2C2520] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#6B21A8] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          {isLoading && loadingPlanId === premiumPlan.id ? (
                            <>
                              <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                              <span>Đang tạo mã VietQR...</span>
                            </>
                          ) : (
                            <>
                              <span className="tabular-nums">
                                {currentTier === 'premium'
                                  ? `Gia hạn Premium (${activeCycleMeta.label})`
                                  : `Chọn Premium · ${formatVnd(premiumPlan.amount)}`}
                              </span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </>
                          )}
                        </button>
                        <p className="text-[10.5px] text-[#6E6259] text-center mt-2 font-semibold">
                          {currentTier === 'pro'
                            ? 'Quy đổi công bằng số ngày Pro còn dư khi nâng cấp'
                            : 'Kích hoạt tự động sau 3 giây · VietQR PayOS'}
                        </p>
                      </>
                    ) : (
                      <>
                        <a
                          href={SUPPORT_FACEBOOK_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => copyPlanContactNote(premiumPlan)}
                          className="w-full h-11 rounded-full bg-[#3D352E] hover:bg-[#2C2520] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#6B21A8] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>Liên hệ ngay</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
                        </a>
                        <p className="text-[10.5px] text-[#6E6259] text-center mt-2 font-semibold">
                          {currentTier === 'pro' ? 'Quy đổi số ngày Pro còn dư · ' : ''}
                          Hỗ trợ qua Fanpage Facebook ·{' '}
                          <a
                            href={SUPPORT_ZALO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => copyPlanContactNote(premiumPlan)}
                            className="underline hover:text-[#3D352E]"
                          >
                            Hoặc Zalo
                          </a>
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <div className="border-t-2 border-dashed border-[#DEC8F5] my-5" />

                <div className="space-y-3 flex-1">
                  <p className="text-xs font-black text-[#6B21A8] uppercase tracking-wide">
                    Đặc quyền không giới hạn:
                  </p>
                  <ul className="space-y-2.5">
                    {PREMIUM_FEATURES.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs font-bold text-[#3D352E] leading-snug">
                        <span className="w-5 h-5 rounded-full bg-[#F3E8FF] border border-[#6B21A8]/35 text-[#6B21A8] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[2.75]" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>

            {/* Error alert */}
            {errorMessage && (
              <div className="p-4 rounded-2xl bg-[#FDECE8] border-2 border-[#3D352E] shadow-crayonSm text-[#B53D2A] text-xs font-bold flex items-center gap-2.5 max-w-xl mx-auto">
                <AlertTriangle className="w-4 h-4 text-[#D95D39] shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Trust Footer */}
            <div className="pt-3 border-t-2 border-dashed border-[#DECDBB] text-center text-xs text-[#6E6259] space-y-2">
              <div className="flex items-center justify-center gap-3 sm:gap-5 flex-wrap font-semibold">
                {PAYOS_CHECKOUT_ENABLED ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#4D6B53]" />
                      Cổng thanh toán PayOS VietQR bảo mật
                    </span>
                    <span>·</span>
                    <span>Kích hoạt tài khoản tự động 24/7 trong 30 giây</span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#4D6B53]" />
                      Hỗ trợ &amp; kích hoạt gói trực tiếp qua Fanpage Facebook
                    </span>
                    <span>·</span>
                    <span>Không thu tiền tự động trên website</span>
                  </>
                )}
                <span>·</span>
                <span className="text-[#4D6B53] font-black">
                  Hoàn tiền trong 05 ngày làm việc nếu phát sinh lỗi
                </span>
              </div>
              <p className="text-[#786F66] text-[11px] font-semibold">
                Xem chi tiết{' '}
                <a
                  href="/terms.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#3D352E] hover:text-[#D95D39] underline font-bold"
                >
                  Điều khoản dịch vụ &amp; hoàn tiền
                </a>
                {' · '}
                <a
                  href="/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#3D352E] hover:text-[#D95D39] underline font-bold"
                >
                  Chính sách bảo mật
                </a>
              </p>
            </div>
          </div>
        )}

        {/* ── VIEW 2: VIETQR CHECKOUT (chỉ mở khi PAYOS_CHECKOUT_ENABLED = true) ── */}
        {PAYOS_CHECKOUT_ENABLED && view === 'checkout' && orderData && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b-2 border-dashed border-[#DECDBB]">
              <button
                type="button"
                onClick={() => setView('selection')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white hover:bg-[#EFE7DA] border-2 border-[#3D352E] shadow-crayonSm text-xs font-black text-[#3D352E] transition-all cursor-pointer"
              >
                <span>←</span>
                <span>Quay lại chọn gói</span>
              </button>
              <div className="text-right">
                <span className="text-xs text-[#6E6259] font-semibold">Đơn hàng:</span>{' '}
                <span className="text-xs font-black text-[#3D352E]">
                  {activeCheckoutPlan?.name}
                </span>
              </div>
            </div>

            <div className="bg-[#FFFDF9] rounded-3xl border-2 border-[#3D352E] shadow-crayon p-6 sm:p-8 flex flex-col md:flex-row items-center gap-8">
              {(() => {
                const qrImageSrc = getQrImageUrl(orderData, activeCheckoutPlan?.amount);
                if (qrImageSrc) {
                  return (
                    <div className="flex flex-col items-center gap-3 shrink-0">
                      <div className="p-3 bg-white rounded-2xl border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center">
                        <img
                          src={qrImageSrc}
                          alt="VietQR PayOS"
                          className="w-52 h-52 sm:w-56 sm:h-56 object-contain rounded-lg"
                        />
                      </div>
                      {/^https:\/\//i.test(String(orderData.checkoutUrl || '')) && (
                        <a
                          href={orderData.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#4D6B53] hover:text-[#3D352E] font-black transition-colors cursor-pointer"
                        >
                          <span>Mở trang thanh toán PayOS</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  );
                }
                return null;
              })()}

              <div className="flex-1 space-y-4 w-full text-xs">
                <div>
                  <h3 className="text-lg font-heading font-black text-[#3D352E]">
                    Quét mã kích hoạt {activeCheckoutPlan?.tier === 'premium' ? 'PREMIUM' : 'PRO'}
                  </h3>
                  <p className="text-[#6E6259] text-xs mt-0.5 font-semibold">
                    Mở ứng dụng ngân hàng bất kỳ để quét mã QR chuyển khoản tự động.
                  </p>
                </div>

                <div className="bg-[#FAF5EB] rounded-2xl p-4 border-[1.5px] border-[#E3D7C5] space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[#6E6259] font-semibold">Số tiền:</span>
                    <span className="text-sm font-black text-[#D95D39] tabular-nums">
                      {formatVnd(activeCheckoutPlan?.amount)}
                    </span>
                  </div>

                  {orderData.accountNumber && (
                    <>
                      <div className="flex justify-between items-center">
                        <span className="text-[#6E6259] font-semibold">Ngân hàng:</span>
                        <span className="font-bold text-[#3D352E]">
                          {orderData.bin === '970422' || !orderData.bin ? 'MBBank (Quân Đội)' : 'VietQR'}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-[#6E6259] font-semibold">Số tài khoản:</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#3D352E]">{orderData.accountNumber}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(orderData.accountNumber, 'acc')}
                            className="p-1 rounded hover:bg-[#EFE7DA] text-[#6E6259] hover:text-[#3D352E] transition-colors cursor-pointer"
                            title="Sao chép"
                          >
                            {copiedField === 'acc' ? <Check className="w-3.5 h-3.5 text-[#4D6B53]" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {orderData.accountName && (
                        <div className="flex justify-between items-center">
                          <span className="text-[#6E6259] font-semibold">Chủ tài khoản:</span>
                          <span className="font-bold text-[#3D352E] uppercase">
                            {orderData.accountName}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex justify-between items-center">
                    <span className="text-[#6E6259] font-semibold">Nội dung CK:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#3D352E]">
                        {orderData.description || `HV${orderData.orderCode}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(orderData.description || `HV${orderData.orderCode}`, 'desc')}
                        className="p-1 rounded hover:bg-[#EFE7DA] text-[#6E6259] hover:text-[#3D352E] transition-colors cursor-pointer"
                        title="Sao chép"
                      >
                        {copiedField === 'desc' ? <Check className="w-3.5 h-3.5 text-[#4D6B53]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 p-3 rounded-xl bg-[#E3EDE2] border border-[#4D6B53]/40 text-[#2C4F20] text-xs font-bold">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600"></span>
                  </span>
                  <span>Đang tự động lắng nghe thanh toán... (Tự kích hoạt trong 3 giây)</span>
                </div>

                <p className="text-[11px] text-[#6E6259] text-center pt-1 font-semibold">
                  Hỗ trợ đối soát &amp; cam kết hoàn tiền 100% trong 05 ngày làm việc nếu xảy ra lỗi trừ tiền.{' '}
                  <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#3D352E]">
                    Chi tiết điều khoản
                  </a>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── VIEW 3: SUCCESS VIEW ── */}
        {view === 'success' && (
          <div className="text-center py-10 max-w-md mx-auto space-y-6">
            <div
              className={`w-16 h-16 rounded-2xl border-2 border-[#3D352E] shadow-crayonSm mx-auto flex items-center justify-center ${
                activeCheckoutPlan?.tier === 'premium'
                  ? 'bg-[#F3E8FF] text-[#6B21A8]'
                  : 'bg-[#E3EDE2] text-[#4D6B53]'
              }`}
            >
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>

            <div className="space-y-2">
              <h3 className="text-2xl sm:text-3xl font-heading font-black text-[#3D352E] tracking-tight">
                Chào mừng bạn đến với {activeCheckoutPlan?.tier === 'premium' ? 'HiVocab PREMIUM' : 'HiVocab PRO'}!
              </h3>
              <p className="text-sm text-[#6E6259] font-semibold leading-relaxed">
                {activeCheckoutPlan?.tier === 'premium'
                  ? 'Tài khoản của bạn đã mở khóa toàn bộ đặc quyền không giới hạn: Chấm sâu AI, tải video YouTube, lưu từ vựng và toàn bộ kho IELTS/THPT.'
                  : 'Tài khoản của bạn đã mở khóa lưu từ vựng không giới hạn, 1.000 lượt Chấm sâu AI/ngày cùng toàn bộ kho IELTS & THPT.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-3.5 rounded-full bg-[#4D6B53] hover:bg-[#3f5844] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <span>Bắt đầu học ngay</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
        {/* ── FREE 2-MONTH PRO CONFIRMATION SUB-MODAL ── */}
        {showFreeProConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pricing-free-pro-confirm-title"
            className="fixed inset-0 z-[100001] flex items-center justify-center p-4 bg-[#3D352E]/65 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => !isClaimingFreePro && setShowFreeProConfirm(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-[#FAF5EB] border-2 border-[#382E2B] shadow-[0_6px_0px_#382E2B] p-5 sm:p-6 space-y-4 text-[#382E2B]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFF6E5] border-[1.5px] border-[#382E2B] p-1.5 shrink-0">
                    <img
                      src="/mascot/mascot_celebrating.png"
                      alt="Bé Hổ HiVocab"
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        e.currentTarget.src = '/mascot/mascot_cozy.png';
                      }}
                    />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F1E8] text-[#2C4F20] text-[10px] font-black uppercase">
                      <Gift className="w-3 h-3" />
                      <span>Miễn phí {promoMonths} tháng</span>
                    </span>
                    <h3
                      id="pricing-free-pro-confirm-title"
                      className="font-heading font-black text-base sm:text-lg text-[#382E2B] leading-snug mt-0.5"
                    >
                      Xác nhận nâng cấp Pro miễn phí?
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isClaimingFreePro}
                  onClick={() => setShowFreeProConfirm(false)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-full bg-white border border-[#E3D7C5] flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs sm:text-sm font-semibold text-[#6E6259] leading-relaxed">
                {user?.id
                  ? `Tài khoản của bạn sẽ được nâng cấp ngay lên HiVocab Pro trong ${promoMonths} tháng (60 ngày) hoàn toàn miễn phí — không cần thẻ, không tự động gia hạn.`
                  : `Đăng nhập tài khoản mới để nhận ngay ${promoMonths} tháng HiVocab Pro miễn phí (60 ngày) chỉ với 1 chạm.`}
              </p>

              {freeProError && (
                <div className="rounded-xl border border-[#D95D39]/50 bg-[#FBECE7] px-3 py-2 text-xs font-bold text-[#B43E1D]">
                  {freeProError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isClaimingFreePro}
                  onClick={() => setShowFreeProConfirm(false)}
                  className="min-h-[44px] rounded-full bg-white hover:bg-[#EFE6D6] text-[#382E2B] font-extrabold text-xs sm:text-sm border-2 border-[#382E2B] cursor-pointer transition-colors disabled:opacity-50"
                >
                  Để sau
                </button>
                <button
                  type="button"
                  disabled={isClaimingFreePro}
                  onClick={handleConfirmFreeProUpgrade}
                  className="min-h-[44px] rounded-full bg-[#4D6B53] hover:bg-[#3F5944] text-white font-black text-xs sm:text-sm border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 cursor-pointer transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  {isClaimingFreePro ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Đang mở...</span>
                    </>
                  ) : (
                    <span>{user?.id ? 'Xác nhận ngay' : 'Đăng nhập nhận'}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PricingModal;
