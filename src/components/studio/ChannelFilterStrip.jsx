// src/components/studio/ChannelFilterStrip.jsx
// Horizontally scrollable category & channel filter strip with arrow buttons,
// visible slim scrollbar, mouse-wheel horizontal scroll, and desktop drag-to-scroll.
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function ChannelFilterStrip({
  sourceFilter,
  onSelectSource,
  allClipsCount,
  isPremium,
  usedVideoCount,
  videoLimit,
  channelFilter,
  onSelectChannel,
  availableChannels,
}) {
  const scrollRef = useRef(null);
  const dragStateRef = useRef({ active: false, startX: 0, startScrollLeft: 0, didDrag: false });
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return undefined;

    const handleScroll = () => updateScrollButtons();
    const handleWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    el.addEventListener('wheel', handleWheel, { passive: false });

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollButtons());
      resizeObserver.observe(el);
    } else {
      window.addEventListener('resize', updateScrollButtons);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      el.removeEventListener('wheel', handleWheel);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', updateScrollButtons);
      }
    };
  }, [availableChannels.length, allClipsCount, sourceFilter, updateScrollButtons]);

  useEffect(() => {
    const handleMouseMove = (e) => {
      const drag = dragStateRef.current;
      const el = scrollRef.current;
      if (!drag.active || !el) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 5) {
        drag.didDrag = true;
      }
      if (drag.didDrag) {
        el.scrollLeft = drag.startScrollLeft - dx;
      }
    };

    const handleMouseUp = () => {
      if (!dragStateRef.current.active) return;
      dragStateRef.current.active = false;
      setTimeout(() => {
        dragStateRef.current.didDrag = false;
      }, 0);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      didDrag: false,
    };
  };

  const handleClickCapture = (e) => {
    if (dragStateRef.current.didDrag) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleScrollBy = (dir) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(200, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const centerTargetInStrip = (target) => {
    try {
      target?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    } catch (_) {
      // ignore older browsers
    }
  };

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <div className="w-full min-w-0 flex items-center gap-1.5">
      {hasOverflow && (
        <button
          type="button"
          onClick={() => handleScrollBy(-1)}
          disabled={!canScrollLeft}
          aria-label="Cuộn trái danh sách kênh"
          title="Kênh trước"
          className="w-7 h-7 rounded-full bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center shrink-0 transition-all cursor-pointer active:translate-y-0.5 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FFFDF9]"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}

      <div
        ref={scrollRef}
        onMouseDown={handleMouseDown}
        onClickCapture={handleClickCapture}
        className="min-w-0 flex-1 flex items-center gap-1.5 overflow-x-auto studio-row-scrollbar pb-1.5 pt-0.5 px-0.5 scroll-smooth touch-pan-x select-none cursor-grab active:cursor-grabbing"
      >
        {['all', 'custom'].map((srcKey) => (
          <button
            key={srcKey}
            type="button"
            onClick={(e) => {
              onSelectSource(srcKey);
              centerTargetInStrip(e.currentTarget);
            }}
            className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold border-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              sourceFilter === srcKey
                ? 'bg-[#4D6B53] text-white border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B]'
                : 'bg-[#FFFDF9] text-[#554D42] border-[#E3D7C5] hover:border-[#382E2B]'
            }`}
          >
            {srcKey === 'all'
              ? `Tất cả (${allClipsCount})`
              : isPremium
                ? `Cá nhân (${usedVideoCount} · ∞)`
                : `Cá nhân (${usedVideoCount}/${videoLimit})`}
          </button>
        ))}

        {availableChannels.length > 1 && (
          <>
            <span className="h-4 w-px bg-[#D8C8B4] mx-1 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={(e) => {
                onSelectChannel('all');
                centerTargetInStrip(e.currentTarget);
              }}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-extrabold border-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                channelFilter === 'all'
                  ? 'bg-[#382E2B] text-white border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B]'
                  : 'bg-[#FFFDF9] text-[#554D42] border-[#E3D7C5] hover:border-[#382E2B]'
              }`}
            >
              Tất cả kênh
            </button>
            {availableChannels.map((ch) => (
              <button
                key={ch.name}
                type="button"
                onClick={(e) => {
                  onSelectChannel(ch.name);
                  centerTargetInStrip(e.currentTarget);
                }}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-extrabold border-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                  channelFilter === ch.name
                    ? 'bg-[#D95D39] text-white border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B]'
                    : 'bg-[#FFFDF9] text-[#554D42] border-[#E3D7C5] hover:border-[#382E2B]'
                }`}
              >
                {ch.name} ({ch.count})
              </button>
            ))}
          </>
        )}
      </div>

      {hasOverflow && (
        <button
          type="button"
          onClick={() => handleScrollBy(1)}
          disabled={!canScrollRight}
          aria-label="Cuộn phải danh sách kênh"
          title="Kênh tiếp theo"
          className="w-7 h-7 rounded-full bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center shrink-0 transition-all cursor-pointer active:translate-y-0.5 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FFFDF9]"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export default ChannelFilterStrip;
