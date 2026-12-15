// src/components/bilingual/BilingualHeader.jsx
// Header & Navigation cho bài đọc song ngữ - Phong cách Cozy Crayon ấm áp

import React, { useState } from 'react';
import { PenTool, BookOpen, Flag, X, Highlighter, MessageSquare, PanelRight, SlidersHorizontal, ArrowLeft, ChevronDown } from 'lucide-react';
import { BilingualPassageSwitcher } from './BilingualPassageSwitcher.jsx';
import { getVolBookMeta } from '../../data/bilingualVolMeta.js';
import { CrayonSheet } from '../ui/crayon/index.jsx';

export function BilingualHeader({
  passage,
  activeTab,
  onTabChange,
  viewMode,
  onViewModeChange,
  fontSize,
  onChangeFontSize,
  showHighlights,
  onToggleHighlights,
  showVocabPopup,
  onToggleVocabPopup,
  showVocabSidebar,
  onToggleVocabSidebar,
  vocabCount = 0,
  onClose,
  onReportError,
  onSelectPassage,
}) {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);

  const title = passage?.title || `Passage ${passage?.passageNumber || ''}`;
  const titleVi = passage?.titleVi || '';
  const isNews = Boolean(passage?.isNewsArticle);
  const topicTxt = isNews
    ? passage?.topicName || 'Báo Song Ngữ'
    : passage?.topicName
      ? getVolBookMeta(passage.topicName).titleVi
      : 'IELTS Reading';
  const testTxt = isNews ? passage?.topicLabel || 'Chọn lọc' : passage?.testName || 'Test';
  const passTxt = isNews
    ? `Bài số ${passage?.passageNumber || ''}`
    : `Passage ${passage?.passageNumber || ''}`;
  const metaText = `${topicTxt} · ${testTxt} · ${passTxt}`;
  const canGapFill = !isNews || vocabCount > 0;

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#E3D7C5] md:border-b-2 md:border-[#382E2B] px-3 sm:px-6 md:px-8 py-2 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 md:shadow-[0_2px_0px_#382E2B] select-none pwa-safe-top-sticky">
        {/* Left: Prominent Back/Exit button on mobile + Breadcrumb Title with Quick Switcher */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 md:px-0 md:w-10 md:h-10 flex items-center justify-center gap-1 rounded-full md:rounded-2xl bg-[#FBECE7] md:bg-[#FFFDF9] border-[1.5px] border-[#D95D39]/55 md:border-2 md:border-[#382E2B] md:shadow-[2px_2px_0px_#382E2B] text-[#D95D39] md:text-[#382E2B] hover:bg-[#F9DDD4] md:hover:bg-[#FAF5EB] active:scale-95 transition-all shrink-0 cursor-pointer"
            title="Thoát bài đọc"
            aria-label="Thoát bài đọc"
          >
            <ArrowLeft className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="md:hidden text-xs font-extrabold leading-none">Thoát</span>
          </button>

          <div className="min-w-0 relative flex-1">
            <div className="flex items-center gap-1">
              <h1 className="font-heading font-black text-sm sm:text-base md:text-lg text-[#382E2B] truncate leading-tight">
                {title}
              </h1>
              <button
                type="button"
                onClick={() => setIsSwitcherOpen((prev) => !prev)}
                className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-[#FAF5EB] border border-[#E3D7C5] hover:border-[#382E2B] text-[#382E2B] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                title="Đổi bài đọc khác trong bộ đề"
                aria-label="Đổi bài đọc khác"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#6E6259] truncate mt-0.5">
              {titleVi ? `${titleVi} · ${metaText}` : metaText}
            </p>

            {/* Dropdown menu switcher */}
            <BilingualPassageSwitcher
              isOpen={isSwitcherOpen}
              onClose={() => setIsSwitcherOpen(false)}
              currentPassageId={passage?.id}
              onSelectPassage={onSelectPassage}
            />
          </div>
        </div>

        {/* Center: Tab Switcher (Đọc chủ động vs Đục lỗ) */}
        <div className="flex bg-[#F4EFE6] rounded-2xl p-1 border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] shrink-0">
          <button
            type="button"
            onClick={() => onTabChange('reading')}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm transition-all active:scale-95 cursor-pointer ${
              activeTab === 'reading'
                ? 'bg-[#5a7d4d] text-white font-black shadow-xs'
                : 'text-[#766C5F] hover:text-[#382E2B] font-bold'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Đọc chủ động</span>
          </button>

          {canGapFill && (
            <button
              type="button"
              onClick={() => onTabChange('gap-fill')}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm transition-all active:scale-95 cursor-pointer ${
                activeTab === 'gap-fill'
                  ? 'bg-[#5a7d4d] text-white font-black shadow-xs'
                  : 'text-[#766C5F] hover:text-[#382E2B] font-bold'
              }`}
            >
              <PenTool className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Đục lỗ song ngữ</span>
            </button>
          )}
        </div>

        {/* Right: Tools + Prominent Exit Button */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Desktop Tools only shown in Reading mode */}
          {activeTab === 'reading' && (
            <div className="hidden md:flex items-center gap-2">
              {/* Reading Display Toggles (Cozy Crayon HiVocab Style) */}
              <div className="flex items-center gap-1 bg-[#F4EFE6] rounded-2xl p-1 border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] text-xs font-black">
                <button
                  type="button"
                  onClick={onToggleHighlights}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                    showHighlights
                      ? 'bg-[#382E2B] text-white'
                      : 'text-[#766C5F] hover:text-[#382E2B]'
                  }`}
                  title={showHighlights ? 'Đang bật highlight từ vựng (nhấn để tắt)' : 'Đang tắt highlight từ vựng (nhấn để bật)'}
                >
                  <Highlighter className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Highlight</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleVocabPopup}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                    showVocabPopup
                      ? 'bg-[#382E2B] text-white'
                      : 'text-[#766C5F] hover:text-[#382E2B]'
                  }`}
                  title={showVocabPopup ? 'Đang bật popup tra từ (nhấn để tắt)' : 'Đang tắt popup tra từ (nhấn để bật)'}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Popup</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleVocabSidebar}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                    showVocabSidebar
                      ? 'bg-[#5a7d4d] text-white'
                      : 'text-[#766C5F] hover:text-[#382E2B]'
                  }`}
                  title={showVocabSidebar ? 'Ẩn bảng từ vựng trọng tâm' : 'Hiện bảng từ vựng trọng tâm'}
                >
                  <PanelRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">Từ vựng ({vocabCount})</span>
                </button>
              </div>

              {/* Font size adjustment */}
              <div className="flex items-center bg-[#F4EFE6] rounded-2xl p-1 border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] text-xs font-black text-[#382E2B]">
                <button
                  type="button"
                  onClick={() => onChangeFontSize(-1)}
                  className="px-2.5 py-1 hover:bg-white rounded-lg transition-colors cursor-pointer"
                  title="Giảm cỡ chữ"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFontSize(1)}
                  className="px-2.5 py-1 hover:bg-white rounded-lg transition-colors cursor-pointer"
                  title="Tăng cỡ chữ"
                >
                  A+
                </button>
              </div>

              {/* View mode filter */}
              <div className="flex bg-[#F4EFE6] rounded-2xl p-1 border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] text-xs font-black">
                <button
                  type="button"
                  onClick={() => onViewModeChange('bilingual')}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                    viewMode === 'bilingual'
                      ? 'bg-[#382E2B] text-white'
                      : 'text-[#766C5F] hover:text-[#382E2B]'
                  }`}
                >
                  Song ngữ
                </button>
                <button
                  type="button"
                  onClick={() => onViewModeChange('en')}
                  className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                    viewMode === 'en'
                      ? 'bg-[#382E2B] text-white'
                      : 'text-[#766C5F] hover:text-[#382E2B]'
                  }`}
                >
                  English
                </button>
              </div>

              {/* Report Button */}
              <button
                type="button"
                onClick={onReportError}
                className="w-9 h-9 rounded-2xl bg-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] text-[#C85A3F] flex items-center justify-center hover:bg-[#FFF3E8] active:translate-y-0.5 transition-all cursor-pointer"
                title="Báo lỗi bài đọc này"
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mobile Reading Controls Trigger (replaces 2nd sticky bar & duplicate Exit button) */}
          {activeTab === 'reading' && (
            <div className="flex md:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleVocabSidebar}
                className={`min-h-[44px] px-2.5 rounded-full border-[1.5px] flex items-center justify-center gap-1 text-xs font-extrabold transition-colors cursor-pointer ${
                  showVocabSidebar
                    ? 'bg-[#4D6B53] text-white border-[#382E2B]'
                    : 'bg-[#FFFDF9] text-[#382E2B] border-[#E3D7C5]'
                }`}
                aria-label="Từ vựng trọng tâm"
                title="Từ vựng trọng tâm"
              >
                <PanelRight className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">{vocabCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsMobileSettingsOpen(true)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] text-[#382E2B] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                aria-label="Cài đặt hiển thị bài đọc"
                title="Hiển thị & Cỡ chữ"
              >
                <SlidersHorizontal className="w-4.5 h-4.5" />
              </button>
            </div>
          )}

          {/* Desktop Prominent Exit Button (mobile already has Left Back Arrow) */}
          <button
            type="button"
            onClick={onClose}
            className="hidden md:flex items-center gap-1 px-4 py-2 rounded-2xl bg-[#D95D39] hover:bg-[#BF4D2C] text-white font-black text-sm shrink-0 border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer"
            title="Thoát bài đọc"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Thoát</span>
          </button>
        </div>
      </header>

      {/* Mobile Reading Settings Bottom Sheet */}
      <CrayonSheet
        open={isMobileSettingsOpen}
        onClose={() => setIsMobileSettingsOpen(false)}
        labelledBy="bilingual-mobile-settings-title"
        className="max-w-sm px-4 pt-1 pb-5"
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3D7C5]">
          <h2 id="bilingual-mobile-settings-title" className="text-base font-black text-[#382E2B]">
            Hiển thị bài đọc
          </h2>
          <button
            type="button"
            onClick={() => setIsMobileSettingsOpen(false)}
            aria-label="Đóng"
            className="w-11 h-11 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* View Mode Segmented */}
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#6E6259] block mb-1.5 px-1">
              Chế độ hiển thị
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F5EFE3] border border-[#E3D7C5]">
              <button
                type="button"
                onClick={() => onViewModeChange('bilingual')}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  viewMode === 'bilingual' ? 'bg-[#382E2B] text-white' : 'text-[#6E6259]'
                }`}
              >
                Song ngữ Anh–Việt
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('en')}
                className={`min-h-[42px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  viewMode === 'en' ? 'bg-[#382E2B] text-white' : 'text-[#6E6259]'
                }`}
              >
                Chỉ tiếng Anh
              </button>
            </div>
          </div>

          {/* Font Size */}
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#6E6259] block mb-1.5 px-1">
              Cỡ chữ bài đọc
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeFontSize(-1)}
                className="min-h-[44px] rounded-2xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] text-sm font-black text-[#382E2B] active:bg-[#F5EFE3] cursor-pointer"
              >
                A− Nhỏ hơn
              </button>
              <button
                type="button"
                onClick={() => onChangeFontSize(1)}
                className="min-h-[44px] rounded-2xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] text-sm font-black text-[#382E2B] active:bg-[#F5EFE3] cursor-pointer"
              >
                A+ Lớn hơn
              </button>
            </div>
          </div>

          {/* Toggles Grouped List */}
          <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/75">
            <button
              type="button"
              onClick={onToggleHighlights}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer active:bg-[#F5EFE3]"
            >
              <span className="flex items-center gap-2.5 text-sm font-extrabold text-[#382E2B]">
                <Highlighter className="w-4 h-4 text-[#4D6B53]" />
                <span>Highlight từ vựng</span>
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${showHighlights ? 'bg-[#E8F1E8] text-[#4D6B53]' : 'bg-[#F5EFE3] text-[#6E6259]'}`}>
                {showHighlights ? 'Đang bật' : 'Đã tắt'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleVocabPopup}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between text-left cursor-pointer active:bg-[#F5EFE3]"
            >
              <span className="flex items-center gap-2.5 text-sm font-extrabold text-[#382E2B]">
                <MessageSquare className="w-4 h-4 text-[#2A7BA0]" />
                <span>Popup tra nghĩa nhanh</span>
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${showVocabPopup ? 'bg-[#E8F1E8] text-[#4D6B53]' : 'bg-[#F5EFE3] text-[#6E6259]'}`}>
                {showVocabPopup ? 'Đang bật' : 'Đã tắt'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileSettingsOpen(false);
                onReportError?.();
              }}
              className="w-full min-h-[52px] px-4 py-3 flex items-center gap-2.5 text-left text-sm font-extrabold text-[#D95D39] cursor-pointer active:bg-[#F5EFE3]"
            >
              <Flag className="w-4 h-4" />
              <span>Báo lỗi bài đọc này</span>
            </button>
          </div>
        </div>
      </CrayonSheet>
    </>
  );
}

export default BilingualHeader;
