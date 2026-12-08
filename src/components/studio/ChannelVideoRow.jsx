// src/components/studio/ChannelVideoRow.jsx
// Netflix-style open horizontal video swimlane adapted to HiVocab's Cozy Crayon Study Room.
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Play, Trash2, Loader2, ChevronLeft, ChevronRight, Tv, Clock } from 'lucide-react';

export function ChannelVideoRow({
  channelName,
  clips,
  progress,
  deletingClipId,
  onSelectClip,
  onDeleteClip,
  variant = 'channel', // 'channel' | 'resume'
}) {
  const scrollRef = useRef(null);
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
    el.addEventListener('scroll', handleScroll, { passive: true });

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollButtons());
      resizeObserver.observe(el);
    } else {
      window.addEventListener('resize', updateScrollButtons);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', updateScrollButtons);
      }
    };
  }, [clips.length, updateScrollButtons]);

  const handleScrollBy = (dir) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const isResumeRow = variant === 'resume';

  return (
    <section aria-label={isResumeRow ? channelName : `Kênh ${channelName}`} className="space-y-2.5">
      {/* Open Swimlane Header: Title (left) + Horizontal Scroll Controls (right) */}
      <div className="flex items-center justify-between gap-2.5 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center shrink-0 ${
              isResumeRow ? 'bg-[#D95D39] text-white' : 'bg-[#F4E3B4] text-[#D95D39]'
            }`}
          >
            {isResumeRow ? (
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Tv className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </div>
          <h2 className="font-heading text-base sm:text-lg font-black text-[#382E2B] truncate tracking-tight">
            {channelName}
          </h2>
          <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black bg-[#FFFDF9] text-[#6E6259] border border-[#382E2B]/25 shrink-0 tabular-nums">
            {clips.length} video
          </span>
        </div>

        {/* Navigation Arrows */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleScrollBy(-1)}
            disabled={!canScrollLeft}
            aria-label={`Cuộn trái ${channelName}`}
            title="Video trước"
            className="w-8 h-8 rounded-xl bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center transition-all cursor-pointer active:translate-y-0.5 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FFFDF9] disabled:active:translate-y-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleScrollBy(1)}
            disabled={!canScrollRight}
            aria-label={`Cuộn phải ${channelName}`}
            title="Video tiếp theo"
            className="w-8 h-8 rounded-xl bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center transition-all cursor-pointer active:translate-y-0.5 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-[#FFFDF9] disabled:active:translate-y-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Single-Row Horizontal Scrollable Video Cards */}
      <div
        ref={scrollRef}
        className="flex flex-nowrap items-stretch gap-3.5 sm:gap-4 overflow-x-auto pb-3 pt-1 px-0.5 studio-row-scrollbar scroll-smooth snap-x snap-mandatory"
      >
        {clips.map((clip) => {
          const clipScoreCount = Object.keys(progress?.shadowingChecked?.[clip.id] || {}).length;
          const watched = progress?.shadowingWatched?.[clip.id] || null;
          const totalClipCues = clip.cue_count || clip.cues?.length || watched?.totalCues || 0;
          const watchedCueIdx = Number(watched?.cueIndex || 0);
          const hasStarted = Boolean(watched) || clipScoreCount > 0;
          const isCompleted =
            Boolean(watched?.completed) || (totalClipCues > 0 && clipScoreCount >= totalClipCues);
          const progressPct =
            totalClipCues > 0
              ? isCompleted
                ? 100
                : Math.min(
                    98,
                    Math.max(
                      Math.round((clipScoreCount / totalClipCues) * 100),
                      watchedCueIdx > 0
                        ? Math.round(((watchedCueIdx + 1) / totalClipCues) * 100)
                        : hasStarted
                          ? 6
                          : 0
                    )
                  )
              : hasStarted
                ? 12
                : 0;

          const thumbUrl = clip.youtube_video_id
            ? `https://i.ytimg.com/vi/${clip.youtube_video_id}/hqdefault.jpg`
            : '';

          return (
            <div
              key={clip.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectClip(clip.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectClip(clip.id);
                }
              }}
              className="group shrink-0 w-[236px] sm:w-[264px] lg:w-[278px] snap-start bg-[#FFFDF9] border-2 border-[#382E2B] rounded-2xl overflow-hidden shadow-[2px_3px_0px_#382E2B] hover:-translate-y-1 hover:shadow-[4px_5px_0px_#382E2B] transition-all duration-200 cursor-pointer flex flex-col text-left focus:outline-none focus:ring-2 focus:ring-[#4D6B53]"
            >
              {/* YouTube 16:9 Thumbnail */}
              <div className="aspect-video w-full bg-[#241D1A] relative overflow-hidden border-b-2 border-[#382E2B]">
                {thumbUrl && (
                  <img
                    src={thumbUrl}
                    alt={clip.title}
                    width={480}
                    height={270}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallback && clip.youtube_video_id) {
                        img.dataset.fallback = '1';
                        img.src = `https://i.ytimg.com/vi/${clip.youtube_video_id}/mqdefault.jpg`;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
                  />
                )}

                {/* Subtle bottom dark gradient + Hover Play Circle */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent group-hover:via-black/20 transition-colors flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-[#FFFDF9]/95 group-hover:bg-[#D95D39] text-[#382E2B] group-hover:text-white border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] flex items-center justify-center opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>
                </div>

                {/* Top-left In-progress pill */}
                {hasStarted && !isCompleted && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg text-[10px] font-black bg-[#D95D39] text-white border border-[#382E2B] shadow-[1px_1px_0px_#382E2B]">
                    Đang xem · Câu {Math.min(totalClipCues || watchedCueIdx + 1, watchedCueIdx + 1)}
                  </span>
                )}
                {isCompleted && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg text-[10px] font-black bg-[#4D6B53] text-white border border-[#382E2B] shadow-[1px_1px_0px_#382E2B]">
                    Đã xong ✓
                  </span>
                )}

                {/* Top-right Remove button for user clips */}
                {(clip.personal || clip.guest) && (
                  <button
                    type="button"
                    disabled={deletingClipId === clip.id}
                    onClick={(e) => onDeleteClip(e, clip)}
                    className="absolute top-2 right-2 p-1.5 rounded-xl bg-white/95 hover:bg-[#FDECE8] text-[#B53D2A] border border-[#382E2B] cursor-pointer disabled:opacity-50 z-10"
                    title="Xóa video cá nhân"
                    aria-label="Xóa video cá nhân"
                  >
                    {deletingClipId === clip.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {/* Bottom-right cue pill */}
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg text-[10px] font-black bg-[#241D1A]/90 text-[#FAF5EB] border border-white/15 tabular-nums">
                  {clipScoreCount > 0 ? `${clipScoreCount}/${totalClipCues} câu` : `${totalClipCues} câu`}
                </span>

                {/* Streaming-style Watch Progress Bar along bottom edge of thumbnail */}
                {progressPct > 0 && (
                  <div className="absolute bottom-0 inset-x-0 h-1.5 bg-[#382E2B]/75">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isCompleted ? 'bg-[#63A36F]' : 'bg-[#D95D39]'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Compact Title & Meta Below Thumbnail */}
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <h3 className="text-[13.5px] font-black text-[#382E2B] leading-snug line-clamp-2 group-hover:text-[#4D6B53] transition-colors">
                  {clip.title}
                </h3>
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#6E6259]">
                  <span className="truncate">{clip.genre || clip.channel_name || channelName || 'YouTube'}</span>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-lg font-black border text-[10.5px] ${
                      hasStarted && !isCompleted
                        ? 'bg-[#FCECE7] text-[#B53D2A] border-[#D95D39]/40'
                        : 'bg-[#EEF5EC] text-[#355A3B] border-[#4D6B53]/30'
                    }`}
                  >
                    {hasStarted && !isCompleted ? 'Tiếp tục' : 'Luyện ngay'}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default ChannelVideoRow;
