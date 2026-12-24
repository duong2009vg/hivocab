// src/components/wordcraft/TilePiece.jsx
// True 3D Beveled Jigsaw Tile for Full-Screen Tabletop Play
// Features layered 3D block extrusion, specular top bevel, sculpted interlocking jigsaw tabs,
// and a unified Fused 3D Word Block state when two pieces merge into a verified English word.
import React from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { playWordAudio } from '../../services/audioService.js';

// Unified Cozy Crayon ("sáp màu") 3D Palette — every piece uses charcoal ink #382E2B outlines
// with soft wax-crayon pastel paper surfaces and matching extruded 3D undersides (DESIGN.md)
const ROLE_3D_THEMES = {
  root: {
    topBg: 'linear-gradient(180deg, #FFFDF9 0%, #FAF2E4 100%)',
    tabBg: '#FAF2E4',
    sideColor: '#D6C6AE',
    borderColor: '#382E2B',
    textColor: '#382E2B',
    badgeBg: '#F5EFE3',
    badgeText: '#6E6259',
    notch: 'root',
  },
  merged: {
    topBg: 'linear-gradient(180deg, #F4F9F5 0%, #E2EFE5 100%)',
    tabBg: '#E2EFE5',
    sideColor: '#4D6B53',
    borderColor: '#382E2B',
    textColor: '#283C2C',
    badgeBg: 'rgba(77, 107, 83, 0.16)',
    badgeText: '#283C2C',
    notch: 'merged',
  },
  merged_chainable: {
    topBg: 'linear-gradient(180deg, #FFFBF0 0%, #FDECC6 100%)',
    tabBg: '#FDECC6',
    sideColor: '#D98A1C',
    borderColor: '#382E2B',
    textColor: '#5C3907',
    badgeBg: 'rgba(217, 138, 28, 0.18)',
    badgeText: '#7C4B08',
    notch: 'root',
  },
  prefix: {
    topBg: 'linear-gradient(180deg, #F2F9FC 0%, #DCEEF7 100%)',
    tabBg: '#DCEEF7',
    sideColor: '#2A7BA0',
    borderColor: '#382E2B',
    textColor: '#1B4F69',
    badgeBg: 'rgba(42, 123, 160, 0.15)',
    badgeText: '#1B4F69',
    notch: 'right',
  },
  suffix: {
    topBg: 'linear-gradient(180deg, #FFF5F0 0%, #FCE0D5 100%)',
    tabBg: '#FCE0D5',
    sideColor: '#D95D39',
    borderColor: '#382E2B',
    textColor: '#7A2D16',
    badgeBg: 'rgba(217, 93, 57, 0.15)',
    badgeText: '#7A2D16',
    notch: 'left',
  },
  modifier: {
    topBg: 'linear-gradient(180deg, #FFF9EB 0%, #FCE7B8 100%)',
    tabBg: '#FCE7B8',
    sideColor: '#D98A1C',
    borderColor: '#382E2B',
    textColor: '#693F06',
    badgeBg: 'rgba(217, 138, 28, 0.18)',
    badgeText: '#693F06',
    notch: 'bottom',
  },
  col_left: {
    topBg: 'linear-gradient(180deg, #F3F9F4 0%, #DFECE2 100%)',
    tabBg: '#DFECE2',
    sideColor: '#4D6B53',
    borderColor: '#382E2B',
    textColor: '#283C2C',
    badgeBg: 'rgba(77, 107, 83, 0.15)',
    badgeText: '#283C2C',
    notch: 'right',
  },
  col_right: {
    topBg: 'linear-gradient(180deg, #F8FCF9 0%, #E7F2EA 100%)',
    tabBg: '#E7F2EA',
    sideColor: '#6B8B71',
    borderColor: '#382E2B',
    textColor: '#283C2C',
    badgeBg: 'rgba(77, 107, 83, 0.13)',
    badgeText: '#283C2C',
    notch: 'left',
  },
  idiom_left: {
    topBg: 'linear-gradient(180deg, #FAF5FC 0%, #EBDDF2 100%)',
    tabBg: '#EBDDF2',
    sideColor: '#6B4C7A',
    borderColor: '#382E2B',
    textColor: '#412A4D',
    badgeBg: 'rgba(107, 76, 122, 0.15)',
    badgeText: '#412A4D',
    notch: 'right',
  },
  idiom_right: {
    topBg: 'linear-gradient(180deg, #FCF8FD 0%, #F2E7F7 100%)',
    tabBg: '#F2E7F7',
    sideColor: '#846594',
    borderColor: '#382E2B',
    textColor: '#412A4D',
    badgeBg: 'rgba(107, 76, 122, 0.13)',
    badgeText: '#412A4D',
    notch: 'left',
  },
  pv_verb: {
    topBg: 'linear-gradient(180deg, #F0FAF7 0%, #D5EFE6 100%)',
    tabBg: '#D5EFE6',
    sideColor: '#2E8B78',
    borderColor: '#382E2B',
    textColor: '#174A40',
    badgeBg: 'rgba(46, 139, 120, 0.16)',
    badgeText: '#174A40',
    notch: 'right',
  },
  pv_particle: {
    topBg: 'linear-gradient(180deg, #FFF7EC 0%, #FDE2BD 100%)',
    tabBg: '#FDE2BD',
    sideColor: '#C97B1E',
    borderColor: '#382E2B',
    textColor: '#663B09',
    badgeBg: 'rgba(201, 123, 30, 0.16)',
    badgeText: '#663B09',
    notch: 'left',
  },
  comp_left: {
    topBg: 'linear-gradient(180deg, #FFF4F7 0%, #FADCE5 100%)',
    tabBg: '#FADCE5',
    sideColor: '#C45377',
    borderColor: '#382E2B',
    textColor: '#631D35',
    badgeBg: 'rgba(196, 83, 119, 0.15)',
    badgeText: '#631D35',
    notch: 'right',
  },
  comp_right: {
    topBg: 'linear-gradient(180deg, #F4F7FF 0%, #DCE5FA 100%)',
    tabBg: '#DCE5FA',
    sideColor: '#4E6FB8',
    borderColor: '#382E2B',
    textColor: '#20366B',
    badgeBg: 'rgba(78, 111, 184, 0.15)',
    badgeText: '#20366B',
    notch: 'left',
  },
  bound_root: {
    topBg: 'linear-gradient(180deg, #FFFBF2 0%, #F6E6C6 100%)',
    tabBg: '#F6E6C6',
    sideColor: '#B8893D',
    borderColor: '#382E2B',
    textColor: '#4F3710',
    badgeBg: 'rgba(184, 137, 61, 0.16)',
    badgeText: '#4F3710',
    notch: 'root',
  },
};

