import React, { useState, useEffect } from 'react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { useProfileStats } from '../../hooks/useProfileStats.js';
import { getMasteryBadge } from '../../utils/masteryBadge.js';
import { CrayonProfileProCard } from '../common/CrayonProfileProCard.jsx';
import { ProfilePromoBanner } from '../common/ProfilePromoBanner.jsx';
import {
  getFSRSDesiredRetention,
  applyFSRSDesiredRetention,
  syncFSRSDesiredRetentionFromProfile,
} from '../../services/db.js';
import { FSRS_INTENSITY_PRESETS, getFSRSIntensityPreset } from '../../utils/fsrs.js';
import {
  User,
  Flame,
  PenTool,
  Lock,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  ArrowLeft,
  MessageSquare,
  Brain,
  RefreshCw,
  Sprout,
  Zap,
  ChevronRight,
  X,
  Share2,
} from 'lucide-react';
import {
  CrayonCard,
  CrayonButton,
  CrayonInput,
  CrayonSheet,
  MobileConfirmSheet,
  triggerHaptic,
} from '../ui/crayon/index.jsx';
import { StudyIdentityCardSheet } from '../common/StudyIdentityCardSheet.jsx';

export function PageProfile() {
  const { user, signOut } = useAuth();
  const { navigateTo } = useRoute();
  const { openModal } = useModal();
  const { showToast } = useToast ? useToast() : { showToast: (msg) => window.showHiToast?.(msg, 'info') };
  const { streak: streakCount, masteredCount, loading: statsLoading } = useProfileStats();

  const [fullName, setFullName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState({ text: '', isError: false });

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ text: '', isError: false });
  const [isSubmittingPw, setIsSubmittingPw] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [fsrsRetention, setFsrsRetention] = useState(() => getFSRSDesiredRetention());
  const [isUpdatingFsrs, setIsUpdatingFsrs] = useState(false);
  const [fsrsSyncInfo, setFsrsSyncInfo] = useState(null);
  const [mobileAccountSheet, setMobileAccountSheet] = useState(null); // null | 'name' | 'password'
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [identitySheetOpen, setIdentitySheetOpen] = useState(false);
  const activeFsrsPreset = getFSRSIntensityPreset(fsrsRetention);

  useEffect(() => {
    if (!user?.id) return;
    syncFSRSDesiredRetentionFromProfile().then((synced) => {
      if (synced) setFsrsRetention(synced);
    });
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      const name = user.user_metadata?.full_name || user.user_metadata?.name || '';
      setFullName(name);
      setUserEmail(user.email || '');
    }
  }, [user]);

  const masteryBadge = getMasteryBadge(masteredCount);

  const handleSelectFsrsPreset = async (preset) => {
    if (isUpdatingFsrs) return;
    setFsrsRetention(preset.retention);
    setIsUpdatingFsrs(true);
    setFsrsSyncInfo(null);
    try {
      const res = await applyFSRSDesiredRetention(preset.retention);
      setFsrsSyncInfo({
        presetName: preset.name,
        updatedCount: res.updatedCount,
        dueNowCount: res.dueNowCount,
      });
      const msg =
        res.updatedCount > 0
          ? `Đã chuyển sang ${preset.name} (${res.updatedCount} từ · ${res.dueNowCount} từ đến hạn)`
          : `Đã chọn nhịp độ ${preset.name}`;
      showToast?.(msg, 'success');
    } catch (err) {
      showToast?.(err?.message || 'Không thể cập nhật lịch ôn tập.', 'error');
    } finally {
      setIsUpdatingFsrs(false);
    }
  };

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setNameMsg({ text: 'Vui lòng nhập họ và tên.', isError: true });
      return;
    }

    setIsSavingName(true);
    setNameMsg({ text: '', isError: false });

    try {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() },
      });
      if (error) throw error;

      if (user?.id) {
        try {
          await supabase
            .from('profiles')
            .update({ full_name: fullName.trim() })
            .eq('id', user.id);
        } catch (_) {}
      }

      setNameMsg({ text: 'Đã lưu họ tên.', isError: false });
      showToast?.('Đã lưu tên hiển thị!', 'success');
    } catch (err) {
      setNameMsg({ text: err.message || 'Lỗi khi cập nhật họ tên.', isError: true });
    } finally {
      setIsSavingName(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPwMsg({ text: 'Mật khẩu tối thiểu 6 ký tự.', isError: true });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ text: 'Mật khẩu xác nhận chưa khớp.', isError: true });
      return;
    }

    setIsSubmittingPw(true);
    setPwMsg({ text: '', isError: false });

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPwMsg({ text: 'Đã đổi mật khẩu thành công.', isError: false });
      setNewPassword('');
      setConfirmPassword('');
      showToast?.('Đổi mật khẩu thành công!', 'success');
    } catch (err) {
      setPwMsg({ text: err.message || 'Có lỗi xảy ra, vui lòng thử lại.', isError: true });
    } finally {
      setIsSubmittingPw(false);
    }
  };

  const handleLogout = () => {
    triggerHaptic(8);
    setLogoutConfirmOpen(true);
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await signOut();
      setLogoutConfirmOpen(false);
      showToast?.('Đã đăng xuất.', 'info');
      navigateTo('landing');
    } catch (err) {
      showToast?.('Lỗi đăng xuất: ' + (err?.message || 'Vui lòng thử lại'), 'error');
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div
      id="page-profile"
      className="page active min-h-screen bg-[#FAF5EB] text-[#3D352E] font-quicksand selection:bg-[#D95D39] selection:text-white"
    >
      <main className="lg:pl-[var(--sidebar-w,244px)] min-h-screen pt-3 sm:pt-4 hi-mobile-pb lg:pb-12 px-4 sm:px-6 lg:px-8 flex flex-col pwa-safe-top">
        <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col gap-4 sm:gap-5 fade-in">
          {/* Minimal Crayon Header (No redundant Back button on mobile root tab) */}
          <header className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:pt-2">
            <div className="flex items-center gap-3">
              <CrayonButton
                variant="outline"
                size="sm"
                onClick={() => navigateTo('dashboard')}
                className="hidden lg:inline-flex min-h-[36px] px-3 py-1.5 gap-1.5 hover:bg-[#EFE7DA]"
                aria-label="Về trang chủ"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Trang chủ</span>
              </CrayonButton>

              <h1 className="text-[22px] sm:text-2xl font-black text-[#382E2B] font-heading tracking-tight">
                Hồ sơ &amp; Cài đặt
              </h1>
            </div>

            <CrayonButton
              variant="outline"
              size="sm"
              onClick={() =>
                openModal('bugReport', {
                  initialType: 'feedback',
                  feature: 'Cài đặt & Hồ sơ',
                  title: 'Góp ý phát triển HiVocab',
                })
              }
              className="min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 gap-1.5 hover:bg-[#EFE7DA]"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#382E2B] shrink-0" />
              <span>Góp ý</span>
            </CrayonButton>
          </header>

          {/* Compact Profile Identity Card */}
          <CrayonCard
            as="section"
            variant="elevated"
            padding="lg"
            className="bg-[#FFFDF9]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0 overflow-hidden">
                  {user?.user_metadata?.avatar_url ? (
                    <img
                      src={user.user_metadata.avatar_url}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-8 h-8 text-[#3D352E]" />
                  )}
                </div>

                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-black text-[#3D352E] font-heading truncate">
                    {fullName || userEmail.split('@')[0] || 'Bạn học HiVocab'}
                  </h2>
                  <p className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">
                    {userEmail || 'Chưa liên kết email'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FBECE7] border border-[#D95D39]/35 sm:border-2 sm:border-[#382E2B] sm:shadow-crayonSm text-xs font-black text-[#D95D39] tabular-nums">
                  <Flame className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
                  <span>{statsLoading ? '…' : `${streakCount} ngày`}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F1E8] border border-[#4D6B53]/35 sm:border-2 sm:border-[#382E2B] sm:shadow-crayonSm text-xs font-black text-[#4D6B53]">
                  <span>{statsLoading ? '…' : `${masteryBadge.emoji} ${masteryBadge.name}`}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setIdentitySheetOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-full bg-[#FFF7E8] border border-[#D98A1C]/45 sm:border-2 sm:border-[#382E2B] text-xs font-bold text-[#92400E] active:scale-95 transition-transform cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />
                  <span>Thẻ học tập</span>
                </button>
              </div>
            </div>
          </CrayonCard>

          {/* Optional Promo Banner (only if unclaimed) */}
          <ProfilePromoBanner />

          {/* Membership Card */}
          <CrayonProfileProCard />

          {/* Main Settings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* 1. FSRS-6 Study Intensity */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="bg-[#FFFDF9] md:col-span-2 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-[#DECDBB]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E3EDE2] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
                    <Brain className="w-4 h-4 text-[#4D6B53]" />
                  </div>
                  <h3 className="font-black text-base text-[#3D352E] font-heading">
                    Nhịp độ ôn tập (FSRS-6)
                  </h3>
                </div>

                <CrayonButton
                  variant="outline"
                  size="sm"
                  onClick={() => openModal('srsExplainer')}
                  className="min-h-[32px] px-3 py-1 text-xs bg-[#FAF5EB] hover:bg-[#EFE7DA]"
                >
                  Tìm hiểu
                </CrayonButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {FSRS_INTENSITY_PRESETS.map((preset) => {
                  const isActive = activeFsrsPreset.id === preset.id;
                  const theme =
                    preset.id === 'easy'
                      ? {
                          iconBg: 'bg-[#4D6B53]',
                          activeBg: 'bg-[#E3EDE2]',
                          Icon: Sprout,
                          dailyLoad: '~10–15 từ/ngày',
                        }
                      : preset.id === 'hard'
                      ? {
                          iconBg: 'bg-[#D95D39]',
                          activeBg: 'bg-[#FBECE7]',
                          Icon: Flame,
                          dailyLoad: '~40+ từ/ngày · Thi cử',
                        }
                      : {
                          iconBg: 'bg-[#D98A1C]',
                          activeBg: 'bg-[#FFE8C2]',
                          Icon: Zap,
                          dailyLoad: '~20–30 từ/ngày · Khuyên dùng',
                        };
                  const PresetIcon = theme.Icon;

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={isUpdatingFsrs}
                      data-testid={`fsrs-preset-${preset.id}`}
                      onClick={() => {
                        triggerHaptic(8);
                        handleSelectFsrsPreset(preset);
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 disabled:opacity-65 ${
                        isActive
                          ? `${theme.activeBg} border-[#3D352E] shadow-crayon -translate-y-0.5`
                          : 'bg-[#FAF5EB] hover:bg-white border-[#3D352E]/30 text-[#6E6259]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-8 h-8 rounded-xl ${theme.iconBg} text-white flex items-center justify-center shrink-0 border-2 border-[#3D352E] shadow-crayonSm`}
                          >
                            <PresetIcon className="w-4 h-4" />
                          </span>
                          <div>
                            <div className="font-heading font-black text-sm text-[#3D352E] leading-tight">
                              {preset.name}
                            </div>
                            <div className="text-[11px] font-bold text-[#6E6259]">
                              {theme.dailyLoad}
                            </div>
                          </div>
                        </div>

                        {isActive && (
                          <span className="w-5 h-5 rounded-full bg-[#3D352E] text-white flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-[#554D42] leading-snug">
                        {preset.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="px-3.5 py-2 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] text-xs font-semibold text-[#554D42] flex items-center gap-2">
                {isUpdatingFsrs ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-[#4D6B53] animate-spin shrink-0" />
                    <span>Đang đồng bộ lịch ôn...</span>
                  </>
                ) : fsrsSyncInfo ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4D6B53] shrink-0" />
                    <span>
                      Đã áp dụng <strong>{fsrsSyncInfo.presetName}</strong> ({fsrsSyncInfo.updatedCount} từ ·{' '}
                      <strong className="text-[#D95D39]">{fsrsSyncInfo.dueNowCount}</strong> đến hạn)
                    </span>
                  </>
                ) : (
                  <span>
                    Đang dùng: <strong>{activeFsrsPreset.name}</strong> ({activeFsrsPreset.summary})
                  </span>
                )}
              </div>
            </CrayonCard>

            {/* Mobile Native Inset Grouped Account & Security Rows (<md) */}
            <section className="md:hidden space-y-2">
              <div className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#6E6259]">
                Tài khoản &amp; Bảo mật
              </div>
              <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75">
                <button
                  type="button"
                  onClick={() => {
                    setNameMsg({ text: '', isError: false });
                    setMobileAccountSheet('name');
                  }}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F5EFE3] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#FFE8C2] text-[#8C5311] flex items-center justify-center shrink-0">
                      <PenTool className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#382E2B]">Tên hiển thị</div>
                      <div className="text-xs font-semibold text-[#6E6259] truncate">{fullName || userEmail || 'Chưa đặt tên'}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A5988C] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPwMsg({ text: '', isError: false });
                    setMobileAccountSheet('password');
                  }}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left active:bg-[#F5EFE3] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[#EAF4FB] text-[#2A7BA0] flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#382E2B]">Đổi mật khẩu</div>
                      <div className="text-xs font-semibold text-[#6E6259] truncate">Cập nhật mật khẩu đăng nhập</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#A5988C] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="w-full min-h-[54px] px-4 py-3 flex items-center gap-3 text-left text-sm font-extrabold text-[#D95D39] active:bg-[#FBECE7] cursor-pointer disabled:opacity-50"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FBECE7] text-[#D95D39] flex items-center justify-center shrink-0">
                    <LogOut className="w-4 h-4" />
                  </span>
                  <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
                </button>
              </div>
            </section>

            {/* 2. Display Name & Email (Desktop >=md) */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="hidden md:flex bg-[#FFFDF9] flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b-2 border-dashed border-[#DECDBB] mb-4">
                  <div className="w-8 h-8 rounded-xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
                    <PenTool className="w-4 h-4 text-[#8C5311]" />
                  </div>
                  <h3 className="font-black text-base text-[#3D352E] font-heading">
                    Thông tin tài khoản
                  </h3>
                </div>

                <form onSubmit={handleSaveName} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-extrabold text-[#3D352E] mb-1.5">
                      Họ và tên
                    </label>
                    <CrayonInput
                      type="text"
                      pill={false}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nhập họ và tên..."
                      className="rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm shadow-crayonSm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-[#3D352E] mb-1.5">
                      Email
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={userEmail}
                        disabled
                        className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#FAF5EB] rounded-2xl border-2 border-[#3D352E]/30 font-bold text-[#6E6259] cursor-not-allowed pr-9"
                      />
                      <Lock className="w-3.5 h-3.5 text-[#6E6259] absolute right-3.5 top-1/2 -translate-y-1/2 shrink-0 pointer-events-none" />
                    </div>
                  </div>

                  {nameMsg.text && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border-2 ${
                        nameMsg.isError
                          ? 'bg-[#FBECE7] text-[#C85A3F] border-[#D95D39]'
                          : 'bg-[#E3EDE2] text-[#355A3B] border-[#4D6B53]'
                      }`}
                    >
                      {nameMsg.isError ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{nameMsg.text}</span>
                    </div>
                  )}

                  <CrayonButton
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSavingName}
                    className="w-full font-heading"
                  >
                    <span>{isSavingName ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                  </CrayonButton>
                </form>
              </div>
            </CrayonCard>

            {/* 3. Password (Desktop >=md) */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="hidden md:flex bg-[#FFFDF9] flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b-2 border-dashed border-[#DECDBB] mb-4">
                  <div className="w-8 h-8 rounded-xl bg-[#E6F3FB] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-[#2A7BA0]" />
                  </div>
                  <h3 className="font-black text-base text-[#3D352E] font-heading">
                    Đổi mật khẩu
                  </h3>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-extrabold text-[#3D352E] mb-1.5">
                      Mật khẩu mới
                    </label>
                    <CrayonInput
                      type="password"
                      pill={false}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm shadow-crayonSm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-[#3D352E] mb-1.5">
                      Xác nhận mật khẩu
                    </label>
                    <CrayonInput
                      type="password"
                      pill={false}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      className="rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm shadow-crayonSm"
                    />
                  </div>

                  {pwMsg.text && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border-2 ${
                        pwMsg.isError
                          ? 'bg-[#FBECE7] text-[#C85A3F] border-[#D95D39]'
                          : 'bg-[#E3EDE2] text-[#355A3B] border-[#4D6B53]'
                      }`}
                    >
                      {pwMsg.isError ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{pwMsg.text}</span>
                    </div>
                  )}

                  <CrayonButton
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={isSubmittingPw}
                    className="w-full font-heading"
                  >
                    <span>{isSubmittingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}</span>
                  </CrayonButton>
                </form>
              </div>
            </CrayonCard>

            {/* 4. Compact Logout Bar (Desktop >=md; mobile uses Inset Grouped row above) */}
            <CrayonCard
              as="section"
              variant="elevated"
              padding="md"
              className="hidden md:flex bg-[#FFF9F7] md:col-span-2 flex-col sm:flex-row items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex items-center gap-3 text-center sm:text-left">
                <div className="w-9 h-9 rounded-xl bg-[#FBECE7] border-2 border-[#3D352E] shadow-crayonSm flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4 text-[#D95D39]" />
                </div>
                <div>
                  <h4 className="font-black text-sm text-[#3D352E] font-heading">
                    Đăng xuất
                  </h4>
                  <p className="text-xs text-[#6E6259] font-semibold">
                    Tiến độ học tập đã được đồng bộ tự động.
                  </p>
                </div>
              </div>

              <CrayonButton
                variant="secondary"
                size="md"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="w-full sm:w-auto px-6 gap-2 font-heading shrink-0"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
              </CrayonButton>
            </CrayonCard>
          </div>
        </div>
        {/* Mobile Account / Password Edit Bottom Sheet */}
        <CrayonSheet
          open={Boolean(mobileAccountSheet)}
          onClose={() => setMobileAccountSheet(null)}
          labelledBy="profile-mobile-edit-sheet-title"
          className="max-w-sm px-4 pt-1 pb-5"
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
            <h2 id="profile-mobile-edit-sheet-title" className="text-base font-black text-[#382E2B]">
              {mobileAccountSheet === 'name' ? 'Thông tin tài khoản' : 'Đổi mật khẩu'}
            </h2>
            <button
              type="button"
              onClick={() => setMobileAccountSheet(null)}
              aria-label="Đóng"
              className="w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {mobileAccountSheet === 'name' && (
            <form onSubmit={handleSaveName} className="space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-[#382E2B] mb-1.5">Họ và tên</label>
                <CrayonInput
                  type="text"
                  pill={false}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nhập họ và tên..."
                  className="rounded-2xl px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#382E2B] mb-1.5">Email</label>
                <input
                  type="email"
                  value={userEmail}
                  disabled
                  className="w-full px-3.5 py-2.5 text-base bg-[#F5EFE3] rounded-2xl border border-[#E3D7C5] font-bold text-[#6E6259]"
                />
              </div>
              {nameMsg.text && (
                <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${nameMsg.isError ? 'bg-[#FBECE7] text-[#D95D39] border-[#D95D39]' : 'bg-[#E8F1E8] text-[#4D6B53] border-[#4D6B53]'}`}>
                  <span>{nameMsg.text}</span>
                </div>
              )}
              <CrayonButton type="submit" variant="primary" size="md" disabled={isSavingName} className="w-full">
                {isSavingName ? 'Đang lưu...' : 'Lưu thay đổi'}
              </CrayonButton>
            </form>
          )}

          {mobileAccountSheet === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-[#382E2B] mb-1.5">Mật khẩu mới</label>
                <CrayonInput
                  type="password"
                  pill={false}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="rounded-2xl px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#382E2B] mb-1.5">Xác nhận mật khẩu</label>
                <CrayonInput
                  type="password"
                  pill={false}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="rounded-2xl px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              {pwMsg.text && (
                <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${pwMsg.isError ? 'bg-[#FBECE7] text-[#D95D39] border-[#D95D39]' : 'bg-[#E8F1E8] text-[#4D6B53] border-[#4D6B53]'}`}>
                  <span>{pwMsg.text}</span>
                </div>
              )}
              <CrayonButton type="submit" variant="primary" size="md" disabled={isSubmittingPw} className="w-full">
                {isSubmittingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </CrayonButton>
            </form>
          )}
        </CrayonSheet>

        {/* Native Bottom Sheet Logout Confirmation (replaces window.confirm) */}
        <MobileConfirmSheet
          open={logoutConfirmOpen}
          onClose={() => setLogoutConfirmOpen(false)}
          onConfirm={confirmLogout}
          title="Đăng xuất khỏi HiVocab?"
          description="Tiến độ FSRS-6 và chuỗi ngày của bạn đã được đồng bộ an toàn trên đám mây."
          confirmLabel="Đăng xuất"
          cancelLabel="Ở lại"
          tone="danger"
          loading={isLoggingOut}
        />

        {/* Vanity Mirror: Shareable Crayon Study Identity Card */}
        <StudyIdentityCardSheet
          open={identitySheetOpen}
          onClose={() => setIdentitySheetOpen(false)}
          displayName={fullName || userEmail.split('@')[0] || 'Bạn học HiVocab'}
          streak={streakCount}
          masteredCount={masteredCount}
        />
      </main>
    </div>
  );
}

export default PageProfile;
