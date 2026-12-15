// src/components/topics/TopicCardKit.jsx
// Kawaii Stationery UI Component Kit for Regular / 60 Common Words Topic Cards
// Semantic topic-matched SVG icons × 10 pastel stationery palettes × 5 CSS paper patterns × 4 tape styles
import React from 'react';
import { Check, Crown, Pencil, Trash2 } from 'lucide-react';
import { CuteTopicMascot, resolveTopicMascotVariant } from './kawaiiTopicIcons.jsx';

export { CuteTopicMascot, resolveTopicMascotVariant };

export const KAWAII_PALETTES = [
  {
    id: 'matcha',
    stage: '#EAF4E4',
    accent: '#4F7740',
    tape: 'rgba(181, 217, 162, 0.88)',
    pillBg: '#DCF0D2',
    pillText: '#2E4F22',
    progressFill: '#6BA353',
    propMain: '#8BC36A',
    propSub: '#FEF08A',
  },
  {
    id: 'peach',
    stage: '#FFEEE6',
    accent: '#D85A4F',
    tape: 'rgba(250, 192, 174, 0.88)',
    pillBg: '#FFE0D4',
    pillText: '#8E2D24',
    progressFill: '#EB6F63',
    propMain: '#F88A7E',
    propSub: '#FDE68A',
  },
  {
    id: 'buttercup',
    stage: '#FEF5D4',
    accent: '#C47A0A',
    tape: 'rgba(253, 218, 122, 0.9)',
    pillBg: '#FDECB8',
    pillText: '#7D4B05',
    progressFill: '#F2A922',
    propMain: '#FACC48',
    propSub: '#FCA5A5',
  },
  {
    id: 'sky',
    stage: '#E6F4FE',
    accent: '#2368C4',
    tape: 'rgba(173, 216, 252, 0.9)',
    pillBg: '#D4ECFE',
    pillText: '#174380',
    progressFill: '#4993F0',
    propMain: '#7CC0FA',
    propSub: '#FDE047',
  },
  {
    id: 'lavender',
    stage: '#F2ECFF',
    accent: '#6E3FD1',
    tape: 'rgba(209, 190, 255, 0.9)',
    pillBg: '#E6DBFF',
    pillText: '#492594',
    progressFill: '#8E64EB',
    propMain: '#B394FA',
    propSub: '#FBCFE8',
  },
  {
    id: 'sakura',
    stage: '#FCEAF2',
    accent: '#C73474',
    tape: 'rgba(247, 184, 214, 0.9)',
    pillBg: '#FAD7E8',
    pillText: '#821D49',
    progressFill: '#E65C98',
    propMain: '#F48FB8',
    propSub: '#FDE68A',
  },
  {
    id: 'mint',
    stage: '#E3F9F4',
    accent: '#0F766E',
    tape: 'rgba(153, 237, 222, 0.88)',
    pillBg: '#CCF3EB',
    pillText: '#115E59',
    progressFill: '#14B8A6',
    propMain: '#5EEAD4',
    propSub: '#FDE68A',
  },
  {
    id: 'apricot',
    stage: '#FFF1E0',
    accent: '#C2590A',
    tape: 'rgba(253, 206, 154, 0.9)',
    pillBg: '#FFE2C2',
    pillText: '#873A06',
    progressFill: '#F97316',
    propMain: '#FDBA74',
    propSub: '#A7F3D0',
  },
  {
    id: 'periwinkle',
    stage: '#EBF0FF',
    accent: '#3B4FC4',
    tape: 'rgba(186, 199, 255, 0.9)',
    pillBg: '#DBE4FF',
    pillText: '#27348A',
    progressFill: '#6366F1',
    propMain: '#93A4FD',
    propSub: '#FDE68A',
  },
  {
    id: 'pistachio',
    stage: '#F4F8DC',
    accent: '#5F7712',
    tape: 'rgba(213, 232, 138, 0.9)',
    pillBg: '#E7F0BC',
    pillText: '#43550B',
    progressFill: '#84A91C',
    propMain: '#B9D455',
    propSub: '#FBCFE8',
  },
];

const PAPER_PATTERNS = [
  'topic-paper-dots',
  'topic-paper-grid',
  'topic-paper-stripes',
  'topic-paper-cross',
  'topic-paper-checker',
];

const TAPE_STYLES = ['tilt-left', 'tilt-right', 'twin-corners', 'stamp-tab'];

