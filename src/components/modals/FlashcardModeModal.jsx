// src/components/modals/FlashcardModeModal.jsx
// 100% Cozy Crayon Handcrafted Theme - Flashcard Direction Selector (Anh-Việt / Việt-Anh)
import React, { useState, useEffect } from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { Zap, X, Check, ArrowRight } from 'lucide-react';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonButton, CrayonChip, CrayonDialog } from '../ui/crayon/index.jsx';

export function FlashcardModeModal() {
  const { modals, closeModal } = useModal();
  const { navigateTo } = useRoute();
  const isOpen = Boolean(modals?.flashcardMode?.open);
  const onSelect = modals?.flashcardMode?.onSelect;

  const [selectedMode, setSelectedMode] = useState(() => {
    try {
      return localStorage.getItem('hivocab_flashcard_mode') || 'en_vi';
    } catch {
      return 'en_vi';
    }
  });

  useEffect(() => {
    if (isOpen) {
      try {
        const saved = localStorage.getItem('hivocab_flashcard_mode');
        if (saved === 'en_vi' || saved === 'vi_en') {
          setSelectedMode(saved);
        }
      } catch (_) {}
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStart = (modeToUse = selectedMode) => {
    try {
      localStorage.setItem('hivocab_flashcard_mode', modeToUse);
    } catch (_) {}

    if (typeof window !== 'undefined') {
      window._flashcardMode = modeToUse;
    }

    closeModal('flashcardMode');

    if (typeof onSelect === 'function') {
      onSelect(modeToUse);
    } else {
      if (typeof window !== 'undefined') {
        window._practiceMode = 0;
      }
      navigateTo('learning');
    }
  };

  return (
    <CrayonDialog
      open={isOpen}
      onClose={() => closeModal('flashcardMode')}
      labelledBy="flashcard-mode-modal-title"
      className="max-w-md p-4 sm:p-6 select-none"
    >
        {/* Header Ribbon */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b-2 border-[#3D352E]/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <Zap className="w-6 h-6 sm:w-7 sm:h-7 text-[#DE5D53] shrink-0" />
            <div className="min-w-0">
              <h2 id="flashcard-mode-modal-title" className="text-base sm:text-xl font-black text-[#3D352E] tracking-tight">
                Chế độ Flashcard
              </h2>
              <p className="text-[11px] sm:text-xs text-[#786F66] font-medium">
                Chọn chiều ôn tập phù hợp với mục tiêu của bạn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeModal('flashcardMode')}
            className="w-9 h-9 rounded-full bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 flex items-center justify-center shrink-0 cursor-pointer transition-all"
            aria-label="Đóng"
          >
            <X className="w-4 h-4 text-[#3D352E] stroke-[2.5]" />
          </button>
        </div>

        {/* 2 Options Cards */}
        <div className="space-y-2.5 sm:space-y-3 mb-4 sm:mb-5">
          {/* OPTION 1: Anh -> Việt */}
          <div
            onClick={() => setSelectedMode('en_vi')}
            className={`p-3.5 sm:p-4 rounded-2xl border-2 cursor-pointer transition-all ${
              selectedMode === 'en_vi'
                ? 'bg-[#EAF5E4] border-[#557A46] shadow-[0_4px_0px_#557A46]'
                : 'bg-white hover:bg-white border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
            }`}
          >
            <div className="flex items-start justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-xl bg-white border border-[#3D352E]/30 font-black text-[11px] sm:text-xs text-[#3D352E] shrink-0 mt-0.5 sm:mt-0">EN <ArrowRight className="w-3 h-3 text-[#557A46]" /> VI</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-black text-sm sm:text-base text-[#3D352E]">
                      Flashcard Anh - Việt
                    </h3>
                    <CrayonChip tone="primary">
                      Khuyên dùng
                    </CrayonChip>
                  </div>
                  <p className="text-xs text-[#786F66] mt-1 leading-relaxed">
                    Mặt trước xem <strong>từ tiếng Anh, phát âm</strong>; lật mặt sau để xem <strong>nghĩa tiếng Việt</strong>.
                  </p>
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedMode === 'en_vi'
                    ? 'border-[#557A46] bg-[#557A46] text-white'
                    : 'border-[#786F66]/60 bg-white'
                }`}
              >
                {selectedMode === 'en_vi' && <Check className="w-3 h-3 text-white" />}
              </div>
            </div>

            {/* Quick Preview Pill */}
            <div className="mt-2.5 pt-2 border-t border-[#3D352E]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] text-[#786F66]">
              <span>Mặt trước: <strong className="text-[#3D352E]">Reluctance /rɪˈlʌk.təns/</strong></span>
              <span>Mặt sau: <strong className="text-[#557A46]">Sự miễn cưỡng</strong></span>
            </div>
          </div>

          {/* OPTION 2: Việt -> Anh */}
          <div
            onClick={() => setSelectedMode('vi_en')}
            className={`p-3.5 sm:p-4 rounded-2xl border-2 cursor-pointer transition-all ${
              selectedMode === 'vi_en'
                ? 'bg-[#FDEEE9] border-[#DE5D53] shadow-[0_4px_0px_#DE5D53]'
                : 'bg-white hover:bg-white border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
            }`}
          >
            <div className="flex items-start justify-between gap-2.5 sm:gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-xl bg-white border border-[#3D352E]/30 font-black text-[11px] sm:text-xs text-[#3D352E] shrink-0 mt-0.5 sm:mt-0">VI <ArrowRight className="w-3 h-3 text-[#DE5D53]" /> EN</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-black text-sm sm:text-base text-[#3D352E]">
                      Flashcard Việt - Anh
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#92400E]/30">
                      Nhớ chủ động
                    </span>
                  </div>
                  <p className="text-xs text-[#786F66] mt-1 leading-relaxed">
                    Mặt trước xem <strong>nghĩa tiếng Việt</strong>; lật mặt sau để xem <strong>từ tiếng Anh &amp; phiên âm</strong>.
                  </p>
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                  selectedMode === 'vi_en'
                    ? 'border-[#DE5D53] bg-[#DE5D53] text-white'
                    : 'border-[#786F66]/60 bg-white'
                }`}
              >
                {selectedMode === 'vi_en' && <Check className="w-3 h-3 text-white" />}
              </div>
            </div>

            {/* Quick Preview Pill */}
            <div className="mt-2.5 pt-2 border-t border-[#3D352E]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] text-[#786F66]">
              <span>Mặt trước: <strong className="text-[#3D352E]">Sự miễn cưỡng</strong></span>
              <span>Mặt sau: <strong className="text-[#DE5D53]">Reluctance /rɪˈlʌk.təns/</strong></span>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2.5">
          <CrayonButton
            variant="outline"
            size="md"
            onClick={() => closeModal('flashcardMode')}
            className="w-1/3"
          >
            Hủy
          </CrayonButton>
          <CrayonButton
            variant="primary"
            size="md"
            onClick={() => handleStart(selectedMode)}
            className="w-2/3 gap-2"
          >
            <span>Bắt đầu học</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </CrayonButton>
        </div>
    </CrayonDialog>
  );
}

export default FlashcardModeModal;
