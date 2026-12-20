// src/components/admin/AdminHeader.jsx
// Studio Header with Breadcrumbs, Live Sync Indicator, PRO Metric, Refresh & Mobile Quick-Tab Strip
import React from 'react';

const MOBILE_QUICK_TABS = [
  { id: 'overview', label: 'Tổng quan', icon: 'dashboard' },
  { id: 'orders', label: 'Đơn hàng', icon: 'receipt_long' },
  { id: 'subscriptions', label: 'Hội viên', icon: 'card_giftcard' },
  { id: 'users', label: 'Tài khoản', icon: 'group' },
  { id: 'learners', label: 'Người học', icon: 'insights' },
  { id: 'reports', label: 'Báo lỗi', icon: 'bug_report' },
];

export function AdminHeader({
  activeTab = 'overview',
  activeTabTitle,
  onOpenMobile,
  onRefresh,
  isRefreshing,
  activeProCount = 0,
  pendingReportsCount = 0,
  onSelectTab,
}) {
  return (
    <header className="sticky top-0 z-30 bg-[#FAF5EB]/95 backdrop-blur-md border-b-2 border-[#DECDBB] pwa-safe-top transition-colors">
      <div className="h-14 sm:h-16 px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2.5 sm:gap-4">
        {/* Left: Mobile Toggle & Breadcrumbs */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobile}
            className="lg:hidden w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#382E2B] bg-[#FFFDF9] hover:bg-[#FAF5EB] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] transition-all cursor-pointer active:translate-y-0.5 shrink-0"
            title="Mở menu điều hướng"
            aria-label="Mở menu điều hướng"
          >
            <span className="material-symbols-outlined text-[20px] block">menu</span>
          </button>

          <div className="flex items-center gap-2 text-xs font-bold text-[#6E6259] min-w-0">
            <div className="items-center gap-1.5 hidden sm:flex">
              <span className="w-2 h-2 rounded-full bg-[#4D6B53]"></span>
              <span className="hover:text-[#382E2B] transition-colors font-extrabold uppercase tracking-wider text-[11px] text-[#86756C]">
                HiVocab Studio
              </span>
            </div>
            <span className="material-symbols-outlined text-[14px] text-[#86756C] hidden sm:inline">
              chevron_right
            </span>
            <h1 className="font-quicksand font-black text-[14px] sm:text-base text-[#382E2B] truncate flex items-center gap-1.5">
              <span className="truncate">{activeTabTitle}</span>
            </h1>
          </div>
        </div>

        {/* Right: Sync Status, Badges & Quick Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Realtime Sync Indicator */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E8F1E8] border border-[#8FB383] text-[11px] font-black text-[#4D6B53] shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-[#4D6B53] animate-pulse"></span>
            <span>Supabase Trực tuyến</span>
          </div>

          {/* Active PRO Metric Badge - Bấm để nhảy tới tab Hội viên */}
          <button
            type="button"
            onClick={() => onSelectTab?.('subscriptions')}
            className="min-h-[38px] sm:min-h-0 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FBECE7] hover:bg-[#FDDED4] border border-[#D95D39] text-[11px] font-black text-[#D95D39] shadow-2xs transition-all cursor-pointer active:translate-y-0.5"
            title="Bấm để xem danh sách Hội viên PRO"
          >
            <span>👑</span>
            <span className="tabular-nums font-black">{activeProCount} PRO</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl text-[#382E2B] bg-[#FFFDF9] hover:bg-[#FAF5EB] border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] transition-all active:translate-y-0.5 disabled:opacity-50 cursor-pointer flex items-center justify-center shrink-0"
            title="Tải lại toàn bộ dữ liệu quản trị"
            aria-label="Tải lại toàn bộ dữ liệu quản trị"
          >
            <span className={`material-symbols-outlined text-[19px] ${isRefreshing ? 'animate-spin text-[#D95D39]' : ''}`}>
              refresh
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Quick-Switch Tab Strip (eliminates repeated hamburger taps for core ops) */}
      <div className="lg:hidden px-3 pb-2.5 pt-0.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {MOBILE_QUICK_TABS.map((t) => {
          const isActive = activeTab === t.id;
          const showReportBadge = t.id === 'reports' && pendingReportsCount > 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab?.(t.id)}
              className={`shrink-0 min-h-[36px] px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-[#4D6B53] text-white border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B]'
                  : 'bg-[#FFFDF9] text-[#382E2B] border border-[#E3D7C5]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">{t.icon}</span>
              <span>{t.label}</span>
              {showReportBadge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums leading-none ${
                    isActive ? 'bg-[#FFFDF9] text-[#D95D39]' : 'bg-[#FBECE7] text-[#D95D39]'
                  }`}
                >
                  {pendingReportsCount}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenMobile}
          className="shrink-0 min-h-[36px] px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1 bg-[#F5EFE3] text-[#382E2B] border border-[#E3D7C5] active:scale-95 transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[15px]">apps</span>
          <span>Tất cả</span>
        </button>
      </div>
    </header>
  );
}

export default AdminHeader;
