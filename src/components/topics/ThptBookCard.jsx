// src/components/topics/ThptBookCard.jsx
// 3 Bespoke Vietnamese THPT Editorial Textbook Card Styles (WinBook / Đột Phá Tư Duy inspired):
//  - Variant 0: "Tổng Ôn" — Forest Pine + Honey Gold wave + Open Book & Atom + Concentric Target Circles
//  - Variant 1: "Tăng Tốc" — Deep Pine + Terracotta arc + Cobalt Stopwatch + A/B/C/D Sheet + Grad Cap
//  - Variant 2: "Đột Phá" — Burnt Terracotta + Cream Spine + Golden Stage Tab + Swirling A/B/C/D Ribbon & Pencil
import React from 'react';
import { Crown, Pencil, Trash2 } from 'lucide-react';

function ThptActions({ book, onRenameTopic, onDeleteTopic }) {
  return (
    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
      {book.isLockedPro && (
        <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border-[1.5px] border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
          <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
          <span>PRO</span>
        </span>
      )}
      {book.isCustom && (
        <>
          <button
            type="button"
            title="Đổi tên chủ đề"
            aria-label={`Đổi tên ${book.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onRenameTopic?.(book);
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-black/30 hover:bg-black/50 text-white border border-white/35 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Xóa chủ đề"
            aria-label={`Xóa ${book.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteTopic?.(book.id, book.title);
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-black/30 hover:bg-[#DE5D53] text-white border border-white/35 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </>
      )}
    </div>
  );
}

// ============================================================================
// VARIANT 0: TỔNG ÔN KIẾN THỨC (Forest Pine + Honey Gold Wave + Book & Atom)
// ============================================================================
function ThptStyleTongOn({ book, shelf, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpenBook(book, shelf)}
      onMouseEnter={() => onPrefetch?.(book.id)}
      onTouchStart={() => onPrefetch?.(book.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenBook(book, shelf);
        }
      }}
      style={{ backgroundColor: '#1E4D3E' }}
      className="group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-left"
    >
      {/* Background Curved Honey Gold & Mint Waves */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 280"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        {/* Warm Honey right-bottom sweep */}
        <path d="M126 168 Q175 152 220 128 V280 H108 Q145 225 126 168 Z" fill="#F9CA68" />
        {/* Concentric Target Circles (Bài -> Chủ đề -> Đề thi) */}
        <circle cx="98" cy="236" r="34" fill="#5EB970" opacity="0.92" />
        <circle cx="98" cy="230" r="21" fill="#A3D977" />
        <circle cx="98" cy="225" r="11" fill="#FDE68A" />
      </svg>

      {/* Top Header: Vertical Accent + Yellow Kicker + Actions */}
      <div className="relative z-10 flex items-start justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-6 sm:h-7 rounded-full bg-[#FDE068] shrink-0" />
          <div>
            <div className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-[0.14em] text-[#A3D977]">
              LỘ TRÌNH 9+
            </div>
            <div className="text-[11px] sm:text-xs font-black text-[#FDE068] leading-tight">
              Tổng Ôn THPT
            </div>
          </div>
        </div>
        <ThptActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} />
      </div>

      {/* Center Illustrated Open Book + Orbiting Atom + Pencil */}
      <div className="relative z-10 my-auto py-1">
        <svg
          aria-hidden="true"
          viewBox="0 0 200 112"
          className="w-full h-[78px] sm:h-[96px] overflow-visible transition-transform duration-300 group-hover:scale-105"
        >
          {/* Open green textbook */}
          <path d="M14 42 Q52 26 88 46 Q120 26 154 42 L146 92 Q116 78 88 94 Q56 78 22 92 Z" fill="#5EB970" stroke="#123127" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M24 38 Q56 26 88 44 Q118 26 146 38 L140 84 Q112 72 88 86 Q60 72 30 84 Z" fill="#FFFDF5" stroke="#123127" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="88" y1="44" x2="88" y2="86" stroke="#123127" strokeWidth="2" />
          <line x1="38" y1="52" x2="74" y2="56" stroke="#1E4D3E" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
          <line x1="38" y1="64" x2="72" y2="68" stroke="#1E4D3E" strokeWidth="2.5" strokeLinecap="round" opacity="0.45" />
          <line x1="100" y1="56" x2="132" y2="52" stroke="#1E4D3E" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />

          {/* Orbiting Atom Magnifier Emblem */}
          <g className="topic-float-slow">
            <circle cx="122" cy="36" r="22" fill="#FFFDF5" stroke="#1E4D3E" strokeWidth="3.2" />
            <ellipse cx="122" cy="36" rx="14" ry="5.5" transform="rotate(-30 122 36)" fill="none" stroke="#1E4D3E" strokeWidth="1.8" />
            <ellipse cx="122" cy="36" rx="14" ry="5.5" transform="rotate(30 122 36)" fill="none" stroke="#1E4D3E" strokeWidth="1.8" />
            <ellipse cx="122" cy="36" rx="14" ry="5.5" transform="rotate(90 122 36)" fill="none" stroke="#5EB970" strokeWidth="1.8" />
            <circle cx="122" cy="36" r="3.5" fill="#E15B3E" />
          </g>

          {/* Yellow Pencil writing at right */}
          <g transform="translate(154, 52) rotate(32)">
            <rect x="-5" y="-26" width="10" height="36" rx="2" fill="#FDE068" stroke="#2A221D" strokeWidth="2" />
            <polygon points="-5,10 5,10 0,20" fill="#FDE6C4" stroke="#2A221D" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="-2,16 2,16 0,20" fill="#2A221D" />
          </g>

          {/* Floating dark badge circle */}
          <circle cx="42" cy="76" r="15" fill="#1E4D3E" stroke="#FDE068" strokeWidth="2.2" />
          <text x="42" y="79.5" textAnchor="middle" fill="#FDE068" fontSize="9" fontWeight="900" fontFamily="Nunito, sans-serif">
            9+
          </text>
        </svg>
      </div>

      {/* Bottom Title & Word Count (High-contrast pill panel over wave) */}
      <div className="relative z-10 rounded-2xl bg-[#163A2F]/92 border-[1.5px] border-[#FDE068]/60 p-2 sm:p-2.5 backdrop-blur-[2px]">
        <h3 className="font-display font-black text-[13px] sm:text-[14.5px] leading-snug text-[#FFFDF5] line-clamp-2">
          {book.shortSpine || book.title}
        </h3>
        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-[#FDE068] text-[#1E4D3E] text-[10px] font-black tabular-nums">
            {book.wordCount > 0 ? `${book.wordCount} từ` : 'THPT'}
          </span>
          {pct > 0 && (
            <span className="text-[10px] font-black tabular-nums text-[#A3D977]">
              {pct}%
            </span>
          )}
        </div>
        {pct > 0 && (
          <div className="mt-1.5 w-full h-1.5 rounded-full bg-black/30 overflow-hidden">
            <div className="h-full rounded-full bg-[#FDE068]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================================================
// VARIANT 1: TĂNG TỐC VỀ ĐÍCH (Deep Pine + Terracotta + Cobalt Stopwatch)
// ============================================================================
function ThptStyleTangToc({ book, shelf, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpenBook(book, shelf)}
      onMouseEnter={() => onPrefetch?.(book.id)}
      onTouchStart={() => onPrefetch?.(book.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenBook(book, shelf);
        }
      }}
      style={{ backgroundColor: '#1F4E42' }}
      className="group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-left"
    >
      {/* Background Sage & Terracotta Overlapping Circles */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 280"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <circle cx="54" cy="128" r="82" fill="#326E54" opacity="0.72" />
        <path d="M118 76 Q172 95 220 55 V165 Q165 182 118 148 Z" fill="#C44B3B" opacity="0.92" />
        <path d="M-10 210 Q55 185 88 280 H-10 Z" fill="#F9CA68" opacity="0.88" />
      </svg>

      {/* Top Row: Stage Pill + Grad Cap Accent + Actions */}
      <div className="relative z-10 flex items-center justify-between gap-1">
        <span className="px-2.5 py-0.5 rounded-full bg-[#FDE068] text-[#1F4E42] border-[1.5px] border-[#2A221D] text-[10px] font-black shadow-[0_1.5px_0_#2A221D]">
          Tăng Tốc ⚡
        </span>
        <ThptActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} />
      </div>

      {/* Center Illustration: Cobalt Stopwatch + A/B/C/D Sheet + Floating Grad Cap */}
      <div className="relative z-10 my-auto py-1">
        <svg
          aria-hidden="true"
          viewBox="0 0 200 116"
          className="w-full h-[80px] sm:h-[98px] overflow-visible transition-transform duration-300 group-hover:scale-105"
        >
          {/* Floating A/B/C/D exam sheet behind */}
          <g transform="rotate(-10 100 50)">
            <rect x="64" y="18" width="96" height="54" rx="8" fill="#FFFDF5" stroke="#1A3A31" strokeWidth="2.2" />
            <line x1="76" y1="32" x2="144" y2="32" stroke="#469A54" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="76" y1="44" x2="132" y2="44" stroke="#A3D977" strokeWidth="3" strokeLinecap="round" />
            <line x1="76" y1="56" x2="124" y2="56" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Cobalt Blue Mechanical Stopwatch (signature of Image 2) */}
          <g className="topic-float-slow">
            <rect x="44" y="18" width="16" height="9" rx="3" fill="#5563B8" stroke="#1E2554" strokeWidth="2.2" />
            <line x1="52" y1="27" x2="52" y2="34" stroke="#1E2554" strokeWidth="3" />
            <circle cx="52" cy="68" r="34" fill="#5563B8" stroke="#1E2554" strokeWidth="2.6" />
            <circle cx="52" cy="68" r="25" fill="#FFFDF9" stroke="#1E2554" strokeWidth="2" />
            {/* Yellow countdown slice */}
            <path d="M52 68 L52 43 A25 25 0 0 1 77 68 Z" fill="#FDE068" />
            {/* Red timer hand */}
            <line x1="52" y1="68" x2="67" y2="75" stroke="#C44B3B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="52" cy="68" r="4" fill="#C44B3B" />
          </g>

          {/* Purple Graduation Cap with Pink Tassel */}
          <g transform="translate(148, 30)">
            <polygon points="0,-16 32,-3 0,10 -32,-3" fill="#5B67CA" stroke="#22275A" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M-16,4 V15 C-8,20 8,20 16,15 V4 Z" fill="#4651AD" stroke="#22275A" strokeWidth="2" />
            <path d="M0,-3 L20,3 V20" fill="none" stroke="#EC4899" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="20" cy="21" r="3.5" fill="#EC4899" />
          </g>

          {/* Crimson "Về đích" badge */}
          <circle cx="148" cy="84" r="16" fill="#7D2920" stroke="#FDE068" strokeWidth="2.2" />
          <text x="148" y="87.5" textAnchor="middle" fill="#FFFDF5" fontSize="8.5" fontWeight="900" fontFamily="Nunito, sans-serif">
            ĐÍCH
          </text>
        </svg>
      </div>

      {/* Bottom Title & Word Count */}
      <div className="relative z-10 rounded-2xl bg-[#16382F]/94 border-[1.5px] border-white/25 p-2 sm:p-2.5">
        <h3 className="font-display font-black text-[13px] sm:text-[14.5px] leading-snug text-white line-clamp-2">
          {book.shortSpine || book.title}
        </h3>
        <div className="mt-1.5 flex items-center justify-between gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-[#C44B3B] text-white border border-white/30 text-[10px] font-black tabular-nums">
            {book.wordCount > 0 ? `${book.wordCount} từ` : 'Luyện đề'}
          </span>
          {pct > 0 && (
            <span className="text-[10px] font-black tabular-nums text-[#FDE068]">
              {pct}%
            </span>
          )}
        </div>
        {pct > 0 && (
          <div className="mt-1.5 w-full h-1.5 rounded-full bg-black/30 overflow-hidden">
            <div className="h-full rounded-full bg-[#FDE068]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================================================
// VARIANT 2: ĐỘT PHÁ TƯ DUY (Burnt Terracotta + Cream Spine + Swirling A/B/C/D)
// ============================================================================
function ThptStyleDotPha({ book, shelf, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpenBook(book, shelf)}
      onMouseEnter={() => onPrefetch?.(book.id)}
      onTouchStart={() => onPrefetch?.(book.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenBook(book, shelf);
        }
      }}
      style={{ backgroundColor: '#D4522E' }}
      className="group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 pl-6 sm:pl-8 text-left"
    >
      {/* Signature Warm Cream Left Textbook Spine ("CORE") */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-4 sm:w-5 bg-[#EFE1C8] border-r-2 border-[#3D352E]/25 flex flex-col items-center justify-center"
      >
        <span
          style={{ writingMode: 'vertical-rl' }}
          className="rotate-180 text-[8.5px] sm:text-[10px] font-black tracking-[0.2em] text-[#D4522E] uppercase select-none"
        >
          THPT 9+
        </span>
      </div>

      {/* Top-Right Golden Bookmark Ribbon ("Stage") */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-2.5 sm:right-3.5 z-10 w-8 sm:w-9 pb-2 pt-1.5 bg-[#F5D061] border-x border-[#3D352E]/25 text-center shadow-xs"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)' }}
      >
        <div className="text-[11px] sm:text-xs font-black text-[#A63315] leading-none">9+</div>
        <div className="text-[7px] font-extrabold text-[#7D2610] uppercase">Core</div>
      </div>

      {/* Top Header: Editorial Kicker + Actions */}
      <div className="relative z-10 pr-9 flex items-center justify-between gap-1">
        <span className="px-2 py-0.5 rounded-md bg-[#EFE1C8] text-[#B83E1D] text-[9px] sm:text-[10px] font-black uppercase tracking-wider">
          Đột Phá THPT
        </span>
        <ThptActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} />
      </div>

      {/* Editorial Bold Title */}
      <div className="relative z-10 mt-1.5 pr-2">
        <h3 className="font-display font-black text-[14.5px] sm:text-[16.5px] leading-[1.15] text-white line-clamp-2 drop-shadow-[0_1.5px_0_rgba(120,30,10,0.35)]">
          {book.shortSpine || book.title}
        </h3>
        <div className="mt-1 inline-block px-2 py-0.5 rounded-full bg-[#F5D061] text-[#6B210B] text-[9.5px] sm:text-[10px] font-black">
          Tiếng Anh THPT
        </div>
      </div>

      {/* Lower Sweeping Emerald & Golden A/B/C/D Ribbon + Giant Pencil + Nón Lá */}
      <div className="relative z-10 mt-auto pt-1">
        <svg
          aria-hidden="true"
          viewBox="0 0 190 92"
          className="w-full h-[68px] sm:h-[84px] overflow-visible transition-transform duration-300 group-hover:scale-105"
        >
          {/* Swirling Emerald A/B/C/D Ribbon */}
          <path d="M-8 76 C28 38 66 86 112 52 C144 28 168 38 194 24 L194 64 C162 78 134 62 104 82 C64 106 24 72 -8 96 Z" fill="#469A54" stroke="#1E4D2B" strokeWidth="2.2" />
          {/* Bubble A B C circles on ribbon */}
          <circle cx="152" cy="48" r="8" fill="#1E4D2B" />
          <text x="152" y="51.5" textAnchor="middle" fill="#F5D061" fontSize="9" fontWeight="900">A</text>
          <circle cx="172" cy="42" r="7.5" fill="#1E4D2B" />
          <text x="172" y="45.5" textAnchor="middle" fill="#FFFDF5" fontSize="8.5" fontWeight="900">B</text>
          <circle cx="24" cy="70" r="7.5" fill="#1E4D2B" />
          <text x="24" y="73.5" textAnchor="middle" fill="#FFFDF5" fontSize="8.5" fontWeight="900">C</text>

          {/* Swirling Purple Accent Arc */}
          <path d="M52 58 Q90 28 124 62 Q94 78 52 58 Z" fill="#82468E" stroke="#3D1C45" strokeWidth="2" />

          {/* Stylized Golden Pencil + Nón Lá Centerpiece */}
          <g className="topic-float-slow">
            {/* Giant Pencil */}
            <g transform="translate(86, 52) rotate(-26)">
              <rect x="-7" y="-22" width="14" height="40" rx="2" fill="#F5D061" stroke="#3D2612" strokeWidth="2.2" />
              <polygon points="-7,18 7,18 0,30" fill="#FDE6C4" stroke="#3D2612" strokeWidth="2.2" strokeLinejoin="round" />
              <polygon points="-2.5,25 2.5,25 0,30" fill="#3D2612" />
            </g>
            {/* Iconic Nón Lá cone */}
            <polygon points="94,10 120,42 68,42" fill="#F29F4B" stroke="#5A280A" strokeWidth="2.2" strokeLinejoin="round" />
            <line x1="94" y1="10" x2="94" y2="42" stroke="#D97224" strokeWidth="1.8" />
          </g>
        </svg>

        {/* Bottom Word Count + Progress */}
        <div className="mt-0.5 flex items-center justify-between gap-1.5">
          <span className="px-2.5 py-0.5 rounded-full bg-[#1E5631] text-[#FFFDF5] border-[1.5px] border-[#F5D061] text-[10px] font-black tabular-nums shadow-xs">
            {book.wordCount > 0 ? `${book.wordCount} từ` : 'THPT 9+'}
          </span>
          {pct > 0 && (
            <span className="text-[10px] font-black tabular-nums text-[#F5D061]">
              {pct}%
            </span>
          )}
        </div>
        {pct > 0 && (
          <div className="mt-1 w-full h-1.5 rounded-full bg-black/25 overflow-hidden">
            <div className="h-full rounded-full bg-[#F5D061]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </article>
  );
}

export function ThptEditorialBookCard(props) {
  const idx = Number.isFinite(props.index) ? props.index : 0;
  const variant = idx % 3;
  if (variant === 0) return <ThptStyleTongOn {...props} />;
  if (variant === 1) return <ThptStyleTangToc {...props} />;
  return <ThptStyleDotPha {...props} />;
}

export default ThptEditorialBookCard;
