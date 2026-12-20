// src/components/layout/MobileBottomNav.jsx
// Native Minimalist Crayon Floating Capsule Taskbar + Native Bottom Sheet ("+")
// 100% Lucide icons synced with PC MainSidebar · Frosted-glass warm crayon capsule per DESIGN.md
import React, { useState, useEffect } from 'react';
import {
  Home,
  Folder,
  Plus,
  BookMarked,
  Map,
  BookOpenText,
  Mic,
  Gamepad2,
  Globe,
  Search,
  Crown,
  X,
  ChevronRight,
  Puzzle,
} from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonSheet, triggerHaptic } from '../ui/crayon/index.jsx';

const MORE_GROUPS = [
  {
    id: 'practice',
    label: 'Phòng luyện tập',
    items: [
      {
        id: 'exercises',
        label: 'Lộ trình THPT',
        sub: '48 đề & 29 chuyên đề 9+',
        icon: Map,
        badge: '3 quyển',
        accent: 'bg-[#E8F1E8] text-[#4D6B53]',
      },
      {
        id: 'word-craft',
        label: 'Ghép từ',
        sub: 'THPT · 9+ · Voca IELTS',
        icon: Puzzle,
        badge: 'Mới',
        accent: 'bg-[#FBECE7] text-[#D95D39]',
        onTouchPrefetch: () => {
          import('../wordcraft/WordCraftPage.jsx').catch(() => {});
        },
      },
      {
        id: 'bilingual-reading',
        label: 'Đọc song ngữ',
        sub: 'Báo & bài đọc IELTS',
        icon: BookOpenText,
        badge: 'IELTS',
        accent: 'bg-[#EAF4FB] text-[#2A7BA0]',
        onTouchPrefetch: () => {
          import('../pages/PageBilingualReading.jsx').catch(() => {});
        },
      },
      {
        id: 'studio',
        label: 'Shadowing & Dictation',
        sub: 'Video & 44 âm IPA AI',
        icon: Mic,
        badge: 'Beta',
        accent: 'bg-[#FBECE7] text-[#D95D39]',
      },
      {
        id: 'arena',
        label: 'Vocab Battle',
        sub: 'PvP & Game phản xạ từ',
        icon: Gamepad2,
        badge: 'PvP',
        accent: 'bg-[#FEF3C7] text-[#B45309]',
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
        sub: 'Khám phá bộ từ chia sẻ',
        icon: Globe,
        accent: 'bg-[#E8F1E8] text-[#4D6B53]',
        onTouchPrefetch: () => {
          import('../pages/PageLibrary.jsx').catch(() => {});
        },
      },
      {
        id: 'dictionary',
        label: 'Tra cứu từ điển',
        sub: 'Anh–Việt, IPA & ví dụ',
        icon: Search,
        accent: 'bg-[#EAF4FB] text-[#2A7BA0]',
      },
    ],
  },
];

const MORE_ROUTE_IDS = new Set([
  'exercises',
  'word-craft',
  'thpt-room',
  'bilingual-reading',
  'studio',
  'arena',
  'library',
  'dictionary',
]);

