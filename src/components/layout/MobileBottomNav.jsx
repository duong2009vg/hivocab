// src/components/layout/MobileBottomNav.jsx
// Compact icon-only floating capsule dock with a smooth curved center cradle & raised circular
// "+" Features button in the middle (2 left icons · raised center "+" button · 2 right icons).
import React, { useState, useEffect, useRef } from 'react';
import { Crown, Plus } from 'lucide-react';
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

// Compact sculpted capsule with curved center cradle (400 x 56 coordinate space)
const DOCK_PATH_400 =
  'M 28 1 L 144 1 C 163 1 167 38 200 38 C 233 38 237 1 256 1 L 372 1 C 387 1 399 13 399 28 C 399 43 387 55 372 55 L 28 55 C 13 55 1 43 1 28 C 1 13 13 1 28 1 Z';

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

  const hasAvatarImage = Boolean(user?.user_metadata?.avatar_url || user?.user_metadata?.picture);
  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    '';
  const avatarInitial = (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email ||
    'H'
  )
    .trim()
    .charAt(0)
    .toUpperCase();

  const renderTabSvg = (tabId, isActive) => {
    if (tabId === 'dashboard') {
      return isActive ? (
        <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 3.3 3.4 10.6a1 1 0 0 0 .65 1.76H6v7.14A1.5 1.5 0 0 0 7.5 21h3.25v-5.25h2.5V21h3.25a1.5 1.5 0 0 0 1.5-1.5v-7.14h1.95a1 1 0 0 0 .65-1.76L12 3.3Z" />
        </svg>
      ) : (
        <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 10.8 12 3.8l8.5 7" />
          <path d="M6 9.5V19.5a1 1 0 0 0 1 1h3.5v-5.5h3v5.5H17a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    }
    if (tabId === 'topics') {
      return (
        <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill={isActive ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3.8 16.2 10.5H7.8L12 3.8Z" />
          <rect x="4.2" y="13.8" width="6.2" height="6.2" rx="1.1" />
          <circle cx="17" cy="16.9" r="3.2" />
        </svg>
      );
    }
    return (
      <svg className="w-[22px] h-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.5 6.5c2.4-1 5.6-1 8.5.8 2.9-1.8 6.1-1.8 8.5-.8v11.6c-2.4-1-5.6-1-8.5.8-2.9-1.8-6.1-1.8-8.5-.8V6.5Z" />
        <path d="M12 7.3v11.6" />
      </svg>
    );
  };

  const leftTabs = [
    {
      id: 'dashboard',
      label: 'Trang chủ',
      icon: 'home',
    },
    {
      id: 'topics',
      label: 'Chủ đề',
      icon: 'category',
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
        className={`relative z-10 w-[45px] h-[45px] flex items-center justify-center rounded-full transition-all duration-150 active:scale-90 cursor-pointer ${
          isActive
            ? 'hi-crayon-fill hi-crayon-dock-circle-active text-white'
            : 'text-[#2E2925] hover:text-[#1D1916] hover:bg-black/[0.04]'
        }`}
      >
        {renderTabSvg(tab.id, isActive)}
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

      {/* Hand-drawn Crayon More Feature Popover floating neatly above the raised center "+" button */}
      {isMoreOpen && (
        <div
          role="dialog"
          aria-label="Khám phá thêm tính năng"
          className="hi-crayon-card fixed bottom-[calc(5.8rem+env(safe-area-inset-bottom,0px))] left-3 right-3 max-w-[420px] mx-auto z-50 p-3.5 shadow-[0_18px_42px_rgba(46,41,37,0.22)] select-none"
        >
          <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-dashed border-[#DDD1BC]">
            <span className="text-xs font-extrabold text-[#2E2925] tracking-tight">
              Tính năng học tập
            </span>
            <button
              type="button"
              onClick={() => setIsMoreOpen(false)}
              aria-label="Đóng menu"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#5F554C] hover:bg-black/5 cursor-pointer"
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
                      ? 'hi-crayon-fill hi-crayon-fill-green text-white border-[1.8px] border-[#2E2925]'
                      : 'bg-[#FAF5E8]/90 hover:bg-[#F2E9D6] text-[#2E2925] border border-[#DDD1BC]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isItemActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#FFFDF6] text-[#58873D] border border-[#DDD1BC]'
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
                        isItemActive ? 'text-white/90' : 'text-[#5F554C]'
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

      {/* Hand-Illustrated Wax-Crayon Floating Capsule Dock with Curved Center Cradle */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom,0px))] left-3.5 right-3.5 max-w-[376px] mx-auto z-50 h-[58px] select-none"
      >
        {/* Warm cream sketchbook capsule with smooth curved center cradle */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 56"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
          style={{ filter: 'drop-shadow(0 8px 20px rgba(46, 41, 37, 0.16))' }}
        >
          <path
            d={DOCK_PATH_400}
            fill="rgba(252, 248, 238, 0.97)"
            stroke="rgba(196, 183, 162, 0.95)"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* 5-Column Symmetric Icon-Only Layout (2 Left · Raised Center "+" · 2 Right) */}
        <div className="relative z-10 h-full w-full grid grid-cols-5 items-center px-2">
          {/* Slots 1 & 2: Home, Topics */}
          {leftTabs.map((tab) => (
            <div key={tab.id} className="flex items-center justify-center">
              {renderStandardTab(tab)}
            </div>
          ))}

          {/* Slot 3 (CENTER): Raised Crayon Circular "+" Features Trigger nestled in the curved cradle */}
          <div className="relative h-full flex items-center justify-center">
            <button
              type="button"
              title={isMoreOpen ? 'Đóng menu tính năng' : 'Mở tất cả tính năng học tập'}
              aria-label={isMoreOpen ? 'Đóng menu tính năng' : 'Mở tất cả tính năng học tập'}
              aria-expanded={isMoreOpen}
              onClick={() => setIsMoreOpen((prev) => !prev)}
              className={`hi-crayon-fill absolute -top-[20px] left-1/2 -translate-x-1/2 w-[56px] h-[56px] rounded-full flex items-center justify-center text-white transition-all duration-200 active:scale-90 cursor-pointer ${
                isMoreOpen
                  ? 'hi-crayon-dock-plus-open'
                  : isMoreRouteActive
                  ? 'hi-crayon-dock-plus ring-2 ring-[#ECB335]/85'
                  : 'hi-crayon-dock-plus hover:brightness-95'
              }`}
            >
              <Plus
                className={`w-7 h-7 stroke-[2.7] transition-transform duration-200 ${
                  isMoreOpen ? 'rotate-45' : 'rotate-0'
                }`}
              />
            </button>
          </div>

          {/* Slot 4: Vocabulary Notebook */}
          <div className="flex items-center justify-center">
            {renderStandardTab(vocabTab)}
          </div>

          {/* Slot 5: Profile Avatar (Crayon Slate Circle + Initial/Photo + Crown) */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              title="Hồ sơ cá nhân"
              aria-label="Hồ sơ cá nhân"
              aria-current={isProfileActive && !isMoreOpen ? 'page' : undefined}
              onClick={() => navigateTo('profile')}
              className={`relative z-10 w-[45px] h-[45px] flex items-center justify-center rounded-full transition-all duration-150 active:scale-90 cursor-pointer ${
                isProfileActive && !isMoreOpen
                  ? 'hi-crayon-fill hi-crayon-dock-circle-active'
                  : 'hover:bg-black/[0.04]'
              }`}
            >
              <div
                className={`hi-crayon-fill hi-crayon-fill-slate relative w-[34px] h-[34px] rounded-full overflow-hidden flex items-center justify-center ${
                  isProfileActive && !isMoreOpen
                    ? 'border-2 border-white shadow-xs'
                    : 'border-[1.8px] border-[#2E2925]/70 shadow-xs'
                }`}
              >
                {hasAvatarImage ? (
                  <img
                    alt="Avatar"
                    className="w-full h-full object-cover object-top"
                    src={avatarUrl}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="text-sm font-black text-white leading-none select-none font-crayon">
                    {avatarInitial}
                  </span>
                )}
              </div>
              {isPro && (
                <span
                  className="profile-pro-badge absolute -top-0.5 right-0 leading-none select-none z-20"
                  title={isPremium ? 'HiVocab PREMIUM' : 'HiVocab PRO'}
                >
                  <Crown
                    className={`w-4 h-4 drop-shadow-xs stroke-[2.2] ${
                      isPremium
                        ? 'text-[#6D28D9] fill-[#A855F7]'
                        : 'text-[#B45309] fill-[#F59E0B]'
                    }`}
                  />
                </span>
              )}
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
}

export default MobileBottomNav;
