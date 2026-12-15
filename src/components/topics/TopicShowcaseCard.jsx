// src/components/topics/TopicShowcaseCard.jsx
// Modern Illustrated Topic Cards (2-col Mobile Grid & 4-col Desktop Grid)
// 3 Bespoke Cover Styles:
//  1) Cambridge IELTS Academic (emulates Cam 19 geometric stairs cover, color-varied per edition)
//  2) IELTS Actual Tests / VOL (emulates IELTS VOL 10 flat-illustrated book/cap/rocket/mug cover)
//  3) Regular Topics (Kawaii Stationery UI Component Kit — pure vector mascots, CSS paper patterns, no photos/gradients)
import React from 'react';
import { BookOpen, Crown, Pencil, Trash2, Check } from 'lucide-react';
import { KawaiiTopicCard } from './TopicCardKit.jsx';
import { EditorialTopicCard } from './EditorialTopicCard.jsx';

// Distinct Cambridge IELTS Academic Cover Editions (Image 1 architecture)
const CAMBRIDGE_PALETTES = [
  { bg: '#DF2922', deep: '#A31612', stairTop: '#B51A15', stairFront: '#F03A32', accent: '#FFF3C4' }, // Classic Crimson (Cam 19)
  { bg: '#1D4ED8', deep: '#12308A', stairTop: '#163B9E', stairFront: '#3B6CF0', accent: '#DBEAFE' }, // Royal Cobalt
  { bg: '#15803D', deep: '#0E5227', stairTop: '#116630', stairFront: '#22A052', accent: '#DCFCE7' }, // Academic Emerald
  { bg: '#7E22CE', deep: '#4E1285', stairTop: '#6018A1', stairFront: '#983CE8', accent: '#F3E8FF' }, // Imperial Plum
  { bg: '#D9531E', deep: '#96340E', stairTop: '#B34014', stairFront: '#F06A35', accent: '#FFEDD5' }, // Burnt Tangerine
  { bg: '#0F766E', deep: '#094A45', stairTop: '#0C5C56', stairFront: '#1A968C', accent: '#CCFBF1' }, // Deep Teal
  { bg: '#BE185D', deep: '#7D0D3B', stairTop: '#9A114A', stairFront: '#DB2777', accent: '#FCE7F3' }, // Berry Magenta
  { bg: '#3730A3', deep: '#211B69', stairTop: '#2B2482', stairFront: '#4F46E5', accent: '#E0E7FF' }, // Oxford Indigo
];

// Distinct IELTS VOL Flat-Illustrated Palettes (Image 2 architecture)
const VOL_PALETTES = [
  { bg: '#0E4D52', spine: '#083236', volText: '#F5B041', b1: '#F4C542', b2: '#8B5CF6', b3: '#EC487A', b4: '#F28B3C', mugBadge: '#EC487A' }, // Deep Teal (Vol 10)
  { bg: '#183454', spine: '#0E2138', volText: '#FBBF24', b1: '#FDE047', b2: '#38BDF8', b3: '#FB7185', b4: '#34D399', mugBadge: '#38BDF8' }, // Midnight Navy
  { bg: '#1A4B38', spine: '#0F3023', volText: '#F7C948', b1: '#FBBF24', b2: '#F472B6', b3: '#60A5FA', b4: '#FB923C', mugBadge: '#FB923C' }, // Forest Pine
  { bg: '#562138', spine: '#381223', volText: '#FCD34D', b1: '#FDE68A', b2: '#A78BFA', b3: '#34D399', b4: '#F97316', mugBadge: '#A78BFA' }, // Wine Burgundy
  { bg: '#2B2D63', spine: '#1A1B42', volText: '#FBBF24', b1: '#FACC15', b2: '#F43F5E', b3: '#2DD4BF', b4: '#FB923C', mugBadge: '#F43F5E' }, // Royal Indigo
  { bg: '#4E3122', spine: '#331E13', volText: '#F6C253', b1: '#FCD34D', b2: '#4ADE80', b3: '#F472B6', b4: '#38BDF8', mugBadge: '#4ADE80' }, // Warm Espresso
  { bg: '#1F4B5C', spine: '#122F3B', volText: '#FDBA74', b1: '#FDE047', b2: '#C084FC', b3: '#FB7185', b4: '#2DD4BF', mugBadge: '#C084FC' }, // Petrol Slate
  { bg: '#3E4F28', spine: '#273317', volText: '#FCD34D', b1: '#FBBF24', b2: '#60A5FA', b3: '#F472B6', b4: '#FB923C', mugBadge: '#60A5FA' }, // Olive Sage
];