export function MobileBottomNav() {
  const { user, isPaidPro: isPro, isPremium } = useAuth();
  const { currentRoute, navigateTo } = useRoute();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isStandalonePwa, setIsStandalonePwa] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
        window.navigator?.standalone === true
    );
  });

  const activeTab =
    currentRoute === 'topic-detail' || currentRoute === 'lesson-detail'
      ? 'topics'
      : currentRoute === 'thpt-room'
      ? 'exercises'
      : currentRoute === 'settings' || currentRoute === 'profile'
      ? 'profile'
      : currentRoute;

  const isMoreRouteActive = MORE_ROUTE_IDS.has(activeTab);
  const isProfileActive = activeTab === 'profile';

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(display-mode: standalone)');
    const syncStandalone = () => {
      setIsStandalonePwa(Boolean(mq.matches || window.navigator?.standalone === true));
    };
    syncStandalone();
    mq.addEventListener?.('change', syncStandalone);
    return () => mq.removeEventListener?.('change', syncStandalone);
  }, []);

  useEffect(() => {
    setIsMoreOpen(false);
  }, [currentRoute]);

  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    '/mascot/mascot_cozy.png';

  const leftTabs = [
    {
      id: 'dashboard',
      label: 'Trang chủ',
      icon: Home,
    },
    {
      id: 'topics',
      label: 'Chủ đề',
      icon: Folder,
      onTouchPrefetch: () => {
        import('../../services/db.js')
          .then(({ getTopics }) => getTopics().catch(() => {}))
          .catch(() => {});
      },
    },
  ];

  const vocabTab = {
    id: 'vocabulary',
    label: 'Sổ từ',
    icon: BookMarked,
  };

  const handleSelectMoreFeature = (item) => {
    triggerHaptic(8);
    setIsMoreOpen(false);
    if (item.id === 'bilingual-reading' && typeof window !== 'undefined') {
      window._bilingualEntryOrigin = 'hub';
      window._currentPassageId = null;
      window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
    }
    navigateTo(item.id);
  };

  const renderStandardTab = (tab) => {
    const Icon = tab.icon;
    const isActive = activeTab === tab.id && !isMoreOpen;
    return (
      <button
        key={tab.id}
        type="button"
        title={tab.label}
        aria-label={tab.label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          triggerHaptic(8);
          navigateTo(tab.id);
        }}
        onTouchStart={tab.onTouchPrefetch}
        className={`relative flex flex-col items-center justify-center min-w-[56px] min-h-[48px] px-2 py-1 rounded-full transition-all duration-200 active:scale-95 cursor-pointer ${
          isActive
            ? 'bg-[#4D6B53] text-white shadow-[0_2px_0px_#382E2B] hi-crayon-btn-highlight'
            : 'text-[#6E6259] hover:text-[#382E2B]'
        }`}
      >
        <Icon className="w-[19px] h-[19px] shrink-0" strokeWidth={isActive ? 2.4 : 2.1} />
        <span
          className={`text-[10.5px] leading-none mt-1 tracking-tight whitespace-nowrap ${
            isActive ? 'font-bold text-white' : 'font-semibold text-[#6E6259]'
          }`}
        >
          {tab.label}
        </span>
      </button>
    );
  };

  const navBottomOffset = isStandalonePwa
    ? 'max(10px, calc(env(safe-area-inset-bottom, 0px) - 16px))'
    : 'max(12px, env(safe-area-inset-bottom, 0px))';

  return (
    <div id="mobile-bottom-nav" className="lg:hidden">
      {/* Native Crayon Multi-Detent Bottom Sheet for "+" More Features */}
      <CrayonSheet
        open={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        labelledBy="mobile-more-sheet-title"
        detents={['half', 'full']}
        initialDetent="full"
        className="max-w-md px-4 pt-1 pb-5"
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
          <div>
            <h2
              id="mobile-more-sheet-title"
              className="text-base font-black text-[#382E2B] font-heading tracking-tight"
            >
              Khám phá học tập
            </h2>
            <p className="text-[11px] font-semibold text-[#6E6259]">
              Phòng luyện tập &amp; công cụ đồng bộ bản PC
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsMoreOpen(false)}
            aria-label="Đóng menu"
            className="w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={2.3} />
          </button>
        </div>

        <div className="space-y-4">
          {MORE_GROUPS.map((group) => (
            <div key={group.id}>
              <div className="px-1 pb-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[#6E6259]">
                {group.label}
              </div>
              <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-dashed divide-[#E3D7C5]">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isItemActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectMoreFeature(item)}
                      onTouchStart={item.onTouchPrefetch}
                      className={`${item.id === 'studio' ? 'show-ai ' : ''}w-full min-h-[56px] px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors active:bg-[#F5EFE3] cursor-pointer ${
                        isItemActive ? 'bg-[#E8F1E8]/75' : 'hover:bg-[#FAF5EB]'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isItemActive
                            ? 'bg-[#4D6B53] text-white border-[1.5px] border-[#382E2B]'
                            : item.accent
                        }`}
                      >
                        <Icon className="w-5 h-5" strokeWidth={2.2} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[14px] font-extrabold text-[#382E2B] truncate leading-tight">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full shrink-0 ${
                                item.badge === 'Beta'
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : isItemActive
                                  ? 'bg-[#E8F1E8] text-[#2F4B35]'
                                  : 'bg-[#F5EFE3] text-[#4E443E]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">
                          {item.sub}
                        </p>
                      </div>

                      <ChevronRight className="w-4 h-4 text-[#A09488] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CrayonSheet>

      {/* Native Floating Frosted-Glass Crayon Capsule */}
      <nav
        aria-label="Điều hướng chính"
        style={{ bottom: navBottomOffset }}
        className="fixed left-0 right-0 w-full z-50 px-3.5 pointer-events-none select-none"
      >
        <div className="max-w-[372px] mx-auto bg-[#FFFDF9]/90 backdrop-blur-xl rounded-full border-[1.5px] border-[#382E2B]/18 shadow-[0_10px_28px_rgba(56,46,43,0.14),0_2px_0px_rgba(56,46,43,0.08)] px-2 py-1.5 flex items-center justify-between gap-0.5 pointer-events-auto">
          {/* Slots 1 & 2: Home, Topics */}
          {leftTabs.map((tab) => renderStandardTab(tab))}

          {/* Slot 3 (CENTER): Tactile Crayon "+" More Trigger */}
          <button
            type="button"
            title={isMoreOpen ? 'Đóng menu tính năng' : 'Khám phá thêm tính năng'}
            aria-label={isMoreOpen ? 'Đóng menu tính năng' : 'Khám phá thêm tính năng'}
            aria-expanded={isMoreOpen}
            onClick={() => {
              triggerHaptic(10);
              setIsMoreOpen((prev) => !prev);
            }}
            className={`w-12 h-12 rounded-full text-white border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] hi-crayon-btn-highlight flex items-center justify-center active:translate-y-0.5 active:shadow-[0_1px_0px_#382E2B] transition-all -my-1 cursor-pointer shrink-0 ${
              isMoreOpen
                ? 'bg-[#D95D39]'
                : isMoreRouteActive
                ? 'bg-[#4D6B53] ring-2 ring-[#D98A1C]/70'
                : 'bg-[#4D6B53]'
            }`}
          >
            <Plus
              className={`w-6 h-6 transition-transform duration-200 ${
                isMoreOpen ? 'rotate-45' : 'rotate-0'
              }`}
              strokeWidth={2.6}
            />
          </button>

          {/* Slot 4: Vocabulary Notebook */}
          {renderStandardTab(vocabTab)}

          {/* Slot 5: Profile Avatar */}
          <button
            type="button"
            title="Hồ sơ cá nhân"
            aria-label="Hồ sơ cá nhân"
            aria-current={isProfileActive && !isMoreOpen ? 'page' : undefined}
            onClick={() => {
              triggerHaptic(8);
              navigateTo('profile');
            }}
            className={`relative flex flex-col items-center justify-center min-w-[56px] min-h-[48px] px-2 py-1 rounded-full transition-all duration-200 active:scale-95 cursor-pointer ${
              isProfileActive && !isMoreOpen
                ? 'bg-[#4D6B53] text-white shadow-[0_2px_0px_#382E2B] hi-crayon-btn-highlight'
                : 'text-[#6E6259] hover:text-[#382E2B]'
            }`}
          >
            <span className="relative w-5 h-5 rounded-full bg-[#F4E6DB] overflow-hidden ring-[1.5px] ring-[#382E2B]/35 flex items-center justify-center shrink-0">
              <img
                alt="Avatar"
                className="w-full h-full object-cover object-top"
                src={avatarUrl}
                onError={(e) => {
                  e.currentTarget.src = '/mascot/mascot_cozy.png';
                }}
              />
            </span>
            <span
              className={`text-[10.5px] leading-none mt-1 tracking-tight whitespace-nowrap ${
                isProfileActive && !isMoreOpen ? 'font-bold text-white' : 'font-semibold text-[#6E6259]'
              }`}
            >
              Hồ sơ
            </span>
            {isPro && (
              <span
                className="profile-pro-badge absolute top-0.5 right-2 leading-none select-none"
                title={isPremium ? 'HiVocab PREMIUM' : 'HiVocab PRO'}
              >
                <Crown
                  className={`w-3 h-3 drop-shadow-xs ${
                    isPremium
                      ? 'text-[#6B21A8] fill-[#C084FC]'
                      : 'text-amber-500 fill-amber-400'
                  }`}
                />
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}

export default MobileBottomNav;
