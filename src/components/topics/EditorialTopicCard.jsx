// src/components/topics/EditorialTopicCard.jsx
// Multi-color Editorial Study Poster Card System inspired by "Tổng Ôn" & "Tăng Tốc" layouts:
//  - 14 rich editorial colorways (deep backdrop + contrasting organic waves & blobs)
//  - 6 alternating poster background architectures (Wave & Target, Orbs & Arc, Diagonal Matrix, Vaulted Arch, Sash Ribbon, Horizon Hills)
//  - 16 distinct flat-vector editorial illustrations (zero repetition across consecutive cards)
//  - Top-left displays the exact folder name; bottom shows high-contrast Topic Title + Word Count
import React from 'react';
import { Check, Crown, Pencil, Trash2 } from 'lucide-react';

const EDITORIAL_PALETTES = [
  {
    id: 'forest-honey',
    bg: '#1E4D3E',
    panel: '#14362B',
    wave: '#F9CA68',
    blob: '#326E54',
    arc: '#5EB970',
    accent: '#FDE068',
    accentInk: '#1E4D3E',
    subAccent: '#A3D977',
  },
  {
    id: 'pine-terracotta',
    bg: '#1F4E42',
    panel: '#15362E',
    wave: '#F9CA68',
    blob: '#326E54',
    arc: '#C44B3B',
    accent: '#FDE068',
    accentInk: '#1F4E42',
    subAccent: '#FCA5A5',
  },
  {
    id: 'indigo-tangerine',
    bg: '#1E2B5C',
    panel: '#141D40',
    wave: '#F59E42',
    blob: '#34478C',
    arc: '#E05A47',
    accent: '#FDE068',
    accentInk: '#1E2B5C',
    subAccent: '#93C5FD',
  },
  {
    id: 'plum-butter',
    bg: '#4A2040',
    panel: '#33142C',
    wave: '#F7C85C',
    blob: '#733563',
    arc: '#D95D78',
    accent: '#FDE68A',
    accentInk: '#4A2040',
    subAccent: '#F9A8D4',
  },
  {
    id: 'slate-coral',
    bg: '#1B3A4B',
    panel: '#112733',
    wave: '#F6BD60',
    blob: '#2C5C75',
    arc: '#E66B5B',
    accent: '#86EFAC',
    accentInk: '#1B3A4B',
    subAccent: '#7DD3FC',
  },
  {
    id: 'moss-apricot',
    bg: '#2E4625',
    panel: '#1E3018',
    wave: '#F6B05B',
    blob: '#496D3B',
    arc: '#76B852',
    accent: '#FEF08A',
    accentInk: '#2E4625',
    subAccent: '#BEF264',
  },
  {
    id: 'cocoa-sky',
    bg: '#3D2820',
    panel: '#291A14',
    wave: '#F5B841',
    blob: '#614135',
    arc: '#4C8FE0',
    accent: '#FDE068',
    accentInk: '#3D2820',
    subAccent: '#93C5FD',
  },
  {
    id: 'marine-peach',
    bg: '#183D5D',
    panel: '#0F2A42',
    wave: '#F4846E',
    blob: '#2A5F8C',
    arc: '#34B3A0',
    accent: '#FDE68A',
    accentInk: '#183D5D',
    subAccent: '#99F6E4',
  },
  {
    id: 'burgundy-lemon',
    bg: '#591D33',
    panel: '#3D1121',
    wave: '#FDE047',
    blob: '#802D4B',
    arc: '#F472B6',
    accent: '#FEF08A',
    accentInk: '#591D33',
    subAccent: '#FBCFE8',
  },
  {
    id: 'teal-marigold',
    bg: '#134E4A',
    panel: '#0B3330',
    wave: '#FBBF24',
    blob: '#1F736D',
    arc: '#FB7185',
    accent: '#FDE68A',
    accentInk: '#134E4A',
    subAccent: '#A7F3D0',
  },
  {
    id: 'royal-violet',
    bg: '#2E1F5E',
    panel: '#1D1240',
    wave: '#FB923C',
    blob: '#4C3694',
    arc: '#38BDF8',
    accent: '#FDE068',
    accentInk: '#2E1F5E',
    subAccent: '#C4B5FD',
  },
  {
    id: 'denim-mint',
    bg: '#1F3A60',
    panel: '#132642',
    wave: '#34D399',
    blob: '#33598F',
    arc: '#F59E0B',
    accent: '#A7F3D0',
    accentInk: '#1F3A60',
    subAccent: '#BAE6FD',
  },
  {
    id: 'espresso-coral',
    bg: '#42261E',
    panel: '#2B1812',
    wave: '#FB7185',
    blob: '#693E32',
    arc: '#FBBF24',
    accent: '#FDE68A',
    accentInk: '#42261E',
    subAccent: '#FECDD3',
  },
  {
    id: 'midnight-lime',
    bg: '#192A38',
    panel: '#0F1B24',
    wave: '#A3E635',
    blob: '#2C4961',
    arc: '#F472B6',
    accent: '#D9F99D',
    accentInk: '#192A38',
    subAccent: '#7DD3FC',
  },
];