function hashString(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function detectTopicCardStyle(book, shelf) {
  const folderKey = String(shelf?.id || book?.category || '').trim().toLowerCase();
  const titleKey = String(book?.title || book?.shortSpine || '').trim().toLowerCase();

  // 1. IELTS VOL / Actual Tests folder
  if (
    folderKey.includes('actual') ||
    folderKey.includes('vol') ||
    /\bvol(?:ume)?\.?\s*\d+/i.test(titleKey)
  ) {
    return 'vol';
  }

  // 2. Cambridge / IELTS folder
  if (
    folderKey === 'cam' ||
    folderKey.includes('cambridge') ||
    folderKey === 'ielts' ||
    /\b(?:cambridge|cam)\s*\d+/i.test(titleKey)
  ) {
    return 'cambridge';
  }

  // 3. Digital SAT / SAT 3500 folder
  if (folderKey.includes('sat') || /\bsat\b/i.test(titleKey)) {
    return 'sat';
  }

  // 4. 60 Common Words / Common Words folder -> keep Kawaii Stationery style
  if (
    folderKey.includes('common') ||
    titleKey.includes('60 common') ||
    titleKey.includes('common words')
  ) {
    return 'kawaii';
  }

  // 5. All other folders (THPT, Destination, CEFR, TOEIC, Personal, General...) -> Editorial Poster style
  return 'editorial';
}

function extractNumberToken(text, fallbackNum) {
  const m = String(text || '').match(/(?:cam(?:bridge)?(?:\s+ielts)?|vol(?:ume)?\.?|ielts)\s*(\d+)/i) ||
    String(text || '').match(/\b(\d{1,2})\b/);
  return m ? m[1] : String(fallbackNum);
}

function CustomCardActions({ book, onRenameTopic, onDeleteTopic, dark = false }) {
  if (!book.isCustom) return null;
  const btnCls = dark
    ? 'w-7 h-7 rounded-full bg-black/30 hover:bg-black/50 text-white border border-white/30 flex items-center justify-center cursor-pointer transition-colors'
    : 'w-7 h-7 rounded-full bg-white/90 hover:bg-white text-[#3D352E] border border-[#3D352E]/40 flex items-center justify-center cursor-pointer transition-colors';
  return (
    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRenameTopic?.(book);
        }}
        title="Đổi tên chủ đề"
        aria-label={`Đổi tên ${book.title}`}
        className={btnCls}
      >
        <Pencil className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDeleteTopic?.(book.id, book.title);
        }}
        title="Xóa chủ đề"
        aria-label={`Xóa ${book.title}`}
        className={`${btnCls} hover:text-[#DE5D53]`}
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
}

