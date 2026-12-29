// src/components/thpt/ExamHighlightPopover.jsx
// Pop-up nổi phong cách Sáp màu (Cozy Crayon) cho phép Highlight vàng bất kỳ từ/đoạn nào
// trong phòng làm bài THPT (cả Ngữ liệu lẫn Câu hỏi/Đáp án) trên PC & Mobile.

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Highlighter, Eraser } from 'lucide-react';
import {
  applyYellowHighlight,
  getHighlightableContainer,
  removeHighlightById,
  saveHighlightsForExam,
  countUniqueHighlights,
} from '../../utils/examHighlightUtils.js';
import { triggerHaptic } from '../ui/crayon/index.jsx';

function computePopoverCoords(rect) {
  if (!rect || (rect.width === 0 && rect.height === 0)) return null;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const centerX = rect.left + rect.width / 2;
  const clampedX = Math.max(76, Math.min(vw - 76, centerX));
  const placeBelow = rect.top < 76;
  const top = placeBelow ? rect.bottom + 10 : rect.top - 10;
  return { x: clampedX, y: top, placeBelow };
}

export function ExamHighlightPopover({ roomRef, examId, onHighlightsChange }) {
  const [popover, setPopover] = useState(null); // { mode: 'create' | 'remove', x, y, placeBelow, hlId? }
  const savedRangeRef = useRef(null);
  const popoverRef = useRef(null);
  const debounceRef = useRef(null);

  const notifyChange = useCallback(() => {
    const root = roomRef?.current;
    if (!root) return;
    if (examId) {
      saveHighlightsForExam(root, examId);
    }
    const total = countUniqueHighlights(root);
    onHighlightsChange?.(total);
  }, [roomRef, examId, onHighlightsChange]);

  const dismiss = useCallback(() => {
    savedRangeRef.current = null;
    setPopover(null);
  }, []);

  const inspectSelection = useCallback(() => {
    const root = roomRef?.current;
    if (!root || typeof window === 'undefined') return;
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return;
    }

    const text = sel.toString().trim();
    if (!text) return;

    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;

    const startContainer = getHighlightableContainer(range.startContainer);
    const endContainer = getHighlightableContainer(range.endContainer);
    if (!startContainer || !endContainer || startContainer !== endContainer) return;

    const rect = range.getBoundingClientRect();
    const coords = computePopoverCoords(rect);
    if (!coords) return;

    savedRangeRef.current = range.cloneRange();
    setPopover({ mode: 'create', ...coords });
  }, [roomRef]);

  useEffect(() => {
    const root = roomRef?.current;
    if (!root) return undefined;

    const handlePointerUp = (e) => {
      if (popoverRef.current?.contains(e.target)) return;

      const sel = window.getSelection?.();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(inspectSelection, 20);
        return;
      }

      // Clicking an existing yellow highlight opens the remove popover
      const mark = e.target instanceof Element ? e.target.closest('mark[data-hi-hl="true"]') : null;
      if (mark && root.contains(mark)) {
        const hlId = mark.getAttribute('data-hl-id');
        const coords = computePopoverCoords(mark.getBoundingClientRect());
        if (hlId && coords) {
          savedRangeRef.current = null;
          setPopover({ mode: 'remove', hlId, ...coords });
          return;
        }
      }

      dismiss();
    };

    const handleSelectionChange = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const sel = window.getSelection?.();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        // Only dismiss create-mode popover when selection clears
        setPopover((prev) => (prev?.mode === 'create' ? null : prev));
        return;
      }
      // Supports mobile long-press handle dragging cleanly
      debounceRef.current = setTimeout(inspectSelection, 160);
    };

    const handleScroll = () => {
      setPopover((prev) => (prev ? null : prev));
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };

    root.addEventListener('mouseup', handlePointerUp);
    root.addEventListener('touchend', handlePointerUp, { passive: true });
    document.addEventListener('selectionchange', handleSelectionChange);
    root.addEventListener('scroll', handleScroll, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      root.removeEventListener('mouseup', handlePointerUp);
      root.removeEventListener('touchend', handlePointerUp);
      document.removeEventListener('selectionchange', handleSelectionChange);
      root.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [roomRef, inspectSelection, dismiss]);

  const handleApplyHighlight = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const range = savedRangeRef.current;
    if (!range) {
      dismiss();
      return;
    }

    const hlId = applyYellowHighlight(range);
    try {
      window.getSelection?.()?.removeAllRanges();
    } catch {
      // ignore
    }
    dismiss();

    if (hlId) {
      triggerHaptic(8);
      notifyChange();
    }
  };

  const handleRemoveHighlight = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const root = roomRef?.current;
    if (root && popover?.hlId) {
      removeHighlightById(root, popover.hlId);
      triggerHaptic(6);
      notifyChange();
    }
    dismiss();
  };

  if (!popover) return null;

  return (
    <div
      ref={popoverRef}
      data-no-highlight="true"
      role="toolbar"
      aria-label="Công cụ highlight"
      style={{
        left: `${popover.x}px`,
        top: `${popover.y}px`,
        transform: popover.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      }}
      className="fixed z-[160] pointer-events-auto animate-in fade-in zoom-in-95 duration-120 select-none"
    >
      <div className="relative flex items-center bg-white border border-[#D8CBB8] rounded-full shadow-md p-1">
        {popover.mode === 'create' ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleApplyHighlight}
            aria-label="Highlight"
            title="Highlight"
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#FEF08A] hover:bg-[#FDE047] active:scale-95 text-[#382E2B] transition-all cursor-pointer"
          >
            <Highlighter className="w-4 h-4 stroke-[2.2] shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRemoveHighlight}
            aria-label="Bỏ highlight"
            title="Bỏ highlight"
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#FBECE7] hover:bg-[#F7D7CC] active:scale-95 text-[#B43E1D] transition-all cursor-pointer"
          >
            <Eraser className="w-4 h-4 stroke-[2.2] shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}

export default ExamHighlightPopover;
