// src/components/pages/PageTopics.jsx
// Thư Viện Sách Cổ Kính (Antique 3D Wooden Bookcase & Crayon Folders)
// Connected to live production Supabase data via useTopics()
import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  Search,
  Sparkles,
  Plus,
  ChevronRight,
  ChevronLeft,
  X,
  ArrowLeft,
  Trash2,
  Pencil,
  Crown,
  BookOpen,
} from 'lucide-react';
import { useTopics } from '../../hooks/useTopics.js';
import { useModal } from '../../context/ModalContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { prefetchTopicDetail } from '../../services/db.js';

// ---------------------------------------------------------------------------
// DESIGN SYSTEM TOKENS & VINTAGE BOOKBINDING PALETTE
// ---------------------------------------------------------------------------
const VINTAGE_BOOK_COLORS = [
  '#8C3B32', // Crimson Leather
  '#3F5E45', // Forest Sage
  '#B57C2E', // Aged Ochre
  '#3B586B', // Prussian Slate
  '#5E435D', // Vintage Aubergine
  '#7A4930', // Russet Saddle
  '#4B5D4E', // Moss Lichen
  '#99583D', // Burnt Terracotta
  '#3D4E5E', // Oxford Navy
  '#6B533B', // Raw Umber
];

// ---------------------------------------------------------------------------
// COMPACT PROPORTIONAL BOOK SCALING FORMULA (Damped Log Scale)
// Fits 12+ books comfortably on a single shelf row without extremes
// ---------------------------------------------------------------------------
function getBookDimensions(wordCount, isSingleShelfView = false) {
  const effectiveWords = wordCount > 0 ? wordCount : 120;
  const clamped = Math.max(25, Math.min(3500, effectiveWords));
  const minLog = Math.log10(25);
  const maxLog = Math.log10(3500);
  const ratio = (Math.log10(clamped) - minLog) / (maxLog - minLog);

  const scale = isSingleShelfView ? 1.14 : 1.0;
  const widthPx = Math.max(42, Math.round((38 + ratio * 20) * scale));
  const heightPx = Math.round((152 + ratio * 28) * scale);

  return { widthPx, heightPx, ratio };
}

// ---------------------------------------------------------------------------
// NATURAL LEANING POSTURE GENERATOR
// Makes books pack snugly and lean gently into neighbors instead of rigid gaps
// ---------------------------------------------------------------------------
function getBookLeanStyle(index, totalBooks) {
  const pattern = index % 7;
  if (totalBooks <= 2) {
    return index === 1
      ? { rotateDeg: -4.5, marginLeftPx: 5, marginRightPx: 2 }
      : { rotateDeg: -0.5, marginLeftPx: 0, marginRightPx: 0 };
  }
  if (pattern === 2) {
    return { rotateDeg: -4.8, marginLeftPx: 6, marginRightPx: 2 };
  }
  if (pattern === 5) {
    return { rotateDeg: -3.2, marginLeftPx: 4, marginRightPx: 1 };
  }
  if (pattern === 6 && index < totalBooks - 1) {
    return { rotateDeg: 2.6, marginLeftPx: 1, marginRightPx: 4 };
  }
  const microTilt = index % 2 === 0 ? -0.4 : 0.4;
  return { rotateDeg: microTilt, marginLeftPx: -1, marginRightPx: 0 };
}

// ---------------------------------------------------------------------------
// REALISTIC WEB AUDIO SYNTHESIZER FOR BOOK OPEN & PAGE FLIP
// ---------------------------------------------------------------------------
function playCrayonSound(type, muted) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'book-open') {
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(105, now);
      thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      thumpGain.gain.setValueAtTime(0.16, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thumpOsc.start(now);
      thumpOsc.stop(now + 0.16);

      const duration = 0.36;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.08 * white) / 1.08;
        lastOut = output[i];
        const t = i / ctx.sampleRate;
        const flutter = 0.65 + 0.35 * Math.sin(t * 95);
        output[i] *= flutter * 2.2;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, now + 0.03);
      filter.frequency.exponentialRampToValueAtTime(2100, now + 0.18);
      filter.frequency.exponentialRampToValueAtTime(950, now + 0.35);
      filter.Q.setValueAtTime(1.8, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(0.18, now + 0.06);
      noiseGain.gain.exponentialRampToValueAtTime(0.12, now + 0.22);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      whiteNoise.start(now + 0.02);
      whiteNoise.stop(now + 0.36);
    } else if (type === 'page-flip' || type === 'book-pull') {
      const duration = 0.16;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.07);
      filter.frequency.exponentialRampToValueAtTime(1100, now + 0.16);
      filter.Q.setValueAtTime(2.2, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.16);
    }
  } catch (_) {
    // Ignore audio context restrictions
  }
}

// ---------------------------------------------------------------------------
// SMART FORMATTERS FOR REAL SUPABASE TOPICS & FOLDERS
// ---------------------------------------------------------------------------
function formatShelfDisplayName(folderId, folderLabel, count) {
  const key = String(folderId || '').trim().toLowerCase();
  const suffix = count > 0 ? ` (${count} cuốn)` : '';
  if (key.includes('9+') || (key.includes('thpt') && key.includes('2027'))) {
    return `9+ THPT Quốc Gia 2027${suffix}`;
  }
  if (key.includes('thpt') || key.includes('đgnl') || key.includes('dgnl')) {
    return 'THPT / ĐGNL 2026 (Cô MP)';
  }
  if (key === 'cam' || key.includes('cambridge')) {
    return `CAM — Cambridge IELTS${suffix}`;
  }
  if (key.includes('actual')) {
    return `IELTS Actual Tests${suffix}`;
  }
  if (key.includes('dest')) {
    return `Destination C1–C2${suffix}`;
  }
  if (key === 'ielts') {
    return `IELTS Trọng Điểm${suffix}`;
  }
  if (key.includes('cefr') || key.includes('oxford')) {
    return `CEFR — Oxford 3000™ & 5000™${suffix}`;
  }
  if (key.includes('sat')) {
    return `SAT — Digital SAT Barron 3500${suffix}`;
  }
  if (key.includes('toeic')) {
    return `TOEIC — Từ Vựng Thương Mại${suffix}`;
  }
  if (key.includes('common')) {
    return 'Common Words — 60 Chủ Đề Từ Vựng Đời Sống (60 cuốn)';
  }
  if (key === 'personal') {
    return `Từ Vựng Đã Lưu (Cá Nhân)${suffix}`;
  }
  return `${folderLabel || folderId}${suffix}`;
}