export function TilePiece({
  tile,
  selected = false,
  highlighted = false,
  lifted = false,
  magnetTarget = false,
  justFused = false,
  isMerged = false,
  isChainable = false,
  mergedFrom = null,
  onClick,
  onPointerDown,
  onInspect,
  className = '',
}) {
  const themeKey = isMerged
    ? isChainable
      ? 'merged_chainable'
      : 'merged'
    : tile.role || 'root';
  const theme = ROLE_3D_THEMES[themeKey] || ROLE_3D_THEMES.root;

  const isLong = (tile.label || '').length >= 13;
  const isMainTile =
    tile.role === 'root' ||
    tile.role === 'bound_root' ||
    tile.role === 'col_left' ||
    tile.role === 'idiom_left' ||
    tile.role === 'pv_verb' ||
    tile.role === 'comp_left' ||
    isMerged;

  // Extruded 3D thickness (deeper when resting, tighter & floating when lifted)
  const depthPx = lifted ? 8 : selected ? 7 : 6;
  const boxShadow3D = [
    `0 ${depthPx}px 0 ${theme.sideColor}`,
    `0 ${depthPx + 1.5}px 0 ${theme.borderColor}`,
    `inset 0 2px 0 rgba(255, 255, 255, 0.85)`,
    `inset 0 -2px 0 rgba(0, 0, 0, 0.08)`,
    selected ? `0 0 0 3px rgba(77, 107, 83, 0.55)` : null,
    magnetTarget ? `0 0 0 4px rgba(77, 107, 83, 0.72)` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      role="button"
      tabIndex={0}
      data-tile-id={tile.id}
      data-tile-role={tile.role}
      data-merged={isMerged ? 'true' : 'false'}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.(e);
        }
      }}
      style={{
        touchAction: 'none',
        background: theme.topBg,
        borderColor: theme.borderColor,
        color: theme.textColor,
        boxShadow: boxShadow3D,
      }}
      className={[
        'wc-tile-3d relative select-none inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 font-extrabold cursor-grab active:cursor-grabbing',
        isMainTile
          ? 'min-h-[48px] sm:min-h-[52px] px-4 sm:px-5 py-2'
          : 'min-h-[42px] sm:min-h-[46px] px-3 sm:px-3.5 py-1.5',
        lifted ? 'wc-tile-3d-lifted' : magnetTarget ? 'wc-tile-3d-magnet' : 'wc-tile-3d-resting',
        justFused ? 'wc-fuse-pop' : '',
        highlighted ? 'wc-hint-glow' : '',
        className,
      ].join(' ')}
    >
      {/* ── SCULPTED 3D JIGSAW PROTRUDING TABS ── */}
      {theme.notch === 'right' && (
        <span
          aria-hidden="true"
          style={{
            background: theme.tabBg,
            borderColor: theme.borderColor,
            boxShadow: `0 4px 0 ${theme.sideColor}, 0 5px 0 ${theme.borderColor}`,
          }}
          className="absolute -right-[10px] top-1/2 -translate-y-1/2 w-[11px] h-[18px] rounded-r-full border-y-2 border-r-2 pointer-events-none"
        />
      )}
      {theme.notch === 'left' && (
        <span
          aria-hidden="true"
          style={{
            background: theme.tabBg,
            borderColor: theme.borderColor,
            boxShadow: `0 4px 0 ${theme.sideColor}, 0 5px 0 ${theme.borderColor}`,
          }}
          className="absolute -left-[10px] top-1/2 -translate-y-1/2 w-[11px] h-[18px] rounded-l-full border-y-2 border-l-2 pointer-events-none"
        />
      )}
      {theme.notch === 'bottom' && (
        <span
          aria-hidden="true"
          style={{
            background: theme.tabBg,
            borderColor: theme.borderColor,
            boxShadow: `0 4px 0 ${theme.sideColor}, 0 5px 0 ${theme.borderColor}`,
          }}
          className="absolute left-1/2 -bottom-[9px] -translate-x-1/2 w-[20px] h-[10px] rounded-b-full border-x-2 border-b-2 pointer-events-none"
        />
      )}
      {/* Root side socket dimples so players immediately see pieces snap into it */}
      {theme.notch === 'root' && (
        <>
          <span
            aria-hidden="true"
            className="absolute -left-[2px] top-1/2 -translate-y-1/2 w-[5px] h-[14px] rounded-r-full bg-[#382E2B]/15 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute -right-[2px] top-1/2 -translate-y-1/2 w-[5px] h-[14px] rounded-l-full bg-[#382E2B]/15 pointer-events-none"
          />
        </>
      )}

      {/* Icon for merged/chainable 3D block */}
      {isMerged && (
        <Sparkles
          className={`w-3.5 h-3.5 shrink-0 ${isChainable ? 'text-[#D98A1C]' : 'text-[#4D6B53]'}`}
        />
      )}

      {/* Main Word Label (Real-time transformed word!) */}
      <div className="flex flex-col items-start leading-none">
        <span
          className={`font-extrabold tracking-tight whitespace-nowrap ${
            isLong
              ? 'text-xs sm:text-sm'
              : isMainTile
                ? 'text-[15px] sm:text-[17px]'
                : 'text-[13px] sm:text-[15px]'
          }`}
        >
          {tile.label}
        </span>

        {/* Show tiny fused recipe formula on merged blocks (e.g. create + -ion) */}
        {isMerged && Array.isArray(mergedFrom) && mergedFrom.length === 2 && (
          <span className="text-[9.5px] font-bold opacity-70 mt-0.5 whitespace-nowrap">
            {mergedFrom[0]} + {mergedFrom[1]}
          </span>
        )}
      </div>

      {/* Role/POS sublabel chip */}
      {tile.sublabel && (
        <span
          style={{ background: theme.badgeBg, color: theme.badgeText }}
          className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none shrink-0 whitespace-nowrap"
        >
          {tile.sublabel}
        </span>
      )}

      {/* Quick speaker button directly on fused 3D word pieces */}
      {isMerged && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            playWordAudio(tile.label);
            if (onInspect) onInspect();
          }}
          aria-label={`Nghe phát âm ${tile.label}`}
          className="ml-0.5 w-6 h-6 rounded-full bg-white/80 hover:bg-white border border-[#382E2B]/25 flex items-center justify-center text-[#1D5B78] cursor-pointer shrink-0"
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export default TilePiece;
