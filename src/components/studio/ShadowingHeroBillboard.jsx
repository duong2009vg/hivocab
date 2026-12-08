// src/components/studio/ShadowingHeroBillboard.jsx
// Netflix-inspired featured video billboard adapted to HiVocab's Cozy Crayon Study Room palette.
// Displays the user's most recent in-progress YouTube clip (if any), otherwise a random spotlight clip.
import React, { useState, useEffect } from 'react';
import { Play, Keyboard, Shuffle, Sparkles, Clock, Tv, CheckCircle2 } from 'lucide-react';

export function ShadowingHeroBillboard({
  clip,
  channelName,
  isResuming = false,
  progressInfo = null,
  canShuffle = false,
  onPlayShadowing,
  onPlayDictation,
  onShuffle,
}) {
  const videoId = clip?.youtube_video_id || '';
  const [thumbQuality, setThumbQuality] = useState('maxresdefault');

  useEffect(() => {
    setThumbQuality('maxresdefault');
  }, [videoId]);

  if (!clip) return null;

  const thumbUrl = videoId
    ? `https://i.ytimg.com/vi/${videoId}/${thumbQuality}.jpg`
    : '';

  const totalCues = progressInfo?.totalCues || clip.cue_count || clip.cues?.length || 0;
  const checkedCount = progressInfo?.checkedCount || 0;
  const cueIndex = progressInfo?.cueIndex || 0;
  const progressPct = progressInfo?.progressPct || 0;
  const currentCueNumber = totalCues > 0 ? Math.min(totalCues, cueIndex + 1) : 1;

  const descriptionText = isResuming
    ? checkedCount > 0
      ? `Bạn đã luyện ${checkedCount}/${totalCues} câu (${progressPct}%) — tiếp tục ngay từ câu ${currentCueNumber} với AI chấm phát âm từng âm vị IPA.`
      : `Bạn đang xem dở tại câu ${currentCueNumber}/${totalCues || '?'} — bấm Tiếp tục để nối lại đúng đoạn video vừa dừng.`
    : clip.description ||
      `Luyện nhại giọng từng câu theo video ${channelName || 'YouTube'} thực tế, chấm phát âm AI 44 âm IPA và chép chính tả ngay trên một màn hình.`;

  const handleThumbError = () => {
    setThumbQuality((prev) => (prev === 'maxresdefault' ? 'hqdefault' : 'mqdefault'));
  };

  const handleThumbLoad = (e) => {
    // YouTube returns a 120x90 grey placeholder image when maxresdefault does not exist
    if (thumbQuality === 'maxresdefault' && e.currentTarget.naturalWidth <= 120) {
      setThumbQuality('hqdefault');
    }
  };

  return (
    <section
      aria-label={isResuming ? 'Video đang luyện dở' : 'Video nổi bật hôm nay'}
      className="relative w-full overflow-hidden rounded-[26px] sm:rounded-[30px] border-2 border-[#382E2B] shadow-[4px_5px_0px_#382E2B] bg-[#2B231F] min-h-[300px] sm:min-h-[360px] lg:min-h-[410px] flex items-end sm:items-center group"
    >
      {/* Full-bleed YouTube Thumbnail Backdrop (right-weighted framing like Netflix hero) */}
      {thumbUrl && (
        <img
          src={thumbUrl}
          alt={clip.title}
          width={1280}
          height={720}
          fetchPriority="high"
          decoding="async"
          onError={handleThumbError}
          onLoad={handleThumbLoad}
          className="absolute inset-0 w-full h-full object-cover object-center sm:object-[68%_center] scale-[1.02] group-hover:scale-[1.04] transition-transform duration-700 ease-out select-none"
        />
      )}

      {/* Warm Espresso-Cream Editorial Scrims (guarantees >10:1 legibility while showcasing video on the right) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#241D1A] via-[#241D1A]/75 to-[#241D1A]/20 sm:bg-gradient-to-r sm:from-[#241D1A] sm:via-[#241D1A]/85 sm:via-45% sm:to-[#241D1A]/10"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#241D1A]/90 via-transparent to-transparent"
      />

      {/* Top-Right Compact Utility Actions (Shuffle spotlight when browsing randomly) */}
      <div className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 z-20 flex items-center gap-2">
        {canShuffle && (
          <button
            type="button"
            onClick={onShuffle}
            title="Đổi video nổi bật ngẫu nhiên"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF5EB]/95 hover:bg-[#F4E3B4] text-[#382E2B] text-[11px] sm:text-xs font-black border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
            <span>Đổi video</span>
          </button>
        )}
      </div>

      {/* Left Editorial Overlay Content */}
      <div className="relative z-10 w-full px-5 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-10 flex flex-col justify-end sm:justify-center max-w-2xl space-y-3.5 sm:space-y-4">
        {/* Eyebrow Badges: Status + Channel */}
        <div className="flex flex-wrap items-center gap-2">
          {isResuming ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D95D39] text-[#FFFDF9] text-[11px] font-black uppercase tracking-wider border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B]">
              <span className="w-2 h-2 rounded-full bg-[#FDE047] animate-pulse" aria-hidden="true" />
              <span>Đang xem dở</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4E3B4] text-[#382E2B] text-[11px] font-black uppercase tracking-wider border-2 border-[#382E2B] shadow-[2px_2px_0px_#382E2B]">
              <Sparkles className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
              <span>Video nổi bật</span>
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFFDF9]/15 text-[#FAF5EB] border border-[#FFFDF9]/30 backdrop-blur-xs text-[11px] font-extrabold">
            <Tv className="w-3 h-3 text-[#F4E3B4] shrink-0" />
            <span className="truncate max-w-[180px]">{channelName || 'YouTube'}</span>
          </span>

          {(clip.personal || clip.guest) && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#4D6B53] text-[#FFFDF9] border border-[#FFFDF9]/25 text-[11px] font-black">
              Cá nhân
            </span>
          )}
        </div>

        {/* Display Title */}
        <h1 className="font-heading font-black text-2xl sm:text-3xl lg:text-[34px] text-[#FFFDF9] leading-[1.16] tracking-tight line-clamp-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
          {clip.title}
        </h1>

        {/* Concise Description */}
        <p className="text-xs sm:text-sm font-semibold text-[#F5EFE3]/90 leading-relaxed line-clamp-2 max-w-xl">
          {descriptionText}
        </p>

        {/* Resume Progress Bar (shown when user has progress on this video) */}
        {isResuming && totalCues > 0 && (
          <div className="max-w-md space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#F4E3B4] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Câu {currentCueNumber} / {totalCues}</span>
              </span>
              <span>{progressPct}% hoàn thành</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#FFFDF9]/20 border border-[#FFFDF9]/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D98A1C] to-[#D95D39] transition-all duration-300"
                style={{ width: `${Math.max(6, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Primary & Secondary Action Buttons (Netflix-style dual CTA in Cozy Crayon tactile look) */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={() => onPlayShadowing(clip.id)}
            className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-2xl bg-[#FFFDF9] hover:bg-[#F4E3B4] text-[#382E2B] text-xs sm:text-sm font-black border-2 border-[#382E2B] shadow-[3px_3px_0px_#382E2B] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_#382E2B] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current text-[#D95D39] shrink-0" />
            <span>{isResuming ? 'Tiếp tục luyện' : 'Luyện Shadowing'}</span>
          </button>

          <button
            type="button"
            onClick={() => onPlayDictation(clip.id)}
            className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-[#382E2B]/75 hover:bg-[#382E2B]/90 text-[#FFFDF9] text-xs sm:text-sm font-extrabold border-2 border-[#FFFDF9]/45 backdrop-blur-xs shadow-[2px_3px_0px_rgba(0,0,0,0.35)] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <Keyboard className="w-4 h-4 text-[#F4E3B4] shrink-0" />
            <span>Chép chính tả</span>
          </button>
        </div>
      </div>

      {/* Bottom-Right Subtle Metadata Pill (analogous to Netflix rating pill) */}
      <div className="hidden sm:flex items-center gap-2 absolute bottom-5 right-5 z-10 px-3 py-1.5 rounded-xl bg-[#241D1A]/80 border border-[#FFFDF9]/25 backdrop-blur-xs text-[#FAF5EB] text-xs font-black tabular-nums">
        {checkedCount > 0 ? (
          <>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#86EFAC] shrink-0" />
            <span>{checkedCount}/{totalCues} câu đã chấm</span>
          </>
        ) : (
          <span>{totalCues > 0 ? `${totalCues} câu hội thoại` : 'Phụ đề Anh - Việt'}</span>
        )}
        {clip.genre && (
          <>
            <span className="opacity-40">•</span>
            <span className="text-[#F4E3B4] max-w-[140px] truncate">{clip.genre}</span>
          </>
        )}
      </div>
    </section>
  );
}

export default ShadowingHeroBillboard;