function hashSeed(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

// ============================================================================
// PRIMITIVE 1: TopicWashiTape (4 cute tape / sticker top-edge styles)
// ============================================================================
export function TopicWashiTape({ color, styleVariant = 'tilt-left' }) {
  if (styleVariant === 'twin-corners') {
    return (
      <>
        <span
          aria-hidden="true"
          style={{ backgroundColor: color, transform: 'rotate(-24deg)' }}
          className="pointer-events-none absolute -top-1 left-2 z-20 w-8 h-2.5 rounded-sm border border-[#3D352E]/25"
        />
        <span
          aria-hidden="true"
          style={{ backgroundColor: color, transform: 'rotate(24deg)' }}
          className="pointer-events-none absolute -top-1 right-2 z-20 w-8 h-2.5 rounded-sm border border-[#3D352E]/25"
        />
      </>
    );
  }

  if (styleVariant === 'stamp-tab') {
    return (
      <span
        aria-hidden="true"
        style={{ backgroundColor: color }}
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-20 w-10 h-3 rounded-b-full border-x border-b border-[#3D352E]/30 flex items-center justify-center"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#FFFDF9]/80" />
      </span>
    );
  }

  const tilt = styleVariant === 'tilt-right' ? 2.5 : -2.5;
  return (
    <span
      aria-hidden="true"
      style={{
        backgroundColor: color,
        transform: `translateX(-50%) rotate(${tilt}deg)`,
      }}
      className="pointer-events-none absolute top-0 left-1/2 z-20 w-14 sm:w-16 h-3 sm:h-3.5 rounded-b-md border-x border-b border-[#3D352E]/25 backdrop-blur-[1px]"
    />
  );
}

// ============================================================================
// PRIMITIVE 2: TopicCardShell (Full-bleed tactile kawaii stationery card)
// ============================================================================
export function TopicCardShell({ onClick, onPrefetch, style, patternClass = '', children }) {
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onClick}
      onMouseEnter={onPrefetch}
      onTouchStart={onPrefetch}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      style={style}
      className={`group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between text-center ${patternClass}`}
    >
      {children}
    </article>
  );
}

// ============================================================================
// PRIMITIVE 3: TopicQuickActions (PRO crown or Custom Rename/Delete stickers)
// ============================================================================
export function TopicQuickActions({ book, isCompleted = false, onRenameTopic, onDeleteTopic }) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      {isCompleted && !book.isLockedPro && (
        <span
          title="Đã hoàn thành 100% chủ đề"
          aria-label="Đã hoàn thành chủ đề"
          className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-full bg-[#22C55E] text-white border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] inline-flex items-center justify-center shrink-0"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
        </span>
      )}
      {book.isLockedPro && (
        <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] text-[9px] font-black inline-flex items-center gap-0.5">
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
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FFFDF9] hover:bg-[#FEF3C7] text-[#3D352E] border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] flex items-center justify-center cursor-pointer transition-transform active:scale-90"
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
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FFFDF9] hover:bg-rose-50 text-[#DE5D53] border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </>
      )}
    </div>
  );
}

// ============================================================================
// PRIMITIVE 4: CuteTopicMascot imported from ./kawaiiTopicIcons.jsx
// ============================================================================

// ============================================================================
// PRIMITIVE 5: TopicMetaPill (Compact die-cut pill for word count)
// ============================================================================
export function TopicMetaPill({ children, bg, textColor }) {
  return (
    <span
      style={{ backgroundColor: bg, color: textColor }}
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] text-[10.5px] sm:text-[11px] font-black tabular-nums whitespace-nowrap"
    >
      {children}
    </span>
  );
}

