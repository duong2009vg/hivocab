// src/components/modals/SrsExplainerModal.jsx
// Pure React FSRS-6 DSR Explainer Modal (Intensity settings moved to PageProfile / Settings)
import React, { useState, useEffect } from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { getFSRSDesiredRetention } from '../../services/db.js';
import { getFSRSIntensityPreset, getFSRSLevelIntervals } from '../../utils/fsrs.js';
import { CrayonButton } from '../ui/crayon/index.jsx';

export function SrsExplainerModal() {
  const { modals, closeModal } = useModal();
  const { navigateTo } = useRoute();
  const isOpen = modals.srsExplainer?.open;
  const [desiredRetention, setDesiredRetentionState] = useState(() => getFSRSDesiredRetention());

  useEffect(() => {
    if (isOpen) {
      setDesiredRetentionState(getFSRSDesiredRetention());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activePreset = getFSRSIntensityPreset(desiredRetention);
  const levelIntervals = getFSRSLevelIntervals(desiredRetention);

  const handleGoToSettings = () => {
    closeModal('srsExplainer');
    navigateTo('profile');
  };

  return (
    <div
      id="modal-srs-explainer"
      onClick={(e) => { if (e.target === e.currentTarget) closeModal('srsExplainer'); }}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-[#3D352E]/55 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg bg-[#FAF5EB] rounded-3xl p-6 md:p-8 shadow-[0_6px_0px_#3D352E] fade-in max-h-[90vh] overflow-y-auto border-2 border-[#3D352E] text-[#3D352E] font-['Quicksand',sans-serif]">
        {/* Modal Header */}
        <div className="flex items-center justify-between mb-5 pb-3 border-b-2 border-[#3D352E]/15">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF5E4] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center text-[#557A46]">
              <span className="material-symbols-outlined text-[24px] icon-fill">published_with_changes</span>
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-[#3D352E]">Thuật toán ghi nhớ FSRS-6</h2>
              <p className="text-xs font-semibold text-[#786F66]">Mô hình trí nhớ DSR thế hệ mới (chuẩn Anki FSRS)</p>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={() => closeModal('srsExplainer')}
            className="w-9 h-9 p-0 shrink-0"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </CrayonButton>
        </div>

        {/* Modal Content */}
        <div className="flex flex-col gap-3.5 text-xs sm:text-sm text-[#786F66] font-medium">
          <p className="leading-relaxed">
            HiVocab sử dụng <strong className="text-[#3D352E]">FSRS-6 (Free Spaced Repetition Scheduler)</strong> — mô hình 21 tham số dựa trên{' '}
            <strong className="text-[#3D352E]">DSR (Difficulty – Stability – Retrievability)</strong> để dự đoán chính xác thời điểm bạn sắp quên từng từ, giúp giảm 20–30% số lượt ôn mà vẫn đạt tỷ lệ ghi nhớ mục tiêu.
          </p>

          {/* 3 DSR Variables */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <div className="font-black text-[#3D352E] text-xs">Độ khó (D · 1–10)</div>
              <p className="text-[11px] text-[#786F66] mt-0.5">Mức độ khó tự nhiên của từ; tự động cân bằng chống &quot;Ease Hell&quot;.</p>
            </div>
            <div className="p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <div className="font-black text-[#3D352E] text-xs">Độ bền (S · Ngày)</div>
              <p className="text-[11px] text-[#786F66] mt-0.5">Số ngày để xác suất nhớ giảm từ 100% xuống 90%.</p>
            </div>
            <div className="p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <div className="font-black text-[#3D352E] text-xs">Xác suất nhớ (R%)</div>
              <p className="text-[11px] text-[#786F66] mt-0.5">Khả năng nhớ lại từ ở thời điểm hiện tại theo đường cong quên.</p>
            </div>
          </div>

          {/* Current FSRS-6 Intensity Status + Shortcut to Settings */}
          <div className="p-3.5 rounded-2xl bg-[#EAF5E4] border-2 border-[#557A46]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-black text-[#3D6130]">
                Cường độ đang bật: {activePreset.title} ({activePreset.badge})
              </div>
              <div className="text-[11px] text-[#557A46] font-semibold mt-0.5">
                Lần ôn đầu: {activePreset.firstIntervals}
              </div>
            </div>
            <CrayonButton
              variant="outline"
              size="sm"
              onClick={handleGoToSettings}
              className="min-h-[34px] px-3.5 py-1.5 text-[11px] text-[#557A46] hover:bg-[#557A46] hover:text-white shrink-0"
            >
              Đổi trong Cài đặt →
            </CrayonButton>
          </div>

          {/* 6 Memory Level Mapping */}
          <div className="flex flex-col gap-2 mt-1">
            <div className="text-xs font-black text-[#3D352E]">
              Lịch ôn theo 6 cấp độ ở chế độ {activePreset.name}:
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#94a3b8' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 0 · Chưa học</span>
                <span className="text-[11px] font-semibold text-[#786F66]">Từ mới (S = 0)</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#f97316' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 1 · Vừa tiếp xúc / Cần ôn lại</span>
                <span className="text-[11px] font-bold text-amber-600">{levelIntervals[1]} (S &lt; 2.5d)</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#f59e0b' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 2 · Bắt đầu quen</span>
                <span className="text-[11px] font-bold text-amber-600">{levelIntervals[2]}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#0ea5e9' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 3 · Đang củng cố</span>
                <span className="text-[11px] font-bold text-sky-600">{levelIntervals[3]}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#a855f7' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 4 · Ghi nhớ tốt</span>
                <span className="text-[11px] font-bold text-purple-600">{levelIntervals[4]}</span>
              </div>
            </div>

            <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <span className="w-3.5 h-3.5 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: '#10b981' }}></span>
              <div className="flex-1 flex items-center justify-between gap-2">
                <span className="font-bold text-[#3D352E] text-xs">Lvl 5 · Trí nhớ sâu (Mastered)</span>
                <span className="text-[11px] font-bold text-[#557A46]">{levelIntervals[5]}</span>
              </div>
            </div>
          </div>

          <div className="mt-1 p-3.5 rounded-2xl bg-white border-2 border-[#3D352E]/15 text-xs text-[#786F66] leading-relaxed">
            <span className="font-black text-[#3D352E] block mb-1">4 mức đánh giá chuẩn FSRS:</span>
            <strong className="text-[#3D352E]">Quên (1)</strong>: Giảm độ bền S và ôn lại ngay · <strong className="text-[#3D352E]">Khó (2)</strong>: Giữ nhịp an toàn ·{' '}
            <strong className="text-[#3D352E]">Tốt (3)</strong>: Tăng độ bền chuẩn · <strong className="text-[#3D352E]">Dễ (4)</strong>: Giảm độ khó D và giãn cách dài hơn.
          </div>
        </div>

        {/* Modal Footer */}
        <div className="mt-6 flex justify-end">
          <CrayonButton
            variant="primary"
            size="md"
            onClick={() => closeModal('srsExplainer')}
            className="px-6"
          >
            Đã hiểu
          </CrayonButton>
        </div>
      </div>
    </div>
  );
}

export default SrsExplainerModal;
