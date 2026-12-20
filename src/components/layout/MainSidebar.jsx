// src/components/layout/MainSidebar.jsx
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  LogIn,
  LogOut,
  Crown,
  Flame,
  Folder,
  BookOpenText,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  MessageSquare,
  Gamepad2,
  Home,
  BookMarked,
  Map,
  Globe,
  Search,
  Puzzle,
} from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { useProfileStats } from '../../hooks/useProfileStats.js';
import { MobileConfirmSheet } from '../ui/crayon/index.jsx';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'hivocab_sidebar_collapsed';

function NavBadge({ badge, badgeTooltip, badgeTabular, isActive }) {
  const tagRef = useRef(null);
  const [tooltipPos, setTooltipPos] = useState(null);

  const showTooltip = () => {
    if (!badgeTooltip || !tagRef.current) return;
    const rect = tagRef.current.getBoundingClientRect();
    setTooltipPos({
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideTooltip = () => setTooltipPos(null);

  const badgeClass = badgeTooltip
    ? isActive
      ? 'bg-[#FDE68A] text-[#78350F] border-[#3D352E] shadow-[0_1px_0_rgba(56,46,43,0.35)] hover:scale-105'
      : 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/55 shadow-[0_1px_0_rgba(146,64,14,0.18)] hover:scale-105'
    : badgeTabular
      ? 'tabular-nums bg-[#FAF5EB] text-[#382E2B] border-[#D5C7B2]'
      : 'bg-[#F5E6C4] text-[#382E2B] border-[#382E2B]/40';

  return (
    <>
      <span
        ref={tagRef}
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
        title={badgeTooltip || undefined}
        aria-label={badgeTooltip ? `${badge}: ${badgeTooltip}` : undefined}
        className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full border shrink-0 transition-transform duration-150 ${
          badgeTooltip ? 'uppercase tracking-[0.04em] cursor-help' : ''
        } ${badgeClass}`}
      >
        {badge}
      </span>
      {tooltipPos &&
        badgeTooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: `${tooltipPos.top}px`, left: `${tooltipPos.left}px` }}
            className="fixed -translate-y-1/2 z-[9999] pointer-events-none px-3 py-1.5 rounded-xl bg-[#211A14] text-[#FAF5EB] text-[11.5px] font-bold border border-[#3D352E] shadow-[0_6px_18px_rgba(33,26,20,0.24)] whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-[#211A14] border-l border-b border-[#3D352E]"
            />
            {badgeTooltip}
          </div>,
          document.body
        )}
    </>
  );
}

export function MainSidebar() {
  const { user, signOut, isPaidPro: isPro, isPremium } = useAuth();
  const { currentRoute, navigateTo } = useRoute();
  const { openModal } = useModal();
  const { streak, wordCount, loading: statsLoading } = useProfileStats();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.getElementById('app-root');
    if (root) {
      root.classList.toggle('sidebar-collapsed', collapsed);
    }
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
    } catch (_) {
      // Ignore storage access errors in private browsing modes
    }
    return () => {
      if (root) root.classList.remove('sidebar-collapsed');
    };
  }, [collapsed]);

  const openFeedbackModal = () => {
    if (openModal) {
      openModal('bugReport', {
        initialType: 'feedback',
        feature: 'Sidebar Menu',
        title: 'Góp ý phát triển HiVocab',
      });
    } else if (window.openBugReportModal) {
      window.openBugReportModal({ initialType: 'feedback', feature: 'Sidebar Menu' });
    }
  };

  const activeTab =
    currentRoute === 'topic-detail' || currentRoute === 'lesson-detail'
      ? 'topics'
      : currentRoute === 'exercises' || currentRoute === 'thpt-room'
      ? 'exercises'
      : currentRoute === 'settings'
      ? 'profile'
      : currentRoute;

  const userName = user
    ? user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      (user?.email ? user.email.split('@')[0] : 'Bạn học')
    : 'Khách trải nghiệm';

  const tierLabel = isPremium ? 'PREMIUM' : isPro ? 'PRO' : 'FREE';
  const displayStreak = user ? (statsLoading ? '…' : streak) : 0;
  const displayWordCount = user ? (statsLoading ? '…' : wordCount) : null;

  const handleLogout = (e) => {
    e?.stopPropagation?.();
    setLogoutConfirmOpen(true);
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await signOut();
      setLogoutConfirmOpen(false);
      navigateTo('landing');
    } finally {
      setIsLoggingOut(false);
    }
  };

  const navGroups = [
    {
      id: 'daily',
      label: 'Không gian học',
      items: [
        {
          id: 'dashboard',
          label: 'Trang chủ',
          icon: <Home className="w-[18px] h-[18px] shrink-0" />,
        },
        {
          id: 'topics',
          label: 'Chủ đề',
          icon: <Folder className="w-[18px] h-[18px] shrink-0" />,
          onMouseEnter: () => {
            import('../../services/db.js')
              .then(({ getTopics }) => getTopics().catch(() => {}))
              .catch(() => {});
          },
        },
        {
          id: 'vocabulary',
          label: 'Sổ từ cá nhân',
          icon: <BookMarked className="w-[18px] h-[18px] shrink-0" />,
          badge: displayWordCount,
          badgeTabular: true,
        },
      ],
    },
    {
      id: 'practice',
      label: 'Phòng luyện tập',
      items: [
        {
          id: 'exercises',
          label: 'Lộ trình THPT',
          icon: <Map className="w-[18px] h-[18px] shrink-0" />,
          badge: '3 quyển',
        },
        {
          id: 'word-craft',
          label: 'Ghép từ',
          icon: <Puzzle className="w-[18px] h-[18px] shrink-0" />,
          badge: 'Mới',
          onMouseEnter: () => {
            import('../wordcraft/WordCraftPage.jsx').catch(() => {});
          },
        },
        {
          id: 'bilingual-reading',
          label: 'Đọc song ngữ',
          badge: 'IELTS',
          icon: <BookOpenText className="w-[18px] h-[18px] shrink-0" />,
          onClick: () => {
            if (typeof window !== 'undefined') {
              window._bilingualEntryOrigin = 'hub';
              window._currentPassageId = null;
              window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
            }
            navigateTo('bilingual-reading');
          },
          onMouseEnter: () => {
            import('../pages/PageBilingualReading.jsx').catch(() => {});
          },
        },
        {
          id: 'studio',
          label: 'Shadowing & Dictation',
          badge: 'Beta',
          badgeTooltip: 'Tính năng đang được phát triển',
          icon: <Mic className="w-[18px] h-[18px] shrink-0" />,
        },
        {
          id: 'arena',
          label: 'Vocab Battle',
          badge: 'PvP',
          icon: <Gamepad2 className="w-[18px] h-[18px] shrink-0" />,
        },
      ],
    },
    {
      id: 'tools',
      label: 'Tra cứu & Cộng đồng',
      items: [
        {
          id: 'library',
          label: 'Thư viện cộng đồng',
          icon: <Globe className="w-[18px] h-[18px] shrink-0" />,
        },
        {
          id: 'dictionary',
          label: 'Tra cứu từ điển',
          icon: <Search className="w-[18px] h-[18px] shrink-0" />,
        },
      ],
    },
  ];

  return (
    <aside
      className="hidden lg:flex lg:w-[var(--sidebar-w,244px)] shrink-0 p-4 flex-col justify-between border-r border-[#E3D7C5] fixed left-0 top-0 h-screen h-[100dvh] z-30 bg-[#F5EFE3]/95 backdrop-blur-sm select-none overflow-hidden"
      data-purpose="desktop-sidebar"
    >
      {/* Top Section: Brand & Grouped Nav */}
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand Logo + Collapse Toggle */}
        <div
          className="px-1 mb-3 shrink-0 select-none flex items-center justify-between gap-2"
          data-purpose="sidebar-brand"
        >
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="cursor-pointer group flex items-center gap-2.5 shrink-0 focus-visible:outline-none"
            title="Trang chủ HiVocab"
            aria-label="Trang chủ HiVocab"
          >
            <div
              className="w-12 h-12 rounded-2xl border-2 border-[#382E2B] shadow-[2px_2.5px_0px_#382E2B] overflow-hidden bg-[#FAF5EB] group-hover:scale-[1.03] active:scale-95 transition-transform flex items-center justify-center shrink-0"
              data-purpose="sidebar-logo-box"
            >
              <img
                src="/logo-hi-cream.png"
                alt="Logo HiVocab"
                width={48}
                height={48}
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className={`${
              collapsed ? 'w-10 h-7 rounded-lg' : 'w-8 h-8 rounded-xl'
            } bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] border-2 border-[#382E2B] shadow-[1.5px_1.5px_0px_#382E2B] active:translate-y-0.5 transition-all flex items-center justify-center cursor-pointer shrink-0`}
            title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn chỉ hiện icon'}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn chỉ hiện icon'}
            aria-expanded={!collapsed}
            data-purpose="sidebar-collapse-toggle"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <PanelLeftClose className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>

        {/* Grouped Navigation Menu (vertically centered safely between logo & footer) */}
        <nav
          aria-label="Điều hướng chính"
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col pr-0.5"
        >
          <div className="my-auto flex flex-col gap-1 py-1">
            {navGroups.map((group, groupIdx) => (
            <div
              key={group.id}
              data-nav-group="true"
              data-nav-group-first={groupIdx === 0 ? 'true' : 'false'}
              className={
                groupIdx > 0
                  ? collapsed
                    ? 'pt-1.5 mt-1 border-t border-[#E3D7C5]/90 flex flex-col items-center gap-0.5'
                    : 'pt-2 mt-1 border-t border-[#E3D7C5]/80 flex flex-col gap-0.5'
                  : 'flex flex-col gap-0.5'
              }
            >
              {!collapsed && (
                <div
                  data-nav-group-label="true"
                  className="px-3 pb-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#7D7066]"
                >
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-nav-item="true"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => (item.onClick ? item.onClick() : navigateTo(item.id))}
                    onMouseEnter={item.onMouseEnter}
                    title={item.label}
                    aria-label={item.label}
                    className={`${item.id === 'studio' ? 'show-ai ' : ''}w-full flex items-center ${
                      collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3 py-2'
                    } rounded-full cursor-pointer transition-all duration-150 shrink-0 text-left ${
                      isActive
                        ? 'font-extrabold text-white bg-[#4D6B53] border-2 border-[#382E2B] hi-crayon-btn-highlight'
                        : 'font-bold text-[#43493E] hover:bg-white hover:text-[#211A14] border-2 border-transparent hover:border-[#E3D7C5]'
                    }`}
                  >
                    <div
                      className={`flex items-center ${
                        collapsed ? 'justify-center' : 'gap-2.5 min-w-0'
                      }`}
                    >
                      {item.icon}
                      {!collapsed && (
                        <span className="truncate whitespace-nowrap text-[13.5px]">
                          {item.label}
                        </span>
                      )}
                    </div>

                    {!collapsed && isActive && !item.badgeTooltip && (
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-[#F4D06F] ring-2 ring-white/80 shrink-0"
                      />
                    )}
                    {!collapsed && item.badge != null && (!isActive || item.badgeTooltip) && (
                      <NavBadge
                        badge={item.badge}
                        badgeTooltip={item.badgeTooltip}
                        badgeTabular={item.badgeTabular}
                        isActive={isActive}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          </div>
        </nav>
      </div>

      {/* Bottom Section: User Profile Card & Actions */}
      <div
        className="shrink-0 flex flex-col gap-2 pt-3 mt-2 border-t border-[#E3D7C5] bg-[#F5EFE3]/95"
        data-purpose="sidebar-footer"
      >
        {!user ? (
          collapsed ? (
            <button
              type="button"
              onClick={() => navigateTo('login')}
              title="Đăng nhập / Đăng ký"
              aria-label="Đăng nhập / Đăng ký"
              className="w-11 h-11 rounded-2xl bg-[#D95D39] hover:bg-[#BF4D2C] text-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] active:translate-y-0.5 transition-all flex items-center justify-center cursor-pointer"
              data-purpose="sidebar-profile-card"
            >
              <LogIn className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <div
              className="bg-white rounded-3xl p-3 border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] space-y-2.5"
              data-purpose="sidebar-profile-card"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#F4E6DB] border-2 border-[#3D352E] flex items-center justify-center text-sm font-bold shrink-0">
                  <User className="w-4 h-4 text-[#43493E]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#211A14] truncate">
                    Khách trải nghiệm
                  </div>
                  <div className="text-[10.5px] font-medium text-[#43493E] truncate">
                    Chưa đăng nhập
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('login')}
                className="w-full py-2 px-3 rounded-full bg-[#DE5D53] hover:bg-[#C84E45] text-white font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Đăng nhập / Đăng ký</span>
                <LogIn className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          )
        ) : collapsed ? (
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className={`relative w-9 h-9 rounded-full border-2 border-[#382E2B] shadow-[1.5px_1.5px_0px_#382E2B] flex items-center justify-center overflow-visible cursor-pointer transition-all ${
                activeTab === 'profile' ? 'ring-2 ring-[#4D6B53]' : ''
              }`}
              title={`${userName} • ${tierLabel} • ${displayStreak} ngày streak`}
              aria-label={`Hồ sơ ${userName}`}
            >
              <div className="w-full h-full rounded-full bg-[#FFE8C2] flex items-center justify-center overflow-hidden">
                {user?.user_metadata?.avatar_url ? (
                  <img
                    src={user.user_metadata.avatar_url}
                    alt="Avatar"
                    width={36}
                    height={36}
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-[#382E2B]" />
                )}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('profile')}
              title="Cài đặt"
              aria-label="Cài đặt"
              className="w-8 h-8 rounded-xl text-[#6E6259] hover:bg-[#FFFDF9] hover:text-[#382E2B] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Settings className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={openFeedbackModal}
              title="Góp ý"
              aria-label="Góp ý"
              className="w-8 h-8 rounded-xl text-[#6E6259] hover:bg-[#FFFDF9] hover:text-[#382E2B] flex items-center justify-center cursor-pointer transition-colors"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="w-8 h-8 rounded-xl text-[#6E6259] hover:bg-[#FBECE7] hover:text-[#C85A3F] flex items-center justify-center cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className={`w-full text-left p-2.5 rounded-3xl border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] flex items-center gap-2.5 cursor-pointer transition-all ${
                activeTab === 'profile'
                  ? 'bg-[#EAF3E7] border-[#3D6130]'
                  : 'bg-white hover:bg-[#FAF5EB]'
              }`}
              title="Xem thông tin và quản lý hồ sơ học viên"
              data-purpose="sidebar-profile-card"
            >
              <div className="relative shrink-0">
                <div className="w-9 h-9 rounded-full bg-[#FFE8C2] border-2 border-[#382E2B] flex items-center justify-center text-sm font-bold overflow-hidden">
                  {user?.user_metadata?.avatar_url ? (
                    <img
                      src={user.user_metadata.avatar_url}
                      alt="Avatar"
                      width={36}
                      height={36}
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5 text-[#382E2B]" />
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-extrabold text-[#382E2B] leading-snug break-words">
                  {userName}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1.5">
                  {isPro ? (
                    <span
                      className={`profile-pro-badge inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-black border border-[#382E2B] rounded-md shadow-[1px_1px_0px_#382E2B] shrink-0 ${
                        isPremium
                          ? 'bg-[#F3E8FF] text-[#6B21A8]'
                          : 'bg-[#FFE8C2] text-[#8C5311]'
                      }`}
                      title={isPremium ? 'Thành viên HiVocab PREMIUM' : 'Thành viên HiVocab PRO'}
                    >
                      <Crown className={`w-2.5 h-2.5 shrink-0 ${isPremium ? 'text-[#6B21A8]' : 'text-[#8C5311]'}`} />
                      <span>{isPremium ? 'PREMIUM' : 'PRO'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-extrabold text-[#6E6259] bg-[#F4EFE6] border border-[#382E2B]/25 rounded-md shrink-0">
                      FREE
                    </span>
                  )}

                  <div className="flex items-center gap-1 text-[11px] font-extrabold tabular-nums text-[#C85A3F] bg-[#FBECE7] px-2 py-0.5 rounded-full border border-[#C85A3F]/40 shrink-0 whitespace-nowrap ml-auto">
                    <Flame className="w-3 h-3 text-[#C85A3F] shrink-0" />
                    <span>{displayStreak}</span>
                  </div>
                </div>
              </div>
            </button>

            <div className="flex items-center justify-between text-[11px] font-bold text-[#6E6259] px-1 pt-0.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                className="hover:text-[#382E2B] transition cursor-pointer"
              >
                Cài đặt
              </button>
              <span aria-hidden="true">•</span>
              <button
                type="button"
                onClick={openFeedbackModal}
                className="hover:text-[#382E2B] transition cursor-pointer"
              >
                Góp ý
              </button>
              <span aria-hidden="true">•</span>
              <button
                type="button"
                onClick={handleLogout}
                className="hover:text-[#C85A3F] transition cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          </>
        )}
      </div>

      <MobileConfirmSheet
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
        title="Đăng xuất khỏi HiVocab?"
        description="Tiến độ FSRS-6 và chuỗi ngày của bạn đã được đồng bộ an toàn."
        confirmLabel="Đăng xuất"
        cancelLabel="Ở lại"
        tone="danger"
        loading={isLoggingOut}
      />
    </aside>
  );
}

export default MainSidebar;