function getShortSpineTitle(rawName, category) {
  const title = String(rawName || '').trim();
  if (!title) return 'Chủ đề';

  // Cambridge IELTS shorthand
  const camMatch = title.match(/\b(?:cambridge(?:\s+ielts)?|cam)\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
  if (camMatch && String(category || '').toLowerCase().includes('cam')) {
    return `CAM ${camMatch[1].replace(/\s+/g, '')}`;
  }

  // IELTS Actual Vol shorthand
  const volMatch = title.match(/\b(?:vol(?:ume)?\.?)\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
  if (volMatch && String(category || '').toLowerCase().includes('actual')) {
    return `IELTS Vol ${volMatch[1].replace(/\s+/g, '')}`;
  }

  // Cô MP THPT topics shorthand with 2026 tags matching reference design
  if (title.toLowerCase().includes('300+') && title.toLowerCase().includes('trọng điểm')) {
    return '300+ Từ Trọng Điểm THPT 2026';
  }
  if (title.toLowerCase().includes('cấu trúc tiếng anh')) {
    return 'Cấu Trúc Tiếng Anh THPT 2026';
  }
  if (title.toLowerCase().includes('collocation')) {
    return 'Collocation Trọng Điểm 2026';
  }
  if (title.toLowerCase().includes('c1-c2') && title.toLowerCase().includes('thpt')) {
    return 'Từ Vựng Nâng Cao C1–C2 2026';
  }
  if (title.toLowerCase().includes('mở rộng') && (title.toLowerCase().includes('26-27') || title.toLowerCase().includes('2026') || title.toLowerCase().includes('trọng điểm'))) {
    return 'Mở Rộng Từ Trọng Điểm 26–27';
  }

  // Destination C1-C2 units shortening
  if (title.toLowerCase().includes('unit 26') && title.toLowerCase().includes('preference')) {
    return 'Unit 26: Preference & Leisure';
  }

  // Strip common verbose prefixes/suffixes for spine legibility
  return title
    .replace(/^\(Cô MP\)\s*/i, '')
    .replace(/^Chủ đề:\s*/i, '')
    .replace(/^Ôn thi TN THPT:\s*/i, '')
    .replace(/\s*[-—–]\s*Destination\s*C1[-–]C2$/i, '')
    .replace(/\s*[-—–]\s*Dễ xuất hiện.*$/i, '')
    .trim();
}

function inferBookCefr(rawName, category) {
  const text = `${rawName || ''} ${category || ''}`.toLowerCase();
  if (text.includes('c1-c2') || text.includes('c1–c2') || text.includes('dest') || text.includes('sat')) {
    return 'C1–C2';
  }
  if (text.includes('5000') || text.includes('7.5') || text.includes('cam') || text.includes('actual')) {
    return 'B2–C1';
  }
  if (text.includes('3000') || text.includes('cefr')) {
    return 'A1–B2';
  }
  if (text.includes('thpt') || text.includes('dgnl') || text.includes('đgnl') || text.includes('ielts')) {
    return 'B1–B2';
  }
  if (text.includes('toeic')) {
    return 'A2–B2';
  }
  return 'A2–B1';
}

function estimateFallbackWords(rawName, category, actualWords) {
  if (actualWords && actualWords > 0) return actualWords;
  const text = `${rawName || ''} ${category || ''}`.toLowerCase();
  if (text.includes('3500')) return 3500;
  if (text.includes('3000')) return 3000;
  if (text.includes('5000')) return 2000;
  if (text.includes('600')) return 600;
  if (text.includes('actual')) return 560;
  if (text.includes('cam')) return 450;
  if (text.includes('300+')) return 320;
  if (text.includes('dest')) return 185;
  return 100;
}

function getTopicContextLabel(book, shelf) {
  if (book.description && book.description.trim()) {
    return book.description.trim();
  }
  const key = String(shelf?.id || book.category || '').trim().toLowerCase();
  if (key === 'cam' || key.includes('cambridge')) return 'Bộ đề Cambridge IELTS · Học từ theo Passage';
  if (key.includes('actual')) return 'Bộ đề IELTS Actual Tests · Từ vựng đọc hiểu';
  if (key.includes('dest')) return 'Giáo trình Destination C1–C2 chuyên sâu';
  if (key.includes('thpt') || key.includes('dgnl') || key.includes('đgnl')) return 'Từ vựng & cấu trúc trọng điểm ôn thi THPT';
  if (key.includes('sat')) return 'Digital SAT · Từ vựng học thuật cấp cao';
  if (key.includes('cefr') || key.includes('oxford')) return 'Từ vựng cốt lõi chuẩn Oxford CEFR';
  if (key.includes('toeic')) return 'Từ vựng tiếng Anh giao tiếp & thương mại';
  if (key.includes('common')) return 'Chủ đề giao tiếp đời sống thông dụng';
  if (key === 'personal') return 'Bộ từ vựng cá nhân bạn đã tạo';
  return 'Chủ đề từ vựng 5 chế độ luyện tập FSRS-6';
}

// ---------------------------------------------------------------------------
// SUB-COMPONENT: REAL OPEN TWO-PAGE BOOK SPREAD (Revealed smoothly on hover/tap)
// ---------------------------------------------------------------------------
function OpenBookSpread({
  book,
  shelf,
  progress,
  isTouchOpened,
  onCloseTouchBook,
  onOpenBook,
  onRenameTopic,
  onDeleteTopic,
}) {
  const contextText = getTopicContextLabel(book, shelf);
  const wordLabel = book.wordCount > 0 ? `${book.wordCount} từ vựng` : 'Đang cập nhật';
  const learnedLabel =
    book.wordCount > 0
      ? `Đã thuộc ${book.learnedCount}/${book.wordCount} từ`
      : `Trình độ ${book.cefr}`;

  return (
    <div
      style={{ backgroundColor: book.coverColor }}
      className="relative w-full h-full rounded-[11px] border-2 border-[#3D352E] shadow-[0_12px_24px_rgba(61,53,46,0.22),0_4px_0px_#3D352E] overflow-hidden"
    >
      {/* Fixed-size 2-page spread anchored at center so expanding smoothly unveils outward */}
      <div className="topic-book-spread-canvas absolute inset-y-0 p-[4px] sm:p-[5px] flex">
        {/* Top & Bottom central bookbinding V-notch accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-5 h-1.5 bg-[#3D352E] rounded-b-sm z-30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-1.5 bg-[#3D352E] rounded-t-sm z-30"
        />
        {/* Coral ribbon bookmark tab inside lower center seam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-2.5 h-3.5 bg-[#DE5D53] border-x border-t border-[#3D352E] rounded-t-[2px] z-20"
        />

        {/* Two-page spread container */}
        <div className="relative flex-1 grid grid-cols-2 h-full overflow-hidden rounded-[7px] border-[1.5px] border-[#3D352E] bg-[#EAE0CF]">
          {/* Central spine gutter shadow overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-5 z-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(61,53,46,0.14) 47%, rgba(61,53,46,0.28) 50%, rgba(61,53,46,0.14) 53%, transparent 100%)',
            }}
          />

          {/* LEFT PAGE: Folder Badge + Full Topic Title + Description */}
          <div className="topic-book-page-left relative z-10 flex flex-col justify-between p-2.5 sm:p-3 border-r border-[#C9B79E] text-left overflow-hidden">
            <div className="topic-book-page-ink flex flex-col justify-between h-full">
              <div className="flex items-center justify-between gap-1">
                <span className="px-1.5 py-0.5 rounded-full bg-[#FAF5EB] text-[#3D352E] border border-[#3D352E]/65 text-[8px] font-black tracking-wide uppercase truncate max-w-[74px]">
                  {shelf.code}
                </span>
                {book.isLockedPro ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#3D352E] text-[8px] font-black shrink-0 inline-flex items-center gap-0.5">
                    <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
                    <span>PRO</span>
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#EAF5E4] text-[#3D6130] border border-[#3D352E]/70 text-[8px] font-black shrink-0">
                    {book.cefr}
                  </span>
                )}
              </div>

              <div className="my-auto py-1 space-y-1.5">
                <div className="flex items-start gap-1">
                  <h4 className="font-display font-extrabold text-[11px] sm:text-[12px] leading-[1.28] text-[#3D352E] line-clamp-3 flex-1 min-w-0">
                    {book.title}
                  </h4>
                  {book.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRenameTopic(book);
                      }}
                      title={`Đổi tên "${book.title}"`}
                      aria-label={`Đổi tên ${book.title}`}
                      className="w-5 h-5 rounded-md bg-[#FAF5EB] hover:bg-[#EFE5D5] text-[#6E6259] hover:text-[#3D352E] border border-[#3D352E]/60 transition-colors flex items-center justify-center shrink-0 cursor-pointer mt-0.5"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
                <div className="w-7 h-[1.5px] rounded-full bg-[#D7C3A8]" />
                <p className="text-[9.5px] sm:text-[10px] font-semibold text-[#6E6259] leading-[1.35] line-clamp-3">
                  {contextText}
                </p>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-dashed border-[#DFD1BC] text-[8.5px] font-bold text-[#8E8176]">
                <span>Mục lục</span>
                <span>tr. 01</span>
              </div>
            </div>
          </div>

          {/* RIGHT PAGE: Stats + Progress Bar + Open Lesson CTA */}
          <div className="topic-book-page-right relative z-10 flex flex-col justify-between p-2.5 sm:p-3 text-left overflow-hidden">
            <div className="topic-book-page-ink flex flex-col justify-between h-full">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-[#557A46]">
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span>Chi tiết</span>
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  {book.isCustom && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTopic(book.id, book.title);
                      }}
                      title={`Xóa "${book.title}"`}
                      aria-label={`Xóa ${book.title}`}
                      className="w-5 h-5 rounded-full bg-white hover:bg-[#DE5D53] text-[#3D352E] hover:text-white border border-[#3D352E] transition-colors flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                  {isTouchOpened && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTouchBook();
                      }}
                      aria-label="Đóng sách"
                      className="w-5 h-5 rounded-full bg-[#FAF5EB] hover:bg-[#EFE5D5] text-[#3D352E] border border-[#3D352E] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="my-auto py-1 space-y-2">
                <div className="rounded-xl bg-[#FAF5EB] border border-[#E5D8CD] px-2 py-1.5 space-y-0.5">
                  <div className="text-[10.5px] sm:text-[11px] font-black text-[#3D352E] tabular-nums truncate">
                    {wordLabel}
                  </div>
                  <div className="text-[9px] sm:text-[9.5px] font-bold text-[#6E6259] tabular-nums truncate">
                    {learnedLabel}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[9px] font-extrabold text-[#3D352E]">
                    <span>Tiến độ</span>
                    <span className="text-[#557A46] tabular-nums">{progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EFE6D6] border border-[#3D352E] overflow-hidden">
                    <div
                      className="h-full bg-[#557A46] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenBook(book, shelf);
                  }}
                  className={`w-full py-1.5 px-2 rounded-full border-[1.5px] border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 text-[10px] font-extrabold text-white flex items-center justify-center gap-1 cursor-pointer transition-all ${
                    book.isLockedPro
                      ? 'bg-[#DE5D53] hover:bg-[#C84C42]'
                      : 'bg-[#557A46] hover:bg-[#466839]'
                  }`}
                >
                  <span>{book.isLockedPro ? 'Mở khóa PRO' : 'Học ngay'}</span>
                  <ChevronRight className="w-3 h-3 shrink-0" />
                </button>
                <div className="flex items-center justify-end text-[8.5px] font-bold text-[#8E8176]">
                  <span>tr. 02</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SUB-COMPONENT: SINGLE MINIMALIST SHELF ROW (WOODEN TAG + BOOKS + LINE)
// ---------------------------------------------------------------------------
function ShelfRowTier({
  shelf,
  isSingleShelfView,
  openTouchBookId,
  onSetOpenTouchBookId,
  onSelectFolder,
  onOpenBook,
  onAddBookToShelf,
  onDeleteFolder,
  onRenameTopic,
  onDeleteTopic,
}) {
  const scrollRef = useRef(null);
  const openIntentTimerRef = useRef(null);
  const closeGraceTimerRef = useRef(null);
  const lastPointerTypeRef = useRef('mouse');
  const [hoverBookId, setHoverBookId] = useState(null);
  const hoverBookIdRef = useRef(null);
  hoverBookIdRef.current = hoverBookId;

  const cancelOpenIntent = useCallback(() => {
    if (openIntentTimerRef.current) {
      clearTimeout(openIntentTimerRef.current);
      openIntentTimerRef.current = null;
    }
  }, []);

  const cancelCloseGrace = useCallback(() => {
    if (closeGraceTimerRef.current) {
      clearTimeout(closeGraceTimerRef.current);
      closeGraceTimerRef.current = null;
    }
  }, []);

  const ensureBookVisibleOnPart = useCallback((bookId, bookEl, prevOpenId) => {
    const scroller = scrollRef.current;
    if (!scroller || !bookEl) return;
    if (scroller.scrollWidth <= scroller.clientWidth + 4) return;

    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640;
    const openWidth = isDesktop ? 316 : 276;
    const sRect = scroller.getBoundingClientRect();
    const bRect = bookEl.getBoundingClientRect();

    const prevIdx = prevOpenId
      ? shelf.books.findIndex((b) => b.id === prevOpenId)
      : -1;
    const nextIdx = shelf.books.findIndex((b) => b.id === bookId);

    // If a book strictly before this one is closing at the exact same moment,
    // our left edge naturally shifts back left to absorb its freed space.
    let expectedLeft = bRect.left;
    if (prevIdx !== -1 && prevIdx < nextIdx) {
      const prevBook = shelf.books[prevIdx];
      const prevSpineW = getBookDimensions(prevBook.sizeWords, isSingleShelfView).widthPx;
      expectedLeft -= openWidth - prevSpineW;
    }

    const projectedRight = expectedLeft + openWidth + 16;
    if (projectedRight > sRect.right) {
      const overflow = projectedRight - sRect.right;
      const shift = Math.min(overflow, openWidth - 48);
      if (shift > 12) {
        scroller.scrollBy({ left: shift, behavior: 'smooth' });
      }
    }
  }, [shelf.books, isSingleShelfView]);

  const handleBookMouseEnter = useCallback(
    (bookId, bookEl) => {
      cancelOpenIntent();
      const isTouchOnly =
        lastPointerTypeRef.current === 'touch' ||
        (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches);
      if (!bookId || isTouchOnly) return;

      // Re-entering the already-open book preserves it without closing
      if (hoverBookIdRef.current === bookId) {
        cancelCloseGrace();
        return;
      }

      openIntentTimerRef.current = setTimeout(() => {
        openIntentTimerRef.current = null;
        cancelCloseGrace();
        const prevOpenId = hoverBookIdRef.current;
        setHoverBookId(bookId);
        prefetchTopicDetail(bookId);
        ensureBookVisibleOnPart(bookId, bookEl, prevOpenId);
      }, 120);
    },
    [cancelOpenIntent, cancelCloseGrace, ensureBookVisibleOnPart]
  );

  const handleBookMouseLeave = useCallback(
    (bookId) => {
      cancelOpenIntent();
      if (hoverBookIdRef.current === bookId) {
        cancelCloseGrace();
        // Hold briefly so moving onto an adjacent neighbor book stays stationary
        // until openIntent swaps cleanly in sync without neighbor slip.
        closeGraceTimerRef.current = setTimeout(() => {
          closeGraceTimerRef.current = null;
          setHoverBookId((curr) => (curr === bookId ? null : curr));
        }, 340);
      }
    },
    [cancelOpenIntent, cancelCloseGrace]
  );

  useEffect(
    () => () => {
      cancelOpenIntent();
      cancelCloseGrace();
    },
    [cancelOpenIntent, cancelCloseGrace]
  );

  const handleScrollShelf = (dir) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const shelfHasOpenBook =
    Boolean(hoverBookId) ||
    shelf.books.some((b) => b.id === openTouchBookId);

  return (
    <section className={`relative ${shelfHasOpenBook ? 'z-30' : 'z-10'}`}>
      {/* 1. WOODEN FOLDER TAG + MINIMAL CONTROLS (Directly on #FAF5EB canvas) */}
      <div className="flex items-center justify-between gap-2.5 px-1 sm:px-2 mb-1">
        <button
          type="button"
          onClick={() => onSelectFolder(isSingleShelfView ? 'all' : shelf.id)}
          className="wood-folder-tag min-h-[40px] px-3.5 py-1.5 rounded-2xl border-2 border-[#3D352E] flex items-center gap-2 cursor-pointer active:translate-y-0.5 transition-all min-w-0 max-w-full"
        >
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-[#FAF5EB] border border-[#3D352E]/80 shrink-0"
          />
          <span className="font-display font-extrabold text-xs sm:text-sm text-[#3D352E] tracking-tight truncate">
            {shelf.name}
          </span>
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[#3D352E]/65 shrink-0"
          />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {shelf.books.length > 8 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleScrollShelf(-1)}
                title="Kéo sang trái"
                aria-label="Kéo danh sách sách sang trái"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#FAF5EB] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer flex items-center justify-center active:translate-y-0.5 transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScrollShelf(1)}
                title="Kéo sang phải"
                aria-label="Kéo danh sách sách sang phải"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#FAF5EB] text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer flex items-center justify-center active:translate-y-0.5 transition-all"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {!isSingleShelfView ? (
            <button
              type="button"
              onClick={() => onSelectFolder(shelf.id)}
              className="min-h-[38px] px-3 py-1 rounded-full bg-white hover:bg-[#F6E9D2]/60 text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[11px] sm:text-xs font-extrabold cursor-pointer flex items-center gap-1 transition-all shrink-0 active:translate-y-0.5"
            >
              <span>Mở riêng</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDeleteFolder(shelf.id, shelf.code)}
                title={`Xóa thư mục "${shelf.code}"`}
                className="min-h-[38px] min-w-[38px] p-2 rounded-full bg-white hover:bg-rose-50 text-[#DE5D53] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer transition-all flex items-center justify-center shrink-0 active:translate-y-0.5"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onSelectFolder('all')}
                className="min-h-[38px] px-3.5 py-1 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-extrabold cursor-pointer flex items-center gap-1.5 shrink-0 active:translate-y-0.5 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Tất cả</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. BOOKS STANDING DIRECTLY ON A CLEAN SINGLE LINE */}
      <div
        ref={scrollRef}
        className="w-full min-w-0 overflow-x-auto shelf-line-scrollbar"
      >
        <div className="min-w-full w-max px-1 sm:px-2 pt-11 sm:pt-12 pb-2">
          <div
            className={`flex items-end px-2 sm:px-3 relative z-10 ${
              shelf.books.length === 0
                ? 'min-h-[84px]'
                : isSingleShelfView
                ? 'min-h-[214px]'
                : 'min-h-[192px] sm:min-h-[198px]'
            }`}
          >
            {shelf.books.length === 0 ? (
              <div className="flex items-center gap-3 pb-4 px-1 text-[#6E6259] text-xs font-bold">
                <span>Thư mục này chưa có cuốn sách nào.</span>
                <button
                  type="button"
                  onClick={() => onAddBookToShelf(shelf.id)}
                  className="px-3.5 py-1.5 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white font-extrabold border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer active:translate-y-0.5 transition-all"
                >
                  + Thêm chủ đề đầu tiên
                </button>
              </div>
            ) : (
              shelf.books.map((book, idx) => {
                const progress = book.progress;
                const dims = getBookDimensions(book.sizeWords, isSingleShelfView);
                const lean = getBookLeanStyle(idx, shelf.books.length);
                const isTouchOpened = openTouchBookId === book.id;
                const isHoverOpened = hoverBookId === book.id;
                const isBookOpen = isTouchOpened || isHoverOpened;

                return (
                  <div
                    key={book.id}
                    data-book-open={isBookOpen ? 'true' : undefined}
                    onPointerDown={(e) => {
                      lastPointerTypeRef.current = e.pointerType || 'mouse';
                    }}
                    onClick={(e) => {
                      const isTouchInteraction =
                        lastPointerTypeRef.current === 'touch' ||
                        (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches);
                      if (isTouchInteraction) {
                        e.stopPropagation();
                        cancelOpenIntent();
                        cancelCloseGrace();
                        setHoverBookId(null);
                        if (isTouchOpened) {
                          onSetOpenTouchBookId(null);
                          return;
                        }
                        const prevOpenId = openTouchBookId;
                        onSetOpenTouchBookId(book.id);
                        prefetchTopicDetail(book.id);
                        ensureBookVisibleOnPart(book.id, e.currentTarget, prevOpenId);
                        return;
                      }
                      onOpenBook(book, shelf);
                    }}
                    onMouseEnter={(e) => handleBookMouseEnter(book.id, e.currentTarget)}
                    onMouseLeave={() => handleBookMouseLeave(book.id)}
                    onFocus={(e) => {
                      if (lastPointerTypeRef.current === 'touch') return;
                      try {
                        if (!e.currentTarget.matches(':focus-visible')) return;
                      } catch (_) {}
                      cancelCloseGrace();
                      const prevOpenId = hoverBookIdRef.current;
                      setHoverBookId(book.id);
                      prefetchTopicDetail(book.id);
                      ensureBookVisibleOnPart(book.id, e.currentTarget, prevOpenId);
                    }}
                    onBlur={() => handleBookMouseLeave(book.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenBook(book, shelf);
                      }
                    }}
                    style={{
                      '--spine-width': `${dims.widthPx}px`,
                      height: `${dims.heightPx}px`,
                      '--lean-deg': `${lean.rotateDeg}deg`,
                      marginLeft: `${lean.marginLeftPx}px`,
                      marginRight: `${lean.marginRightPx}px`,
                    }}
                    className="topic-book-item group relative cursor-pointer select-none shrink-0 text-[#FAF5EB] focus:outline-none"
                  >
                    {/* 1. REST STATE: CLASSIC VERTICAL BOOK ON LINE */}
                    <div
                      style={{ backgroundColor: book.coverColor }}
                      className="topic-book-spine absolute inset-0 rounded-t-[6px] rounded-b-[1px] border-2 border-[#3D352E] border-b-0 shadow-[2px_0_0_rgba(61,53,46,0.18)] flex flex-col items-center justify-between py-2.5 px-1"
                    >
                      {/* Top cream page-edge slice peeking cleanly at book crown */}
                      <div
                        aria-hidden="true"
                        className="absolute -top-2 left-0.5 right-0.5 h-2 rounded-t-[3px] bg-[#EFE8D6] border-[1.5px] border-b-0 border-[#3D352E] pointer-events-none"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(180deg, #FAF5EB 0px, #FAF5EB 1.5px, #D8C8B4 1.5px, #D8C8B4 2.5px)',
                        }}
                      />

                      {/* Spine cloth sheen gradient */}
                      <div
                        className="pointer-events-none absolute inset-0 rounded-t-[4px]"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(255,255,255,0.18) 0%, transparent 26%, transparent 74%, rgba(0,0,0,0.32) 100%)',
                        }}
                      />

                      {/* Top foil bands */}
                      <div className="w-full flex flex-col gap-0.5 relative z-10 px-0.5">
                        <div className="w-full h-[1.5px] bg-[#F3E2BA]/80" />
                        <div className="w-full h-[1px] bg-[#F3E2BA]/45" />
                      </div>

                      {/* Vertical Spine Title */}
                      <div className="writing-vertical flex-1 flex items-center justify-center my-1 px-0.5 overflow-hidden relative z-10">
                        <span className="font-display font-bold text-[10.5px] sm:text-[11px] leading-tight tracking-wide text-[#FAF5EB] drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)] truncate max-h-[118px]">
                          {book.shortSpine}
                        </span>
                      </div>

                      {/* Bottom status indicator & foil band */}
                      <div className="w-full flex flex-col items-center gap-1 relative z-10 px-0.5">
                        {book.isLockedPro ? (
                          <Crown className="w-2.5 h-2.5 text-[#FEF3C7] fill-[#F4B41A]" />
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full border border-[#3D352E]/70"
                            style={{
                              backgroundColor:
                                progress >= 80
                                  ? '#A3D98B'
                                  : progress > 0
                                  ? '#F4B41A'
                                  : '#F3E2BA',
                            }}
                          />
                        )}
                        <div className="w-full h-[1.5px] bg-[#F3E2BA]/80" />
                      </div>
                    </div>

                    {/* 2. HOVER / TOUCH-OPEN STATE: FULL OPEN TWO-PAGE REAL BOOK */}
                    <div className="topic-book-open absolute inset-x-0 bottom-0 z-30">
                      <OpenBookSpread
                        book={book}
                        shelf={shelf}
                        progress={progress}
                        isTouchOpened={isTouchOpened}
                        onCloseTouchBook={() => onSetOpenTouchBookId(null)}
                        onOpenBook={onOpenBook}
                        onRenameTopic={onRenameTopic}
                        onDeleteTopic={onDeleteTopic}
                      />
                    </div>
                  </div>
                );
              })
            )}

            {/* Minimal Add New Book Slot on the line */}
            <div className="flex flex-col items-center justify-end ml-2.5 select-none shrink-0">
              <button
                type="button"
                onClick={() => onAddBookToShelf(shelf.id)}
                title="Thêm chủ đề / sách mới vào thư mục này"
                aria-label="Thêm sách mới vào thư mục này"
                className="h-32 w-11 min-w-[44px] rounded-t-xl border-2 border-b-0 border-dashed border-[#3D352E]/35 hover:border-[#557A46] bg-white/45 hover:bg-white flex flex-col items-center justify-center gap-1 text-[#6E6259] hover:text-[#557A46] transition-all cursor-pointer active:scale-[0.96]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Crisp Single Line holding all books on top */}
          <div className="h-[2.5px] w-full bg-[#3D352E] rounded-full" />
          <div className="h-[3px] mx-2 bg-[#DFCCA8]/50 rounded-b-full" />
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// MAIN PAGE COMPONENT: PageTopics
// ---------------------------------------------------------------------------
export function PageTopics() {
  const {
    loading,
    categories,
    activeCategory,
    setActiveCategory,
    folderList,
    isUserPro,
    searchQuery,
    setSearchQuery,
    openTopic,
    handleRenameTopic,
    handleDeleteTopic,
    handleDeleteFolder,
  } = useTopics();

  const { openModal } = useModal();
  const { user, isPro: isAuthPro } = useAuth();
  const effectiveIsPro = Boolean(isUserPro || isAuthPro);

  const [renamingBook, setRenamingBook] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isSubmittingRename, setIsSubmittingRename] = useState(false);

  const openRenameDialog = useCallback((book) => {
    if (!book?.id) return;
    setRenamingBook(book);
    setRenameDraft(book.title || '');
  }, []);

  const closeRenameDialog = useCallback(() => {
    if (isSubmittingRename) return;
    setRenamingBook(null);
    setRenameDraft('');
  }, [isSubmittingRename]);

  const submitRenameDialog = useCallback(async (e) => {
    if (e) e.preventDefault();
    if (!renamingBook?.id || isSubmittingRename) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) return;
    if (trimmed === String(renamingBook.title || '').trim()) {
      setRenamingBook(null);
      setRenameDraft('');
      return;
    }
    setIsSubmittingRename(true);
    try {
      const ok = await handleRenameTopic(renamingBook.id, trimmed);
      if (ok) {
        setRenamingBook(null);
        setRenameDraft('');
      }
    } finally {
      setIsSubmittingRename(false);
    }
  }, [renamingBook, renameDraft, isSubmittingRename, handleRenameTopic]);

  const [libraryLayout, setLibraryLayout] = useState(() => {
    try {
      return localStorage.getItem('hivocab_library_layout') || 'shelf';
    } catch {
      return 'shelf';
    }
  }); // 'shelf' | 'folders'
  const [openTouchBookId, setOpenTouchBookId] = useState(null);
  const [recentBookIds, setRecentBookIds] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      const parsed = JSON.parse(localStorage.getItem('hivocab_recent_topic_ids') || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    } catch {
      return [];
    }
  });
  const soundMuted = false;

  // Category horizontal scroll & drag state
  const categoryScrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const isDraggingPills = useRef(false);
  const dragStartX = useRef(0);
  const dragScrollLeft = useRef(0);
  const hasDragged = useRef(false);

  const checkScrollState = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
    setHasOverflow(el.scrollWidth > el.clientWidth + 6);
  }, []);

  const handleCategoryWheel = useCallback((e) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    if (e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  }, []);

  const scrollCategoryPills = useCallback((direction) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    const scrollAmount = 240;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  }, []);

  const handleMouseDownPills = useCallback((e) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    isDraggingPills.current = true;
    hasDragged.current = false;
    dragStartX.current = e.pageX - el.offsetLeft;
    dragScrollLeft.current = el.scrollLeft;
  }, []);

  const handleMouseMovePills = useCallback((e) => {
    if (!isDraggingPills.current) return;
    const el = categoryScrollRef.current;
    if (!el) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - dragStartX.current) * 1.3;
    if (Math.abs(walk) > 4) {
      hasDragged.current = true;
    }
    el.scrollLeft = dragScrollLeft.current - walk;
  }, []);

  const handleMouseUpOrLeavePills = useCallback(() => {
    isDraggingPills.current = false;
  }, []);

  const handleOpenCreateTopic = useCallback(
    (defaultCategory) => {
      if (!user) {
        openModal('requireLogin', {
          title: 'Đăng nhập để tạo chủ đề',
          message:
            'Bạn cần đăng nhập tài khoản để tự tạo và xếp thêm sách từ vựng mới lên kệ nhé!',
          actionName: 'tạo chủ đề',
        });
        return;
      }
      if (defaultCategory && defaultCategory !== 'all') {
        openModal('createTopic', {
          initialStep: 'topic',
          defaultCategory,
        });
      } else {
        openModal('createTopic');
      }
    },
    [user, openModal]
  );

  // Transform live folderList & topics into Antique Bookcase shelves
  const shelves = useMemo(() => {
    return folderList.map((folder, shelfIdx) => {
      const folderCode = folder.label || folder.name || folder.id;
      const books = (folder.topics || []).map((topic, bookIdx) => {
        const actualWords = Number(topic.totalWords || topic.word_count || 0);
        const sizeWords = estimateFallbackWords(topic.name, folder.id, actualWords);
        const progress = Math.min(100, Math.max(0, Math.round(topic.progress || 0)));
        const learnedCount =
          actualWords > 0 ? Math.round((actualWords * progress) / 100) : 0;

        return {
          id: topic.id,
          title: topic.name || 'Chủ đề từ vựng',
          shortSpine: getShortSpineTitle(topic.name, folder.id),
          description: topic.description || '',
          coverColor:
            VINTAGE_BOOK_COLORS[(shelfIdx * 3 + bookIdx) % VINTAGE_BOOK_COLORS.length],
          wordCount: actualWords,
          sizeWords,
          learnedCount,
          progress,
          cefr: inferBookCefr(topic.name, folder.id),
          isLockedPro: Boolean(topic.is_pro && !effectiveIsPro),
          isCustom: Boolean(topic.user_id),
          category: topic.category || folder.id,
        };
      });

      return {
        id: folder.id,
        code: folderCode,
        name: formatShelfDisplayName(folder.id, folderCode, books.length),
        totalTopicsCount: books.length,
        avgProgress: folder.avgProgress || 0,
        books,
      };
    });
  }, [folderList, effectiveIsPro]);

  // Filter shelves & books by activeCategory and searchQuery
  const filteredShelves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shelves
      .filter((shelf) => activeCategory === 'all' || shelf.id.trim().toLowerCase() === activeCategory.trim().toLowerCase())
      .map((shelf) => {
        if (!q) return shelf;
        const matchingBooks = shelf.books.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.shortSpine.toLowerCase().includes(q) ||
            shelf.code.toLowerCase().includes(q)
        );
        if (
          shelf.name.toLowerCase().includes(q) ||
          shelf.code.toLowerCase().includes(q) ||
          matchingBooks.length > 0
        ) {
          return {
            ...shelf,
            books: matchingBooks.length > 0 ? matchingBooks : shelf.books,
          };
        }
        return null;
      })
      .filter(Boolean);
  }, [shelves, activeCategory, searchQuery]);

  // Aggregate library stats
  const stats = useMemo(() => {
    let totalBooks = 0;
    let totalWords = 0;
    let learnedWords = 0;
    shelves.forEach((s) => {
      totalBooks += s.books.length;
      s.books.forEach((b) => {
        totalWords += b.wordCount;
        learnedWords += b.learnedCount;
      });
    });
    return {
      totalShelves: shelves.length,
      totalBooks,
      totalWords,
      learnedWords,
      percent: totalWords > 0 ? Math.round((learnedWords / totalWords) * 100) : 0,
    };
  }, [shelves]);

  // Dynamic category filter pills
  const categoryPills = useMemo(() => {
    const pills = [
      { id: 'all', label: 'Tất cả thư mục', count: stats.totalBooks },
    ];
    shelves.forEach((shelf) => {
      pills.push({
        id: shelf.id,
        label: shelf.code,
        count: shelf.books.length,
      });
    });
    return pills;
  }, [shelves, stats.totalBooks]);

  useEffect(() => {
    checkScrollState();
    const el = categoryScrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkScrollState, { passive: true });
    window.addEventListener('resize', checkScrollState, { passive: true });
    return () => {
      el.removeEventListener('scroll', checkScrollState);
      window.removeEventListener('resize', checkScrollState);
    };
  }, [checkScrollState, categoryPills]);

  useEffect(() => {
    if (!categoryScrollRef.current) return;
    const activeEl = categoryScrollRef.current.querySelector('[data-active-pill="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeCategory]);

  // Sync libraryLayout with Settings changes
  useEffect(() => {
    const handleStorage = () => {
      try {
        const saved = localStorage.getItem('hivocab_library_layout');
        if (saved && (saved === 'shelf' || saved === 'folders')) {
          setLibraryLayout(saved);
        }
      } catch (_) {}
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Resolve recently opened books for the Quick Resume Strip
  const recentBooks = useMemo(() => {
    if (!recentBookIds.length || !shelves.length) return [];
    const lookup = new Map();
    shelves.forEach((shelf) => {
      shelf.books.forEach((book) => {
        lookup.set(String(book.id), { book, shelf });
      });
    });
    return recentBookIds.map((id) => lookup.get(String(id))).filter(Boolean);
  }, [recentBookIds, shelves]);

  // Clicking a book opens the existing live production Topic Detail flow!
  const handleOpenBook = useCallback(
    (book, shelf) => {
      playCrayonSound('book-open', soundMuted);
      setRecentBookIds((prev) => {
        const next = [book.id, ...prev.filter((id) => String(id) !== String(book.id))].slice(0, 3);
        try {
          localStorage.setItem('hivocab_recent_topic_ids', JSON.stringify(next));
        } catch (_) {}
        return next;
      });
      openTopic(book.id, book.title, book.category || shelf?.id);
    },
    [soundMuted, openTopic]
  );

  return (
    <div
      id="page-topics"
      onClick={() => openTouchBookId && setOpenTouchBookId(null)}
      className="page active min-h-screen text-[#382E2B] selection:bg-[#FEF3C7] selection:text-[#382E2B] lg:pl-[var(--sidebar-w,244px)] pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10 pwa-safe-top"
      style={{
        backgroundColor: '#FAF5EB',
        backgroundImage: 'radial-gradient(#E2D6C3 1.25px, transparent 1.25px)',
        backgroundSize: '22px 22px',
        fontFamily: "'Quicksand', 'Nunito', sans-serif",
      }}
    >
      {/* MAIN LIBRARY CONTENT AREA */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 max-w-[1400px] mx-auto w-full">
        {/* COMPACT TOP HEADER BAR */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 sm:pb-4 border-b-2 border-dashed border-[#DECDBB]">
          <div className="hidden lg:block">
            <p className="text-xs sm:text-sm font-semibold text-[#6E6259] tabular-nums">
              {stats.totalWords > 0 ? (
                <>
                  Đã thuộc{' '}
                  <strong className="text-[#557A46]">
                    {stats.learnedWords.toLocaleString()}
                  </strong>{' '}
                  / {stats.totalWords.toLocaleString()} từ vựng trên{' '}
                  <strong className="text-[#3D352E]">{stats.totalBooks} cuốn sách</strong>
                </>
              ) : (
                <>
                  Khám phá <strong className="text-[#3D352E]">{stats.totalBooks} cuốn sách</strong> trong{' '}
                  <strong className="text-[#3D352E]">{stats.totalShelves} thư mục chuyên đề</strong>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[180px] sm:min-w-[190px] max-w-full sm:max-w-xs lg:w-64 lg:flex-initial">
              <Search className="w-4 h-4 text-[#6E6259] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm sách (CAM 21, Cô MP, SAT...)"
                className="w-full h-10 pl-9 pr-8 py-1 rounded-full bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-bold text-[#3D352E] placeholder-[#8E8176] focus:outline-none focus:ring-2 focus:ring-[#557A46]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-0 top-0 bottom-0 min-w-[36px] flex items-center justify-center text-[#6E6259] hover:text-[#3D352E] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Create New Topic / Book Button — accessible on BOTH Mobile & Desktop */}
            <button
              type="button"
              onClick={() => handleOpenCreateTopic(activeCategory)}
              aria-label="Thêm sách từ vựng mới"
              title="Thêm sách mới"
              className="flex h-10 px-3 lg:px-4 rounded-full bg-[#DE5D53] hover:bg-[#C94D43] text-white font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Thêm sách mới</span>
            </button>

            {/* Mobile User Avatar Dropdown Trigger */}
            <button
              type="button"
              data-mobile-avatar="true"
              onClick={() => window.toggleMobileProfileDropdown?.()}
              aria-label="Mở menu tài khoản cá nhân"
              className="mobile-user-avatar lg:hidden w-10 h-10 min-w-[40px] min-h-[40px] rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] bg-[#FEF3C7] text-[#3D352E] flex items-center justify-center font-display font-extrabold text-xs cursor-pointer select-none overflow-hidden shrink-0 active:scale-[0.96]"
            >
              {user?.user_metadata?.avatar_url ? (
                <img
                  src={user.user_metadata.avatar_url}
                  alt={user?.user_metadata?.full_name || 'User'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>
                  {(user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || 'H').charAt(0).toUpperCase()}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* QUICK RESUME STRIP (Recently Opened Books) */}
        {recentBooks.length > 0 && !searchQuery && (
          <section className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-[11px] font-extrabold text-[#6E6259] whitespace-nowrap shrink-0">
              Tiếp tục học:
            </span>
            {recentBooks.map(({ book, shelf }) => (
              <button
                key={book.id}
                type="button"
                onClick={() => handleOpenBook(book, shelf)}
                className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-xl bg-[#FFFDF9] hover:bg-[#FEF3C7]/60 border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer shrink-0 max-w-[240px]"
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full border border-[#382E2B] shrink-0"
                  style={{ backgroundColor: book.coverColor }}
                />
                <span className="text-xs font-extrabold text-[#382E2B] truncate">
                  {book.title}
                </span>
                {book.progress > 0 && (
                  <span className="text-[10.5px] font-black tabular-nums text-[#4D6B53] bg-[#EAF3EB] px-1.5 py-0.5 rounded-md shrink-0">
                    {book.progress}%
                  </span>
                )}
              </button>
            ))}
          </section>
        )}

        {/* FOLDER / CATEGORY PILLS */}
        <section className="mt-4">
          <div className="flex items-center gap-1.5 mb-2 w-full min-w-0">
            {/* Scrollable Category Track with Left/Right Navigation */}
            {hasOverflow && (
              <button
                type="button"
                onClick={() => scrollCategoryPills('left')}
                disabled={!canScrollLeft}
                aria-label="Cuộn sang trái"
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-[#3D352E] shadow-[1px_2px_0px_#3D352E] flex items-center justify-center shrink-0 transition-all ${
                  canScrollLeft
                    ? 'bg-white hover:bg-[#FEF3C7] text-[#302A24] cursor-pointer active:scale-95'
                    : 'opacity-25 cursor-not-allowed bg-[#EFE8D6] text-[#786F66]'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            <div
              ref={categoryScrollRef}
              onWheel={handleCategoryWheel}
              onMouseDown={handleMouseDownPills}
              onMouseMove={handleMouseMovePills}
              onMouseUp={handleMouseUpOrLeavePills}
              onMouseLeave={handleMouseUpOrLeavePills}
              className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar scroll-smooth cursor-grab active:cursor-grabbing select-none"
            >
              {categoryPills.map((pill) => {
                const active =
                  activeCategory.toLowerCase() === pill.id.toLowerCase();
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-active-pill={active ? 'true' : undefined}
                    onClick={() => {
                      if (hasDragged.current) return;
                      playCrayonSound('page-flip', soundMuted);
                      setActiveCategory(pill.id);
                    }}
                    className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-full font-extrabold text-xs whitespace-nowrap border-2 border-[#3D352E] transition-all cursor-pointer flex items-center gap-1.5 select-none shrink-0 ${
                      active
                        ? 'bg-[#557A46] text-white shadow-[2px_3px_0px_#3D352E] -translate-y-0.5'
                        : 'bg-[#FFFDF9] hover:bg-[#FEF3C7] text-[#302A24]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-black border border-[#3D352E] ${
                        active
                          ? 'bg-[#FEF3C7] text-[#302A24]'
                          : 'bg-[#F4EDE2] text-[#786F66]'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasOverflow && (
              <button
                type="button"
                onClick={() => scrollCategoryPills('right')}
                disabled={!canScrollRight}
                aria-label="Cuộn sang phải"
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-[#3D352E] shadow-[1px_2px_0px_#3D352E] flex items-center justify-center shrink-0 transition-all ${
                  canScrollRight
                    ? 'bg-white hover:bg-[#FEF3C7] text-[#302A24] cursor-pointer active:scale-95'
                    : 'opacity-25 cursor-not-allowed bg-[#EFE8D6] text-[#786F66]'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* MINIMALIST FOLDER LINES + BOOKS (OR CRAYON FOLDER GRID) */}
        {loading && shelves.length === 0 ? (
          <div className="mt-6 space-y-10">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-4">
                <div className="w-48 h-9 rounded-2xl bg-[#EFE0C4]/80 border-2 border-[#3D352E]/25 animate-pulse" />
                <div className="flex items-end gap-2 px-2 h-44 border-b-[2.5px] border-[#3D352E]/25">
                  {[1, 2, 3, 4, 5].map((b) => (
                    <div
                      key={b}
                      className="w-11 rounded-t-md bg-[#E8DCC8] animate-pulse"
                      style={{ height: `${130 + (b % 3) * 16}px` }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : filteredShelves.length === 0 ? (
          <div className="mt-6 text-center py-14 px-6 rounded-3xl bg-white border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E]">
            <p className="font-display font-extrabold text-base text-[#3D352E]">
              Không tìm thấy cuốn sách hoặc chủ đề nào phù hợp
            </p>
            <p className="text-xs font-semibold text-[#6E6259] mt-1">
              Bạn có thể thử từ khóa khác hoặc tự tạo thêm cuốn sách từ vựng mới nhé!
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {(searchQuery || activeCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('all');
                  }}
                  className="py-2.5 px-4 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#3D352E] font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer"
                >
                  Xem lại tất cả thư mục
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenCreateTopic(activeCategory)}
                className="py-2.5 px-5 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white font-extrabold text-xs border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm sách từ vựng mới</span>
              </button>
            </div>
          </div>
        ) : libraryLayout === 'shelf' ? (
          <div className="mt-5 space-y-8 sm:space-y-10">
            {filteredShelves.map((shelf) => (
              <ShelfRowTier
                key={shelf.id}
                shelf={shelf}
                isSingleShelfView={activeCategory !== 'all'}
                openTouchBookId={openTouchBookId}
                onSetOpenTouchBookId={setOpenTouchBookId}
                onSelectFolder={(folderId) => {
                  playCrayonSound('page-flip', soundMuted);
                  setOpenTouchBookId(null);
                  setActiveCategory(folderId);
                }}
                onOpenBook={handleOpenBook}
                onAddBookToShelf={(shelfId) => handleOpenCreateTopic(shelfId)}
                onDeleteFolder={handleDeleteFolder}
                onRenameTopic={openRenameDialog}
                onDeleteTopic={handleDeleteTopic}
              />
            ))}
          </div>
        ) : (
          <section className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredShelves.map((shelf) => (
              <div
                key={shelf.id}
                onClick={() => {
                  playCrayonSound('page-flip', soundMuted);
                  setActiveCategory(shelf.id);
                  setLibraryLayout('shelf');
                }}
                className="rounded-3xl bg-white border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-5 cursor-pointer hover:-translate-y-0.5 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="wood-folder-tag px-3 py-1 rounded-2xl border-2 border-[#3D352E] font-display font-extrabold text-xs text-[#3D352E] truncate">
                      {shelf.code}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-black text-[#557A46]">
                        {shelf.books.length} cuốn sách →
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFolder(shelf.id, shelf.code);
                        }}
                        title={`Xóa thư mục "${shelf.code}"`}
                        className="p-1.5 rounded-full bg-white hover:bg-rose-50 text-[#DE5D53] border border-[#3D352E] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <h3 className="font-display font-extrabold text-base text-[#3D352E] mt-3">
                    {shelf.name}
                  </h3>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#6E6259] mb-1">
                    <span>Tiến độ trung bình</span>
                    <span className="text-[#557A46] font-black">{shelf.avgProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EFE8D6] border border-[#3D352E] overflow-hidden mb-3">
                    <div
                      className="h-full bg-[#557A46]"
                      style={{ width: `${Math.min(100, shelf.avgProgress || 0)}%` }}
                    />
                  </div>
                  <div className="pt-2.5 border-t border-dashed border-[#DECDBB] flex items-center justify-between text-xs font-bold text-[#6E6259]">
                    <span>Ấn để xem sách trong thư mục</span>
                    <ChevronRight className="w-4 h-4 text-[#3D352E]" />
                  </div>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* MASCOT RECOMMENDATION BANNER */}
        <section className="mt-8 bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-5 sm:p-6 relative overflow-hidden">
          <div className="flex flex-col md:flex-row items-center justify-between gap-5 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] flex items-center justify-center overflow-hidden shrink-0">
                <img
                  alt="Bé Hổ đọc sách"
                  className="w-full h-full object-contain p-1 mix-blend-multiply"
                  src="/mascot/mascot_reading.png"
                  onError={(e) => {
                    e.currentTarget.src = '/mascot/mascot_cozy.png';
                  }}
                />
              </div>
              <div className="space-y-1">
                <h4 className="font-display font-extrabold text-sm sm:text-base text-[#3D352E] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#557A46] shrink-0" />
                  <span>Góc đọc sách cùng Bé Hổ — mở một cuốn để khám phá!</span>
                </h4>
                <p className="text-xs text-[#6E6259] font-semibold leading-relaxed">
                  Độ dày của gáy sách tương ứng với số lượng từ vựng bên trong. Di chuột trên máy tính hoặc chạm trên điện thoại để mở sách xem chi tiết (chạm lại để đóng, bấm Học ngay để bắt đầu).
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {renamingBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3D352E]/45 backdrop-blur-[2px]"
          onClick={closeRenameDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="rename-topic-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[4px_5px_0px_#3D352E] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3
                id="rename-topic-dialog-title"
                className="font-display font-extrabold text-base sm:text-lg text-[#3D352E] flex items-center gap-2"
              >
                <Pencil className="w-4 h-4 text-[#557A46] shrink-0" />
                <span>Đổi tên chủ đề</span>
              </h3>
              <button
                type="button"
                onClick={closeRenameDialog}
                disabled={isSubmittingRename}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full bg-[#FAF5EB] hover:bg-[#EFE5D5] text-[#3D352E] border border-[#3D352E] flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitRenameDialog} className="space-y-4">
              <div>
                <label
                  htmlFor="rename-topic-input"
                  className="block text-xs font-bold text-[#6E6259] mb-1.5"
                >
                  Tên chủ đề mới
                </label>
                <input
                  id="rename-topic-input"
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') closeRenameDialog();
                  }}
                  maxLength={120}
                  autoFocus
                  disabled={isSubmittingRename}
                  placeholder="Nhập tên chủ đề..."
                  className="w-full px-3.5 py-2.5 text-sm font-bold text-[#3D352E] bg-white border-2 border-[#3D352E] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#557A46]"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeRenameDialog}
                  disabled={isSubmittingRename}
                  className="px-4 py-2 rounded-full bg-[#FAF5EB] hover:bg-[#EFE5D5] text-[#3D352E] text-xs font-extrabold border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRename || !renameDraft.trim()}
                  className="px-5 py-2 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white text-xs font-extrabold border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingRename ? 'Đang lưu...' : 'Lưu tên mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default PageTopics;
