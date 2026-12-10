// src/components/topics/TopicCardKit.jsx
// Kawaii Stationery UI Component Kit for Regular Topic Cards
// 20 original expressive SVG mascots × 10 pastel stationery palettes × 5 CSS paper patterns × 4 tape styles
import React from 'react';
import { Crown, Pencil, Trash2, Check, Sparkles } from 'lucide-react';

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

const MASCOT_KEYS = [
  'book',
  'cat',
  'sprout',
  'owl',
  'grad',
  'cloud',
  'bulb',
  'backpack',
  'trophy',
  'headphones',
  'teacup',
  'clock',
  'planet',
  'globe',
  'plane',
  'clover',
  'pencil',
  'rocket',
  'star',
  'bear',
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
// PRIMITIVE 2: TopicCardShell (Tactile neo-brutalist kawaii card container)
// ============================================================================
export function TopicCardShell({ onClick, onPrefetch, children }) {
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
      className="group relative w-full rounded-[22px] sm:rounded-[26px] bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col text-left"
    >
      {children}
    </article>
  );
}

// ============================================================================
// PRIMITIVE 3: TopicQuickActions (PRO crown or Custom Rename/Delete stickers)
// ============================================================================
export function TopicQuickActions({ book, onRenameTopic, onDeleteTopic }) {
  return (
    <div className="flex items-center gap-1 shrink-0">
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
// PRIMITIVE 4: CuteTopicMascot (20 original expressive kawaii SVG buddies)
// ============================================================================
function KawaiiFace({ cx = 60, cy = 54, scale = 1 }) {
  const dx = 9 * scale;
  const blushDx = 14 * scale;
  return (
    <g>
      <ellipse cx={cx - blushDx} cy={cy + 2.5 * scale} rx={3.6 * scale} ry={2.2 * scale} fill="#F7949E" opacity="0.72" />
      <ellipse cx={cx + blushDx} cy={cy + 2.5 * scale} rx={3.6 * scale} ry={2.2 * scale} fill="#F7949E" opacity="0.72" />
      <circle cx={cx - dx} cy={cy - 1 * scale} r={2.5 * scale} fill="#3D352E" />
      <circle cx={cx - dx - 0.7 * scale} cy={cy - 1.8 * scale} r={0.85 * scale} fill="#FFFFFF" />
      <circle cx={cx + dx} cy={cy - 1 * scale} r={2.5 * scale} fill="#3D352E" />
      <circle cx={cx + dx - 0.7 * scale} cy={cy - 1.8 * scale} r={0.85 * scale} fill="#FFFFFF" />
      <path
        d={`M ${cx - 3.2 * scale} ${cy + 1.5 * scale} Q ${cx} ${cy + 5.2 * scale} ${cx + 3.2 * scale} ${cy + 1.5 * scale}`}
        fill="none"
        stroke="#3D352E"
        strokeWidth={2 * scale}
        strokeLinecap="round"
      />
    </g>
  );
}

export function CuteTopicMascot({ variant = 'book', palette }) {
  const main = palette.propMain;
  const sub = palette.propSub;
  const ink = '#3D352E';

  return (
    <svg
      viewBox="0 0 120 92"
      aria-hidden="true"
      className="w-24 h-[74px] sm:w-28 sm:h-[86px] drop-shadow-[0_3px_0_rgba(61,53,46,0.14)] transition-transform duration-300 group-hover:scale-105 group-hover:-translate-y-0.5"
    >
      {/* Floating micro-sparkles */}
      <g className="topic-star-twinkle">
        <path d="M18 22 L19.6 26 L23.5 27.5 L19.6 29 L18 33 L16.4 29 L12.5 27.5 L16.4 26 Z" fill={palette.accent} opacity="0.7" />
      </g>
      <circle cx="101" cy="24" r="3" fill={sub} stroke={ink} strokeWidth="1.5" />
      <circle cx="22" cy="70" r="2.2" fill={main} opacity="0.65" />
      <path d="M98 66 C98 63.8 101 63.8 101 66 C101 63.8 104 63.8 104 66 C104 68.4 101 70.6 101 70.6 C101 70.6 98 68.4 98 66 Z" fill="#F472B6" opacity="0.8" />

      {/* Ground oval shadow */}
      <ellipse cx="60" cy="83" rx="30" ry="5" fill={ink} opacity="0.1" />

      {variant === 'book' && (
        <g>
          <rect x="26" y="24" width="68" height="52" rx="10" fill={main} stroke={ink} strokeWidth="2.8" />
          <rect x="31" y="20" width="58" height="48" rx="8" fill="#FFFDF9" stroke={ink} strokeWidth="2.6" />
          <path d="M72 20 V36 L77 32 L82 36 V20 Z" fill={sub} stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="39" y1="22" x2="39" y2="66" stroke={ink} strokeWidth="2" strokeDasharray="3 3" opacity="0.3" />
          <KawaiiFace cx={60} cy={48} scale={0.95} />
        </g>
      )}

      {variant === 'sprout' && (
        <g>
          <path d="M60 40 C58 24 41 18 37 28 C34 36 49 41 60 40 Z" fill="#7CC45A" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M60 40 C62 22 80 16 84 27 C87 35 71 41 60 40 Z" fill="#9AD975" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <line x1="60" y1="38" x2="60" y2="48" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="36" y="46" width="48" height="10" rx="5" fill={main} stroke={ink} strokeWidth="2.6" />
          <path d="M40 56 H80 L75 78 C74.4 80.5 72.2 82 69.6 82 H50.4 C47.8 82 45.6 80.5 45 78 Z" fill={sub} stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <KawaiiFace cx={60} cy={68} scale={0.82} />
        </g>
      )}

      {variant === 'grad' && (
        <g>
          <path d="M38 48 V64 C38 71 48 76 60 76 C72 76 82 71 82 64 V48 Z" fill={main} stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="60,20 96,38 60,55 24,38" fill="#463E59" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M60 37 L86 46 V64" fill="none" stroke="#F5B82E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="86" cy="66" r="4.5" fill="#FACC48" stroke={ink} strokeWidth="2" />
          <circle cx="60" cy="37" r="3" fill="#FACC48" stroke={ink} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={61} scale={0.82} />
        </g>
      )}

      {variant === 'bulb' && (
        <g>
          <line x1="60" y1="10" x2="60" y2="16" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="34" y1="20" x2="39" y2="24" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="86" y1="20" x2="81" y2="24" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M60 20 C44 20 35 31 35 44 C35 53 41 59 45 64 H75 C79 59 85 53 85 44 C85 31 76 20 60 20 Z" fill="#FEF08A" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M44 33 C46 28 50 26 54 26" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <rect x="47" y="64" width="26" height="8" rx="3" fill="#D6D3D1" stroke={ink} strokeWidth="2.4" />
          <rect x="51" y="72" width="18" height="7" rx="3.5" fill="#A8A29E" stroke={ink} strokeWidth="2.4" />
          <KawaiiFace cx={60} cy={46} scale={0.92} />
        </g>
      )}

      {variant === 'trophy' && (
        <g>
          <path d="M39 30 H30 C26 30 25 38 30 43 C33 46 37 46 40 46" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M81 30 H90 C94 30 95 38 90 43 C87 46 83 46 80 46" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M38 22 H82 V42 C82 54 72 62 60 62 C48 62 38 54 38 42 Z" fill="#FCD34D" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <rect x="55" y="62" width="10" height="10" fill="#F59E0B" stroke={ink} strokeWidth="2.4" />
          <rect x="42" y="71" width="36" height="9" rx="4" fill={main} stroke={ink} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={41} scale={0.85} />
        </g>
      )}

      {variant === 'teacup' && (
        <g>
          <path d="M51 28 C48 23 54 19 51 14" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
          <path d="M67 28 C64 23 70 19 67 14" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
          <path d="M80 44 H88 C93 44 93 60 86 60 H79" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M36 36 H82 V56 C82 69 72 78 59 78 C46 78 36 69 36 56 Z" fill="#FFFDF9" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <ellipse cx="59" cy="36" rx="23" ry="5.5" fill={main} stroke={ink} strokeWidth="2.6" />
          <ellipse cx="59" cy="79" rx="28" ry="4.5" fill={sub} stroke={ink} strokeWidth="2.4" />
          <KawaiiFace cx={59} cy={57} scale={0.86} />
        </g>
      )}

      {variant === 'planet' && (
        <g>
          <ellipse cx="60" cy="50" rx="40" ry="11" transform="rotate(-14 60 50)" fill="none" stroke={sub} strokeWidth="6" />
          <ellipse cx="60" cy="50" rx="40" ry="11" transform="rotate(-14 60 50)" fill="none" stroke={ink} strokeWidth="2.4" />
          <circle cx="60" cy="49" r="24" fill={main} stroke={ink} strokeWidth="2.8" />
          <path d="M46 35 C49 31 54 29 59 29" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <path d="M22 57 C36 66 84 55 98 41" fill="none" stroke={sub} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M22 57 C36 66 84 55 98 41" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={47} scale={0.82} />
        </g>
      )}

      {variant === 'plane' && (
        <g>
          <path d="M20 72 C28 60 40 66 46 56" fill="none" stroke={ink} strokeWidth="2.2" strokeDasharray="4 4" strokeLinecap="round" opacity="0.45" />
          <polygon points="26,48 94,24 72,74 56,56" fill="#FFFDF9" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          <polygon points="56,56 94,24 52,69" fill={main} stroke={ink} strokeWidth="2.4" strokeLinejoin="round" />
          <KawaiiFace cx={64} cy={47} scale={0.68} />
        </g>
      )}

      {variant === 'pencil' && (
        <g transform="rotate(-10 60 50)">
          <rect x="44" y="16" width="32" height="14" rx="6" fill="#F9A8D4" stroke={ink} strokeWidth="2.6" />
          <rect x="44" y="28" width="32" height="8" fill="#E7E5E4" stroke={ink} strokeWidth="2.4" />
          <rect x="44" y="36" width="32" height="30" fill={sub} stroke={ink} strokeWidth="2.6" />
          <polygon points="44,66 76,66 60,84" fill="#FDE6C4" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="55,78 65,78 60,84" fill={ink} />
          <KawaiiFace cx={60} cy={52} scale={0.78} />
        </g>
      )}

      {variant === 'star' && (
        <g>
          <polygon points="49,25 53,15 60,21 67,15 71,25" fill="#FACC48" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <path
            d="M60 24 L68 40 L86 42.5 L73 55 L76 73 L60 64.5 L44 73 L47 55 L34 42.5 L52 40 Z"
            fill={main}
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={60} cy={51} scale={0.76} />
        </g>
      )}

      {/* --- 10 NEW KAWAII BUDDIES FOR HIGH VISUAL DIVERSITY --- */}

      {variant === 'cat' && (
        <g>
          {/* Cat ears */}
          <polygon points="36,38 38,18 52,30" fill="#FFFDF9" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="84,38 82,18 68,30" fill="#FFFDF9" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" />
          <polygon points="40,34 41,23 49,30" fill="#FBCFE8" />
          <polygon points="80,34 79,23 71,30" fill="#FBCFE8" />
          {/* Chubby cat head/body */}
          <rect x="33" y="28" width="54" height="48" rx="24" fill="#FFFDF9" stroke={ink} strokeWidth="2.8" />
          {/* Cute forehead stripes */}
          <line x1="56" y1="29" x2="56" y2="35" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="60" y1="29" x2="60" y2="37" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="64" y1="29" x2="64" y2="35" stroke={main} strokeWidth="2.6" strokeLinecap="round" />
          {/* Mini book held in paws */}
          <rect x="44" y="61" width="32" height="16" rx="4" fill={main} stroke={ink} strokeWidth="2.2" />
          <line x1="60" y1="61" x2="60" y2="77" stroke={ink} strokeWidth="2" />
          <KawaiiFace cx={60} cy={49} scale={0.86} />
        </g>
      )}

      {variant === 'owl' && (
        <g>
          {/* Ear tufts */}
          <polygon points="37,30 34,17 48,25" fill={main} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="83,30 86,17 72,25" fill={main} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
          {/* Round owl body */}
          <ellipse cx="60" cy="51" rx="26" ry="27" fill={main} stroke={ink} strokeWidth="2.8" />
          {/* Cream belly */}
          <ellipse cx="60" cy="61" rx="16" ry="14" fill="#FFFDF9" stroke={ink} strokeWidth="2.2" />
          {/* Cute round glasses */}
          <circle cx="50" cy="43" r="8.5" fill="#FFFDF9" stroke={ink} strokeWidth="2.4" />
          <circle cx="70" cy="43" r="8.5" fill="#FFFDF9" stroke={ink} strokeWidth="2.4" />
          <line x1="58.5" y1="43" x2="61.5" y2="43" stroke={ink} strokeWidth="2.4" />
          <circle cx="50" cy="43" r="3" fill={ink} />
          <circle cx="70" cy="43" r="3" fill={ink} />
          <circle cx="49" cy="42" r="1" fill="#FFFFFF" />
          <circle cx="69" cy="42" r="1" fill="#FFFFFF" />
          {/* Tiny beak */}
          <polygon points="57,49 63,49 60,54" fill="#F59E0B" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
        </g>
      )}

      {variant === 'cloud' && (
        <g>
          {/* Mini pastel rainbow behind */}
          <path d="M36 46 A24 24 0 0 1 84 46" fill="none" stroke="#F87171" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M41 46 A19 19 0 0 1 79 46" fill="none" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M46 46 A14 14 0 0 1 74 46" fill="none" stroke="#60A5FA" strokeWidth="4.5" strokeLinecap="round" />
          {/* Fluffy cloud */}
          <path
            d="M34 70 H86 C93 70 97 64 95 57 C94 52 89 49 84 50 C83 41 75 36 66 38 C60 32 48 34 45 43 C36 43 30 50 30 58 C30 65 31 70 34 70 Z"
            fill="#FFFDF9"
            stroke={ink}
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <KawaiiFace cx={62} cy={56} scale={0.86} />
        </g>
      )}

      {variant === 'backpack' && (
        <g>
          {/* Top handle */}
          <path d="M51 24 C51 15 69 15 69 24" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          {/* Side pockets */}
          <rect x="29" y="50" width="9" height="20" rx="4" fill={sub} stroke={ink} strokeWidth="2.4" />
          <rect x="82" y="50" width="9" height="20" rx="4" fill={sub} stroke={ink} strokeWidth="2.4" />
          {/* Main pack body */}
          <rect x="35" y="24" width="50" height="54" rx="18" fill={main} stroke={ink} strokeWidth="2.8" />
          {/* Front pocket */}
          <rect x="42" y="53" width="36" height="20" rx="8" fill="#FFFDF9" stroke={ink} strokeWidth="2.4" />
          <line x1="48" y1="59" x2="72" y2="59" stroke={ink} strokeWidth="2" strokeLinecap="round" opacity="0.4" />
          <KawaiiFace cx={60} cy={41} scale={0.84} />
        </g>
      )}

      {variant === 'headphones' && (
        <g>
          {/* Floating music note */}
          <path d="M84 20 V31 M84 20 L92 18 V29" fill="none" stroke={palette.accent} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="82" cy="31" r="2.5" fill={palette.accent} />
          <circle cx="90" cy="29" r="2.5" fill={palette.accent} />
          {/* Headband arch */}
          <path d="M34 52 C34 24 86 24 86 52" fill="none" stroke={main} strokeWidth="8" strokeLinecap="round" />
          <path d="M34 52 C34 24 86 24 86 52" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          {/* Ear cups */}
          <rect x="25" y="47" width="15" height="26" rx="7" fill={sub} stroke={ink} strokeWidth="2.6" />
          <rect x="80" y="47" width="15" height="26" rx="7" fill={sub} stroke={ink} strokeWidth="2.6" />
          {/* Smiling center badge */}
          <circle cx="60" cy="57" r="18" fill="#FFFDF9" stroke={ink} strokeWidth="2.6" />
          <KawaiiFace cx={60} cy={57} scale={0.76} />
        </g>
      )}

      {variant === 'clock' && (
        <g>
          {/* Twin alarm bells */}
          <circle cx="38" cy="27" r="9" fill={sub} stroke={ink} strokeWidth="2.6" />
          <circle cx="82" cy="27" r="9" fill={sub} stroke={ink} strokeWidth="2.6" />
          {/* Feet */}
          <line x1="42" y1="72" x2="36" y2="79" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="78" y1="72" x2="84" y2="79" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
          {/* Clock body */}
          <circle cx="60" cy="51" r="25" fill={main} stroke={ink} strokeWidth="2.8" />
          <circle cx="60" cy="51" r="19" fill="#FFFDF9" stroke={ink} strokeWidth="2.2" />
          {/* Little hands */}
          <line x1="60" y1="39" x2="60" y2="45" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="60" y1="45" x2="68" y2="45" stroke={palette.accent} strokeWidth="2.4" strokeLinecap="round" />
          <KawaiiFace cx={60} cy={56} scale={0.74} />
        </g>
      )}

      {variant === 'globe' && (
        <g>
          {/* Stand arc & base */}
          <path d="M40 68 C48 76 72 76 80 68" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="60" y1="73" x2="60" y2="79" stroke={ink} strokeWidth="3" />
          <rect x="44" y="77" width="32" height="5" rx="2.5" fill={sub} stroke={ink} strokeWidth="2.2" />
          {/* Ocean sphere */}
          <circle cx="60" cy="46" r="24" fill="#7DD3FC" stroke={ink} strokeWidth="2.8" />
          {/* Cute pastel continents */}
          <path d="M43 34 C48 31 54 33 52 39 C50 43 43 43 41 38 Z" fill="#86EFAC" stroke={ink} strokeWidth="1.8" />
          <path d="M67 30 C74 32 79 38 75 44 C71 48 66 43 66 37 Z" fill="#86EFAC" stroke={ink} strokeWidth="1.8" />
          <KawaiiFace cx={60} cy={50} scale={0.8} />
        </g>
      )}

      {variant === 'clover' && (
        <g>
          {/* Stem */}
          <path d="M60 56 C60 68 65 76 72 79" fill="none" stroke="#4D7C0F" strokeWidth="3.2" strokeLinecap="round" />
          {/* 4 heart leaves */}
          <circle cx="48" cy="36" r="13" fill="#86EFAC" stroke={ink} strokeWidth="2.6" />
          <circle cx="72" cy="36" r="13" fill="#4ADE80" stroke={ink} strokeWidth="2.6" />
          <circle cx="48" cy="56" r="13" fill="#4ADE80" stroke={ink} strokeWidth="2.6" />
          <circle cx="72" cy="56" r="13" fill="#86EFAC" stroke={ink} strokeWidth="2.6" />
          {/* Center circle for clean kawaii face */}
          <circle cx="60" cy="46" r="14" fill="#BBF7D0" />
          <KawaiiFace cx={60} cy={46} scale={0.74} />
        </g>
      )}

      {variant === 'rocket' && (
        <g>
          {/* Cute fins */}
          <path d="M44 58 L32 70 L46 68 Z" fill={sub} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M76 58 L88 70 L74 68 Z" fill={sub} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
          {/* Flame */}
          <path d="M52 70 L60 83 L68 70 Z" fill="#FACC15" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          {/* Chubby rocket body */}
          <path d="M60 16 C73 25 77 45 75 70 H45 C43 45 47 25 60 16 Z" fill="#FFFDF9" stroke={ink} strokeWidth="2.8" strokeLinejoin="round" />
          {/* Nose cap */}
          <path d="M60 16 C67 21 71 27 72 33 H48 C49 27 53 21 60 16 Z" fill={main} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
          {/* Porthole */}
          <circle cx="60" cy="44" r="6" fill="#BAE6FD" stroke={ink} strokeWidth="2.2" />
          <KawaiiFace cx={60} cy={58} scale={0.68} />
        </g>
      )}

      {variant === 'bear' && (
        <g>
          {/* Round bear ears */}
          <circle cx="38" cy="30" r="10" fill={main} stroke={ink} strokeWidth="2.6" />
          <circle cx="82" cy="30" r="10" fill={main} stroke={ink} strokeWidth="2.6" />
          <circle cx="38" cy="30" r="5" fill={sub} />
          <circle cx="82" cy="30" r="5" fill={sub} />
          {/* Cute beret hat */}
          <ellipse cx="60" cy="24" rx="18" ry="7" fill={palette.accent} stroke={ink} strokeWidth="2.4" />
          <line x1="60" y1="14" x2="60" y2="18" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
          {/* Round bear head */}
          <ellipse cx="60" cy="52" rx="26" ry="24" fill={main} stroke={ink} strokeWidth="2.8" />
          {/* Cream muzzle */}
          <ellipse cx="60" cy="57" rx="11" ry="8" fill="#FFFDF9" stroke={ink} strokeWidth="2" />
          <ellipse cx="60" cy="54" rx="3.2" ry="2.2" fill={ink} />
          <KawaiiFace cx={60} cy={51} scale={0.82} />
        </g>
      )}
    </svg>
  );
}

// ============================================================================
// PRIMITIVE 5: TopicIllustrationStage (Pastel paper stage + mascot)
// ============================================================================
export function TopicIllustrationStage({ palette, patternClass, topLeftTag, actions, mascotVariant }) {
  return (
    <div
      style={{ backgroundColor: palette.stage }}
      className={`relative w-full pt-4 pb-2.5 px-2.5 sm:px-3 border-b-2 border-[#3D352E] overflow-hidden flex flex-col items-center justify-between ${patternClass}`}
    >
      {/* Top bar inside stage */}
      <div className="relative z-10 w-full flex items-center justify-between gap-1 mb-0.5">
        <span
          style={{ backgroundColor: '#FFFDF9', color: palette.pillText }}
          className="px-2 py-0.5 rounded-full border-[1.5px] border-[#3D352E] text-[9.5px] sm:text-[10px] font-black tracking-tight truncate max-w-[100px]"
        >
          {topLeftTag}
        </span>
        {actions}
      </div>

      {/* Cute SVG Mascot */}
      <div className="relative z-10 flex items-center justify-center py-0.5">
        <CuteTopicMascot variant={mascotVariant} palette={palette} />
      </div>
    </div>
  );
}

// ============================================================================
// PRIMITIVE 6: TopicMetaPill (Compact die-cut pill for word count / level)
// ============================================================================
export function TopicMetaPill({ children, bg, textColor }) {
  return (
    <span
      style={{ backgroundColor: bg, color: textColor }}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#3D352E]/25 text-[10px] sm:text-[10.5px] font-extrabold tabular-nums whitespace-nowrap"
    >
      {children}
    </span>
  );
}

// ============================================================================
// PRIMITIVE 7: TopicProgressMeter (Candy pill progress bar / New / Done badge)
// ============================================================================
export function TopicProgressMeter({ progress, fillColor }) {
  const pct = Math.min(100, Math.max(0, Math.round(progress || 0)));

  if (pct >= 100) {
    return (
      <div className="mt-auto pt-2 flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] border-[1.5px] border-[#3D352E] text-[10px] font-black">
          <Check className="w-3 h-3 stroke-[3]" />
          <span>Đã xong</span>
        </span>
        <span className="text-[10.5px] font-black tabular-nums text-[#166534]">100%</span>
      </div>
    );
  }

  if (pct <= 0) {
    return (
      <div className="mt-auto pt-2 flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF5EB] text-[#6E6259] border border-[#3D352E]/25 text-[10px] font-extrabold">
          <Sparkles className="w-2.5 h-2.5 text-[#D97706]" />
          <span>Chưa học</span>
        </span>
        <span className="text-[10px] font-extrabold text-[#8E8176] group-hover:text-[#3D352E] transition-colors">
          Bắt đầu →
        </span>
      </div>
    );
  }

  return (
    <div className="mt-auto pt-2 flex items-center gap-2">
      <div className="flex-1 h-2.5 rounded-full bg-[#F3ECE0] border-[1.5px] border-[#3D352E] overflow-hidden p-[1px]">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: fillColor }}
        />
      </div>
      <span className="text-[10.5px] font-black tabular-nums text-[#3D352E] shrink-0">
        {pct}%
      </span>
    </div>
  );
}

