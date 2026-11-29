// src/components/layout/MobileBottomNav.jsx
// Crayon One UI Taskbar — minimal icon-only floating pill with raised center "+" button & avatar
import React, { useState, useEffect, useRef } from 'react';
import { Crown } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute } from '../../router/RouteContext.jsx';

const MORE_FEATURES = [
  {
    id: 'exercises',
    label: 'Lộ trình THPT',
    sub: '48 đề & 29 chuyên đề',
    icon: 'school',
    badge: '3 quyển',
  },
  {
    id: 'bilingual-reading',
    label: 'Đọc song ngữ',
    sub: 'Báo & bài đọc IELTS',
    icon: 'auto_stories',
    badge: 'IELTS',
    onTouchPrefetch: () => {
      import('../pages/PageBilingualReading.jsx').catch(() => {});
    },
  },
  {
    id: 'studio',
    label: 'Shadowing AI',
    sub: 'Video & 44 âm IPA',
    icon: 'mic',
    badge: 'Mới',
  },
  {
    id: 'arena',
    label: 'Đấu trường 1v1',
    sub: 'PvP & Game phản xạ',
    icon: 'sports_esports',
    badge: 'PvP',
  },
  {
    id: 'library',
    label: 'Thư viện chung',
    sub: 'Bộ từ cộng đồng',
    icon: 'public',
    onTouchPrefetch: () => {
      import('../pages/PageLibrary.jsx').catch(() => {});
    },
  },
  {
    id: 'dictionary',
    label: 'Tra từ điển',
    sub: 'Anh–Việt & IPA',
    icon: 'search',
  },
];