// ============================================================================
// COMPOSED CARD: KawaiiTopicCard (Full-bleed pastel canvas — Title + Words only)
// ============================================================================
export function KawaiiTopicCard({
  book,
  shelf,
  index,
  onOpenBook,
  onPrefetch,
  onRenameTopic,
  onDeleteTopic,
}) {
  const idx = Number.isFinite(index) ? index : 0;
  const folderOffset = hashSeed(shelf?.id || shelf?.code || 'hivocab');

  // Semantic mascot matches topic name (Education, Business, Food, Travel, etc.)
  const mascotVariant = resolveTopicMascotVariant(
    book.title || book.shortSpine,
    folderOffset + idx * 3
  );
  const palette = KAWAII_PALETTES[((folderOffset % KAWAII_PALETTES.length) + idx) % KAWAII_PALETTES.length];
  const patternClass = PAPER_PATTERNS[(folderOffset + idx * 2) % PAPER_PATTERNS.length];
  const tapeVariant = TAPE_STYLES[(folderOffset + idx) % TAPE_STYLES.length];
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));
  const isCompleted = pct >= 100 && Number(book.wordCount || 0) > 0;

  return (
    <TopicCardShell
      onClick={() => onOpenBook(book, shelf)}
      onPrefetch={() => onPrefetch?.(book.id)}
      style={{ backgroundColor: palette.stage }}
      patternClass={patternClass}
    >
      {/* Subtle decorative inner frame glow for full-bleed stationery polish */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-1.5 rounded-[17px] sm:rounded-[20px] border border-white/60"
      />

      <TopicWashiTape color={palette.tape} styleVariant={tapeVariant} />

      {/* Top-right Actions (PRO badge / Custom Edit-Delete only when applicable) */}
      <div className="relative z-10 w-full px-2.5 pt-2.5 sm:px-3 sm:pt-3 flex items-center justify-end min-h-[28px]">
        <TopicQuickActions
          book={book}
          isCompleted={isCompleted}
          onRenameTopic={onRenameTopic}
          onDeleteTopic={onDeleteTopic}
        />
      </div>

      {/* Centered Large Kawaii Mascot with Glowing Sticker Halo & Floating Mini Doodles */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-2">
        {/* Soft sticker halo behind mascot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/55 border-2 border-dashed border-white/90 transition-transform duration-300 group-hover:scale-110"
        />
        {/* Floating corner kawaii doodle icons */}
        <span
          aria-hidden="true"
          style={{ color: palette.accent }}
          className="pointer-events-none absolute top-1 left-3 sm:left-4 text-[13px] sm:text-[15px] opacity-80 topic-star-twinkle"
        >
          ✦
        </span>
        <span
          aria-hidden="true"
          style={{ backgroundColor: palette.propSub }}
          className="pointer-events-none absolute top-3 right-3.5 sm:right-5 w-2.5 h-2.5 rounded-full border border-[#3D352E]/40 topic-float-slow"
        />
        <span
          aria-hidden="true"
          style={{ color: palette.accent }}
          className="pointer-events-none absolute bottom-1.5 right-3 sm:right-4 text-[11px] sm:text-[12px] opacity-75 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-125"
        >
          ✿
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 left-3.5 sm:left-5 text-[11px] text-[#F472B6] opacity-80 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-125"
        >
          ♥
        </span>

        <div className="relative z-10">
          <CuteTopicMascot variant={mascotVariant} palette={palette} />
        </div>
      </div>

      {/* Bottom Text Block: Topic Title & Progress Bar (with green check at 100%) */}
      <div className="relative z-10 px-2.5 pb-3 sm:px-3.5 sm:pb-3.5 pt-1 flex flex-col items-center gap-1.5 w-full">
        <h3 className="font-display font-black text-[13.5px] sm:text-[15.5px] leading-snug text-[#2B221D] line-clamp-2 drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
          {book.shortSpine || book.title}
        </h3>

        <div className="w-full flex items-center gap-1.5 bg-[#FFFDF9]/90 px-2 py-1 rounded-full border-[1.5px] border-[#3D352E]/25">
          <progress
            value={pct}
            max={100}
            aria-label={`Tiến độ hoàn thành ${book.shortSpine || book.title}: ${pct}%`}
            style={{
              '--progress-bar-track': 'rgba(61, 53, 46, 0.14)',
              '--progress-bar-fill': isCompleted ? '#22C55E' : palette.progressFill,
            }}
            className="hi-topic-progress flex-1 h-2 min-w-0"
          />
          <span
            style={{ color: isCompleted ? '#16A34A' : palette.pillText }}
            className="inline-flex items-center gap-1 text-[10px] font-black tabular-nums shrink-0"
          >
            {isCompleted && (
              <span className="w-3.5 h-3.5 rounded-full bg-[#22C55E] text-white inline-flex items-center justify-center">
                <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
              </span>
            )}
            <span>{pct}%</span>
          </span>
        </div>
      </div>
    </TopicCardShell>
  );
}

export default KawaiiTopicCard;
