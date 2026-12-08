// src/components/arena/MapRouletteSpinner.jsx
// Clean Minimalist CS:GO Horizontal Map Roulette in Official HiVocab Crayon One UI:
// - Shows only the title ("Đang chọn map...") and the horizontal spinning reel with center needle
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ARENA_STAGES, getStageById } from './CharacterRoster.js';
import { playBattleSfx } from '../../services/sound.js';
import { CrayonCard } from '../ui/crayon/index.jsx';

const REEL_LENGTH = 72;
const TARGET_SLOT = 58;
const SPIN_DURATION_MS = 3200;
const CARD_GAP = 8;

const STAGE_ACCENTS = {
  pubu: '#3B82F6',
  muyecun: '#557A46',
  jingyantin: '#8B5CF6',
  liuhunjie: '#ECA43B',
  desert: '#DE5D53',
  louding: '#EC4899',
};

function buildReelItems(targetStageId) {
  const target = getStageById(targetStageId);
  const others = ARENA_STAGES.filter((s) => s.id !== target.id);
  const items = [];

  for (let i = 0; i < REEL_LENGTH; i += 1) {
    if (i === TARGET_SLOT) {
      items.push({ ...target, slotKey: `slot-${i}-${target.id}` });
    } else {
      const prevId = items[i - 1]?.id;
      const pool = ARENA_STAGES.filter(
        (s) => s.id !== prevId && (i !== TARGET_SLOT - 1 || s.id !== target.id)
      );
      const pick =
        pool[(i * 7 + (target.id.charCodeAt(0) % 5)) % pool.length] ||
        others[i % others.length] ||
        target;
      items.push({ ...pick, slotKey: `slot-${i}-${pick.id}` });
    }
  }
  return items;
}

export default function MapRouletteSpinner({ targetStageId, soundMuted = false }) {
  const targetStage = getStageById(targetStageId);
  const reelItems = useMemo(() => buildReelItems(targetStage.id), [targetStage.id]);

  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return undefined;

    setLocked(false);
    const isNarrow = viewport.clientWidth < 520;
    const cardW = isNarrow ? 120 : 158;
    const stepW = cardW + CARD_GAP;
    const halfView = viewport.clientWidth / 2;

    const jitter = (Math.random() - 0.5) * cardW * 0.4;
    const startOffset = halfView - (1.5 * stepW + cardW / 2);
    const targetOffset = halfView - (TARGET_SLOT * stepW + cardW / 2 + jitter);
    const travel = targetOffset - startOffset;

    let rafId = 0;
    let lastTickSlot = -1;
    let lastTickAt = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / SPIN_DURATION_MS);
      // Fast initial spin -> smooth gradual deceleration -> suspenseful stop on TARGET_SLOT
      const eased = 1 - Math.pow(1 - rawT, 4.75);
      const currentX = startOffset + travel * eased;

      track.style.transform = `translate3d(${currentX.toFixed(2)}px, 0, 0)`;

      const slotUnderNeedle = Math.max(
        0,
        Math.min(REEL_LENGTH - 1, Math.floor((halfView - currentX) / stepW))
      );

      if (slotUnderNeedle !== lastTickSlot) {
        lastTickSlot = slotUnderNeedle;
        if (!soundMuted && rawT < 0.99 && now - lastTickAt >= 48) {
          lastTickAt = now;
          playBattleSfx('ui_select');
        }
      }

      if (rawT < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setLocked(true);
        if (!soundMuted) playBattleSfx('powerup');
      }
    };

    track.style.transform = `translate3d(${startOffset.toFixed(2)}px, 0, 0)`;
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [targetStage.id, soundMuted]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Đang chọn map"
      data-testid="bvn-map-dice-modal"
      className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[5px] flex items-center justify-center p-3 sm:p-5 font-['Quicksand',sans-serif]"
    >
      <CrayonCard
        variant="elevated"
        padding="none"
        className="w-full max-w-2xl bg-[#FAF5EB] p-4 sm:p-6 space-y-3.5"
        style={{ backgroundColor: '#FAF5EB' }}
      >
        <div className="text-center">
          <h2 className="font-crayon text-lg sm:text-2xl font-extrabold text-[#3D352E] leading-tight">
            {locked ? `Đã chọn: ${targetStage.name}` : 'Đang chọn map...'}
          </h2>
        </div>

        {/* Clean Horizontal Roulette Reel Frame */}
        <div
          ref={viewportRef}
          className="relative w-full h-[132px] sm:h-[158px] rounded-2xl border-2 border-[#3D352E] bg-[#EFE7DA] shadow-[inset_0_3px_10px_rgba(61,53,46,0.14)] overflow-hidden select-none"
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 w-9 sm:w-16 z-20 bg-gradient-to-r from-[#EFE7DA] via-[#EFE7DA]/80 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-9 sm:w-16 z-20 bg-gradient-to-l from-[#EFE7DA] via-[#EFE7DA]/80 to-transparent" />

          {/* Vertical Center Indicator Needle */}
          <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-[#DE5D53]" />
            <div className="w-[2.5px] flex-1 bg-[#ECA43B] shadow-[0_0_8px_rgba(236,164,59,0.9)] ring-1 ring-[#3D352E]/50" />
            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[8px] border-b-[#DE5D53]" />
          </div>

          <div
            ref={trackRef}
            className="absolute top-0 bottom-0 left-0 flex items-center will-change-transform"
            style={{ gap: `${CARD_GAP}px` }}
          >
            {reelItems.map((st, idx) => {
              const isWinner = locked && idx === TARGET_SLOT;
              const accent = STAGE_ACCENTS[st.id] || '#DE5D53';
              return (
                <div
                  key={st.slotKey}
                  className={`w-[120px] sm:w-[158px] shrink-0 rounded-xl overflow-hidden border-2 bg-white transition-all duration-150 ${
                    isWinner
                      ? 'border-[#3D352E] scale-[1.03] ring-2 ring-[#ECA43B] shadow-[0_4px_0_#3D352E] z-10'
                      : locked
                        ? 'border-[#3D352E]/30 opacity-50'
                        : 'border-[#3D352E]/65 shadow-[0_2px_0_rgba(61,53,46,0.18)]'
                  }`}
                >
                  <div className="h-[74px] sm:h-[94px] w-full relative overflow-hidden bg-[#3D352E]">
                    <img
                      src={st.previewUrl}
                      alt={st.name}
                      crossOrigin="anonymous"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2 py-1.5 bg-white text-left">
                    <div className="text-[11px] sm:text-xs font-extrabold text-[#3D352E] truncate">
                      {st.name}
                    </div>
                  </div>
                  <div className="h-[5px] w-full" style={{ backgroundColor: accent }} />
                </div>
              );
            })}
          </div>
        </div>
      </CrayonCard>
    </div>
  );
}
