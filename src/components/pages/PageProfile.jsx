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
import { User, Sparkles, Flame, PenTool, Lock, AlertTriangle, CheckCircle2, LogOut, ArrowRight, MessageSquare, BookOpen, Brain, RefreshCw } from 'lucide-react';
import { CrayonCard, CrayonButton, CrayonChip, CrayonInput } from '../ui/crayon/index.jsx';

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

  // Password fields
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ text: '', isError: false });
  const [isSubmittingPw, setIsSubmittingPw] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // FSRS-6 SRS Intensity Setting (Easy / Medium / Hard)
  const [fsrsRetention, setFsrsRetention] = useState(() => getFSRSDesiredRetention());
  const [isUpdatingFsrs, setIsUpdatingFsrs] = useState(false);
  const [fsrsSyncInfo, setFsrsSyncInfo] = useState(null);
  const activeFsrsPreset = getFSRSIntensityPreset(fsrsRetention);

  useEffect(() => {
    if (!user?.id) return;
    syncFSRSDesiredRetentionFromProfile().then((synced) => {
      if (synced) setFsrsRetention(synced);
    });
  }, [user?.id]);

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
          ? `Đã chuyển sang ${preset.name} và cập nhật lịch cho ${res.updatedCount} từ (${res.dueNowCount} từ đến hạn ôn ngay)!`
          : `Đã chuyển nhịp độ ôn tập sang ${preset.name}!`;
      showToast?.(msg, 'success');
    } catch (err) {
      showToast?.(err?.message || 'Không thể cập nhật lịch ôn tập lúc này.', 'error');
    } finally {
      setIsUpdatingFsrs(false);
    }
  };

  // Library Layout Setting ('shelf' | 'folders')
  const [libraryLayout, setLibraryLayout] = useState(() => {
    try {
      return localStorage.getItem('hivocab_library_layout') || 'shelf';
    } catch {
      return 'shelf';
    }
  });

  const handleSelectLibraryLayout = (layout) => {
    setLibraryLayout(layout);
    try {
      localStorage.setItem('hivocab_library_layout', layout);
      window.dispatchEvent(new Event('storage'));
    } catch (_) {}
    showToast?.(
      `Đã chuyển chế độ thư viện sang: ${layout === 'shelf' ? 'Giá Sách Gỗ (Kệ 3D)' : 'Tủ Folder Sáp Màu'}`,
      'success'
    );
  };

  // Load user data
  useEffect(() => {
    if (user) {
      const name = user.user_metadata?.full_name || user.user_metadata?.name || '';
      setFullName(name);
      setUserEmail(user.email || '');
    }
  }, [user]);

  const masteryBadge = getMasteryBadge(masteredCount);

  // Update Name
  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setNameMsg({ text: 'Vui lòng nhập họ và tên!', isError: true });
      return;
    }

    setIsSavingName(true);
    setNameMsg({ text: '', isError: false });

    try {
      const { error } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() },
      });
      if (error) throw error;

      // Also try updating profiles table if available
      if (user?.id) {
        try {
          await supabase
            .from('profiles')
            .update({ full_name: fullName.trim() })
            .eq('id', user.id);
        } catch (_) {}
      }

      setNameMsg({ text: 'Cập nhật họ tên thành công!', isError: false });
      if (showToast) showToast('Đã lưu tên hiển thị mới!', 'success');
    } catch (err) {
      setNameMsg({ text: err.message || 'Lỗi khi cập nhật họ tên.', isError: true });
    } finally {
      setIsSavingName(false);
    }
  };

  // Change Password
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPwMsg({ text: 'Mật khẩu phải có ít nhất 6 ký tự!', isError: true });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ text: 'Mật khẩu xác nhận không trùng khớp!', isError: true });
      return;
    }

    setIsSubmittingPw(true);
    setPwMsg({ text: '', isError: false });

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPwMsg({ text: 'Đổi mật khẩu thành công! Hãy ghi nhớ mật khẩu mới nhé.', isError: false });
      setNewPassword('');
      setConfirmPassword('');
      if (showToast) showToast('Đổi mật khẩu thành công!', 'success');
    } catch (err) {
      setPwMsg({ text: err.message || 'Có lỗi xảy ra, vui lòng thử lại.', isError: true });
    } finally {
      setIsSubmittingPw(false);
    }
  };

  // Logout
  const handleLogout = async () => {
    if (window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi tài khoản HiVocab?')) {
      setIsLoggingOut(true);
      try {
        await signOut();
        if (showToast) showToast('Đã đăng xuất tài khoản thành công!', 'info');
        navigateTo('landing');
      } catch (err) {
        alert('Lỗi đăng xuất: ' + (err.message || 'Vui lòng thử lại'));
      } finally {
        setIsLoggingOut(false);
      }
    }
  };

  return (
    <div id="page-profile" className="page active min-h-screen bg-[#FAF5EB] text-[#3D352E] selection:bg-[#DE5D53] selection:text-white">
      <main className="lg:pl-[var(--sidebar-w,244px)] min-h-screen pt-4 pb-28 lg:pb-12 px-4 sm:px-6 lg:px-8 flex flex-col pwa-safe-top">
        <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col gap-5 fade-in">
          
          {/* Breadcrumbs & Header Bar */}
          <header className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold">
                <CrayonButton
                  variant="outline"
                  size="sm"
                  onClick={() => navigateTo('dashboard')}
                  className="min-h-[34px] px-3 py-1.5 gap-1.5 hover:bg-[#FAEBE1]"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path d="M10 19l-7-7m0 0l7-7m-7 7h18" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
                  </svg>
                  <span>Về trang chủ</span>
                </CrayonButton>
                <span className="text-[#786F66]">/</span>
                <span className="text-[#786F66]">Tài khoản</span>
                <span className="text-[#786F66]">/</span>
                <span className="text-[#DE5D53] font-black">Hồ sơ cá nhân</span>
              </div>

              <div className="flex items-center gap-2">
                <CrayonButton
                  variant="outline"
                  size="sm"
                  onClick={() => openModal('bugReport', {
                    initialType: 'feedback',
                    feature: 'Hồ sơ cá nhân',
                    title: 'Góp ý phát triển HiVocab',
                  })}
                  className="min-h-[34px] px-3.5 py-1.5 gap-1.5 hover:bg-[#FAEBE1]"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#3D352E] shrink-0" />
                  <span>Góp ý</span>
                </CrayonButton>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <User className="w-10 h-10 text-[#557A46] shrink-0" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#3D352E] font-heading tracking-tight">
                    Hồ sơ học viên
                  </h1>
                  <CrayonChip tone="primary" className="rounded-full">
                    BÀN HỌC TẬP
                  </CrayonChip>
                </div>
                <p className="text-xs text-[#786F66] font-medium mt-0.5">
                  Quản lý thông tin học tập, mật khẩu và an toàn tài khoản HiVocab của bạn.
                </p>
              </div>
            </div>
          </header>

          {/* Hero Profile Card */}
          <CrayonCard as="section" variant="elevated" padding="lg" className="bg-gradient-to-r from-white via-white to-[#FAF5EB] relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-[#FDE8DF] rounded-full blur-2xl opacity-60 pointer-events-none"></div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
              
              {/* Avatar Pill */}
              <div className="relative shrink-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] flex items-center justify-center text-4xl sm:text-5xl font-black">
                  {user?.user_metadata?.avatar_url ? (
                    <img
                      src={user.user_metadata.avatar_url}
                      alt="Avatar"
                      className="w-full h-full rounded-3xl object-cover"
                    />
                  ) : (
                    <User className="w-10 h-10 text-[#3D352E]" />
                  )}
                </div>
                <span className="absolute bottom-1 right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white shadow-xs" title="Đang trực tuyến"></span>
                <Sparkles className="w-5 h-5 text-amber-400 absolute -top-2 -left-2 shrink-0 pointer-events-none" />
              </div>

              {/* Info Block */}
              <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#3D352E] font-heading truncate">
                      {fullName || userEmail.split('@')[0] || 'Bạn học HiVocab'}
                    </h2>
                    <p className="text-xs font-semibold text-[#786F66] truncate mt-0.5">
                      {userEmail || 'Chưa liên kết email'}
                    </p>
                  </div>

                  <div className="flex items-center justify-center sm:justify-end gap-2">
                    <CrayonChip tone="coral" className="gap-1.5 px-3 py-1.5 shadow-xs">
                      <Flame className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                      <span>{statsLoading ? '…' : `${streakCount} ngày giữ lửa`}</span>
                    </CrayonChip>
                    <CrayonChip tone="neutral" className="bg-[#FAF5EB] px-3 py-1.5">
                      {statsLoading ? 'Đang cập nhật…' : masteryBadge.name}
                    </CrayonChip>
                  </div>
                </div>

                {/* Badges Strip */}
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2 text-xs font-bold text-[#786F66]">
                  <span className="bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] px-3 py-1 rounded-full flex items-center gap-1.5 text-[#3D352E]">
                    {statsLoading ? '⏳ Đang cập nhật huy hiệu…' : `${masteryBadge.emoji} Huy hiệu: ${masteryBadge.name}`}
                  </span>
                </div>
              </div>
            </div>
          </CrayonCard>
 
          {/* Collapsed Social Promo Gift Card (only shown if skipped & unclaimed) */}
          <ProfilePromoBanner />

          {/* Crayon Pro Subscription Card */}
          <CrayonProfileProCard className="mt-2" />

          {/* Settings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {/* Card: FSRS-6 SRS Intensity Setting (Easy / Medium / Hard) — Simple & Instant */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="flex flex-col justify-between md:col-span-2">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b-2 border-dashed border-[#3D352E]/15">
                  <div className="flex items-center gap-2.5">
                    <Brain className="w-5 h-5 text-[#557A46] shrink-0" />
                    <div>
                      <h3 className="font-bold text-base text-[#3D352E] font-heading">
                        Nhịp độ ôn tập (FSRS-6)
                      </h3>
                      <p className="text-xs text-[#786F66] mt-0.5 font-medium">
                        Khi đổi mức, toàn bộ từ vựng của bạn sẽ tự động đổi sang lịch ôn mới ngay lập tức.
                      </p>
                    </div>
                  </div>
                  <CrayonButton
                    variant="outline"
                    size="sm"
                    onClick={() => openModal('srsExplainer')}
                    className="min-h-[30px] text-[11px] text-[#557A46] bg-[#EAF5E4] hover:bg-[#dcead4] px-3 py-1"
                  >
                    Chi tiết FSRS-6
                  </CrayonButton>
                </div>

                {/* Simple Segmented 3-Mode Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {FSRS_INTENSITY_PRESETS.map((preset) => {
                    const isActive = activeFsrsPreset.id === preset.id;
                    const theme =
                      preset.id === 'easy'
                        ? { iconBg: 'bg-[#557A46]', emoji: '🌿', activeBg: 'bg-[#EAF5E4]' }
                        : preset.id === 'hard'
                          ? { iconBg: 'bg-[#DE5D53]', emoji: '🔥', activeBg: 'bg-[#FDEEE9]' }
                          : { iconBg: 'bg-[#D98A1C]', emoji: '⚡', activeBg: 'bg-[#FEF3C7]' };

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isUpdatingFsrs}
                        data-testid={`fsrs-preset-${preset.id}`}
                        onClick={() => handleSelectFsrsPreset(preset)}
                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 disabled:opacity-65 ${
                          isActive
                            ? `${theme.activeBg} border-[#3D352E] shadow-[0_4px_0px_#3D352E] -translate-y-0.5`
                            : 'bg-[#FAF5EB] hover:bg-white border-[#3D352E]/25 text-[#786F66]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-9 h-9 rounded-xl ${theme.iconBg} text-white flex items-center justify-center text-base shrink-0 border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]`}
                            >
                              {theme.emoji}
                            </span>
                            <div>
                              <div className="font-display font-extrabold text-base text-[#3D352E] leading-tight">
                                {preset.name}
                              </div>
                              <div className="text-[11px] font-bold text-[#786F66]">
                                {preset.tagline}
                              </div>
                            </div>
                          </div>

                          {isActive && (
                            <span className="w-6 h-6 rounded-full bg-[#3D352E] text-white flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-semibold text-[#554D42] leading-snug pt-1">
                          {preset.shortDesc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Clear Active Summary / Live Recalculation Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E]/15 text-xs">
                  <div className="font-semibold text-[#554D42] flex items-center gap-2">
                    {isUpdatingFsrs ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 text-[#557A46] animate-spin shrink-0" />
                        <span>Đang cập nhật lịch ôn cho tất cả từ vựng...</span>
                      </>
                    ) : fsrsSyncInfo ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                        <span>
                          Đã áp dụng <strong>{fsrsSyncInfo.presetName}</strong> cho{' '}
                          <strong>{fsrsSyncInfo.updatedCount}</strong> từ ·{' '}
                          <strong className="text-[#DE5D53]">{fsrsSyncInfo.dueNowCount}</strong> từ cần ôn ngay
                        </span>
                      </>
                    ) : (
                      <span>
                        Đang dùng <strong>{activeFsrsPreset.name}</strong>: {activeFsrsPreset.summary}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </CrayonCard>

            {/* Card: Library Display Layout Setting */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="flex flex-col justify-between md:col-span-2">
              <div>
                <div className="flex items-center gap-2.5 pb-4 border-b-2 border-dashed border-[#3D352E]/15 mb-4">
                  <BookOpen className="w-5 h-5 text-[#3D352E] shrink-0" />
                  <div>
                    <h3 className="font-bold text-base text-[#3D352E] font-heading">
                      Giao diện Thư viện & Khóa học
                    </h3>
                    <p className="text-xs text-[#786F66] mt-0.5 font-medium">
                      Tùy chọn phong cách hiển thị danh sách sách từ vựng trên trang Thư viện.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  {/* Option 1: 3D Wooden Shelf */}
                  <button
                    type="button"
                    onClick={() => handleSelectLibraryLayout('shelf')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3.5 ${
                      libraryLayout === 'shelf'
                        ? 'bg-[#FEF3C7] border-[#3D352E] shadow-[0_4px_0px_#3D352E] -translate-y-0.5'
                        : 'bg-[#FAF5EB] hover:bg-white border-[#3D352E]/25 text-[#786F66]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-2xl bg-[#557A46] text-white flex items-center justify-center text-xl shrink-0 border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                      📚
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-extrabold text-sm text-[#3D352E]">
                          Giá Sách Gỗ (Kệ 3D)
                        </span>
                        {libraryLayout === 'shelf' && (
                          <span className="text-[10px] bg-[#557A46] text-white font-black px-2 py-0.5 rounded-full">
                            Đang chọn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#786F66] font-medium mt-1 leading-relaxed">
                        Sách xếp đứng trên kệ gỗ cổ kính, hiệu ứng gáy sách 3D chân thực, mở trang học sống động.
                      </p>
                    </div>
                  </button>

                  {/* Option 2: Crayon Folder Grid */}
                  <button
                    type="button"
                    onClick={() => handleSelectLibraryLayout('folders')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-start gap-3.5 ${
                      libraryLayout === 'folders'
                        ? 'bg-[#FEF3C7] border-[#3D352E] shadow-[0_4px_0px_#3D352E] -translate-y-0.5'
                        : 'bg-[#FAF5EB] hover:bg-white border-[#3D352E]/25 text-[#786F66]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-2xl bg-[#DE5D53] text-white flex items-center justify-center text-xl shrink-0 border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                      📁
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-extrabold text-sm text-[#3D352E]">
                          Tủ Folder Sáp Màu
                        </span>
                        {libraryLayout === 'folders' && (
                          <span className="text-[10px] bg-[#557A46] text-white font-black px-2 py-0.5 rounded-full">
                            Đang chọn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#786F66] font-medium mt-1 leading-relaxed">
                        Hiển thị dạng thẻ thư mục sáp màu tối giản, phân loại rõ ràng theo từng chủ đề và chứng chỉ.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </CrayonCard>
            
            {/* Card 1: User Info Form */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-4 border-b-2 border-dashed border-[#3D352E]/15 mb-4">
                  <PenTool className="w-5 h-5 text-[#3D352E] shrink-0" />
                  <h3 className="font-bold text-base text-[#3D352E] font-heading">
                    Thông tin hiển thị
                  </h3>
                </div>

                <form onSubmit={handleSaveName} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#3D352E] mb-1.5">
                      Họ và tên của bạn:
                    </label>
                    <CrayonInput
                      type="text"
                      pill={false}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nhập họ và tên..."
                      className="rounded-2xl py-2.5 text-xs sm:text-sm shadow-[0_2px_0px_#3D352E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#3D352E] mb-1.5">
                      Địa chỉ Email đăng nhập:
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={userEmail}
                        disabled
                        className="w-full px-4 py-2.5 text-xs sm:text-sm bg-[#FAF5EB] rounded-2xl border-2 border-[#3D352E]/35 font-bold text-[#786F66] cursor-not-allowed"
                      />
                      <Lock className="w-3.5 h-3.5 text-[#786F66] absolute right-3.5 top-1/2 -translate-y-1/2 shrink-0 pointer-events-none" />
                    </div>
                    <span className="text-[10px] text-[#786F66] mt-1 block font-medium">
                      Email dùng để đồng bộ tiến độ học và xác thực tài khoản an toàn.
                    </span>
                  </div>

                  {nameMsg.text && (
                    <div className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 border-2 ${
                      nameMsg.isError
                        ? 'bg-[#FDEEE9] text-[#DE5D53] border-[#DE5D53]'
                        : 'bg-[#EAF5E4] text-[#557A46] border-[#557A46]'
                    }`}>
                      {nameMsg.isError ? <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-[#557A46] shrink-0" />}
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
                    <span>{isSavingName ? 'Đang lưu...' : 'Lưu họ và tên'}</span>
                  </CrayonButton>
                </form>
              </div>
            </CrayonCard>

            {/* Card 2: Password Form */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-4 border-b-2 border-dashed border-[#3D352E]/15 mb-4">
                  <Lock className="w-5 h-5 text-[#3D352E] shrink-0" />
                  <h3 className="font-bold text-base text-[#3D352E] font-heading">
                    Đổi mật khẩu tài khoản
                  </h3>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#3D352E] mb-1.5">
                      Mật khẩu mới (tối thiểu 6 ký tự):
                    </label>
                    <CrayonInput
                      type="password"
                      pill={false}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="rounded-2xl py-2.5 text-xs sm:text-sm shadow-[0_2px_0px_#3D352E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#3D352E] mb-1.5">
                      Nhập lại mật khẩu mới:
                    </label>
                    <CrayonInput
                      type="password"
                      pill={false}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="rounded-2xl py-2.5 text-xs sm:text-sm shadow-[0_2px_0px_#3D352E]"
                    />
                  </div>

                  {pwMsg.text && (
                    <div className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 border-2 ${
                      pwMsg.isError
                        ? 'bg-[#FDEEE9] text-[#DE5D53] border-[#DE5D53]'
                        : 'bg-[#EAF5E4] text-[#557A46] border-[#557A46]'
                    }`}>
                      {pwMsg.isError ? <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-[#557A46] shrink-0" />}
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
                    <span>{isSubmittingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
                  </CrayonButton>
                </form>
              </div>
            </CrayonCard>

            {/* Card 3: Danger Zone / Log out */}
            <CrayonCard as="section" variant="elevated" padding="lg" className="bg-[#FFF9F7] border-[#DE5D53] md:col-span-2 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 text-center sm:text-left">
                <LogOut className="w-10 h-10 text-[#DE5D53] shrink-0" />
                <div>
                  <h4 className="font-bold text-sm sm:text-base text-[#3D352E] font-heading">
                    Đăng xuất khỏi tài khoản
                  </h4>
                  <p className="text-xs text-[#786F66] mt-0.5 font-medium">
                    Toàn bộ từ vựng và chuỗi ngày giữ lửa của bạn đã được sao lưu an toàn trên đám mây.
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
                <span>{isLoggingOut ? 'Đang xử lý...' : 'Đăng xuất tài khoản'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </CrayonButton>
            </CrayonCard>

          </div>
        </div>
      </main>
    </div>
  );
}

export default PageProfile;
