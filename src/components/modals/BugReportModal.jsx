// src/components/modals/BugReportModal.jsx
// Cozy Crayon Bug Report & Feedback Modal with Flight Recorder logs,
// client-compressed screenshot upload/paste, and 1-click DOM Element Picker.
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { Sparkles, Bug, AlertTriangle, Pin, Crosshair, ImagePlus, X } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { submitUserReport, uploadBugReportAttachment } from '../../services/reportService.js';
import {
  getBrowserDiagnosticLogs,
  getSanitizedCurrentUrl,
  describeDomElement,
  compressReportImage,
} from '../../utils/browserLogger.js';
import { CrayonButton, CrayonChip } from '../ui/crayon/index.jsx';

const FEEDBACK_SUBTYPES = [
  { id: 'feature_request', label: 'Gợi ý tính năng mới', desc: 'Ý tưởng bạn muốn HiVocab phát triển' },
  { id: 'ui_ux_improve', label: 'Cải tiến giao diện & trải nghiệm', desc: 'Góp ý màu sắc, nút bấm, bố cục dễ dùng hơn' },
  { id: 'content_request', label: 'Đề xuất thêm chủ đề / bài học', desc: 'Bộ từ vựng, tài liệu bạn mong muốn có trên app' },
  { id: 'other_feedback', label: 'Phản hồi khác', desc: 'Bất kỳ chia sẻ hay cảm nghĩ nào của bạn' },
];

const BUG_SUBTYPES = [
  { id: 'wrong_answer', label: 'Sai đáp án / Dịch thuật', desc: 'Nghĩa từ, phiên âm, ví dụ hoặc đáp án chưa đúng' },
  { id: 'audio_error', label: 'Lỗi âm thanh / Phát âm', desc: 'Không nghe được âm thanh hoặc giọng đọc sai' },
  { id: 'ui_bug', label: 'Lỗi giao diện / Không bấm được', desc: 'Nút bị đơ, tràn viền, trắng trang hoặc che khuất' },
  { id: 'exam_error', label: 'Lỗi phòng luyện đề thi', desc: 'Lỗi câu hỏi, đồng hồ đếm giờ hoặc bảng nộp bài' },
  { id: 'other_bug', label: 'Lỗi kỹ thuật khác', desc: 'Các vấn đề phát sinh khác trong quá trình học' },
];