// ============================================================================
// STYLE 1: CAMBRIDGE IELTS ACADEMIC COVER (Inspired by Image 1 — Cam 19)
// ============================================================================
function CambridgeBookCard({ book, shelf, index, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const editionNum = extractNumberToken(book.title || book.shortSpine, index + 1);
  const paletteIdx = (Number.parseInt(editionNum, 10) || hashString(book.id || book.title) + index) % CAMBRIDGE_PALETTES.length;
  const pal = CAMBRIDGE_PALETTES[Math.abs(paletteIdx)];
  const isPureCam = /\b(?:cambridge|cam)\s*\d+/i.test(book.title || book.shortSpine);
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));
  const isCompleted = pct >= 100 && Number(book.wordCount || 0) > 0;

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
      style={{ backgroundColor: pal.bg }}
      className="group relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-2xl sm:rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-white text-left"
    >
      {/* Left hardcover spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-2.5 sm:w-3 border-r border-black/15"
        style={{ backgroundColor: pal.deep }}
      />

      {/* Geometric 3D ascending staircase SVG (bottom-right signature of Cam 19) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 140"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 right-0 w-[86%] h-[46%] transition-transform duration-500 ease-out group-hover:translate-x-1 group-hover:-translate-y-0.5"
      >
        {/* Top stair */}
        <polygon points="135,18 220,18 220,76 135,76" fill={pal.stairFront} opacity="0.92" />
        <polygon points="135,18 158,34 220,34 220,18" fill={pal.stairTop} opacity="0.88" />
        {/* Middle stair */}
        <polygon points="75,54 175,54 220,96 220,140 75,140" fill={pal.stairFront} opacity="0.96" />
        <polygon points="75,54 155,54 220,112 220,130 75,72" fill={pal.stairTop} opacity="0.82" />
        {/* Lower stair */}
        <polygon points="18,96 112,96 168,140 18,140" fill={pal.stairTop} opacity="0.72" />
        <polygon points="18,96 76,140 18,140" fill={pal.deep} opacity="0.55" />
      </svg>

      {/* Top Header: Cambridge Crest + Badge */}
      <div className="relative z-10 pl-2 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-[4px] bg-white/95 text-[#3D352E] flex items-center justify-center shrink-0 shadow-xs">
            <BookOpen className="w-2.5 h-2.5 sm:w-3 sm:h-3" style={{ color: pal.bg }} />
          </span>
          <span className="text-[9px] sm:text-[10px] font-serif font-bold tracking-widest uppercase text-white/95 truncate">
            CAMBRIDGE
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isCompleted && !book.isLockedPro && (
            <span
              title="Đã hoàn thành 100% chủ đề"
              aria-label="Đã hoàn thành chủ đề"
              className="w-5.5 h-5.5 rounded-full bg-[#22C55E] text-white border-[1.5px] border-white shadow-xs inline-flex items-center justify-center"
            >
              <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
            </span>
          )}
          {book.isLockedPro ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
              <span>PRO</span>
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-black/25 border border-white/25 text-[9.5px] font-black tabular-nums">
              {pct}%
            </span>
          )}
          <CustomCardActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} dark />
        </div>
      </div>

      {/* Center Iconic IELTS + Edition Number Typography */}
      <div className="relative z-10 pl-2 my-auto py-1">
        <div className="flex items-end justify-between gap-1">
          <div className="min-w-0">
            <div className="text-[28px] sm:text-[36px] font-black leading-[0.9] tracking-tight text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.18)]">
              IELTS
            </div>
            <div className="text-[11px] sm:text-[13px] font-semibold text-white/95 mt-0.5 tracking-wide">
              Academic
            </div>
          </div>

          {isPureCam && (
            <div
              className="text-[32px] sm:text-[42px] font-black leading-[0.85] tracking-tighter tabular-nums shrink-0 drop-shadow-[0_2px_0_rgba(0,0,0,0.2)]"
              style={{ color: pal.accent }}
            >
              {editionNum}
            </div>
          )}
        </div>

        <div className="mt-2 py-1 border-y border-white/45">
          <h3 className="text-[11px] sm:text-xs font-extrabold leading-snug text-white line-clamp-2">
            {isPureCam ? 'Authentic Practice Tests' : book.shortSpine || book.title}
          </h3>
        </div>
      </div>

      {/* Bottom Progress Bar */}
      <div className="relative z-10 pl-2 space-y-1.5">
        <div className="hidden sm:flex items-center gap-1 text-[10px] font-bold text-white/95">
          <span className="w-3 h-3 rounded-[3px] bg-white text-[#3D352E] flex items-center justify-center shrink-0">
            <Check className="w-2 h-2 stroke-[3]" style={{ color: pal.bg }} />
          </span>
          <span>With Audio &amp; Reading</span>
        </div>

        <div className="flex items-center gap-1.5">
          <progress
            value={pct}
            max={100}
            aria-label={`Tiến độ hoàn thành ${book.shortSpine || book.title}: ${pct}%`}
            style={{
              '--progress-bar-track': 'rgba(0, 0, 0, 0.3)',
              '--progress-bar-fill': isCompleted ? '#4ADE80' : '#FFFFFF',
            }}
            className="hi-topic-progress flex-1 h-1.5 min-w-0"
          />
          <span className="inline-flex items-center gap-1 text-[9.5px] font-black tabular-nums text-white shrink-0">
            {isCompleted && (
              <span className="w-3.5 h-3.5 rounded-full bg-[#22C55E] text-white inline-flex items-center justify-center">
                <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
              </span>
            )}
            <span>{pct}%</span>
          </span>
        </div>
      </div>
    </article>
  );
}

