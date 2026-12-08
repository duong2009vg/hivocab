// src/components/studio/DeepAiScoringProgress.jsx
import React from 'react';
import { AudioLines, Activity, Sparkles, Check } from 'lucide-react';

export const DEEP_AI_PHASES = [
  {
    id: 'receive',
    label: 'AI nhận giọng nói',
    minPct: 0,
    maxPct: 34,
    Icon: AudioLines,
  },
  {
    id: 'analyze',
    label: 'AI phân tích giọng nói',
    minPct: 34,
    maxPct: 76,
    Icon: Activity,
  },
  {
    id: 'result',
    label: 'AI đang trả kết quả',
    minPct: 76,
    maxPct: 100,
    Icon: Sparkles,
  },
];

export function getDeepAiPhaseIndex(progress) {
  const pct = Number(progress) || 0;
  if (pct < 34) return 0;
  if (pct < 76) return 1;
  return 2;
}

export function DeepAiScoringProgress({ progress = 0, completed = false, compact = false }) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const activeIdx = completed || clamped >= 100 ? 2 : getDeepAiPhaseIndex(clamped);
  const currentPhase = DEEP_AI_PHASES[activeIdx];
  const ActiveIcon = completed || clamped >= 100 ? Check : currentPhase.Icon;
  const isDone = completed || clamped >= 100;

  return (
    <div
      className={`rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_2.5px_0px_#3D352E] space-y-2.5 animate-fadeIn ${
        compact ? 'p-2.5 sm:p-3' : 'p-3 sm:p-3.5'
      }`}
      role="progressbar"
      aria-label="Tiến độ chấm sâu AI"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-valuetext={`${currentPhase.label} (${clamped}%)`}
      aria-live="polite"
    >
      {/* Active Phase Label + Live Percentage */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-7 h-7 rounded-xl border-2 border-[#3D352E] flex items-center justify-center shrink-0 transition-colors duration-200 ${
              isDone
                ? 'bg-[#4D6B53] text-white'
                : 'bg-[#FFF3D6] text-[#3D352E]'
            }`}
          >
            <ActiveIcon className={`w-3.5 h-3.5 ${isDone ? '' : 'animate-pulse'}`} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-[13px] font-black text-[#2E2823] truncate">
                {currentPhase.label}
              </span>
              {!isDone && (
                <span className="inline-flex gap-0.5 shrink-0" aria-hidden="true">
                  <span className="w-1 h-1 rounded-full bg-[#4D6B53] animate-bounce [animation-delay:0ms]" />
                  <span className="w-1 h-1 rounded-full bg-[#4D6B53] animate-bounce [animation-delay:120ms]" />
                  <span className="w-1 h-1 rounded-full bg-[#4D6B53] animate-bounce [animation-delay:240ms]" />
                </span>
              )}
            </div>
            <div className="text-[10px] font-bold text-[#786F66]">
              {isDone
                ? 'Đã hoàn tất phân tích phát âm chi tiết'
                : `Bước ${activeIdx + 1}/3 · Đang xử lý âm vị chuẩn bản xứ`}
            </div>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-xl border-2 border-[#3D352E] font-mono font-black text-xs sm:text-sm tabular-nums shrink-0 transition-colors duration-200 ${
            isDone
              ? 'bg-[#4D6B53] text-white shadow-[1.5px_1.5px_0px_#3D352E]'
              : 'bg-[#FAF5EB] text-[#2E2823]'
          }`}
        >
          {clamped}%
        </span>
      </div>

      {/* Main Progress Track */}
      <div className="w-full h-3 rounded-full bg-[#EFE7D6] border-2 border-[#3D352E] overflow-hidden relative">
        <div
          className={`h-full rounded-full transition-[width] ease-out relative overflow-hidden ${
            isDone ? 'duration-200 bg-[#4D6B53]' : 'duration-150'
          }`}
          style={{
            width: `${clamped}%`,
            background: isDone
              ? '#4D6B53'
              : 'linear-gradient(90deg, #4D6B53 0%, #68946D 60%, #D98A1C 100%)',
          }}
        >
          {!isDone && <div className="ai-progress-sheen absolute inset-0 pointer-events-none" />}
        </div>
      </div>

      {/* 3-Phase Step Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {DEEP_AI_PHASES.map((phase, idx) => {
          const stepDone = isDone || idx < activeIdx;
          const stepActive = !isDone && idx === activeIdx;
          return (
            <div
              key={phase.id}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all duration-200 ${
                stepDone
                  ? 'bg-[#E9F6E6] text-[#28532F] border-[#4D6B53]/50'
                  : stepActive
                  ? 'bg-[#FFF3D6] text-[#2E2823] border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E]'
                  : 'bg-[#FAF5EB] text-[#8E8377] border-[#E3D7C5]'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black shrink-0 ${
                  stepDone
                    ? 'bg-[#4D6B53] text-white'
                    : stepActive
                    ? 'bg-[#D96B43] text-white'
                    : 'bg-[#E3D7C5] text-[#6E6259]'
                }`}
              >
                {stepDone ? <Check className="w-2.5 h-2.5" /> : idx + 1}
              </span>
              <span className="truncate">{phase.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default DeepAiScoringProgress;