const MORE_ROUTE_IDS = new Set([
  'exercises',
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
  const containerRef = useRef(null);

  const activeTab =
    currentRoute === 'topic-detail' || currentRoute === 'lesson-detail'
      ? 'topics'
      : currentRoute === 'thpt-room'
      ? 'exercises'
      : currentRoute === 'settings' || currentRoute === 'profile'
      ? 'profile'
      : currentRoute;

  const isMoreRouteActive = MORE_ROUTE_IDS.has(activeTab);

  // Close More popover on route change, outside tap, or Escape
  useEffect(() => {
    setIsMoreOpen(false);
  }, [currentRoute]);

  useEffect(() => {
    if (!isMoreOpen) return undefined;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsMoreOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMoreOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreOpen]);

  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    '/mascot/mascot_cozy.png';

  const leftTabs = [
    {
      id: 'dashboard',
      label: 'Trang chủ',
      icon: 'home',
    },
    {
      id: 'topics',
      label: 'Chủ đề',
      icon: 'shelves',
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
    icon: 'menu_book',
  };

  const handleSelectMoreFeature = (item) => {
    setIsMoreOpen(false);
    if (item.id === 'bilingual-reading' && typeof window !== 'undefined') {
      window._bilingualEntryOrigin = 'hub';
      window._currentPassageId = null;
      window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
    }
    navigateTo(item.id);
  };

  const isProfileActive = activeTab === 'profile';

  const renderStandardTab = (tab) => {
    const isActive = activeTab === tab.id && !isMoreOpen;
    return (
      <button
        key={tab.id}
        type="button"
        title={tab.label}
        aria-label={tab.label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => navigateTo(tab.id)}
        onTouchStart={tab.onTouchPrefetch}
        className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
          isActive
            ? 'bg-[#3d6130] text-white shadow-[0_2px_0px_#3D352E]'
            : 'text-[#43493e] hover:text-[#211a14] hover:bg-[#faebe1]'
        }`}
      >
        <span className="material-symbols-outlined text-[24px] leading-none">
          {tab.icon}
        </span>
      </button>
    );
  };

  return (
    <div ref={containerRef} id="mobile-bottom-nav" className="lg:hidden">
      {/* Subtle Backdrop Scrim when More popover is open */}
      {isMoreOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsMoreOpen(false)}
          className="fixed inset-0 z-40 bg-[#382E2B]/18 backdrop-blur-[2px]"
        />
      )}

      {/* Crayon One More Feature Popover floating neatly above the raised center "+" button */}
      {isMoreOpen && (
        <div
          role="dialog"
          aria-label="Khám phá thêm tính năng"
          className="fixed bottom-[calc(5.4rem+env(safe-area-inset-bottom,0px))] left-3 right-3 max-w-[400px] mx-auto z-50 p-3.5 rounded-3xl bg-white/95 backdrop-blur-xl border-[1.5px] border-[#3D352E] shadow-[0_8px_24px_rgba(61,53,46,0.12)] select-none"
        >
          <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-[#FAF5EB]">
            <span className="text-xs font-extrabold text-[#211A14] tracking-tight">
              Tính năng học tập
            </span>
            <button
              type="button"
              onClick={() => setIsMoreOpen(false)}
              aria-label="Đóng menu"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#43493E] hover:bg-[#FAEBE1] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MORE_FEATURES.map((item) => {
              const isItemActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectMoreFeature(item)}
                  onTouchStart={item.onTouchPrefetch}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl text-left transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                    isItemActive
                      ? 'bg-[#3D6130] text-white shadow-[0_2px_0px_#3D352E]'
                      : 'bg-[#FAF5EB] hover:bg-[#FAEBE1] text-[#211A14]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isItemActive
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-[#3D6130] shadow-[0_1px_0px_#E5D8CD]'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={isItemActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      {item.icon}
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold leading-tight truncate">
                      {item.label}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold truncate mt-0.5 ${
                        isItemActive ? 'text-white/85' : 'text-[#43493E]'
                      }`}
                    >
                      {item.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Crayon One UI Floating Pill Taskbar (Icon-Only · Raised Center "+" · Avatar) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 w-full z-50 pb-[env(safe-area-inset-bottom,0px)] px-4 pointer-events-none mb-4 select-none"
      >
        <div className="max-w-xs mx-auto pointer-events-auto bg-white/95 backdrop-blur-xl rounded-full shadow-[0_8px_24px_rgba(61,53,46,0.12)] px-3 py-2 flex items-center justify-between border-none">
          {/* Slots 1 & 2: Home, Topics (Bookshelf) */}
          {leftTabs.map((tab) => renderStandardTab(tab))}

          {/* Slot 3 (CENTER): Raised Circular "+" Features Trigger */}
          <button
            type="button"
            title={isMoreOpen ? 'Đóng menu tính năng' : 'Mở tất cả tính năng học tập'}
            aria-label={isMoreOpen ? 'Đóng menu tính năng' : 'Mở tất cả tính năng học tập'}
            aria-expanded={isMoreOpen}
            onClick={() => setIsMoreOpen((prev) => !prev)}
            className={`w-12 h-12 rounded-full text-white shadow-[0_3px_0px_#3D352E] flex items-center justify-center hover:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all -mt-3 cursor-pointer ${
              isMoreOpen
                ? 'bg-[#DE5D53]'
                : isMoreRouteActive
                ? 'bg-[#557a46] ring-2 ring-[#F4D06F]/85'
                : 'bg-[#557a46]'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[28px] leading-none transition-transform duration-200 ${
                isMoreOpen ? 'rotate-45' : 'rotate-0'
              }`}
            >
              add
            </span>
          </button>

          {/* Slot 4: Vocabulary Notebook */}
          {renderStandardTab(vocabTab)}

          {/* Slot 5: Profile Avatar */}
          <button
            type="button"
            title="Hồ sơ cá nhân"
            aria-label="Hồ sơ cá nhân"
            aria-current={isProfileActive && !isMoreOpen ? 'page' : undefined}
            onClick={() => navigateTo('profile')}
            className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 p-0.5 cursor-pointer ${
              isProfileActive && !isMoreOpen
                ? 'ring-2 ring-[#3d6130]'
                : 'hover:ring-2 hover:ring-[#3d6130]/40'
            }`}
          >
            <div className="w-full h-full rounded-full bg-[#f4e6db] overflow-hidden shadow-[0_1px_0px_#3D352E] flex items-center justify-center">
              <img
                alt="Avatar"
                className="w-full h-full object-cover object-top"
                src={avatarUrl}
                onError={(e) => {
                  e.currentTarget.src = '/mascot/mascot_cozy.png';
                }}
              />
            </div>
            {isPro && (
              <span
                className="profile-pro-badge absolute -top-0.5 -right-0.5 leading-none select-none"
                title={isPremium ? 'HiVocab PREMIUM' : 'HiVocab PRO'}
              >
                <Crown
                  className={`w-3.5 h-3.5 drop-shadow-xs ${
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