// ============================================================================
// STYLE 2: IELTS VOL HARDCOVER (Inspired by Image 2 — IELTS VOL 10)
// ============================================================================
export function IeltsVolBookCard({ book, shelf, index, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const volNum = extractNumberToken(book.title || book.shortSpine, index + 1);
  const paletteIdx = (Number.parseInt(volNum, 10) - 1 + VOL_PALETTES.length) % VOL_PALETTES.length;
  const pal = VOL_PALETTES[Number.isFinite(paletteIdx) && paletteIdx >= 0 ? paletteIdx : index % VOL_PALETTES.length];
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));
  const isCompleted = !book.countBadge && pct >= 100 && Number(book.wordCount || 0) > 0;
  const topBadge = book.countBadge || `${pct}%`;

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
      style={{ backgroundColor: pal.bg }}
      className="group relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-2xl sm:rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-white text-left"
    >
      {/* Left Solid Dark Spine (exact Image 2 look) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3 sm:w-4"
        style={{ backgroundColor: pal.spine }}
      />

      {/* Top Title Block: IELTS + VOL X + Badge */}
      <div className="relative z-10 pl-2.5 sm:pl-3 flex items-start justify-between gap-1">
        <div className="min-w-0">
          <div className="text-[22px] sm:text-[28px] font-black leading-[0.95] tracking-tight text-white">
            IELTS
          </div>
          <div
            className="text-[18px] sm:text-[22px] font-black leading-tight tracking-tight tabular-nums"
            style={{ color: pal.volText }}
          >
            VOL {volNum}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {book.isLockedPro ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
              <span>PRO</span>
            </span>
          ) : isCompleted ? (
            <span
              title="Đã hoàn thành 100% chủ đề"
              aria-label="Đã hoàn thành chủ đề"
              className="px-1.5 py-0.5 rounded-full bg-[#22C55E] text-white border border-white/80 text-[9.5px] font-black inline-flex items-center gap-0.5 shadow-xs"
            >
              <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
              <span>100%</span>
            </span>
          ) : (
            topBadge && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[9.5px] font-extrabold tabular-nums">
                {topBadge}
              </span>
            )
          )}
          <CustomCardActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} dark />
        </div>
      </div>

      {/* Center-Bottom Flat Vector Illustration: Rocket + Stars + Grad Cap + Book Stack + Mug */}
      <div className="relative z-10 pl-2 sm:pl-3 mt-auto">
        <svg
          aria-hidden="true"
          viewBox="0 0 210 155"
          className="w-full h-auto max-h-[120px] sm:max-h-[145px] overflow-visible"
        >
          {/* Twinkling Stars */}
          <circle cx="176" cy="24" r="3" fill="#FFFDF9" className="topic-star-twinkle" />
          <circle cx="164" cy="40" r="1.6" fill="#FDE68A" />
          <circle cx="182" cy="54" r="2.5" fill="#FBBF24" />
          <circle cx="74" cy="44" r="3" fill="#FBBF24" className="topic-star-twinkle" />
          <circle cx="92" cy="60" r="2.2" fill="#FFFDF9" />

          {/* Playful Rocket + Dashed Flight Arc */}
          <g className="transition-transform duration-500 ease-out group-hover:translate-x-1.5 group-hover:-translate-y-1.5">
            <path
              d="M36,64 Q44,44 58,34"
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1.6"
              strokeDasharray="3 3"
            />
            <g transform="translate(64, 24) rotate(42)">
              <path d="M0,-14 C6,-8 7,4 5,11 L-5,11 C-7,4 -6,-8 0,-14 Z" fill="#FFFDF9" />
              <path d="M0,-14 C4,-9 5,-5 5,-3 L-5,-3 C-5,-5 -4,-9 0,-14 Z" fill="#EC487A" />
              <circle cx="0" cy="2" r="3" fill="#38BDF8" stroke="#0E4D52" strokeWidth="1.2" />
              <polygon points="-5,6 -10,13 -5,11" fill="#EC487A" />
              <polygon points="5,6 10,13 5,11" fill="#EC487A" />
              <polygon points="-2.5,11 0,17 2.5,11" fill="#FBBF24" />
            </g>
          </g>

          {/* Graduation Cap resting on top book */}
          <g className="transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
            <polygon points="126,48 168,61 126,74 84,61" fill="#2A2842" />
            <path d="M104,67 L104,78 C115,83 137,83 148,78 L148,67 Z" fill="#3A3759" />
            <path d="M126,61 L156,64 L156,82" fill="none" stroke="#F5B041" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="156" cy="83" r="3" fill="#F5B041" />
          </g>

          {/* 4 Stacked Colorful Hardcover Books */}
          {/* Book 1 (Top) */}
          <rect x="74" y="81" width="112" height="17" rx="4" fill={pal.b1} />
          <rect x="132" y="84" width="48" height="11" rx="2" fill="#FFFDF5" />

          {/* Book 2 */}
          <rect x="68" y="98" width="122" height="17" rx="4" fill={pal.b2} />
          <rect x="134" y="101" width="50" height="11" rx="2" fill="#FFFDF5" />

          {/* Book 3 with blue bookmark */}
          <rect x="72" y="115" width="118" height="17" rx="4" fill={pal.b3} />
          <rect x="132" y="118" width="52" height="11" rx="2" fill="#FFFDF5" />
          <polygon points="146,118 153,118 153,128 149.5,125 146,128" fill="#38BDF8" />

          {/* Book 4 (Bottom) with amber bookmark */}
          <rect x="66" y="132" width="124" height="18" rx="4" fill={pal.b4} />
          <rect x="134" y="135" width="50" height="12" rx="2" fill="#FFFDF5" />
          <polygon points="158,135 165,135 165,146 161.5,143 158,146" fill="#FBBF24" />

          {/* Steaming Coffee Mug with Vol Number */}
          <g>
            <path d="M36,108 Q34,102 36,96" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M44,107 Q42,101 44,95" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M26,121 C18,121 18,136 26,136" fill="none" stroke="#FDEEE0" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="26" y="114" width="32" height="33" rx="6" fill="#FDEEE0" />
            <rect x="28" y="114" width="28" height="5" rx="2.5" fill="#5C3A21" />
            <rect x="33" y="126" width="18" height="12" rx="3" fill={pal.mugBadge} />
            <text
              x="42"
              y="135"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.5"
              fontWeight="900"
              fontFamily="Quicksand, sans-serif"
            >
              {volNum}
            </text>
          </g>
        </svg>

        {!book.countBadge && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <progress
              value={pct}
              max={100}
              aria-label={`Tiến độ hoàn thành ${book.shortSpine || book.title}: ${pct}%`}
              style={{
                '--progress-bar-track': 'rgba(0, 0, 0, 0.3)',
                '--progress-bar-fill': isCompleted ? '#4ADE80' : pal.volText,
              }}
              className="hi-topic-progress flex-1 h-1.5 min-w-0"
            />
            <span
              style={{ color: isCompleted ? '#4ADE80' : 'rgba(255,255,255,0.92)' }}
              className="inline-flex items-center gap-0.5 text-[9.5px] font-black tabular-nums shrink-0"
            >
              {isCompleted && <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />}
              <span>{pct}%</span>
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================================================
// STYLE 3: DIGITAL SAT EDITORIAL COVER (Inspired by Official Digital SAT Guide)
// ============================================================================
const SAT_PALETTES = [
  { bg: '#008CD2', deep: '#00629B', ribbon: '#7DD3FC', badgeInk: '#0077B6', chipBg: '#FDE047', chipInk: '#1E293B', glow: '#38BDF8' }, // Official Digital Blue
  { bg: '#1D4ED8', deep: '#1E3A8A', ribbon: '#93C5FD', badgeInk: '#1D4ED8', chipBg: '#FCD34D', chipInk: '#1E293B', glow: '#60A5FA' }, // College Cobalt
  { bg: '#0D9488', deep: '#115E59', ribbon: '#99F6E4', badgeInk: '#0F766E', chipBg: '#FEF08A', chipInk: '#134E4A', glow: '#2DD4BF' }, // Academic Teal
  { bg: '#6D28D9', deep: '#4C1D95', ribbon: '#DDD6FE', badgeInk: '#6D28D9', chipBg: '#FDE047', chipInk: '#2E1065', glow: '#A78BFA' }, // Scholarly Violet
  { bg: '#15803D', deep: '#14532D', ribbon: '#BBF7D0', badgeInk: '#15803D', chipBg: '#FEF08A', chipInk: '#14532D', glow: '#4ADE80' }, // Ivy Emerald
  { bg: '#E14D3B', deep: '#9A2B1F', ribbon: '#FECACA', badgeInk: '#C23828', chipBg: '#FEF08A', chipInk: '#450A0A', glow: '#FB7185' }, // Crimson Coral
  { bg: '#3730A3', deep: '#1E1B4B', ribbon: '#C7D2FE', badgeInk: '#3730A3', chipBg: '#FCD34D', chipInk: '#1E1B4B', glow: '#818CF8' }, // Royal Indigo
  { bg: '#D97706', deep: '#92400E', ribbon: '#FDE68A', badgeInk: '#B45309', chipBg: '#FFFDF9', chipInk: '#78350F', glow: '#FBBF24' }, // Honor Amber
];

function SatStudyEmblem({ variant, pal }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 86"
      className="w-full h-[64px] sm:h-[78px] overflow-visible transition-transform duration-300 group-hover:scale-105 group-hover:-translate-y-0.5"
    >
      {/* Floating sparkles */}
      <g className="topic-star-twinkle">
        <path d="M16 18 L18 23 L23 25 L18 27 L16 32 L14 27 L9 25 L14 23 Z" fill="#FEF08A" />
      </g>
      <circle cx="162" cy="18" r="3" fill={pal.ribbon} />
      <circle cx="152" cy="34" r="1.8" fill="#FFFFFF" opacity="0.8" />

      {variant === 0 && (
        <g>
          {/* Digital Tablet + 1600 Score Chip */}
          <rect x="34" y="14" width="94" height="62" rx="10" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.4" />
          <rect x="41" y="21" width="80" height="48" rx="5" fill="#F8FAFC" />
          <rect x="48" y="28" width="42" height="5" rx="2.5" fill={pal.bg} />
          <rect x="48" y="38" width="60" height="4" rx="2" fill="#CBD5E1" />
          <rect x="48" y="46" width="52" height="4" rx="2" fill="#CBD5E1" />
          <rect x="48" y="55" width="26" height="8" rx="4" fill={pal.bg} opacity="0.85" />
          {/* Floating 1600 badge */}
          <g className="topic-float-slow">
            <rect x="108" y="8" width="48" height="22" rx="11" fill={pal.chipBg} stroke="#0F172A" strokeWidth="2" />
            <text x="132" y="22.5" textAnchor="middle" fill={pal.chipInk} fontSize="11" fontWeight="900" fontFamily="Nunito, sans-serif">
              1600
            </text>
          </g>
        </g>
      )}

      {variant === 1 && (
        <g>
          {/* Rising Score Bar Chart + Star Arrow */}
          <rect x="34" y="52" width="18" height="24" rx="4" fill={pal.ribbon} stroke="#0F172A" strokeWidth="2" />
          <rect x="60" y="40" width="18" height="36" rx="4" fill="#FFFDF9" stroke="#0F172A" strokeWidth="2" />
          <rect x="86" y="28" width="18" height="48" rx="4" fill={pal.chipBg} stroke="#0F172A" strokeWidth="2" />
          <rect x="112" y="16" width="18" height="60" rx="4" fill="#4ADE80" stroke="#0F172A" strokeWidth="2" />
          <path d="M36 42 L68 28 L94 18 L122 8" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeDasharray="4 3" />
          <polygon points="122,4 128,11 119,13" fill="#FEF08A" />
        </g>
      )}

      {variant === 2 && (
        <g>
          {/* Glowing Orbiting Atom / Academic Logic */}
          <ellipse cx="90" cy="44" rx="44" ry="15" transform="rotate(-18 90 44)" fill="none" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.85" />
          <ellipse cx="90" cy="44" rx="44" ry="15" transform="rotate(18 90 44)" fill="none" stroke={pal.ribbon} strokeWidth="2.4" opacity="0.9" />
          <circle cx="90" cy="44" r="16" fill={pal.chipBg} stroke="#0F172A" strokeWidth="2.4" />
          <text x="90" y="48.5" textAnchor="middle" fill={pal.chipInk} fontSize="12" fontWeight="900" fontFamily="Nunito, sans-serif">
            A+
          </text>
          <circle cx="130" cy="30" r="5" fill="#FFFDF9" stroke="#0F172A" strokeWidth="2" />
          <circle cx="50" cy="58" r="4.5" fill={pal.ribbon} stroke="#0F172A" strokeWidth="2" />
        </g>
      )}

      {variant === 3 && (
        <g>
          {/* Open Lexicon + Magnifying Glass */}
          <path d="M34 26 Q62 18 90 28 Q118 18 146 26 V68 Q118 60 90 70 Q62 60 34 68 Z" fill="#FFFDF9" stroke="#0F172A" strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="90" y1="28" x2="90" y2="70" stroke="#0F172A" strokeWidth="2" />
          <line x1="44" y1="38" x2="78" y2="38" stroke={pal.bg} strokeWidth="3" strokeLinecap="round" />
          <line x1="44" y1="48" x2="74" y2="48" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <line x1="102" y1="38" x2="134" y2="38" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          <g className="topic-float-slow">
            <circle cx="122" cy="48" r="14" fill={pal.chipBg} fillOpacity="0.9" stroke="#0F172A" strokeWidth="2.5" />
            <line x1="132" y1="58" x2="144" y2="70" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
          </g>
        </g>
      )}

      {variant === 4 && (
        <g>
          {/* Sleek Laptop + Checkmark Badge */}
          <rect x="44" y="16" width="88" height="52" rx="8" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2.2" />
          <rect x="50" y="22" width="76" height="40" rx="4" fill="#EFF6FF" />
          <path d="M30 68 H146 L138 77 H38 Z" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="88" cy="42" r="12" fill={pal.bg} />
          <path d="M82 42 L86.5 46.5 L95 37.5" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {variant === 5 && (
        <g>
          {/* Academic Trophy Shield + Ribbon */}
          <path d="M90 12 L124 24 V48 C124 64 108 74 90 80 C72 74 56 64 56 48 V24 Z" fill="#FFFDF9" stroke="#0F172A" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M90 20 L115 29 V47 C115 58 103 66 90 71 C77 66 65 58 65 47 V29 Z" fill={pal.chipBg} />
          <path d="M90 30 L94 40 L105 41 L97 48 L99 59 L90 53 L81 59 L83 48 L75 41 L86 40 Z" fill={pal.bg} stroke="#0F172A" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

function SatDigitalBookCard({ book, shelf, index, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const idx = Number.isFinite(index) ? index : 0;
  const pal = SAT_PALETTES[idx % SAT_PALETTES.length];
  const emblemVariant = idx % 6;
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));
  const isCompleted = pct >= 100 && Number(book.wordCount || 0) > 0;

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
      style={{ backgroundColor: pal.bg }}
      className="group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-white text-left"
    >
      {/* Decorative soft radial glow & subtle dot texture */}
      <span
        aria-hidden="true"
        style={{ backgroundColor: pal.glow }}
        className="pointer-events-none absolute -bottom-10 -right-10 w-36 h-36 rounded-full opacity-35 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 topic-paper-dots opacity-40"
      />

      {/* Top-Right Hanging College Board White Ribbon Card */}
      <div className="absolute top-0 right-2.5 sm:right-3.5 z-10 w-[72px] sm:w-[86px] rounded-b-lg bg-[#FFFDF9] border-x-[1.5px] border-b-[1.5px] border-[#0F172A]/25 shadow-sm overflow-hidden">
        <div className="h-1.5 w-full" style={{ backgroundColor: pal.ribbon }} />
        <div className="px-1.5 py-1 text-[#0F172A]">
          {book.isLockedPro ? (
            <div className="flex items-center justify-center gap-0.5 text-[9px] font-black text-[#8C5311]">
              <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
              <span>PRO</span>
            </div>
          ) : (
            <div className="space-y-0.5 text-[8.5px] sm:text-[9.5px] font-extrabold leading-tight">
              <div className="flex items-center gap-1">
                {isCompleted ? (
                  <span className="w-3.5 h-3.5 rounded-full bg-[#22C55E] text-white inline-flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
                  </span>
                ) : (
                  <Check className="w-2.5 h-2.5 shrink-0 stroke-[3]" style={{ color: pal.badgeInk }} />
                )}
                <span className={`tabular-nums ${isCompleted ? 'text-[#15803D]' : ''}`}>{pct}%</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top-Left Iconic Two-Tone [Acorn | SAT] Badge */}
      <div className="relative z-10 flex items-center justify-between gap-1 pr-16">
        <div className="inline-flex items-stretch rounded-[5px] overflow-hidden border border-[#0F172A]/30 shadow-xs">
          <span className="w-5 h-5 sm:w-6 sm:h-6 bg-[#0F172A] flex items-center justify-center">
            <svg viewBox="0 0 16 16" className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white" fill="currentColor" aria-hidden="true">
              <path d="M8 1.5 C5 1.5 3.5 3.6 3.5 5.8 H12.5 C12.5 3.6 11 1.5 8 1.5 Z M4.3 6.8 C4.5 10.6 6.2 12.8 8 14 C9.8 12.8 11.5 10.6 11.7 6.8 Z" />
            </svg>
          </span>
          <span
            className="px-1.5 sm:px-2 bg-[#FFFDF9] flex items-center font-black text-[10px] sm:text-[11px] tracking-tight"
            style={{ color: pal.badgeInk }}
          >
            SAT
          </span>
        </div>
        <CustomCardActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} dark />
      </div>

      {/* Editorial Header: DIGITAL SAT + Thick White Bar + Bold Serif Title */}
      <div className="relative z-10 mt-2.5 sm:mt-3">
        <div className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-[0.14em] text-white/90">
          DIGITAL SAT
        </div>
        <div className="mt-1 mb-1.5 h-[3px] w-full rounded-full bg-white/95" />
        <h3 className="font-serif font-bold text-[15px] sm:text-[18px] leading-[1.15] text-white line-clamp-2 drop-shadow-[0_1.5px_0_rgba(0,0,0,0.18)]">
          {book.shortSpine || book.title}
        </h3>
      </div>

      {/* Lower Animated Vector Study Scene */}
      <div className="relative z-10 mt-auto pt-1.5">
        <SatStudyEmblem variant={emblemVariant} pal={pal} />

        <div className="mt-1 flex items-center gap-1.5">
          <progress
            value={pct}
            max={100}
            aria-label={`Tiến độ hoàn thành ${book.shortSpine || book.title}: ${pct}%`}
            style={{
              '--progress-bar-track': 'rgba(0, 0, 0, 0.28)',
              '--progress-bar-fill': isCompleted ? '#4ADE80' : '#FEF08A',
            }}
            className="hi-topic-progress flex-1 h-1.5 min-w-0"
          />
          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-black tabular-nums text-white shrink-0">
            {isCompleted && (
              <span className="w-3.5 h-3.5 rounded-full bg-[#22C55E] text-white inline-flex items-center justify-center">
                <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
              </span>
            )}
            <span>{pct}%</span>
          </span>
        </div>
      </div>
    </article>
  );
}

export function TopicShowcaseCard(props) {
  const style = detectTopicCardStyle(props.book, props.shelf);
  if (style === 'cambridge') return <CambridgeBookCard {...props} />;
  if (style === 'vol') return <IeltsVolBookCard {...props} />;
  if (style === 'sat') return <SatDigitalBookCard {...props} />;
  if (style === 'kawaii') return <KawaiiTopicCard {...props} />;
  return <EditorialTopicCard {...props} />;
}

export default TopicShowcaseCard;