function formatKb(bytes) {
  if (!bytes) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function BugReportModal() {
  const { modals, closeModal } = useModal();
  const { user } = useAuth();
  const modalState = modals?.bugReport;
  const isOpen = Boolean(modalState?.open);

  const [activeTab, setActiveTab] = useState('feedback'); // 'feedback' | 'bug'
  const [subType, setSubType] = useState('feature_request');
  const [description, setDescription] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState(null);

  // Screenshot attachment state (compressed client-side; uploaded only on Submit)
  const [attachment, setAttachment] = useState(null); // { blob, ext, mime, width, height, sizeBytes, previewUrl }
  const [attachmentError, setAttachmentError] = useState('');
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const fileInputRef = useRef(null);

  // Interactive DOM element picker state ("Chấm vị trí bị lỗi")
  const [isPickingDom, setIsPickingDom] = useState(false);
  const [hoverRect, setHoverRect] = useState(null);
  const [hoverLabel, setHoverLabel] = useState('');
  const [pickedElement, setPickedElement] = useState(null);

  const revokeAttachmentPreview = useCallback((att) => {
    if (att?.previewUrl) {
      try {
        URL.revokeObjectURL(att.previewUrl);
      } catch {
        // ignore
      }
    }
  }, []);

  // Sync state ONLY ONCE when modal is opened
  useEffect(() => {
    if (!isOpen) {
      setIsPickingDom(false);
      setHoverRect(null);
      return;
    }

    const data = modalState?.data || {};
    const mode = data.initialType === 'feedback' || data.isFeedback ? 'feedback' : 'bug';
    setActiveTab(mode);
    setSubType(mode === 'feedback' ? 'feature_request' : 'wrong_answer');
    setDescription('');
    setUserEmail(user?.email || '');
    setShowDiagnostics(false);
    setIsSubmitting(false);
    setIsPickingDom(false);
    setHoverRect(null);
    setPickedElement(null);
    setAttachmentError('');
    setAttachment((prev) => {
      revokeAttachmentPreview(prev);
      return null;
    });

    try {
      setDiagnostics(getBrowserDiagnosticLogs());
    } catch {
      setDiagnostics(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Cleanup preview object URL on unmount
  useEffect(() => {
    return () => {
      setAttachment((prev) => {
        revokeAttachmentPreview(prev);
        return null;
      });
    };
  }, [revokeAttachmentPreview]);

  // Interactive DOM Picker listeners (active only while isPickingDom === true)
  useEffect(() => {
    if (!isOpen || !isPickingDom) return undefined;

    const isPickerUi = (el) =>
      Boolean(el?.closest?.('#hi-bug-dom-picker-bar') || el?.closest?.('#hi-bug-dom-picker-box'));

    const onMouseMove = (e) => {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (!target || isPickerUi(target)) {
        setHoverRect(null);
        return;
      }
      const r = target.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      setHoverRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      const desc = describeDomElement(target);
      setHoverLabel(desc ? `${desc.tag}${desc.text ? ` · "${desc.text.slice(0, 36)}"` : ''}` : '');
    };

    const onClick = (e) => {
      if (isPickerUi(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      const target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
      const desc = describeDomElement(target);
      if (desc) {
        setPickedElement(desc);
      }
      setIsPickingDom(false);
      setHoverRect(null);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsPickingDom(false);
        setHoverRect(null);
      }
    };

    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKeyDown, true);
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'crosshair';

    return () => {
      document.removeEventListener('mousemove', onMouseMove, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.cursor = prevCursor;
    };
  }, [isOpen, isPickingDom]);

  const handleImageFile = useCallback(
    async (file) => {
      if (!file) return;
      setAttachmentError('');
      setIsCompressingImage(true);
      try {
        const compressed = await compressReportImage(file);
        const previewUrl = URL.createObjectURL(compressed.blob);
        setAttachment((prev) => {
          revokeAttachmentPreview(prev);
          return { ...compressed, previewUrl };
        });
      } catch (err) {
        setAttachmentError(err?.message || 'Không thể xử lý ảnh này.');
      } finally {
        setIsCompressingImage(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [revokeAttachmentPreview]
  );

  const handlePaste = useCallback(
    (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].type?.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleImageFile(file);
            return;
          }
        }
      }
    },
    [handleImageFile]
  );

  if (!isOpen) return null;

  // When user is actively pointing at the broken UI element on the page
  if (isPickingDom) {
    return (
      <>
        <div
          id="hi-bug-dom-picker-bar"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[10002] flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#3D352E] text-[#FAF5EB] border-2 border-[#DE5D53] shadow-[0_6px_20px_rgba(0,0,0,0.3)] font-['Quicksand',sans-serif] max-w-[92vw]"
        >
          <Crosshair className="w-4 h-4 text-[#F5B745] shrink-0 animate-pulse" />
          <div className="text-xs font-bold leading-snug">
            Bấm trực tiếp vào nút hoặc vùng bị lỗi trên màn hình
            <span className="hidden sm:inline text-[#D9CEBA] font-semibold"> (nhấn ESC để hủy)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsPickingDom(false);
              setHoverRect(null);
            }}
            className="px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black cursor-pointer shrink-0"
          >
            Hủy
          </button>
        </div>
        {hoverRect && (
          <div
            id="hi-bug-dom-picker-box"
            style={{
              position: 'fixed',
              left: `${hoverRect.left}px`,
              top: `${hoverRect.top}px`,
              width: `${hoverRect.width}px`,
              height: `${hoverRect.height}px`,
              zIndex: 10001,
              pointerEvents: 'none',
            }}
            className="border-2 border-[#DE5D53] bg-[#DE5D53]/15 rounded-lg transition-all duration-75"
          >
            {hoverLabel && (
              <span className="absolute -top-6 left-0 px-2 py-0.5 rounded-md bg-[#DE5D53] text-white text-[10px] font-mono font-bold whitespace-nowrap shadow-xs">
                {hoverLabel}
              </span>
            )}
          </div>
        )}
      </>
    );
  }

  const data = modalState?.data || {};
  const feature = data.feature || data.featureContext || 'Chung';
  const contextData = data.contextData || {};
  const title = data.title || (activeTab === 'feedback' ? 'Góp ý phát triển HiVocab' : 'Báo cáo sự cố & Lỗi ứng dụng');

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSubType(tab === 'feedback' ? 'feature_request' : 'wrong_answer');
  };

  const currentSubtypes = activeTab === 'feedback' ? FEEDBACK_SUBTYPES : BUG_SUBTYPES;
  const selectedSubtypeObj = currentSubtypes.find((s) => s.id === subType) || currentSubtypes[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = description.trim();
    if (!text) {
      if (typeof window !== 'undefined' && window.showHiToast) {
        window.showHiToast('Vui lòng nhập nội dung mô tả chi tiết!', 'error');
      } else {
        alert('Vui lòng nhập nội dung mô tả chi tiết!');
      }
      return;
    }

    setIsSubmitting(true);
    try {
      let uploadedAttachment = null;
      if (attachment?.blob) {
        uploadedAttachment = await uploadBugReportAttachment(attachment);
      }

      const freshLogs = getBrowserDiagnosticLogs();
      const reportTypeLabel = activeTab === 'feedback' ? 'Góp ý' : 'Báo lỗi';
      const validUserId = (typeof user?.id === 'string' && user.id.length === 36) ? user.id : null;
      const userEmailVal = userEmail.trim() || user?.email || null;

      const payload = {
        user_id: validUserId,
        user_email: userEmailVal,
        report_type: reportTypeLabel,
        feature_context: feature || (activeTab === 'feedback' ? 'Hồ sơ cá nhân / Góp ý' : 'Báo lỗi hệ thống'),
        description: `[${selectedSubtypeObj?.label || subType}] ${text}`,
        context_data: {
          ...contextData,
          subType,
          subTypeLabel: selectedSubtypeObj?.label,
          modalTitle: title,
          targetWord: contextData?.word || freshLogs?.appContext?.learning?.word || null,
          targetUrl: getSanitizedCurrentUrl(),
          pickedElement: pickedElement || null,
          attachment: uploadedAttachment || null,
        },
        device_info: freshLogs,
        status: 'pending',
      };

      await submitUserReport(payload);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:report-submitted', { detail: payload }));
      }

      const successMsg = activeTab === 'feedback'
        ? 'Cảm ơn bạn! Ý kiến đóng góp quý báu đã được gửi tới đội ngũ HiVocab'
        : 'Cảm ơn bạn! Báo cáo lỗi kèm dữ liệu chẩn đoán đã được gửi tới quản trị viên';

      if (typeof window !== 'undefined' && window.showHiToast) {
        window.showHiToast(successMsg, 'success');
      } else {
        alert(successMsg);
      }

      setDescription('');
      setPickedElement(null);
      setAttachment((prev) => {
        revokeAttachmentPreview(prev);
        return null;
      });
      closeModal('bugReport');
    } catch (err) {
      console.error('[BugReportModal] Submit error:', err);
      const errMsg = err?.message || 'Có lỗi khi gửi báo cáo, vui lòng thử lại sau.';
      if (typeof window !== 'undefined' && window.showHiToast) {
        window.showHiToast(errMsg, 'error');
      } else {
        alert(errMsg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const errCount = diagnostics?.recentErrors?.length || 0;
  const netCount = diagnostics?.networkIssues?.length || 0;
  const crumbCount = diagnostics?.breadcrumbs?.length || 0;

  return (
    <div
      id="modal-bug-report"
      onPaste={handlePaste}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) closeModal('bugReport');
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-fade-in overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#FAF5EB] rounded-3xl border-2 border-[#3D352E] shadow-[0_6px_0px_#3D352E] p-5 sm:p-6 text-[#3D352E] space-y-3.5 max-h-[92dvh] my-auto overflow-y-auto font-['Quicksand',sans-serif]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-dashed border-[#3D352E]/20 pb-3">
          <div className="flex items-center gap-3">
            {activeTab === 'feedback' ? (
              <Sparkles className="w-7 h-7 text-[#B87A00] shrink-0" />
            ) : (
              <Bug className="w-7 h-7 text-[#DE5D53] shrink-0" />
            )}
            <div>
              <h3 className="text-lg font-black text-[#3D352E] font-quicksand leading-tight">
                {activeTab === 'feedback' ? 'Góp ý phát triển HiVocab' : 'Báo cáo lỗi & Phản hồi'}
              </h3>
              <p className="text-xs text-[#786F66] font-semibold mt-0.5">
                Đội ngũ kỹ thuật luôn lắng nghe để cải thiện ứng dụng mỗi ngày
              </p>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={() => closeModal('bugReport')}
            disabled={isSubmitting}
            className="w-9 h-9 p-0 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </CrayonButton>
        </div>

        {/* Tab switch between Feedback & Bug Report */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAEBE1] rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
          <button
            type="button"
            onClick={() => handleTabChange('feedback')}
            className={`py-2 px-3 rounded-full text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'feedback'
                ? 'bg-[#3D6130] text-white shadow-xs'
                : 'text-[#554D42] hover:text-[#3D352E]'
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'feedback' ? 'text-white' : 'text-[#554D42]'}`} />
            <span>Góp ý &amp; Đề xuất</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('bug')}
            className={`py-2 px-3 rounded-full text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'bug'
                ? 'bg-[#DE5D53] text-white shadow-xs'
                : 'text-[#554D42] hover:text-[#3D352E]'
            }`}
          >
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'bug' ? 'text-white' : 'text-[#DE5D53]'}`} />
            <span>Báo cáo sự cố</span>
          </button>
        </div>

        {/* Context Chip */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white border-2 border-[#3D352E]/20 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#DE5D53] font-bold inline-flex items-center gap-1 shrink-0">
              <Pin className="w-3.5 h-3.5 shrink-0" /> Vị trí:
            </span>
            <span className="font-bold text-[#3D352E] truncate">{feature}</span>
          </div>
          {(contextData?.word || diagnostics?.appContext?.learning?.word) && (
            <CrayonChip tone="coral" className="shrink-0">
              Từ: {contextData?.word || diagnostics?.appContext?.learning?.word}
            </CrayonChip>
          )}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Subtype selector */}
          <div>
            <label className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
              Phân loại vấn đề:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {currentSubtypes.map((st) => {
                const isSelected = subType === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSubType(st.id)}
                    className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-center ${
                      isSelected
                        ? 'bg-white border-[#3D352E] shadow-[0_3px_0px_#3D352E]'
                        : 'bg-white/60 border-[#3D352E]/20 hover:bg-white text-[#786F66]'
                    }`}
                  >
                    <span className={`text-xs font-black ${isSelected ? 'text-[#3D352E]' : 'text-[#786F66]'}`}>
                      {st.label}
                    </span>
                    <span className="text-[10px] text-[#786F66] line-clamp-1 mt-0.5">
                      {st.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Email field */}
          <div>
            <label className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1">
              Email nhận phản hồi {user ? '(tự động liên kết tài khoản)' : '(tùy chọn)'}:
            </label>
            <input
              type="email"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              placeholder="nhap.email@example.com để admin liên hệ giải đáp..."
              className="w-full px-3.5 py-2 rounded-2xl border-2 border-[#3D352E] bg-white shadow-[0_2px_0px_#3D352E] text-xs font-bold text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#557A46] placeholder:text-[#786F66]/60"
            />
          </div>

          {/* Description textarea */}
          <div>
            <label className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1">
              Mô tả chi tiết <span className="text-[#DE5D53]">*</span>:
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                activeTab === 'feedback'
                  ? 'Hãy chia sẻ mong muốn, gợi ý giao diện hoặc tính năng bạn muốn có trên HiVocab...'
                  : 'Mô tả ngắn lỗi bạn vừa gặp phải (có thể Ctrl+V dán ảnh chụp màn hình trực tiếp vào đây)...'
              }
              className="w-full p-3 rounded-2xl border-2 border-[#3D352E] bg-white shadow-[0_2px_0px_#3D352E] text-xs font-medium text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#557A46] resize-none placeholder:text-[#786F66]/60 leading-relaxed"
            />
          </div>

          {/* Optional Visual Context Tools: Screenshot Upload/Paste + DOM Element Picker */}
          {activeTab === 'bug' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleImageFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={isCompressingImage || isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 min-w-[155px] px-3 py-2 rounded-2xl border-2 border-dashed border-[#3D352E]/40 hover:border-[#3D352E] bg-white hover:bg-[#FDF8EE] text-xs font-bold text-[#3D352E] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                  <span>{isCompressingImage ? 'Đang nén ảnh...' : (attachment ? 'Đổi ảnh màn hình' : 'Đính kèm / Dán ảnh (Ctrl+V)')}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsPickingDom(true)}
                  className={`flex-1 min-w-[155px] px-3 py-2 rounded-2xl border-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    pickedElement
                      ? 'border-[#DE5D53] bg-[#FFF5F3] text-[#B83822]'
                      : 'border-dashed border-[#3D352E]/40 hover:border-[#3D352E] bg-white hover:bg-[#FDF8EE] text-[#3D352E]'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                  <span>{pickedElement ? 'Chấm lại vị trí lỗi' : 'Chấm vị trí bị lỗi'}</span>
                </button>
              </div>

              {attachmentError && (
                <p className="text-[11px] font-bold text-[#DE5D53] px-1">{attachmentError}</p>
              )}

              {/* Picked DOM element pill */}
              {pickedElement && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#FFF5F3] border-2 border-[#DE5D53]/40 text-[11px]">
                  <div className="min-w-0 truncate font-mono text-[#3D352E]">
                    <span className="font-black text-[#DE5D53]">🎯 Đã chấm:</span>{' '}
                    <span className="font-bold">{pickedElement.tag}</span>
                    {pickedElement.text ? ` "${pickedElement.text.slice(0, 38)}"` : ` (${pickedElement.selector})`}
                    {pickedElement.rect ? ` · ${pickedElement.rect.w}×${pickedElement.rect.h}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickedElement(null)}
                    className="p-1 rounded-lg hover:bg-[#DE5D53]/15 text-[#DE5D53] cursor-pointer shrink-0"
                    aria-label="Xóa vị trí đã chấm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Compressed screenshot preview */}
              {attachment?.previewUrl && (
                <div className="flex items-center gap-3 p-2 rounded-2xl bg-white border-2 border-[#3D352E]/25">
                  <img
                    src={attachment.previewUrl}
                    alt="Ảnh chụp màn hình đính kèm"
                    className="w-16 h-12 object-cover rounded-xl border border-[#3D352E]/20 shrink-0 bg-[#FAF5EB]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-black text-[#3D352E] truncate">Ảnh chụp màn hình đã đính kèm</div>
                    <div className="text-[10.5px] font-semibold text-[#786F66]">
                      {attachment.width}×{attachment.height}px · {formatKb(attachment.sizeBytes)} ({attachment.ext?.toUpperCase()})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachment((prev) => {
                        revokeAttachmentPreview(prev);
                        return null;
                      });
                    }}
                    className="p-1.5 rounded-xl hover:bg-red-50 text-[#DE5D53] cursor-pointer shrink-0"
                    aria-label="Gỡ ảnh đính kèm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Diagnostic Logs Preview Accordion */}
          <div className="rounded-2xl border-2 border-[#3D352E] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#786F66] hover:text-[#3D352E] hover:bg-[#FAF5EB] transition-colors cursor-pointer gap-2"
            >
              <div className="flex items-center gap-1.5 flex-wrap text-left">
                <span className="material-symbols-outlined text-[16px] text-[#557A46]">terminal</span>
                <span>Tự động đính kèm dữ liệu chẩn đoán</span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-[#EAF5E4] text-[#557A46] border border-[#557A46]/40">
                  {diagnostics?.browser || 'Browser'} • {diagnostics?.os || 'OS'}
                </span>
                {(errCount > 0 || netCount > 0) && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-red-50 text-[#DE5D53] border border-red-200">
                    {errCount} JS · {netCount} API
                  </span>
                )}
              </div>
              <span className="material-symbols-outlined text-[18px] shrink-0">
                {showDiagnostics ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {showDiagnostics && (
              <div className="p-3 bg-[#2D2620] text-[#FAF5EB] text-[11px] font-mono border-t-2 border-[#3D352E] space-y-1.5 max-h-40 overflow-y-auto">
                <div className="text-[#8FB383] font-bold pb-1 border-b border-white/10">
                  Build: {diagnostics?.appBuild?.commit || 'dev'} • {diagnostics?.os} • {diagnostics?.browser}
                  {diagnostics?.webView ? ` (${diagnostics.webView})` : ''} • {diagnostics?.viewport}
                </div>
                <div>Route: {diagnostics?.pathname}{diagnostics?.hash}</div>
                <div>
                  Bản ghi tự động: {crumbCount} bước thao tác · {errCount} lỗi JS/Console · {netCount} lỗi mạng/chậm
                </div>
                {diagnostics?.appContext && Object.keys(diagnostics.appContext).length > 0 && (
                  <div className="text-[#F5B745]">
                    Context: {Object.keys(diagnostics.appContext).join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t-2 border-dashed border-[#3D352E]/15">
            <CrayonButton
              variant="outline"
              size="md"
              onClick={() => closeModal('bugReport')}
              disabled={isSubmitting}
              className="px-5"
            >
              Hủy
            </CrayonButton>
            <CrayonButton
              type="submit"
              variant={activeTab === 'feedback' ? 'primary' : 'secondary'}
              size="md"
              disabled={isSubmitting || isCompressingImage}
              className="px-5 gap-2"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
                  <span>Đang gửi...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">
                    {activeTab === 'feedback' ? 'send' : 'report'}
                  </span>
                  <span>{activeTab === 'feedback' ? 'Gửi góp ý' : 'Gửi báo lỗi'}</span>
                </>
              )}
            </CrayonButton>
          </div>
        </form>
      </div>
    </div>
  );
}

export default BugReportModal;