// ============================================================================
// COMPOSED CARD: KawaiiTopicCard (Zero-repeat index stepping across 20 mascots)
// ============================================================================
export function KawaiiTopicCard({
  book,
  shelf,
  index,
  contextText,
  onOpenBook,
  onPrefetch,
  onRenameTopic,
  onDeleteTopic,
}) {
  const idx = Number.isFinite(index) ? index : 0;
  const folderOffset = hashSeed(shelf?.id || shelf?.code || 'hivocab');

  // Coprime stepping guarantees 20 consecutive unique mascots & 10 consecutive unique palettes
  const mascotVariant = MASCOT_KEYS[(folderOffset + idx * 3) % MASCOT_KEYS.length];
  const palette = KAWAII_PALETTES[((folderOffset % KAWAII_PALETTES.length) + idx) % KAWAII_PALETTES.length];
  const patternClass = PAPER_PATTERNS[(folderOffset + idx * 2) % PAPER_PATTERNS.length];
  const tapeVariant = TAPE_STYLES[(folderOffset + idx) % TAPE_STYLES.length];
  const topTag = book.cefr || (shelf?.code || 'VOCAB').slice(0, 10);

  return (
    <TopicCardShell
      onClick={() => onOpenBook(book, shelf)}
      onPrefetch={() => onPrefetch?.(book.id)}
    >
      <TopicWashiTape color={palette.tape} styleVariant={tapeVariant} />

      <TopicIllustrationStage
        palette={palette}
        patternClass={patternClass}
        topLeftTag={topTag}
        mascotVariant={mascotVariant}
        actions={
          <TopicQuickActions
            book={book}
            onRenameTopic={onRenameTopic}
            onDeleteTopic={onDeleteTopic}
          />
        }
      />

      {/* Clean Cream Body */}
      <div className="flex-1 flex flex-col p-2.5 sm:p-3.5 bg-[#FFFDF9]">
        <h3 className="font-display font-black text-[13px] sm:text-[14.5px] leading-snug text-[#382E2B] line-clamp-2 min-h-[34px] sm:min-h-[38px]">
          {book.shortSpine || book.title}
        </h3>

        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <TopicMetaPill bg={palette.pillBg} textColor={palette.pillText}>
            {book.wordCount > 0 ? `${book.wordCount} từ` : 'Học ngay'}
          </TopicMetaPill>
          {contextText && (
            <span className="text-[10px] font-bold text-[#7C7066] truncate max-w-[115px] sm:max-w-[140px]">
              · {contextText}
            </span>
          )}
        </div>

        <TopicProgressMeter
          progress={book.progress}
          fillColor={palette.progressFill}
        />
      </div>
    </TopicCardShell>
  );
}

export default KawaiiTopicCard;
