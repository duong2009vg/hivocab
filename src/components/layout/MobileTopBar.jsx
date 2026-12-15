// src/components/layout/MobileTopBar.jsx
// Unified 56px sticky Mobile Top App Bar (Comfort Trap consistency across sub-pages)
// 8pt grid · 44x44 touch targets · Cozy Crayon paper backdrop
import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { triggerHaptic } from '../ui/crayon/index.jsx';

export function MobileTopBar({
  title,
  subtitle,
  onBack,
  backLabel = 'Quay lại',
  rightAction = null,
  className = '',
}) {
  return (
    <header
      className={`lg:hidden sticky top-0 z-30 h-14 px-3 bg-[#FAF5EB]/92 backdrop-blur-md border-b border-[#E3D7C5] flex items-center justify-between gap-2 select-none ${className}`.trim()}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {onBack && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              onBack();
            }}
            aria-label={backLabel}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-1 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] active:scale-95 transition-transform cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" strokeWidth={2.3} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-[17px] leading-tight font-bold text-[#382E2B] font-heading truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[12px] leading-tight font-semibold text-[#6E6259] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {rightAction && <div className="shrink-0 flex items-center gap-1">{rightAction}</div>}
    </header>
  );
}

export default MobileTopBar;
