// src/components/topics/TopicShowcaseCard.jsx
// Modern Illustrated Topic Cards (2x2 Mobile Grid & Desktop Showcase)
// 3 Bespoke Cover Styles:
//  1) Cambridge IELTS Academic (emulates Cam 19 geometric stairs cover, color-varied per edition)
//  2) IELTS Actual Tests / VOL (emulates IELTS VOL 10 flat-illustrated book/cap/rocket/mug cover)
//  3) Regular Academic Topics (vibrant pastel-to-photo cards with floating word chips / letter tiles / dome emblem)
import React from 'react';
import {
  BookOpen,
  GraduationCap,
  Sparkles,
  Briefcase,
  Globe,
  Brain,
  Heart,
  Folder,
  Award,
  Compass,
  Feather,
  Languages,
  Crown,
  Pencil,
  Trash2,
  Check,
} from 'lucide-react';

// 8 Verified Live Academic / Study Photography Backdrops (HTTP 200 Unsplash)
const ACADEMIC_PHOTOS = [
  'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=700&q=80', // Grand library shelves
  'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?auto=format&fit=crop&w=700&q=80', // Classic study bookshelf
  'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=700&q=80', // Writing notes in notebook
  'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=700&q=80', // Stack of textbooks
  'https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?auto=format&fit=crop&w=700&q=80', // Open study books on desk
  'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=700&q=80', // Academic writing pen & page
  'https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=700&q=80', // Vintage open book pages
  'https://images.unsplash.com/photo-1764096535068-0e9f652e03f6?auto=format&fit=crop&w=700&q=80', // Research notebooks on wooden desk
];

// Vibrant Pastel-Academic Themes (inspired by Image 3)
const REGULAR_THEMES = [
  { top: '#D8B4FE', mid: '#C4B5FD', accent: '#6D28D9', chipDot: '#7C3AED', ink: '#2B1B4D', tileAccent: '#6D28D9' }, // Lavender
  { top: '#BAE6FD', mid: '#93C5FD', accent: '#0369A1', chipDot: '#0284C7', ink: '#12314A', tileAccent: '#1D4ED8' }, // Sky Blue
  { top: '#BBF7D0', mid: '#86EFAC', accent: '#15803D', chipDot: '#16A34A', ink: '#153B24', tileAccent: '#2E6F40' }, // Mint Sage
  { top: '#FED7AA', mid: '#FDBA74', accent: '#C2410C', chipDot: '#EA580C', ink: '#4A220B', tileAccent: '#D95D39' }, // Warm Peach
  { top: '#FDE68A', mid: '#FCD34D', accent: '#B45309', chipDot: '#D97706', ink: '#472B08', tileAccent: '#B45309' }, // Sunny Amber
  { top: '#FECDD3', mid: '#FDA4AF', accent: '#BE123C', chipDot: '#E11D48', ink: '#4C1322', tileAccent: '#BE123C' }, // Rose Coral
  { top: '#C7D2FE', mid: '#A5B4FC', accent: '#3730A3', chipDot: '#4F46E5', ink: '#1E1B4B', tileAccent: '#4338CA' }, // Periwinkle
  { top: '#99F6E4', mid: '#5EEAD4', accent: '#0F766E', chipDot: '#0D9488', ink: '#113A38', tileAccent: '#0F766E' }, // Aqua Teal
];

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

const FLOATING_WORD_SETS = [
  ['resilient', 'academic', 'eloquent'],
  ['breakthrough', 'coherent', 'insight'],
  ['ubiquitous', 'pragmatic', 'lucid'],
  ['meticulous', 'catalyst', 'fluent'],
  ['proficient', 'nuance', 'synergy'],
  ['articulate', 'clarity', 'mastery'],
];

const LETTER_TILE_WORDS = ['STUDY', 'VOCAB', 'FOCUS', 'FLUENT', 'SMART', 'LEARN'];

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

  return 'regular';
}

function extractNumberToken(text, fallbackNum) {
  const m = String(text || '').match(/(?:cam(?:bridge)?(?:\s+ielts)?|vol(?:ume)?\.?|ielts)\s*(\d+)/i) ||
    String(text || '').match(/\b(\d{1,2})\b/);
  return m ? m[1] : String(fallbackNum);
}