const SCENE_KEYS = [
  'book-atom',
  'stopwatch-cap',
  'compass-map',
  'bulb-cards',
  'trophy-ribbon',
  'headphones-wave',
  'telescope-stars',
  'notebook-mug',
  'fountain-quill',
  'chess-knight',
  'megaphone-badge',
  'globe-flight',
  'briefcase-chart',
  'key-scroll',
  'microscope-dna',
  'crown-cards',
];

function hashSeed(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

function EditorialActions({ book, isCompleted = false, onRenameTopic, onDeleteTopic }) {
  return (
    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
      {isCompleted && !book.isLockedPro && (
        <span
          title="Đã hoàn thành 100% chủ đề"
          aria-label="Đã hoàn thành chủ đề"
          className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-full bg-[#22C55E] text-white border-[1.5px] border-white shadow-[0_2px_6px_rgba(0,0,0,0.35)] inline-flex items-center justify-center shrink-0"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
        </span>
      )}
      {book.isLockedPro && (
        <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#8C5311] border-[1.5px] border-[#3D352E] text-[9px] font-black inline-flex items-center gap-0.5 shadow-xs">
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
// 8 DISTINCT FLAT-VECTOR EDITORIAL STUDY ILLUSTRATIONS
// ============================================================================
function EditorialStudyScene({ scene, pal }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 112"
      className="w-full h-[78px] sm:h-[96px] overflow-visible transition-transform duration-300 group-hover:scale-105"
    >
      {/* Subtle twinkling star accent */}
      <g className="topic-star-twinkle">
        <path d="M18 18 L20 23 L25 25 L20 27 L18 32 L16 27 L11 25 L16 23 Z" fill={pal.accent} />
      </g>
      <circle cx="182" cy="22" r="3" fill={pal.subAccent} />

      {scene === 'book-atom' && (
        <g>
          {/* Open illustrated textbook */}
          <path d="M16 42 Q52 26 88 46 Q120 26 154 42 L146 92 Q116 78 88 94 Q56 78 24 92 Z" fill={pal.arc} stroke="#142620" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M26 38 Q56 26 88 44 Q118 26 146 38 L140 84 Q112 72 88 86 Q60 72 32 84 Z" fill="#FFFDF5" stroke="#142620" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="88" y1="44" x2="88" y2="86" stroke="#142620" strokeWidth="2" />
          <line x1="38" y1="53" x2="74" y2="57" stroke={pal.bg} strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
          <line x1="38" y1="65" x2="72" y2="69" stroke={pal.bg} strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
          <line x1="100" y1="57" x2="132" y2="53" stroke={pal.bg} strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
          {/* Orbiting atom magnifier */}
          <g className="topic-float-slow">
            <circle cx="122" cy="36" r="21" fill="#FFFDF5" stroke={pal.bg} strokeWidth="3.2" />
            <ellipse cx="122" cy="36" rx="13" ry="5" transform="rotate(-30 122 36)" fill="none" stroke={pal.bg} strokeWidth="1.8" />
            <ellipse cx="122" cy="36" rx="13" ry="5" transform="rotate(30 122 36)" fill="none" stroke={pal.bg} strokeWidth="1.8" />
            <ellipse cx="122" cy="36" rx="13" ry="5" transform="rotate(90 122 36)" fill="none" stroke={pal.arc} strokeWidth="1.8" />
            <circle cx="122" cy="36" r="3.5" fill="#E15B3E" />
          </g>
          {/* Yellow pencil */}
          <g transform="translate(156, 52) rotate(30)">
            <rect x="-5" y="-24" width="10" height="34" rx="2" fill={pal.accent} stroke="#2A221D" strokeWidth="2" />
            <polygon points="-5,10 5,10 0,20" fill="#FDE6C4" stroke="#2A221D" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="-2,16 2,16 0,20" fill="#2A221D" />
          </g>
        </g>
      )}

      {scene === 'stopwatch-cap' && (
        <g>
          {/* Exam sheet */}
          <g transform="rotate(-9 100 50)">
            <rect x="64" y="18" width="96" height="54" rx="8" fill="#FFFDF5" stroke="#1A2B26" strokeWidth="2.2" />
            <line x1="76" y1="32" x2="144" y2="32" stroke="#469A54" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="76" y1="44" x2="132" y2="44" stroke={pal.subAccent} strokeWidth="3" strokeLinecap="round" />
            <line x1="76" y1="56" x2="124" y2="56" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
          </g>
          {/* Cobalt mechanical stopwatch */}
          <g className="topic-float-slow">
            <rect x="44" y="18" width="16" height="9" rx="3" fill="#5563B8" stroke="#1E2554" strokeWidth="2.2" />
            <line x1="52" y1="27" x2="52" y2="34" stroke="#1E2554" strokeWidth="3" />
            <circle cx="52" cy="66" r="32" fill="#5563B8" stroke="#1E2554" strokeWidth="2.6" />
            <circle cx="52" cy="66" r="23" fill="#FFFDF9" stroke="#1E2554" strokeWidth="2" />
            <path d="M52 66 L52 43 A23 23 0 0 1 75 66 Z" fill={pal.accent} />
            <line x1="52" y1="66" x2="66" y2="73" stroke="#C44B3B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="52" cy="66" r="3.8" fill="#C44B3B" />
          </g>
          {/* Purple graduation cap */}
          <g transform="translate(148, 30)">
            <polygon points="0,-15 30,-3 0,9 -30,-3" fill="#5B67CA" stroke="#22275A" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M-15,3 V14 C-7,19 7,19 15,14 V3 Z" fill="#4651AD" stroke="#22275A" strokeWidth="2" />
            <path d="M0,-3 L19,3 V19" fill="none" stroke="#EC4899" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="19" cy="20" r="3.5" fill="#EC4899" />
          </g>
        </g>
      )}

      {scene === 'compass-map' && (
        <g>
          {/* Winding roadmap curve */}
          <path d="M24 84 C54 64 78 92 114 66 C138 48 158 58 176 34" fill="none" stroke="#FFFDF5" strokeWidth="4" strokeDasharray="6 5" strokeLinecap="round" opacity="0.85" />
          {/* Editorial Compass Circle */}
          <g className="topic-float-slow">
            <circle cx="78" cy="54" r="31" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" />
            <circle cx="78" cy="54" r="23" fill="#FFFDF5" stroke="#231F20" strokeWidth="2" />
            <polygon points="78,34 85,54 78,74 71,54" fill="#E05A47" stroke="#231F20" strokeWidth="1.8" strokeLinejoin="round" />
            <polygon points="78,54 85,54 78,74 71,54" fill="#5563B8" stroke="#231F20" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="78" cy="54" r="3.5" fill="#FFFDF5" stroke="#231F20" strokeWidth="1.8" />
          </g>
          {/* Milestone flag */}
          <line x1="152" y1="22" x2="152" y2="76" stroke="#FFFDF5" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M152 24 L182 34 L152 46 Z" fill={pal.arc} stroke="#231F20" strokeWidth="2.2" strokeLinejoin="round" />
          <ellipse cx="152" cy="78" rx="14" ry="4.5" fill={pal.subAccent} stroke="#231F20" strokeWidth="1.8" />
        </g>
      )}

      {scene === 'bulb-cards' && (
        <g>
          {/* Tilted flashcards stack */}
          <g transform="rotate(-12 132 62)">
            <rect x="102" y="34" width="60" height="44" rx="8" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
            <rect x="108" y="28" width="60" height="44" rx="8" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.2" />
            <line x1="118" y1="42" x2="154" y2="42" stroke={pal.bg} strokeWidth="3" strokeLinecap="round" />
            <line x1="118" y1="53" x2="146" y2="53" stroke="#94A3B8" strokeWidth="2.8" strokeLinecap="round" />
          </g>
          {/* Glowing Lightbulb */}
          <g className="topic-float-slow">
            <line x1="66" y1="10" x2="66" y2="17" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="40" y1="22" x2="46" y2="27" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
            <line x1="92" y1="22" x2="86" y2="27" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
            <path d="M66 22 C49 22 40 34 40 47 C40 57 46 63 51 69 H81 C86 63 92 57 92 47 C92 34 83 22 66 22 Z" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M51 37 C53 31 58 29 62 29" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
            <rect x="53" y="69" width="26" height="8" rx="3" fill="#E2E8F0" stroke="#231F20" strokeWidth="2.2" />
            <rect x="57" y="77" width="18" height="7" rx="3.5" fill="#94A3B8" stroke="#231F20" strokeWidth="2.2" />
          </g>
        </g>
      )}

      {scene === 'trophy-ribbon' && (
        <g>
          {/* Sweeping decorative ribbon */}
          <path d="M22 72 Q68 48 102 74 Q138 96 178 62" fill="none" stroke={pal.subAccent} strokeWidth="8" strokeLinecap="round" opacity="0.65" />
          {/* Editorial Golden Trophy */}
          <g className="topic-float-slow">
            <path d="M74 30 H62 C56 30 55 42 62 48 C66 51 71 51 75 51" fill="none" stroke="#FFFDF5" strokeWidth="3" strokeLinecap="round" />
            <path d="M126 30 H138 C144 30 145 42 138 48 C134 51 129 51 125 51" fill="none" stroke="#FFFDF5" strokeWidth="3" strokeLinecap="round" />
            <path d="M72 20 H128 V46 C128 62 116 72 100 72 C84 72 72 62 72 46 Z" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M100 32 L104 42 L114 43 L106 49 L109 59 L100 53 L91 59 L94 49 L86 43 L96 42 Z" fill="#FFFDF5" stroke="#231F20" strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="94" y="72" width="12" height="12" fill="#EAB308" stroke="#231F20" strokeWidth="2.2" />
            <rect x="76" y="83" width="48" height="10" rx="4" fill={pal.arc} stroke="#231F20" strokeWidth="2.4" />
          </g>
        </g>
      )}

      {scene === 'headphones-wave' && (
        <g>
          {/* Soundwave bars */}
          <rect x="26" y="48" width="6" height="22" rx="3" fill={pal.accent} />
          <rect x="36" y="38" width="6" height="42" rx="3" fill={pal.subAccent} />
          <rect x="158" y="38" width="6" height="42" rx="3" fill={pal.subAccent} />
          <rect x="168" y="48" width="6" height="22" rx="3" fill={pal.accent} />
          {/* Studio Headphones */}
          <g className="topic-float-slow">
            <path d="M62 62 C62 22 138 22 138 62" fill="none" stroke="#FFFDF5" strokeWidth="9" strokeLinecap="round" />
            <path d="M62 62 C62 22 138 22 138 62" fill="none" stroke="#231F20" strokeWidth="2.6" strokeLinecap="round" />
            <rect x="52" y="54" width="18" height="32" rx="8" fill={pal.arc} stroke="#231F20" strokeWidth="2.6" />
            <rect x="130" y="54" width="18" height="32" rx="8" fill={pal.arc} stroke="#231F20" strokeWidth="2.6" />
            <circle cx="100" cy="64" r="18" fill={pal.accent} stroke="#231F20" strokeWidth="2.4" />
            <polygon points="96,56 110,64 96,72" fill={pal.bg} stroke="#231F20" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        </g>
      )}

      {scene === 'telescope-stars' && (
        <g>
          {/* Ringed planet top-right */}
          <ellipse cx="148" cy="30" rx="22" ry="6" transform="rotate(-16 148 30)" fill="none" stroke={pal.accent} strokeWidth="3.5" />
          <circle cx="148" cy="30" r="12" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
          {/* Telescope tripod */}
          <line x1="92" y1="62" x2="72" y2="94" stroke="#FFFDF5" strokeWidth="3.4" strokeLinecap="round" />
          <line x1="92" y1="62" x2="112" y2="94" stroke="#FFFDF5" strokeWidth="3.4" strokeLinecap="round" />
          <line x1="92" y1="62" x2="92" y2="92" stroke="#FFFDF5" strokeWidth="3" strokeLinecap="round" />
          {/* Telescope barrel */}
          <g transform="translate(88, 52) rotate(-24)" className="topic-float-slow">
            <rect x="-38" y="-10" width="58" height="20" rx="6" fill={pal.accent} stroke="#231F20" strokeWidth="2.4" />
            <rect x="14" y="-13" width="22" height="26" rx="5" fill="#5563B8" stroke="#231F20" strokeWidth="2.4" />
            <rect x="-46" y="-6" width="10" height="12" rx="3" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.2" />
          </g>
        </g>
      )}

      {scene === 'notebook-mug' && (
        <g>
          {/* Spiral study notebook */}
          <rect x="34" y="20" width="76" height="72" rx="10" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.6" />
          <rect x="34" y="20" width="14" height="72" rx="6" fill={pal.arc} stroke="#231F20" strokeWidth="2.2" />
          <line x1="58" y1="38" x2="98" y2="38" stroke={pal.bg} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="58" y1="52" x2="94" y2="52" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="58" y1="66" x2="88" y2="66" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          {/* Bookmark flag */}
          <path d="M84 20 V36 L90 31 L96 36 V20 Z" fill={pal.accent} stroke="#231F20" strokeWidth="2" strokeLinejoin="round" />
          {/* Cozy steaming coffee mug */}
          <g className="topic-float-slow">
            <path d="M138 38 C135 32 141 28 138 22" fill="none" stroke="#FFFDF5" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
            <path d="M150 38 C147 32 153 28 150 22" fill="none" stroke="#FFFDF5" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
            <path d="M162 54 H170 C176 54 176 70 168 70 H162" fill="none" stroke="#FFFDF5" strokeWidth="3" strokeLinecap="round" />
            <rect x="122" y="44" width="42" height="44" rx="10" fill={pal.accent} stroke="#231F20" strokeWidth="2.5" />
            <rect x="131" y="58" width="24" height="14" rx="4" fill="#FFFDF5" stroke="#231F20" strokeWidth="1.8" />
            <circle cx="143" cy="65" r="3" fill={pal.arc} />
          </g>
        </g>
      )}

      {scene === 'fountain-quill' && (
        <g>
          {/* Parchment scroll ribbon */}
          <rect x="34" y="56" width="102" height="30" rx="8" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.4" />
          <line x1="48" y1="67" x2="118" y2="67" stroke={pal.bg} strokeWidth="2.8" strokeLinecap="round" opacity="0.6" />
          <line x1="48" y1="76" x2="104" y2="76" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
          {/* Golden fountain pen angled */}
          <g transform="translate(128, 44) rotate(32)" className="topic-float-slow">
            <rect x="-8" y="-34" width="16" height="44" rx="4" fill={pal.arc} stroke="#231F20" strokeWidth="2.4" />
            <polygon points="-8,10 8,10 0,30" fill={pal.accent} stroke="#231F20" strokeWidth="2.4" strokeLinejoin="round" />
            <line x1="0" y1="16" x2="0" y2="30" stroke="#231F20" strokeWidth="2" />
            <circle cx="0" cy="18" r="2.2" fill="#231F20" />
          </g>
          {/* Inkwell pot */}
          <rect x="40" y="24" width="32" height="28" rx="6" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
          <rect x="46" y="16" width="20" height="8" rx="3" fill={pal.accent} stroke="#231F20" strokeWidth="2" />
        </g>
      )}

      {scene === 'chess-knight' && (
        <g>
          {/* Strategy grid base */}
          <rect x="42" y="72" width="116" height="22" rx="6" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.2" />
          <rect x="52" y="76" width="22" height="14" rx="2" fill={pal.arc} />
          <rect x="89" y="76" width="22" height="14" rx="2" fill={pal.bg} opacity="0.8" />
          <rect x="126" y="76" width="22" height="14" rx="2" fill={pal.arc} />
          {/* Editorial Knight Silhouette */}
          <g className="topic-float-slow">
            <path
              d="M78 72 L84 48 L66 44 C62 36 69 24 84 18 L92 12 L96 20 C114 22 126 36 122 56 L124 72 Z"
              fill={pal.accent}
              stroke="#231F20"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <circle cx="88" cy="30" r="3" fill="#231F20" />
            <circle cx="136" cy="30" r="14" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
            <polygon points="129,34 132,23 136,28 140,23 143,34" fill={pal.accent} stroke="#231F20" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        </g>
      )}

      {scene === 'megaphone-badge' && (
        <g>
          {/* Sound arc pulses */}
          <path d="M148 34 Q166 50 148 66" fill="none" stroke={pal.accent} strokeWidth="4" strokeLinecap="round" />
          <path d="M162 24 Q186 50 162 76" fill="none" stroke={pal.subAccent} strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />
          {/* Pop editorial megaphone */}
          <g transform="translate(88, 54) rotate(-14)" className="topic-float-slow">
            <rect x="-12" y="8" width="12" height="26" rx="4" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.4" />
            <polygon points="-32,-12 36,-32 36,28 -32,8" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" strokeLinejoin="round" />
            <ellipse cx="36" cy="-2" rx="8" ry="30" fill={pal.arc} stroke="#231F20" strokeWidth="2.4" />
            <rect x="-42" y="-10" width="14" height="16" rx="5" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
          </g>
        </g>
      )}

      {scene === 'globe-flight' && (
        <g>
          {/* Dashed flight orbit */}
          <ellipse cx="102" cy="54" rx="64" ry="20" transform="rotate(-18 102 54)" fill="none" stroke="#FFFDF5" strokeWidth="3" strokeDasharray="6 6" opacity="0.8" />
          {/* Tilted globe */}
          <circle cx="98" cy="56" r="32" fill="#60A5FA" stroke="#231F20" strokeWidth="2.6" />
          <path d="M74 44 C84 36 96 42 90 54 C85 61 72 58 74 44 Z" fill="#86EFAC" stroke="#231F20" strokeWidth="2" />
          <path d="M106 34 C118 36 125 50 116 62 C108 66 100 54 106 34 Z" fill="#86EFAC" stroke="#231F20" strokeWidth="2" />
          {/* Paper plane on orbit */}
          <g transform="translate(154, 28) rotate(-12)" className="topic-float-slow">
            <polygon points="-16,2 18,-10 4,14 -4,4" fill={pal.accent} stroke="#231F20" strokeWidth="2.2" strokeLinejoin="round" />
          </g>
        </g>
      )}

      {scene === 'briefcase-chart' && (
        <g>
          {/* Rising analytics card behind */}
          <g transform="rotate(8 134 42)" className="topic-float-slow">
            <rect x="98" y="16" width="68" height="48" rx="8" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.4" />
            <rect x="110" y="40" width="10" height="16" rx="2" fill={pal.subAccent} />
            <rect x="126" y="32" width="10" height="24" rx="2" fill={pal.arc} />
            <rect x="142" y="24" width="10" height="32" rx="2" fill={pal.bg} />
          </g>
          {/* Bold Briefcase */}
          <path d="M64 38 V31 C64 28 66 26 70 26 H98 C102 26 104 28 104 31 V38" fill="none" stroke="#FFFDF5" strokeWidth="4" strokeLinecap="round" />
          <rect x="38" y="38" width="92" height="54" rx="12" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" />
          <path d="M38 54 Q84 68 130 54 V40 C130 39 128 38 125 38 H43 C40 38 38 39 38 40 Z" fill={pal.arc} stroke="#231F20" strokeWidth="2.2" />
          <rect x="76" y="57" width="16" height="10" rx="3" fill="#FFFDF5" stroke="#231F20" strokeWidth="2" />
        </g>
      )}

      {scene === 'key-scroll' && (
        <g>
          {/* Tied mastery scroll */}
          <rect x="34" y="24" width="54" height="68" rx="8" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.5" />
          <line x1="46" y1="40" x2="76" y2="40" stroke={pal.bg} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="46" y1="53" x2="74" y2="53" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <line x1="46" y1="66" x2="68" y2="66" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <rect x="30" y="54" width="62" height="10" rx="4" fill={pal.arc} stroke="#231F20" strokeWidth="2" />
          {/* Golden skeleton key */}
          <g transform="translate(132, 54) rotate(-25)" className="topic-float-slow">
            <circle cx="0" cy="-22" r="16" fill={pal.accent} stroke="#231F20" strokeWidth="2.6" />
            <circle cx="0" cy="-22" r="6" fill={pal.bg} stroke="#231F20" strokeWidth="2" />
            <rect x="-5" y="-6" width="10" height="42" rx="4" fill={pal.accent} stroke="#231F20" strokeWidth="2.4" />
            <rect x="5" y="18" width="12" height="7" rx="2" fill={pal.accent} stroke="#231F20" strokeWidth="2" />
            <rect x="5" y="28" width="9" height="6" rx="2" fill={pal.accent} stroke="#231F20" strokeWidth="2" />
          </g>
        </g>
      )}

      {scene === 'microscope-dna' && (
        <g>
          {/* Floating bubble flask */}
          <g className="topic-float-slow">
            <rect x="132" y="24" width="14" height="16" rx="3" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.2" />
            <path d="M132 38 L118 68 C116 74 120 80 127 80 H151 C158 80 162 74 160 68 L146 38 Z" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.4" strokeLinejoin="round" />
            <circle cx="139" cy="66" r="4" fill="#FFFDF5" opacity="0.85" />
          </g>
          {/* Retro microscope */}
          <path d="M46 84 H98" stroke="#FFFDF5" strokeWidth="6" strokeLinecap="round" />
          <path d="M84 82 C102 68 102 44 82 34" fill="none" stroke={pal.accent} strokeWidth="7" strokeLinecap="round" />
          <g transform="translate(66, 36) rotate(-28)">
            <rect x="-9" y="-22" width="18" height="44" rx="5" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.4" />
            <rect x="-11" y="-26" width="22" height="9" rx="3" fill={pal.arc} stroke="#231F20" strokeWidth="2" />
          </g>
          <rect x="44" y="64" width="38" height="6" rx="3" fill={pal.accent} stroke="#231F20" strokeWidth="2" />
        </g>
      )}

      {scene === 'crown-cards' && (
        <g>
          {/* Fanned vocabulary cards */}
          <rect x="42" y="42" width="52" height="46" rx="8" transform="rotate(-14 68 65)" fill={pal.subAccent} stroke="#231F20" strokeWidth="2.2" />
          <rect x="106" y="42" width="52" height="46" rx="8" transform="rotate(14 132 65)" fill={pal.arc} stroke="#231F20" strokeWidth="2.2" />
          <rect x="74" y="38" width="52" height="48" rx="8" fill="#FFFDF5" stroke="#231F20" strokeWidth="2.4" />
          <line x1="85" y1="54" x2="115" y2="54" stroke={pal.bg} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="85" y1="66" x2="109" y2="66" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          {/* Royal crown floating on top */}
          <g className="topic-float-slow">
            <polygon
              points="70,34 76,12 90,24 100,8 110,24 124,12 130,34"
              fill={pal.accent}
              stroke="#231F20"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="100" cy="7" r="3.5" fill={pal.arc} stroke="#231F20" strokeWidth="1.6" />
          </g>
        </g>
      )}
    </svg>
  );
}

function EditorialBackdropShapes({ layoutVariant, pal }) {
  switch (layoutVariant) {
    case 0:
      // Architecture A (Tổng Ôn DNA): Sweeping Golden Wave + Concentric Target Circles
      return (
        <>
          <path d="M124 166 Q174 150 220 124 V280 H104 Q142 224 124 166 Z" fill={pal.wave} />
          <circle cx="96" cy="236" r="34" fill={pal.arc} opacity="0.92" />
          <circle cx="96" cy="230" r="21" fill={pal.subAccent} />
          <circle cx="96" cy="225" r="11" fill={pal.accent} />
        </>
      );
    case 1:
      // Architecture B (Tăng Tốc DNA): Overlapping Soft Orb + Contrasting Bold Arc + Warm Corner
      return (
        <>
          <circle cx="52" cy="126" r="82" fill={pal.blob} opacity="0.78" />
          <path d="M116 74 Q170 94 220 52 V164 Q164 182 116 146 Z" fill={pal.arc} opacity="0.92" />
          <path d="M-10 212 Q54 186 88 280 H-10 Z" fill={pal.wave} opacity="0.9" />
        </>
      );
    case 2:
      // Architecture C: Bold Diagonal Geometric Slice + Subtle Matrix Dots
      return (
        <>
          <polygon points="0,175 220,92 220,280 0,280" fill={pal.blob} opacity="0.82" />
          <polygon points="118,280 220,176 220,280" fill={pal.wave} opacity="0.92" />
          <circle cx="34" cy="78" r="4" fill={pal.accent} opacity="0.55" />
          <circle cx="52" cy="78" r="4" fill={pal.accent} opacity="0.55" />
          <circle cx="34" cy="96" r="4" fill={pal.accent} opacity="0.55" />
          <circle cx="52" cy="96" r="4" fill={pal.accent} opacity="0.55" />
          <circle cx="176" cy="146" r="22" fill={pal.arc} opacity="0.78" />
        </>
      );
    case 3:
      // Architecture D: Vaulted Museum Arch Portal + Sunburst Rays
      return (
        <>
          <path d="M36 280 V126 A74 74 0 0 1 184 126 V280 Z" fill={pal.blob} opacity="0.72" />
          <path d="M56 280 V132 A54 54 0 0 1 164 132 V280 Z" fill={pal.panel} opacity="0.55" />
          <path d="M-10 -10 L76 48 L22 -10 Z" fill={pal.wave} opacity="0.5" />
          <circle cx="186" cy="210" r="38" fill={pal.arc} opacity="0.86" />
        </>
      );
    case 4:
      // Architecture E: Angled Editorial Sash Ribbon + Corner Ring
      return (
        <>
          <polygon points="-20,168 240,68 240,126 -20,226" fill={pal.arc} opacity="0.88" />
          <circle cx="188" cy="242" r="48" fill="none" stroke={pal.wave} strokeWidth="16" opacity="0.88" />
          <circle cx="28" cy="74" r="26" fill={pal.blob} opacity="0.8" />
        </>
      );
    case 5:
    default:
      // Architecture F: Layered Curved Horizon Hills + Constellation Orbit
      return (
        <>
          <circle cx="110" cy="128" r="68" fill={pal.blob} opacity="0.65" />
          <path d="M0 198 Q78 148 164 188 Q194 202 220 184 V280 H0 Z" fill={pal.wave} opacity="0.92" />
          <path d="M0 226 Q98 190 220 228 V280 H0 Z" fill={pal.arc} opacity="0.88" />
          <line x1="158" y1="54" x2="188" y2="72" stroke={pal.subAccent} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.65" />
          <circle cx="158" cy="54" r="3.5" fill={pal.accent} opacity="0.8" />
          <circle cx="188" cy="72" r="2.8" fill={pal.subAccent} opacity="0.8" />
        </>
      );
  }
}

// ============================================================================
// MAIN COMPONENT: EditorialTopicCard (6 Layouts × 14 Palettes × 16 Scenes)
// ============================================================================
export function EditorialTopicCard({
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
  const titleOffset = hashSeed(book?.id || book?.title || idx);

  // Coprime stepping ensures zero repetition across consecutive cards and rich cross-folder diversity
  const pal = Number.isFinite(book?.paletteIdx)
    ? EDITORIAL_PALETTES[Math.abs(book.paletteIdx) % EDITORIAL_PALETTES.length]
    : EDITORIAL_PALETTES[
        ((folderOffset % EDITORIAL_PALETTES.length) + idx * 3 + (titleOffset % 2)) %
          EDITORIAL_PALETTES.length
      ];
  const scene =
    book?.sceneOverride ||
    SCENE_KEYS[(folderOffset + idx * 5 + (titleOffset % 3)) % SCENE_KEYS.length];
  const layoutVariant = Number.isFinite(book?.layoutOverride)
    ? Math.abs(book.layoutOverride) % 6
    : (folderOffset + idx + (titleOffset % 6)) % 6;

  const folderLabel = String(shelf?.code || book.category || 'VOCAB').trim();
  const pct = Math.min(100, Math.max(0, Math.round(book.progress || 0)));
  const isCompleted = !book.countLabel && pct >= 100 && Number(book.wordCount || 0) > 0;
  const footerLabel = book.countLabel || (book.wordCount > 0 ? `${book.wordCount} từ` : 'Học ngay');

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
      className="group topic-card-sheen relative aspect-[3/4] sm:aspect-[4/5] w-full rounded-[22px] sm:rounded-[26px] border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-1 hover:shadow-[0_7px_0px_#3D352E] active:translate-y-0.5 active:shadow-[0_2px_0px_#3D352E] transition-all duration-200 overflow-hidden cursor-pointer select-none flex flex-col justify-between p-3 sm:p-4 text-left"
    >
      {/* Background Editorial Shapes (6 Alternating Poster Architectures) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 280"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <EditorialBackdropShapes layoutVariant={layoutVariant} pal={pal} />
      </svg>

      {/* Top Row: Folder Name (unified bar + label across all cards) + PRO / Custom Actions */}
      <div className="relative z-10 flex items-start justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            style={{ backgroundColor: pal.accent }}
            className="w-1.5 h-5 sm:h-6 rounded-full shrink-0"
          />
          <span
            style={{ color: pal.accent }}
            className="text-[10.5px] sm:text-[11px] font-black tracking-tight leading-tight truncate drop-shadow-[0_1px_0_rgba(0,0,0,0.25)]"
          >
            {folderLabel}
          </span>
        </div>

        <EditorialActions
          book={book}
          isCompleted={isCompleted}
          onRenameTopic={onRenameTopic}
          onDeleteTopic={onDeleteTopic}
        />
      </div>

      {/* Center Flat-Vector Study Illustration */}
      <div className="relative z-10 my-auto py-1">
        <EditorialStudyScene scene={scene} pal={pal} />
      </div>

      {/* Bottom High-Contrast Title & Progress Block */}
      <div
        style={{ backgroundColor: `${pal.panel}EB` }}
        className="relative z-10 rounded-2xl border-[1.5px] border-white/25 p-2 sm:p-2.5 backdrop-blur-[2px]"
      >
        <h3 className="font-display font-black text-[13px] sm:text-[14.5px] leading-snug text-[#FFFDF5] line-clamp-2">
          {book.shortSpine || book.title}
        </h3>

        {book.countLabel ? (
          <>
            <div className="mt-1.5 flex items-center justify-between gap-1.5">
              <span
                style={{ backgroundColor: pal.accent, color: pal.accentInk }}
                className="px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums"
              >
                {footerLabel}
              </span>
              {book.badgeSubLabel && (
                <span
                  style={{ color: pal.subAccent }}
                  className="text-[10px] font-extrabold truncate"
                >
                  {book.badgeSubLabel}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="mt-2 flex items-center gap-2">
            <progress
              value={pct}
              max={100}
              aria-label={`Tiến độ hoàn thành ${book.shortSpine || book.title}: ${pct}%`}
              style={{
                '--progress-bar-track': 'rgba(0, 0, 0, 0.36)',
                '--progress-bar-fill': isCompleted ? '#4ADE80' : pal.accent,
              }}
              className="hi-topic-progress flex-1 h-2 min-w-0"
            />
            <span
              style={{ color: isCompleted ? '#4ADE80' : '#FFFDF5' }}
              className="inline-flex items-center gap-1 text-[10.5px] font-black tabular-nums shrink-0"
            >
              {isCompleted && (
                <span className="w-4 h-4 rounded-full bg-[#22C55E] text-white inline-flex items-center justify-center shadow-xs">
                  <Check className="w-2.5 h-2.5 stroke-[3.5]" aria-hidden="true" />
                </span>
              )}
              <span>{pct}%</span>
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

export default EditorialTopicCard;
