// src/components/wordcraft/CompletedTray.jsx
// Cozy Crayon ("sáp màu") Completed Tray ("Khay thành phẩm") positioned cleanly BELOW the top-right Hint + Shuffle buttons:
// - PC / Tablet (md+): Cozy Crayon cream card (#FFFDF9, 2px #382E2B ink border, tactile shadow) with vertical stack of completed 3D crayon tiles
// - Mobile (< md): Compact Cozy Crayon tray pill at bottom-right opening a snug ResponsiveModal
import React, { useState } from 'react';
import { Sparkles, Volume2, PackageCheck, CheckCircle2 } from 'lucide-react';
import ResponsiveModal from './ResponsiveModal.jsx';
import { playWordAudio } from '../../services/audioService.js';

function CompletedWordCard({ item, pulsing = false, onInspect }) {
  const { rule, mergedFrom } = item;
  return (
    <div
      role="button"
      tabIndex={0}
      data-testid="wc-completed-word"
      data-word={rule.result.word}
      onClick={() => onInspect?.(rule)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onInspect?.(rule);
        }
      }}
      style={{
        background: 'linear-gradient(180deg, #F4F9F5 0%, #E2EFE5 100%)',
        boxShadow: pulsing
          ? '0 4px 0 #4D6B53, 0 5.5px 0 #382E2B, 0 0 0 3px rgba(217, 138, 28, 0.65)'
          : '0 4px 0 #4D6B53, 0 5.5px 0 #382E2B, inset 0 2px 0 rgba(255, 255, 255, 0.85)',
      }}
      className={[
        'w-full rounded-2xl border-2 border-[#382E2B] px-3 py-2 flex items-center justify-between gap-2 text-left transition-all duration-150 hover:-translate-y-0.5 cursor-pointer select-none',
        pulsing ? 'wc-fuse-pop' : 'wc-spawn-pop',
      ].join(' ')}
    >
      <div className="min-w-0 flex items-start gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-[#4D6B53] shrink-0 mt-1" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-extrabold text-[14px] leading-tight text-[#382E2B] break-words">
              {rule.result.word}
            </span>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none bg-[#FFFDF9] border border-[#382E2B]/25 text-[#4D6B53] shrink-0">
              {rule.result.pos}
            </span>
          </div>
          {Array.isArray(mergedFrom) && mergedFrom.length === 2 && (
            <p className="text-[10px] font-bold text-[#6E6259] mt-0.5 truncate">
              {mergedFrom[0]} + {mergedFrom[1]}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          playWordAudio(rule.result.word);
        }}
        aria-label={`Nghe phát âm ${rule.result.word}`}
        className="shrink-0 w-7 h-7 rounded-full bg-[#FFFDF9] hover:bg-[#FAF5EB] border-[1.5px] border-[#382E2B] flex items-center justify-center text-[#2A7BA0] shadow-[0_1.5px_0_#382E2B] active:translate-y-0.5 active:shadow-none cursor-pointer"
      >
        <Volume2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function CompletedTray({ items = [], pulseRuleId = null, onInspectRule }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* ── DESKTOP / TABLET (md+): Cozy Crayon Right-Hand Tray cleanly shifted BELOW Hint & Shuffle buttons ── */}
      <aside
        data-testid="wc-completed-tray"
        aria-label="Khay từ đã hoàn thành"
        className="hidden md:flex fixed right-4 top-[84px] bottom-4 w-[240px] lg:w-[254px] z-30 flex-col rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] overflow-hidden"
      >
        {/* Cozy Crayon Tray Header */}
        <div className="shrink-0 px-3.5 py-2.5 border-b-2 border-[#E3D7C5] bg-[#FAF5EB] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <PackageCheck className="w-4 h-4 text-[#4D6B53] shrink-0" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#382E2B] truncate">
              Khay thành phẩm
            </span>
          </div>
          <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#4D6B53] text-white border-[1.5px] border-[#382E2B] text-[11px] font-extrabold tabular-nums">
            {items.length}
          </span>
        </div>

        {/* Vertical Column of Finalized Cozy Crayon 3D Words */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5 bg-[#FFFDF9]">
          {items.length === 0 ? (
            <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-3 py-6">
              <div className="w-10 h-10 rounded-2xl bg-[#FAF5EB] border-2 border-dashed border-[#E3D7C5] flex items-center justify-center text-[#6E6259] mb-2">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-xs font-extrabold text-[#382E2B]">Chưa có từ hoàn chỉnh</p>
              <p className="text-[11px] font-semibold text-[#6E6259] mt-1 leading-relaxed">
                Từ ghép xong sẽ tự xếp gọn vào khay này theo cột.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <CompletedWordCard
                key={item.rule.id}
                item={item}
                pulsing={pulseRuleId === item.rule.id}
                onInspect={onInspectRule}
              />
            ))
          )}
        </div>
      </aside>

      {/* ── MOBILE (< md): Compact Cozy Crayon Tray Pill at Bottom-Right -> Snug Modal ── */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        data-testid="wc-completed-tray-mobile-btn"
        aria-label={`Mở khay thành phẩm (${items.length} từ)`}
        className={`md:hidden fixed right-3 bottom-3 z-40 h-11 px-3.5 rounded-full border-2 border-[#382E2B] shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1.5 text-xs font-extrabold transition-all cursor-pointer ${
          items.length > 0
            ? 'bg-[#EAF1EC] text-[#382E2B]'
            : 'bg-[#FFFDF9] text-[#6E6259]'
        } ${pulseRuleId ? 'wc-fuse-pop' : ''}`}
      >
        <PackageCheck className="w-4 h-4 text-[#4D6B53] shrink-0" />
        <span>Khay</span>
        <span className="px-1.5 py-0.5 rounded-full bg-[#4D6B53] text-white border border-[#382E2B] text-[10.5px] tabular-nums">
          {items.length}
        </span>
      </button>

      <ResponsiveModal
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title="Khay từ đã hoàn thành"
        subtitle={`${items.length} từ hoàn chỉnh đã xếp gọn`}
        icon={<PackageCheck className="w-5 h-5 text-[#4D6B53]" />}
        size="sm"
        testId="wc-completed-tray-modal"
      >
        {items.length === 0 ? (
          <p className="text-xs font-semibold text-[#6E6259] text-center py-5">
            Ghép hoàn chỉnh 1 từ để xếp vào khay thành phẩm này nhé.
          </p>
        ) : (
          <div className="space-y-2.5 pb-1">
            {items.map((item) => (
              <CompletedWordCard
                key={item.rule.id}
                item={item}
                pulsing={pulseRuleId === item.rule.id}
                onInspect={(rule) => {
                  setMobileOpen(false);
                  onInspectRule?.(rule);
                }}
              />
            ))}
          </div>
        )}
      </ResponsiveModal>
    </>
  );
}

export default CompletedTray;