function pickTopicIcon(book, shelf) {
  const text = `${book?.title || ''} ${shelf?.id || ''} ${book?.category || ''}`.toLowerCase();
  if (text.includes('thpt') || text.includes('đgnl') || text.includes('dgnl') || text.includes('9+')) return GraduationCap;
  if (text.includes('toeic') || text.includes('business') || text.includes('work')) return Briefcase;
  if (text.includes('sat') || text.includes('c1') || text.includes('c2') || text.includes('dest')) return Brain;
  if (text.includes('collocation') || text.includes('idiom') || text.includes('thành ngữ') || text.includes('cấu trúc')) return Sparkles;
  if (text.includes('oxford') || text.includes('cefr') || text.includes('3000') || text.includes('5000')) return Award;
  if (text.includes('travel') || text.includes('world') || text.includes('nature') || text.includes('env')) return Globe;
  if (text.includes('personal') || text.includes('cá nhân')) return Folder;
  if (text.includes('common') || text.includes('life') || text.includes('đời sống')) return Heart;
  if (text.includes('writing') || text.includes('essay')) return Feather;
  if (text.includes('phrasal') || text.includes('lang')) return Languages;
  if (text.includes('roadmap') || text.includes('lộ trình')) return Compass;
  return BookOpen;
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
          {book.isLockedPro ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
              <span>PRO</span>
            </span>
          ) : book.progress > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full bg-black/25 border border-white/25 text-[9.5px] font-black tabular-nums">
              {book.progress}%
            </span>
          ) : null}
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

      {/* Bottom Checklist & Progress */}
      <div className="relative z-10 pl-2 space-y-1.5">
        <div className="space-y-0.5 text-[9px] sm:text-[10px] font-bold text-white/95">
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-[3px] bg-white text-[#3D352E] flex items-center justify-center shrink-0">
              <Check className="w-2 h-2 stroke-[3]" style={{ color: pal.bg }} />
            </span>
            <span className="truncate">{book.wordCount > 0 ? `${book.wordCount} từ vựng` : 'FSRS Vocab'}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1">
            <span className="w-3 h-3 rounded-[3px] bg-white text-[#3D352E] flex items-center justify-center shrink-0">
              <Check className="w-2 h-2 stroke-[3]" style={{ color: pal.bg }} />
            </span>
            <span>With Audio &amp; Reading</span>
          </div>
        </div>

        {book.progress > 0 && (
          <div className="w-full h-1.5 rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${Math.min(100, book.progress)}%` }}
            />
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================================================
// STYLE 2: IELTS VOL HARDCOVER (Inspired by Image 2 — IELTS VOL 10)
// ============================================================================
function IeltsVolBookCard({ book, shelf, index, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const volNum = extractNumberToken(book.title || book.shortSpine, index + 1);
  const paletteIdx = (Number.parseInt(volNum, 10) - 1 + VOL_PALETTES.length) % VOL_PALETTES.length;
  const pal = VOL_PALETTES[Number.isFinite(paletteIdx) && paletteIdx >= 0 ? paletteIdx : index % VOL_PALETTES.length];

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
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[9.5px] font-extrabold tabular-nums">
              {book.wordCount > 0 ? `${book.wordCount} từ` : book.cefr}
            </span>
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

        {book.progress > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <div className="flex-1 h-1.5 rounded-full bg-black/25 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, book.progress)}%`, backgroundColor: pal.volText }}
              />
            </div>
            <span className="text-[9.5px] font-black tabular-nums text-white/90">{book.progress}%</span>
          </div>
        )}
      </div>
    </article>
  );
}

// ============================================================================
// STYLE 3: REGULAR ILLUSTRATED ACADEMIC CARD (Inspired by Image 3)
// ============================================================================
function RegularTopicCard({ book, shelf, index, contextText, onOpenBook, onPrefetch, onRenameTopic, onDeleteTopic }) {
  const seed = hashString(book.id || book.title) + index;
  const theme = REGULAR_THEMES[seed % REGULAR_THEMES.length];
  const photoUrl = ACADEMIC_PHOTOS[seed % ACADEMIC_PHOTOS.length];
  const visualVariant = seed % 3; // 0: floating vocab stack | 1: scrabble tiles | 2: bottom dome icon emblem
  const TopicIcon = pickTopicIcon(book, shelf);
  const sampleWords = FLOATING_WORD_SETS[seed % FLOATING_WORD_SETS.length];
  const tileWord = LETTER_TILE_WORDS[seed % LETTER_TILE_WORDS.length];
  const badgeCode = (shelf?.code || book.cefr || 'VOCAB').slice(0, 12);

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
      style={{
        background: `linear-gradient(180deg, ${theme.top} 0%, ${theme.mid} 48%, #FAF5EB 100%)`,
      }}
      className="group relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-2xl sm:rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between text-center"
    >
      {/* Background Academic Photo in lower half with seamless pastel top fade */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] overflow-hidden">
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500 ease-out"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, ${theme.mid} 0%, ${theme.mid}CC 24%, rgba(255,253,249,0.12) 100%)`,
          }}
        />
      </div>

      {/* Top Row: Personalized Icon Badge + PRO / Progress / Custom Actions */}
      <div className="relative z-10 px-2.5 pt-2.5 sm:px-3.5 sm:pt-3 flex items-center justify-between gap-1">
        <span
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/90 border border-[#3D352E]/25 shadow-xs flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105"
          style={{ color: theme.accent }}
        >
          <TopicIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {book.isLockedPro ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
              <Crown className="w-2.5 h-2.5 fill-[#F4B41A]" />
              <span>PRO</span>
            </span>
          ) : book.progress > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#3D352E]/25 text-[10px] font-black tabular-nums text-[#382E2B]">
              {book.progress}%
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-white/75 border border-[#3D352E]/15 text-[9.5px] font-extrabold text-[#382E2B]">
              {book.cefr}
            </span>
          )}
          <CustomCardActions book={book} onRenameTopic={onRenameTopic} onDeleteTopic={onDeleteTopic} />
        </div>
      </div>

      {/* Title, Subtitle & Word Count Meta */}
      <div className="relative z-10 px-2.5 sm:px-4 pt-1.5 space-y-1">
        <h3
          className="font-display font-black text-[13px] sm:text-[15px] leading-snug line-clamp-2"
          style={{ color: theme.ink }}
        >
          {book.shortSpine || book.title}
        </h3>
        <p
          className="text-[10.5px] sm:text-xs font-semibold leading-snug line-clamp-1 sm:line-clamp-2 opacity-80"
          style={{ color: theme.ink }}
        >
          {contextText}
        </p>
        <div
          className="text-[9.5px] sm:text-[10.5px] font-extrabold tracking-wider uppercase opacity-75 tabular-nums"
          style={{ color: theme.ink }}
        >
          {book.wordCount > 0 ? `${book.wordCount} TỪ` : 'HỌC NGAY'} · {badgeCode}
        </div>
      </div>

      {/* Animated Lower Visual Pop-up Effect (3 Rotating Signatures from Image 3) */}
      <div className="relative z-10 mt-auto px-2.5 sm:px-3.5 pb-2.5 sm:pb-3 pt-2 flex flex-col items-center justify-end min-h-[78px] sm:min-h-[96px]">
        {visualVariant === 0 && (
          <div className="w-full max-w-[164px] space-y-1.5">
            {sampleWords.map((w, i) => (
              <div
                key={w}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/92 backdrop-blur-xs border border-[#3D352E]/15 shadow-xs text-[10px] sm:text-[11px] font-extrabold text-[#382E2B] transition-transform duration-300 ${
                  i === 1
                    ? 'scale-[1.03] shadow-sm group-hover:-translate-y-1'
                    : 'opacity-90 group-hover:-translate-y-0.5'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-[3px] shrink-0"
                  style={{ backgroundColor: i === 1 ? '#D95D39' : theme.chipDot }}
                />
                <span className="truncate">{w}</span>
              </div>
            ))}
          </div>
        )}

        {visualVariant === 1 && (
          <div className="flex items-center justify-center gap-1 sm:gap-1.5 pb-1">
            {tileWord.split('').map((ch, i) => {
              const isColored = i % 2 === 1;
              const tilt = i % 2 === 0 ? '-rotate-6' : 'rotate-6';
              return (
                <span
                  key={`${ch}-${i}`}
                  style={isColored ? { backgroundColor: theme.tileAccent, color: '#FFFFFF' } : undefined}
                  className={`w-6 h-7 sm:w-7 sm:h-8 rounded-lg border border-[#3D352E]/25 shadow-sm flex items-center justify-center font-black text-[11px] sm:text-xs transition-transform duration-300 group-hover:rotate-0 group-hover:-translate-y-1 ${tilt} ${
                    isColored ? '' : 'bg-white text-[#382E2B]'
                  }`}
                >
                  {ch}
                </span>
              );
            })}
          </div>
        )}

        {visualVariant === 2 && (
          <div className="relative flex flex-col items-center justify-end w-full pt-3">
            <div className="px-4 pt-2.5 pb-1.5 rounded-t-3xl bg-white/95 border-2 border-b-0 border-[#3D352E]/20 shadow-sm flex flex-col items-center gap-0.5 -mb-2.5 sm:-mb-3 transition-transform duration-300 group-hover:-translate-y-1">
              <TopicIcon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: theme.accent }} />
              <span className="text-[10px] font-black text-[#382E2B] tracking-tight truncate max-w-[100px]">
                {book.wordCount > 0 ? `${book.wordCount} từ` : badgeCode}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Slim bottom progress strip when user has started this topic */}
      {book.progress > 0 && (
        <div className="relative z-20 w-full h-1.5 bg-white/50">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${Math.min(100, book.progress)}%`, backgroundColor: theme.accent }}
          />
        </div>
      )}
    </article>
  );
}

export function TopicShowcaseCard(props) {
  const style = detectTopicCardStyle(props.book, props.shelf);
  if (style === 'cambridge') return <CambridgeBookCard {...props} />;
  if (style === 'vol') return <IeltsVolBookCard {...props} />;
  return <RegularTopicCard {...props} />;
}

export default TopicShowcaseCard;
