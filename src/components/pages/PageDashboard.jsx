import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import {
  Flame,
  RotateCcw,
  GraduationCap,
  Target,
  Flag,
  BookOpen,
  ArrowRight,
  ArrowUpRight,
  Search,
  Plus,
  Bell,
  Play,
  ChevronLeft,
  ChevronRight,
  Check,
  Mic,
  FolderOpen,
  Volume2,
  BookmarkPlus,
  Shuffle,
  X,
  CheckCircle2,
  Circle,
  ListChecks,
  Lightbulb,
} from 'lucide-react';
import { useDashboardStats } from '../../hooks/useDashboardStats.js';
import { useRoute } from '../../router/RouteContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { getWordsDueForReview, getFSRSDesiredRetention } from '../../services/db.js';
import { getFSRSLevelIntervals } from '../../utils/fsrs.js';
import { awardActivityXp } from '../../services/xpService.js';
import RankCrestBadge from '../common/RankCrestBadge.jsx';
import { XP_SOURCES, getRankTierInfo, getVietnamDateKey } from '../../utils/xpConfig.js';
import { IeltsGoalModal, getIeltsVocabStandard } from '../modals/IeltsGoalModal.jsx';
import { LeaderboardCard } from '../dashboard/LeaderboardCard.jsx';
import {
  CrayonCard,
  CrayonButton,
  CrayonTabs,
  CrayonInput,
  CrayonRollNumber,
  triggerHaptic,
} from '../ui/crayon/index.jsx';

const mascotBlobCache = new Map();
const mascotBlobPromises = new Map();

function preloadMascotAsset(url) {
  if (typeof window === 'undefined' || !url) return Promise.resolve(null);
  if (mascotBlobCache.has(url)) return Promise.resolve(mascotBlobCache.get(url));
  if (mascotBlobPromises.has(url)) return mascotBlobPromises.get(url);

  const promise = fetch(url, { cache: 'force-cache' })
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (blob) mascotBlobCache.set(url, blob);
      mascotBlobPromises.delete(url);
      return blob;
    })
    .catch(() => {
      mascotBlobPromises.delete(url);
      return null;
    });

  mascotBlobPromises.set(url, promise);
  return promise;
}

/**
 * Double-buffered mascot renderer: keeps the lightweight static WebP permanently
 * mounted & painted underneath while an in-memory animated Blob layer plays cleanly
 * on top only once decoded, eliminating key-remount / network-fetch flashes.
 */
function MascotSprite({
  isAngry,
  mascotPlaying,
  mascotPlayKey,
  width,
  height,
  className = '',
  alt,
}) {
  const staticSrc = isAngry ? '/mascot/mascot_angry_static.webp' : '/mascot/mascot_waving_static.webp';
  const animPath = isAngry ? '/mascot/mascot_angry.webp' : '/mascot/mascot_waving.webp';

  const [animState, setAnimState] = useState({ src: null, decoded: false });
  const activeUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const revokeDelayed = (url) => {
      if (!url) return;
      setTimeout(() => URL.revokeObjectURL(url), 250);
    };

    if (!mascotPlaying) {
      const oldUrl = activeUrlRef.current;
      activeUrlRef.current = null;
      setAnimState({ src: null, decoded: false });
      revokeDelayed(oldUrl);
      return undefined;
    }

    const cachedBlob = mascotBlobCache.get(animPath);
    if (cachedBlob) {
      const nextUrl = URL.createObjectURL(cachedBlob);
      const oldUrl = activeUrlRef.current;
      activeUrlRef.current = nextUrl;
      setAnimState({ src: nextUrl, decoded: false });
      revokeDelayed(oldUrl);
      return undefined;
    }

    let cancelled = false;

    preloadMascotAsset(animPath).then((blob) => {
      if (cancelled || !blob) return;
      const nextUrl = URL.createObjectURL(blob);
      const oldUrl = activeUrlRef.current;
      activeUrlRef.current = nextUrl;
      setAnimState({ src: nextUrl, decoded: false });
      revokeDelayed(oldUrl);
    });

    return () => {
      cancelled = true;
    };
  }, [animPath, mascotPlaying, mascotPlayKey]);

  return (
    <span className={`relative inline-block ${className}`.trim()}>
      <img
        src={staticSrc}
        width={width}
        height={height}
        fetchPriority="high"
        decoding="sync"
        draggable={false}
        className="w-full h-full object-contain select-none pointer-events-none"
        alt={alt}
      />
      {animState.src && (
        <img
          key={animState.src}
          src={animState.src}
          width={width}
          height={height}
          decoding="sync"
          draggable={false}
          onLoad={() =>
            setAnimState((prev) => (prev.src === animState.src ? { ...prev, decoded: true } : prev))
          }
          className={`absolute inset-0 w-full h-full object-contain select-none pointer-events-none ${
            animState.decoded ? 'opacity-100' : 'opacity-0'
          }`}
          alt=""
          aria-hidden="true"
        />
      )}
    </span>
  );
}

const LEVEL_BAR_FILLS = {
  0: 'bg-[#8fa4b8]',
  1: 'bg-[#ea7349]',
  2: 'bg-[#e5a13c]',
  3: 'bg-[#5b8fb9]',
  4: 'bg-[#8f7fb2]',
  5: 'bg-[#6e9b6a]',
};

const DAILY_WORDS_POOL = [
  {
    word: 'embellish',
    ipa: '/ɪmˈbel.ɪʃ/',
    pos: 'động từ',
    level: 'C1 Academic',
    meaning: 'Trang trí, tô điểm hoặc thêm chi tiết để làm câu chuyện / sự vật hấp dẫn hơn.',
    example: '"He couldn\'t resist embellishing the story of his mountain adventure."',
  },
  {
    word: 'ubiquitous',
    ipa: '/juːˈbɪk.wɪ.təs/',
    pos: 'tính từ',
    level: 'IELTS 7.5+',
    meaning: 'Có mặt ở khắp mọi nơi, phổ biến rộng rãi.',
    example: '"Smartphones have become ubiquitous in modern classrooms."',
  },
  {
    word: 'resilient',
    ipa: '/rɪˈzɪl.jənt/',
    pos: 'tính từ',
    level: 'B2 Upper',
    meaning: 'Kiên cường, có khả năng phục hồi nhanh sau khó khăn hoặc biến cố.',
    example: '"Local communities proved remarkably resilient after the storm."',
  },
  {
    word: 'mitigate',
    ipa: '/ˈmɪt.ɪ.ɡeɪt/',
    pos: 'động từ',
    level: 'C1 Academic',
    meaning: 'Làm dịu bớt, giảm nhẹ mức độ nghiêm trọng của vấn đề hoặc rủi ro.',
    example: '"Planting urban trees helps mitigate the effects of extreme heat."',
  },
  {
    word: 'pragmatic',
    ipa: '/præɡˈmæt.ɪk/',
    pos: 'tính từ',
    level: 'C1 Academic',
    meaning: 'Thực tế, giải quyết vấn đề dựa trên hiệu quả thực tiễn thay vì lý thuyết suông.',
    example: '"We need a pragmatic approach to balance study time and rest."',
  },
  {
    word: 'alleviate',
    ipa: '/əˈliː.vi.eɪt/',
    pos: 'động từ',
    level: 'IELTS 7.0+',
    meaning: 'Làm giảm bớt nỗi đau, áp lực hoặc tình trạng khó khăn.',
    example: '"Clear study schedules can alleviate pre-exam anxiety."',
  },
  {
    word: 'meticulous',
    ipa: '/məˈtɪk.jə.ləs/',
    pos: 'tính từ',
    level: 'C1 Academic',
    meaning: 'Tỉ mỉ, cẩn trọng và chú ý tới từng chi tiết nhỏ.',
    example: '"She kept meticulous notes throughout the semester."',
  },
  {
    word: 'proliferate',
    ipa: '/prəˈlɪf.ər.eɪt/',
    pos: 'động từ',
    level: 'IELTS 8.0+',
    meaning: 'Sinh sôi, phát triển hoặc tăng nhanh về số lượng.',
    example: '"Online learning platforms have proliferated over the past five years."',
  },
  {
    word: 'corroborate',
    ipa: '/kəˈrɒb.ə.reɪt/',
    pos: 'động từ',
    level: 'C1 Academic',
    meaning: 'Xác nhận, củng cố thêm bằng chứng cho một nhận định hay thông tin.',
    example: '"Recent data corroborates the scientist\'s earlier hypothesis."',
  },
  {
    word: 'ambiguous',
    ipa: '/æmˈbɪɡ.ju.əs/',
    pos: 'tính từ',
    level: 'B2–C1',
    meaning: 'Mơ hồ, nước đôi, có thể hiểu theo nhiều nghĩa khác nhau.',
    example: '"The instructions were ambiguous, so students asked for clarification."',
  },
  {
    word: 'ephemeral',
    ipa: '/ɪˈfem.ər.əl/',
    pos: 'tính từ',
    level: 'IELTS 8.0+',
    meaning: 'Chóng tàn, thoáng qua, chỉ tồn tại trong thời gian rất ngắn.',
    example: '"Fame on social media can often be ephemeral."',
  },
  {
    word: 'lucid',
    ipa: '/ˈluː.sɪd/',
    pos: 'tính từ',
    level: 'C1 Academic',
    meaning: 'Sáng sủa, mạch lạc, rõ ràng và rất dễ hiểu.',
    example: '"The teacher gave a lucid explanation of the grammar rule."',
  },
  {
    word: 'scrutinize',
    ipa: '/ˈskruː.tɪ.naɪz/',
    pos: 'động từ',
    level: 'IELTS 7.5+',
    meaning: 'Xem xét kỹ lưỡng, soi xét cẩn thận từng chi tiết.',
    example: '"Examiners scrutinize both vocabulary range and coherence in Writing."',
  },
  {
    word: 'plausible',
    ipa: '/ˈplɔː.zə.bəl/',
    pos: 'tính từ',
    level: 'B2 Upper',
    meaning: 'Hợp lý, có vẻ đáng tin và có khả năng xảy ra.',
    example: '"That sounds like a plausible explanation for the delay."',
  },
  {
    word: 'inevitable',
    ipa: '/ɪnˈev.ɪ.tə.bəl/',
    pos: 'tính từ',
    level: 'B2–C1',
    meaning: 'Không thể tránh khỏi, chắc chắn sẽ xảy ra.',
    example: '"Making mistakes is an inevitable part of mastering a new language."',
  },
  {
    word: 'eloquent',
    ipa: '/ˈel.ə.kwənt/',
    pos: 'tính từ',
    level: 'IELTS 7.5+',
    meaning: 'Hùng biện, diễn đạt lưu loát và đầy sức thuyết phục.',
    example: '"She delivered an eloquent speech at the school assembly."',
  },
];

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayOfYear(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start;
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

function readDailyQuests(dateKey) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { srsManual: false, studio: false, exam: false };
  }
  try {
    const raw = localStorage.getItem(`hivocab_daily_quests_${dateKey}`);
    if (!raw) return { srsManual: false, studio: false, exam: false };
    const parsed = JSON.parse(raw);
    return {
      srsManual: Boolean(parsed?.srsManual),
      studio: Boolean(parsed?.studio),
      exam: Boolean(parsed?.exam),
    };
  } catch {
    return { srsManual: false, studio: false, exam: false };
  }
}

function writeDailyQuests(dateKey, state) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`hivocab_daily_quests_${dateKey}`, JSON.stringify(state));
  } catch {
    /* ignore storage quota errors */
  }
}

/**
 * Computes consistent 4-level heatmap classes (`0`, `1-9`, `10-24`, `25+`) + Today highlight.
 */
function getCalendarDayClass(day, isDesktop = false) {
  const count = Number(day?.count || 0);
  const baseSize = isDesktop
    ? 'h-9 flex items-center justify-center rounded-xl text-xs tabular-nums transition-all cursor-pointer select-none'
    : 'py-1.5 rounded-xl text-xs tabular-nums transition-all cursor-pointer select-none';

  let heatClass = isDesktop
    ? 'bg-[#FAF5EB] text-[#8E8176] border border-transparent hover:border-[#D9CBB6]'
    : 'bg-[#FAF5EB] border border-[#E3D7C5] text-[#8E8176] font-semibold';

  if (count >= 25) {
    heatClass = 'bg-[#D95D39] text-white border border-[#A63F22] font-black shadow-xs';
  } else if (count >= 10) {
    heatClass = 'bg-[#ECA43B] text-[#382E2B] border border-[#C68322] font-black shadow-2xs';
  } else if (count >= 1) {
    heatClass = isDesktop
      ? 'bg-[#FAE3D5] text-[#8F3A1D] font-extrabold border border-[#E5B49A]'
      : 'bg-[#FAE3D5] text-[#8F3A1D] font-bold border-2 border-[#D95D39]';
  }

  if (day?.isToday) {
    if (count === 0) {
      return `${baseSize} bg-[#EAF4FB] border-2 border-[#2A7BA0] text-[#1D5E7C] font-black shadow-xs`;
    }
    return `${baseSize} ${heatClass} ring-2 ring-[#2A7BA0] ring-offset-1`;
  }

  return `${baseSize} ${heatClass}`;
}

function DailyWordCard({
  dailyWord,
  onPlayAudio,
  onRotate,
  onSave,
  onLookup,
  variant = 'desktop',
}) {
  const isMobile = variant === 'mobile';
  const containerClass = isMobile
    ? 'bg-[#FEF9EF] p-4 border-[2.5px] border-[#382E2B] rounded-[26px] shadow-[3px_4px_0px_#382E2B] mb-4'
    : 'dashboard-desktop-card bg-[#fef9ef] rounded-3xl p-6 crayon-border relative';

  return (
    <section className={containerClass}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-black text-warmAmber uppercase tracking-wider flex items-center gap-1.5">
          <Lightbulb className="w-4 h-4 shrink-0" />
          <span>Từ vựng hôm nay</span>
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#D8CBB8] text-[#4E4138]">
            {dailyWord.level}
          </span>
          <button
            type="button"
            onClick={onRotate}
            title="Đổi từ vựng khác"
            className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white hover:bg-amber-50 border border-[#382E2B]/30 text-[#382E2B] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>Đổi từ</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xl font-black text-crayonText font-quicksand tracking-tight">
            {dailyWord.word}
          </h4>
          <button
            type="button"
            onClick={() => onPlayAudio(dailyWord.word)}
            aria-label={`Nghe phát âm từ ${dailyWord.word}`}
            className="w-8 h-8 rounded-full bg-white hover:bg-amber-100 border-2 border-[#382E2B] flex items-center justify-center text-crayonText transition-all active:scale-95 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs font-bold text-softMuted">
          {dailyWord.ipa} • <span className="italic font-normal">{dailyWord.pos}</span>
        </p>
        <p className="text-sm font-bold text-crayonText pt-1 leading-snug">{dailyWord.meaning}</p>
        <div className="p-2.5 rounded-xl bg-white/80 border border-dashed border-amber-300 text-xs italic text-softMuted mt-2">
          {dailyWord.example}
        </div>
      </div>

      <div className="mt-3.5 pt-3 border-t border-amber-200/80 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onSave(dailyWord)}
          className="flex-1 py-2 px-3 rounded-xl bg-[#DE5D53] hover:bg-[#C84F45] text-white text-xs font-extrabold border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
          <span>Lưu vào Sổ từ</span>
        </button>
        <button
          type="button"
          onClick={() => onLookup(dailyWord.word)}
          className="py-2 px-3 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#382E2B] text-xs font-extrabold border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <span>Tra chi tiết</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    </section>
  );
}

function DailyQuestsCard({ quests, completedCount, onToggle, onAction, variant = 'desktop' }) {
  const isMobile = variant === 'mobile';
  const progressPct = Math.round((completedCount / quests.length) * 100);

  if (isMobile) {
    return (
      <section className="mb-4 space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <ListChecks className="w-4 h-4 text-[#4D6B53] shrink-0" />
            <h3 className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-[#6E6259] truncate">
              Nhiệm vụ hôm nay
            </h3>
          </div>
          <span
            className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums shrink-0 ${
              completedCount === quests.length
                ? 'bg-[#E8F1E8] text-[#4D6B53]'
                : 'bg-[#F5EFE3] text-[#382E2B]'
            }`}
          >
            {completedCount}/{quests.length}
          </span>
        </div>

        <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden">
          <div className="px-3.5 pt-3 pb-2.5 border-b border-[#E3D7C5]/70">
            <div className="w-full bg-[#F5EFE3] rounded-full h-2 overflow-hidden">
              <div
                className="bg-[#4D6B53] h-full rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-dashed divide-[#E3D7C5]">
            {quests.map((q) => (
              <div
                key={q.id}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 min-h-[56px] transition-colors ${
                  q.done ? 'bg-[#E8F1E8]/35' : 'bg-[#FFFDF9]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggle(q.id)}
                  aria-label={`Đánh dấu hoàn thành: ${q.label}`}
                  className="flex items-center gap-2.5 text-left flex-1 min-w-0 min-h-[44px] cursor-pointer"
                >
                  {q.done ? (
                    <CheckCircle2 className="hi-quest-pop w-5 h-5 text-[#4D6B53] shrink-0" />
                  ) : (
                    <Circle className="w-5 h-5 text-[#A5988C] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-[13.5px] font-bold leading-snug ${
                        q.done ? 'line-through text-[#6E6259]' : 'text-[#382E2B]'
                      }`}
                    >
                      {q.label}
                    </div>
                    <div className="text-[11px] font-semibold text-[#6E6259] truncate">
                      {q.progressText}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onAction(q)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-full text-[11.5px] font-extrabold shrink-0 transition-all active:scale-95 cursor-pointer ${
                    q.done
                      ? 'bg-[#F5EFE3] text-[#4D6B53]'
                      : 'bg-[#382E2B] text-white'
                  }`}
                >
                  {q.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="dashboard-desktop-card bg-white rounded-3xl p-5 sm:p-6 crayon-border shadow-crayonSm space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ListChecks className="w-5 h-5 text-sage shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base font-black text-crayonText font-quicksand truncate">
              Nhiệm vụ hôm nay
            </h3>
            <p className="text-[11px] text-softMuted truncate">
              Duy trì nhịp học đều đặn mỗi ngày
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-black px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${
            completedCount === quests.length
              ? 'bg-[#EEF5EC] text-[#4B6540] border-[#86A378]'
              : 'bg-[#FAF5EB] text-[#382E2B] border-[#DECDBB]'
          }`}
        >
          {completedCount}/{quests.length} xong
        </span>
      </div>

      <div className="w-full bg-[#F1EBD9] rounded-full h-2.5 p-0.5 border border-[#382E2B]">
        <div
          className="bg-sage h-full rounded-full transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="space-y-2">
        {quests.map((q) => (
          <div
            key={q.id}
            className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border-2 transition-colors ${
              q.done
                ? 'bg-[#F2F7F0] border-[#9BB88F]'
                : 'bg-[#FAF5EB]/80 border-[#E3D9C6] hover:border-[#CBBBA0]'
            }`}
          >
            <button
              type="button"
              onClick={() => onToggle(q.id)}
              aria-label={`Đánh dấu hoàn thành: ${q.label}`}
              className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
            >
              {q.done ? (
                <CheckCircle2 className="w-5 h-5 text-[#4B6540] shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-[#9E8E84] shrink-0" />
              )}
              <div className="min-w-0">
                <div
                  className={`text-xs font-bold leading-snug ${
                    q.done ? 'line-through text-[#6A7E62]' : 'text-[#382E2B]'
                  }`}
                >
                  {q.label}
                </div>
                <div className="text-[11px] font-semibold text-[#7A6B62]">{q.progressText}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onAction(q)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-black border shrink-0 transition-all cursor-pointer ${
                q.done
                  ? 'bg-white border-[#9BB88F] text-[#4B6540] hover:bg-[#EEF5EC]'
                  : 'bg-[#382E2B] border-[#382E2B] text-white hover:bg-[#2A2220]'
              }`}
            >
              {q.ctaLabel}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PageDashboard() {
  const { navigateTo } = useRoute();
  const { user, profile } = useAuth();
  const { openModal } = useModal();
  const {
    stats,
    loading: statsLoading,
    error: statsError,
    heroState,
    countdown,
    calendar = {},
    ieltsGoal,
    prevMonth,
    nextMonth,
    showDayDetail,
    refresh,
  } = useDashboardStats();

  const wordsDueCount = stats.wordsDueCount || 0;
  const [searchQuery, setSearchQuery] = useState('');
  const [isIeltsModalOpen, setIsIeltsModalOpen] = useState(false);
  const [dailyWordOffset, setDailyWordOffset] = useState(0);
  const [isBellOpen, setIsBellOpen] = useState(false);
  const [bellSeen, setBellSeen] = useState(false);
  const [mobileSecondaryTab, setMobileSecondaryTab] = useState('calendar');
  const [desiredRetention, setDesiredRetention] = useState(() => getFSRSDesiredRetention());
  const bellRef = useRef(null);

  useEffect(() => {
    const syncRetention = () => setDesiredRetention(getFSRSDesiredRetention());
    window.addEventListener('hivocab:fsrs-retention-changed', syncRetention);
    return () => window.removeEventListener('hivocab:fsrs-retention-changed', syncRetention);
  }, []);

  const LEVEL_INTERVALS = useMemo(
    () => getFSRSLevelIntervals(desiredRetention),
    [desiredRetention]
  );

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const [questState, setQuestState] = useState(() => readDailyQuests(todayKey));

  // Sync Daily Word rotation deterministically by day of year + user cycle offset
  const baseDailyIndex = useMemo(() => getDayOfYear() % DAILY_WORDS_POOL.length, []);
  const dailyWord = DAILY_WORDS_POOL[(baseDailyIndex + dailyWordOffset) % DAILY_WORDS_POOL.length];

  const handleRotateDailyWord = useCallback(() => {
    setDailyWordOffset((prev) => (prev + 1) % DAILY_WORDS_POOL.length);
  }, []);

  const handleLookupWord = useCallback(
    (rawWord) => {
      const term = String(rawWord || '').trim();
      if (!term) return;
      if (typeof window !== 'undefined') {
        window._pendingDictionaryQuery = term;
        window.dispatchEvent(new CustomEvent('hivocab:dict-lookup', { detail: { word: term } }));
      }
      navigateTo('dictionary');
    },
    [navigateTo]
  );

  const handleSaveDailyWord = useCallback(
    (wordObj) => {
      if (!user) {
        openModal('requireLogin', {
          title: 'Đăng nhập để lưu từ vựng 🐾',
          message:
            'Bạn cần đăng nhập để lưu từ vựng vào sổ tay cá nhân và ôn tập theo thuật toán lặp lại ngắt quãng (SRS)!',
          actionName: 'Lưu từ vào sổ tay',
        });
        return;
      }
      openModal('saveWordToTopic', {
        wordData: {
          word: wordObj.word,
          phonetic: wordObj.ipa,
          pos: wordObj.pos,
          meaning: wordObj.meaning,
          example: wordObj.example,
        },
      });
    },
    [user, openModal]
  );

  const handlePlayAudio = (word) => {
    if (typeof window !== 'undefined' && window.HiAudio?.playWord) {
      window.HiAudio.playWord(word, 0.9);
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(word);
      utter.lang = 'en-US';
      utter.rate = 0.9;
      window.speechSynthesis.speak(utter);
    }
  };

  const handleStartReview = useCallback(async () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để ôn tập',
        message: 'Bạn cần đăng nhập để bắt đầu phiên học và kích hoạt thuật toán lặp lại ngắt quãng (SRS)!',
        actionName: 'Luyện tập ngắt quãng SRS',
      });
      return;
    }
    if (wordsDueCount > 0) {
      openModal('reviewLauncher', { wordsDueCount });
      return;
    }
    try {
      const dueWords = await getWordsDueForReview(1);
      if (dueWords && dueWords.length > 0) {
        openModal('reviewLauncher', { wordsDueCount: dueWords.length });
      } else if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast('Hiện không có từ vựng nào đến hạn ôn tập hôm nay.', 'info');
      }
    } catch (err) {
      console.warn('[Dashboard] handleStartReview error:', err);
      openModal('reviewLauncher', { wordsDueCount: 0 });
    }
  }, [user, wordsDueCount, openModal]);

  useEffect(() => {
    window.startSession = handleStartReview;
    return () => {
      delete window.startSession;
    };
  }, [handleStartReview]);

  const { memoryLevels = { lv0: 0, lv1: 0, lv2: 0, lv3: 0, lv4: 0, lv5: 0 } } = stats;

  const maxLevelCount = Math.max(
    memoryLevels.lv0 || 0,
    memoryLevels.lv1 || 0,
    memoryLevels.lv2 || 0,
    memoryLevels.lv3 || 0,
    memoryLevels.lv4 || 0,
    memoryLevels.lv5 || 0,
    1
  );

  const getBarHeight = (count) => {
    if (!count || count === 0) return '8px';
    return `${Math.min(100, Math.max(16, Math.round((count / maxLevelCount) * 100)))}%`;
  };

  const handleLevelClick = (lvl) => {
    navigateTo('vocabulary');
    setTimeout(() => {
      if (typeof window !== 'undefined' && typeof window.filterVocabLevel === 'function') {
        window.filterVocabLevel(lvl);
      }
    }, 150);
  };

  const handleOpenIELTSModal = useCallback(() => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để đặt mục tiêu',
        message: 'Bạn cần đăng nhập để thiết lập và lưu lộ trình mục tiêu IELTS cá nhân!',
        actionName: 'Thiết lập mục tiêu IELTS',
      });
      return;
    }
    setIsIeltsModalOpen(true);
  }, [user, openModal]);

  useEffect(() => {
    window.openIELTSGoalModal = handleOpenIELTSModal;
    return () => {
      delete window.openIELTSGoalModal;
    };
  }, [handleOpenIELTSModal]);

  // Close desktop notification popover on outside click
  useEffect(() => {
    if (!isBellOpen) return undefined;
    const onDocClick = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setIsBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [isBellOpen]);

  const handleOpenAddWord = () => {
    if (!user) {
      openModal('requireLogin', {
        title: 'Đăng nhập để thêm từ',
        message: 'Bạn cần đăng nhập để thêm từ vựng mới vào sổ tay cá nhân của bạn!',
        actionName: 'Thêm từ mới',
      });
      return;
    }
    openModal('addWord');
  };

  const userName = profile?.full_name || user?.email?.split('@')[0] || 'bạn học';
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Chào buổi sáng';
    if (hour >= 12 && hour < 18) return 'Chào buổi chiều';
    return 'Chào buổi tối';
  }, []);
  const streak = stats.streak || 0;
  const total =
    stats.totalWordsLearned ??
    stats.totalWordsCount ??
    (memoryLevels.lv0 || 0) +
      (memoryLevels.lv1 || 0) +
      (memoryLevels.lv2 || 0) +
      (memoryLevels.lv3 || 0) +
      (memoryLevels.lv4 || 0) +
      (memoryLevels.lv5 || 0);

  // Calendar logic
  const flatDays = useMemo(
    () => calendar.days || (calendar.weeks ? calendar.weeks.flat().filter((d) => d && d.date) : []),
    [calendar.days, calendar.weeks]
  );
  const startDayIndex =
    calendar.startDayIndex ?? (flatDays[0] ? (new Date(flatDays[0].date).getDay() + 6) % 7 : 0);
  const activeDaysCount = calendar.activeDaysCount || 0;
  const totalWords = calendar.totalWordsLearned || 0;
  const todayStudyCount = useMemo(() => {
    const todayCell = flatDays.find((d) => d?.isToday);
    return Number(todayCell?.count || 0);
  }, [flatDays]);

  // Daily Quests logic
  const dailyQuests = useMemo(() => {
    const srsDone = todayStudyCount >= 10 || Boolean(questState.srsManual);
    const srsProgressText =
      todayStudyCount >= 10
        ? `Đã đạt ${todayStudyCount} từ hôm nay`
        : `${todayStudyCount}/10 từ trong ngày`;

    return [
      {
        id: 'srs',
        label: 'Ôn tập ít nhất 10 từ vựng SRS',
        progressText: srsProgressText,
        done: srsDone,
        ctaLabel: total === 0 ? 'Chọn bài' : wordsDueCount > 0 ? 'Ôn ngay' : 'Học thêm',
      },
      {
        id: 'studio',
        label: 'Luyện Nghe & Nói 1 bài Shadowing',
        progressText: questState.studio ? 'Đã ghi nhận hôm nay' : 'Shadowing & Dictation Studio',
        done: Boolean(questState.studio),
        ctaLabel: 'Mở Studio',
      },
      {
        id: 'exam',
        label: 'Làm 1 đề THPT hoặc Đọc Song Ngữ',
        progressText: questState.exam ? 'Đã ghi nhận hôm nay' : '48 đề thi & 29 chuyên đề 9+',
        done: Boolean(questState.exam),
        ctaLabel: 'Làm ngay',
      },
    ];
  }, [todayStudyCount, questState, total, wordsDueCount]);

  const completedQuestsCount = dailyQuests.filter((q) => q.done).length;
  const myRankInfo = useMemo(() => getRankTierInfo(profile?.total_xp || 0), [profile?.total_xp]);

  // Award +30 EXP once per day when user completes all 3/3 Daily Quests
  useEffect(() => {
    if (!user?.id || dailyQuests.length === 0 || completedQuestsCount < dailyQuests.length) return;
    const vnToday = getVietnamDateKey();
    const storageKey = `hi_daily_quests_xp_${vnToday}`;
    try {
      if (localStorage.getItem(storageKey) === '1') return;
      localStorage.setItem(storageKey, '1');
    } catch {
      /* ignore */
    }
    void awardActivityXp({
      source: XP_SOURCES.DAILY_QUEST,
      amount: 30,
      sourceRef: `daily_3_quests:${vnToday}`,
      meta: { completedQuestsCount },
    });
  }, [user?.id, completedQuestsCount, dailyQuests.length]);

  const updateQuestFlag = useCallback(
    (key, value) => {
      setQuestState((prev) => {
        const next = { ...prev, [key]: value };
        writeDailyQuests(todayKey, next);
        return next;
      });
    },
    [todayKey]
  );

  const handleToggleQuest = useCallback(
    (questId) => {
      if (questId === 'srs') {
        updateQuestFlag('srsManual', !questState.srsManual);
      } else if (questId === 'studio') {
        updateQuestFlag('studio', !questState.studio);
      } else if (questId === 'exam') {
        updateQuestFlag('exam', !questState.exam);
      }
    },
    [questState, updateQuestFlag]
  );

  const handleQuestAction = useCallback(
    (quest) => {
      if (quest.id === 'srs') {
        if (total === 0) {
          navigateTo('topics');
        } else if (wordsDueCount > 0) {
          handleStartReview();
        } else {
          navigateTo('topics');
        }
      } else if (quest.id === 'studio') {
        updateQuestFlag('studio', true);
        navigateTo('studio');
      } else if (quest.id === 'exam') {
        updateQuestFlag('exam', true);
        navigateTo('exercises');
      }
    },
    [total, wordsDueCount, handleStartReview, navigateTo, updateQuestFlag]
  );

  // Motion Mascot State
  const isAngry = wordsDueCount > 100;
  const [mascotPlaying, setMascotPlaying] = useState(true);
  const [mascotPlayKey, setMascotPlayKey] = useState(0);
  const [mascotInteracted, setMascotInteracted] = useState(false);

  useEffect(() => {
    const assets = [
      '/mascot/mascot_waving_static.webp',
      '/mascot/mascot_angry_static.webp',
      '/mascot/mascot_waving.webp',
      '/mascot/mascot_angry.webp',
    ];
    assets.forEach((src) => {
      const img = new Image();
      img.src = src;
      preloadMascotAsset(src);
    });
  }, []);

  useEffect(() => {
    setMascotPlaying(true);
    const timer = setTimeout(() => {
      setMascotPlaying(false);
      setMascotInteracted(false);
    }, 2050);
    return () => clearTimeout(timer);
  }, [isAngry, mascotPlayKey]);

  const handleMascotClick = useCallback(() => {
    if (typeof window !== 'undefined' && window.navigator?.vibrate) {
      try {
        window.navigator.vibrate(25);
      } catch {
        /* ignore */
      }
    }
    setMascotInteracted(true);
    setMascotPlaying(true);
    setMascotPlayKey((k) => k + 1);
  }, []);

  // Chuẩn từ vựng cốt lõi theo Band IELTS
  const currentBand = ieltsGoal?.overall || '7.0';
  const vocabStandard = getIeltsVocabStandard(currentBand);
  const targetWords = vocabStandard.target;
  const currentWordsLearned = total || stats.totalWordsLearned || 0;
  const ieltsPercent = Math.min(100, Math.round((currentWordsLearned / targetWords) * 100));

  return (
    <div
      id="page-dashboard"
      className="page active min-h-screen text-[#3D352E] font-nunito antialiased bg-[#FAF5EB]"
    >
      {/* MOBILE LAYOUT — Native Minimalist Crayon */}
      <div className="block lg:hidden w-full">
        <div className="w-full max-w-[540px] min-h-screen flex flex-col px-4 pt-2 hi-mobile-pb relative mx-auto bg-[#FAF5EB] pwa-safe-top">
          {/* Compact Native Top Bar */}
          <section className="mt-1 mb-3 flex items-center justify-between gap-3">
            <div className="inline-flex items-end select-none shrink-0" aria-label="HiVocab">
              <img
                src="/logo-hi-transparent.png"
                alt="Hi"
                width={40}
                height={40}
                decoding="async"
                fetchPriority="high"
                className="w-10 h-10 object-contain select-none shrink-0"
              />
              <span className="relative inline-flex items-end -ml-1.5 mb-[7px] pr-1">
                <span
                  style={{ fontFamily: "'Playpen Sans', 'Mali', 'Quicksand', cursive" }}
                  className="hi-vocab-write-text text-[21px] font-extrabold leading-none tracking-[-0.02em] text-[#382E2B]"
                >
                  vocab
                </span>
                {/* Tiny animated pen nib gliding across as "vocab" is written */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="hi-vocab-write-pen w-3.5 h-3.5 text-[#382E2B] drop-shadow-xs"
                  fill="none"
                >
                  <path
                    d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"
                    fill="#FDE068"
                    stroke="#382E2B"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
            <div
              className="inline-flex items-center gap-1.5 bg-[#382E2B] text-white min-h-[40px] px-3.5 rounded-full shadow-[0_2px_0px_#211A14] shrink-0 tabular-nums ml-auto"
              title={`Chuỗi ${streak} ngày`}
              aria-label={`Chuỗi ${streak} ngày`}
            >
              <Flame className="w-4 h-4 text-[#D98A1C] fill-[#D98A1C] shrink-0" />
              <CrayonRollNumber value={streak} locale="" className="text-sm font-extrabold" />
            </div>
          </section>

          {/* Centerpiece Hero: Bé Hổ peeking behind top-left + FSRS-6 Crayon Card + Primary Thumb CTA */}
          <section className="flex flex-col pt-1 pb-5">
            <div className="w-full">
              {/* Mascot peeking up from behind the top-left edge of the FSRS-6 card */}
              <div className="flex items-end pl-3 -mb-[24px] relative z-0 select-none pointer-events-none">
                <button
                  type="button"
                  onClick={handleMascotClick}
                  title="Chạm vào bé hổ để tương tác!"
                  aria-label={isAngry ? 'Bé Hổ tức giận' : 'Bé Hổ xin chào'}
                  className="shrink-0 cursor-pointer pointer-events-auto focus:outline-none group"
                >
                  <MascotSprite
                    isAngry={isAngry}
                    mascotPlaying={mascotPlaying}
                    mascotPlayKey={mascotPlayKey}
                    width={116}
                    height={116}
                    className="w-[116px] h-[116px] select-none transition-transform duration-300 group-hover:scale-105 group-active:scale-95 filter drop-shadow-[0_3px_5px_rgba(56,46,43,0.16)]"
                    alt={isAngry ? 'Bé Hổ tức giận' : 'Bé Hổ xin chào'}
                  />
                </button>
              </div>

              {/* User-Stage Personalization: New User (strictly resolved total === 0) vs Skeleton/Retry vs Returning/Power User */}
              {total === 0 && statsLoading ? (
                <CrayonCard className="relative z-10 overflow-hidden space-y-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-[#E3D7C5]">
                    <div className="h-4 w-28 rounded-full bg-[#EFE7DA] animate-pulse" />
                    <div className="h-4 w-12 rounded-full bg-[#EFE7DA] animate-pulse" />
                  </div>
                  <div className="h-24 flex items-end justify-between gap-2 px-2">
                    {[32, 56, 44, 68, 40, 60].map((h, idx) => (
                      <div key={idx} className="flex-1 flex flex-col items-center gap-1.5">
                        <div className="w-4 rounded-full bg-[#EFE7DA] animate-pulse" style={{ height: `${h}%` }} />
                        <div className="w-5 h-2.5 rounded-full bg-[#EFE7DA] animate-pulse" />
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-dashed border-[#E3D7C5] flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#6E6259]">Đang đồng bộ trí nhớ FSRS-6...</span>
                  </div>
                </CrayonCard>
              ) : total === 0 && statsError ? (
                <CrayonCard className="relative z-10 overflow-hidden space-y-3 text-center py-5">
                  <p className="text-[14px] font-bold text-[#382E2B]">
                    Kết nối hơi chậm nên chưa tải được sổ từ của bạn
                  </p>
                  <p className="text-[12px] font-semibold text-[#6E6259]">
                    Nhấn thử lại để đồng bộ tiến độ FSRS-6 nhé.
                  </p>
                  <CrayonButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      triggerHaptic(8);
                      refresh();
                    }}
                    className="mx-auto min-h-[40px] px-4"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Tải lại dữ liệu</span>
                  </CrayonButton>
                </CrayonCard>
              ) : total === 0 ? (
                <CrayonCard className="relative z-10 overflow-hidden space-y-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-[11px] font-bold">
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Bước đầu tiên cùng Bé Hổ</span>
                    </span>
                    <h2 className="text-[20px] font-bold text-[#382E2B] font-heading leading-snug">
                      Chọn mục tiêu học hôm nay
                    </h2>
                    <p className="text-[13px] font-semibold text-[#6E6259] leading-relaxed">
                      Chạm 1 chạm để bắt đầu ngay — hệ thống sẽ tự lên lịch ôn trí nhớ FSRS-6 cho bạn.
                    </p>
                  </div>

                  {/* Selection Over Manual Input: borderless inset rows (zero nested cards inside CrayonCard) */}
                  <div className="-mx-4 -mb-4 border-t border-dashed border-[#E3D7C5] divide-y divide-dashed divide-[#E3D7C5]">
                    {[
                      {
                        id: 'topics',
                        title: 'Từ vựng theo Chủ đề',
                        sub: 'Lưu 5 từ đầu tiên & học Flashcard',
                        icon: FolderOpen,
                        tone: 'bg-[#FBECE7] text-[#D95D39]',
                      },
                      {
                        id: 'exercises',
                        title: 'Lộ trình thi THPT 9+',
                        sub: '48 đề thi thử & 29 chuyên đề trọng tâm',
                        icon: Target,
                        tone: 'bg-[#EAF4FB] text-[#2A7BA0]',
                      },
                      {
                        id: 'bilingual-reading',
                        title: 'Đọc báo song ngữ IELTS',
                        sub: 'Chạm từ để tra & lưu trực tiếp',
                        icon: BookOpen,
                        tone: 'bg-[#E8F1E8] text-[#4D6B53]',
                      },
                    ].map((goal) => {
                      const GoalIcon = goal.icon;
                      return (
                        <button
                          key={goal.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            if (goal.id === 'bilingual-reading' && typeof window !== 'undefined') {
                              window._bilingualEntryOrigin = 'hub';
                              window._currentPassageId = null;
                              window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
                            }
                            navigateTo(goal.id);
                          }}
                          className="w-full min-h-[58px] px-4 py-3 flex items-center gap-3 text-left active:bg-[#F5EFE3] transition-colors cursor-pointer"
                        >
                          <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${goal.tone}`}>
                            <GoalIcon className="w-5 h-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] font-bold text-[#382E2B] truncate">{goal.title}</div>
                            <div className="text-[12px] font-semibold text-[#6E6259] truncate">{goal.sub}</div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-[#6E6259] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </CrayonCard>
              ) : (
                /* SRS Analytics Card — Tier 1 Hero (Returning & Power User) */
                <CrayonCard className="relative z-10 overflow-hidden">
                  <div className="flex items-center justify-between pb-2.5 border-b border-dashed border-[#E3D7C5]">
                    <div className="flex items-center space-x-1">
                      <RotateCcw className="w-4 h-4 text-[#4D6B53] shrink-0" aria-hidden="true" />
                      <span className="text-xs font-extrabold text-[#382E2B]">Trí nhớ FSRS-6</span>
                      <button
                        type="button"
                        onClick={() => openModal('srsExplainer')}
                        aria-label="Tìm hiểu thuật toán FSRS-6"
                        className="w-11 h-11 -my-3 -ml-1 flex items-center justify-center cursor-pointer group"
                      >
                        <span className="w-5 h-5 rounded-full border border-[#6E6259] text-[#6E6259] group-hover:bg-[#FAF5EB] group-hover:text-[#382E2B] text-[11px] flex items-center justify-center font-bold transition-colors">
                          ?
                        </span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        navigateTo('vocabulary');
                      }}
                      className="min-h-[44px] -my-3 px-1 text-xs text-[#D95D39] font-extrabold cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <span>Sổ từ</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-3 pb-1.5 flex items-end justify-between px-1 text-center">
                    {[0, 1, 2, 3, 4, 5].map((lvl) => {
                      const count = memoryLevels[`lv${lvl}`] || 0;
                      let bgClass = '',
                        borderClass = '',
                        dims = 'w-4',
                        opacity = 'opacity-75';
                      if (lvl === 0) {
                        bgClass = 'bg-[#96A0A8]';
                        opacity = 'opacity-80';
                      } else if (lvl === 1) {
                        bgClass = 'bg-[#F0783C]';
                        borderClass = 'border-2 border-[#382E2B]';
                        dims = 'w-5';
                        opacity = '';
                      } else if (lvl === 2) {
                        bgClass = 'bg-[#ECA43B]';
                        borderClass = 'border-2 border-[#382E2B]';
                        dims = 'w-5';
                        opacity = '';
                      } else if (lvl === 3) {
                        bgClass = 'bg-[#4CA9D6]';
                      } else if (lvl === 4) {
                        bgClass = 'bg-[#A682BD]';
                      } else if (lvl === 5) {
                        bgClass = 'bg-[#6EB882]';
                      }

                      return (
                        <div
                          key={lvl}
                          onClick={() => handleLevelClick(lvl)}
                          className="flex flex-col items-center flex-1 cursor-pointer active:scale-95 transition-transform"
                        >
                          <span className="text-sm font-bold text-[#382E2B] tabular-nums">{count}</span>
                          <div className="h-20 flex items-end justify-center w-full py-1">
                            <div
                              className={`hi-bar-grow ${dims} ${bgClass} ${borderClass} rounded-full relative shadow-xs ${opacity} transition-all`}
                              style={{ height: getBarHeight(count), animationDelay: `${lvl * 40}ms` }}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-[#6E6259] mt-1">L{lvl}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 pt-2.5 border-t border-dashed border-[#E3D7C5] flex items-center justify-between gap-2 text-xs text-[#6E6259]">
                    <span className="font-semibold tabular-nums">
                      Tổng:{' '}
                      <strong className="text-[#382E2B]">
                        <CrayonRollNumber value={total} />
                      </strong>{' '}
                      từ
                      {(streak >= 7 || (memoryLevels.lv4 || 0) + (memoryLevels.lv5 || 0) >= 50) && (
                        <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-[10.5px] font-bold">
                          Thành thạo {(memoryLevels.lv4 || 0) + (memoryLevels.lv5 || 0)}
                        </span>
                      )}
                    </span>
                    {wordsDueCount > 0 && (
                      <span className="font-extrabold text-[#D95D39] tabular-nums shrink-0">
                        <CrayonRollNumber value={wordsDueCount} /> từ đến hạn
                      </span>
                    )}
                  </div>
                </CrayonCard>
              )}

              {/* Status Headline + Primary Full-Width Thumb CTA */}
              {!(total === 0 && (statsLoading || statsError)) && (
                <>
                  <div className="mt-4 text-center max-w-sm mx-auto space-y-1 select-none">
                    <h2 className="text-[19px] font-black text-[#382E2B] font-heading tracking-tight leading-snug">
                      {mascotInteracted
                        ? isAngry
                          ? 'Bé Hổ đang giận dỗi đó!'
                          : 'Bé Hổ chào bạn nha!'
                        : heroState === 'countdown'
                        ? 'Đã ôn xong hôm nay!'
                        : heroState === 'empty'
                        ? 'Bắt đầu hành trình mới!'
                        : isAngry
                        ? 'Mau ôn tập thôi bạn ơi!'
                        : 'Đến giờ ôn tập rồi bạn ơi!'}
                    </h2>
                    {(mascotInteracted ||
                      heroState === 'countdown' ||
                      heroState === 'empty' ||
                      (!isAngry && heroState === 'ready')) && (
                      <p className="text-xs text-[#6E6259] font-semibold leading-relaxed">
                        {mascotInteracted ? (
                          isAngry ? (
                            <>
                              Mau củng cố <strong className="text-[#D95D39] font-extrabold">{wordsDueCount} từ</strong> để bé hết giận nhé!
                            </>
                          ) : (
                            <>Chúc bạn một ngày học từ vựng thật vui và hiệu quả nhé!</>
                          )
                        ) : heroState === 'countdown' ? (
                          <>
                            Lần ôn tiếp theo sau:{' '}
                            <strong className="text-[#D95D39] font-extrabold tabular-nums">
                              {countdown?.displayText || `${countdown?.hours || '00'}g ${countdown?.minutes || '00'}p`}
                            </strong>
                          </>
                        ) : heroState === 'empty' ? (
                          <>Mở <strong>Kho Chủ Đề</strong> để lưu từ đầu tiên hoặc luyện <strong>Shadowing</strong> ngay!</>
                        ) : (
                          <>
                            Bạn có <strong className="text-[#D95D39] font-extrabold tabular-nums">{wordsDueCount} từ vựng</strong> đang chờ củng cố
                          </>
                        )}
                      </p>
                    )}
                  </div>

                  {/* Review Action CTA — Full-width thumb target */}
                  <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                    {heroState === 'ready' && wordsDueCount > 0 ? (
                      <CrayonButton
                        variant="primary"
                        size="lg"
                        onClick={handleStartReview}
                        className="w-full min-h-[50px] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.35),0_3px_0px_#382E2B]"
                      >
                        <Play className="w-4 h-4 fill-white shrink-0" />
                        <span>Ôn tập ngay ({wordsDueCount} từ)</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </CrayonButton>
                    ) : (
                      <>
                        <CrayonButton variant="primary" size="lg" onClick={() => navigateTo('topics')} className="w-full sm:flex-1 min-h-[48px]">
                          <FolderOpen className="w-4 h-4 shrink-0" />
                          <span>Học từ theo Chủ đề</span>
                        </CrayonButton>
                        <CrayonButton variant="outline" size="lg" onClick={() => navigateTo('studio')} className="w-full sm:flex-1 min-h-[48px]">
                          <Mic className="w-4 h-4 text-[#D95D39] shrink-0" />
                          <span>Luyện Shadowing</span>
                        </CrayonButton>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Daily Quests Card */}
          <DailyQuestsCard
            quests={dailyQuests}
            completedCount={completedQuestsCount}
            onToggle={handleToggleQuest}
            onAction={handleQuestAction}
            variant="mobile"
          />

          {/* EXP Leaderboard Card (Mobile) */}
          <LeaderboardCard
            variant="mobile"
            onRequireLogin={() => navigateTo('login')}
          />
        </div>
      </div>

      {/* DESKTOP LAYOUT */}
      <div className="dashboard-desktop-layout hidden lg:flex flex-1 w-full min-h-screen lg:pl-[var(--sidebar-w,244px)]">
        <div className="flex-1 flex flex-col min-w-0">
          {/* TopBar */}
          <header className="dashboard-desktop-header px-6 xl:px-8 py-3 border-b-2 border-[#E3D7C5] bg-[#FAF5EB]/95 backdrop-blur-xs sticky top-0 z-20">
            <div className="max-w-[1440px] w-full mx-auto flex items-center justify-between gap-3 xl:gap-4">
              <div className="min-w-0 flex-1">
                <h1 className="text-lg xl:text-xl font-black text-[#382E2B] font-quicksand truncate">
                  {greeting}, {userName}!
                </h1>
              </div>
              <div className="flex items-center gap-2.5 xl:gap-3 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLookupWord(searchQuery);
                  }}
                  className="relative w-56 xl:w-72"
                >
                  <button
                    type="submit"
                    aria-label="Tra từ vựng"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6E6259] hover:text-[#382E2B] transition-colors cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <CrayonInput
                    className="pl-9 pr-14 py-2 text-xs xl:text-sm"
                    placeholder="Tra nhanh từ vựng..."
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Xóa từ khóa"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E6259] hover:text-[#382E2B] p-0.5 rounded-full cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('hi:open-command-palette'))}
                      title="Mở bảng lệnh nhanh (Ctrl+K)"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-[#FAF5EB] border border-[#E3D7C5] text-[10.5px] font-mono font-bold text-[#6E6259] hover:text-[#382E2B] cursor-pointer"
                    >
                      Ctrl K
                    </button>
                  )}
                </form>

                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FBECE7] text-[#D95D39] font-bold tabular-nums text-xs xl:text-sm border border-[#D95D39]/25 whitespace-nowrap shrink-0">
                  <Flame className="w-4 h-4 text-[#D95D39] shrink-0 inline" />
                  <span>{streak} ngày</span>
                </div>

                {user && (
                  <div
                    title={`Hạng ${myRankInfo.current.name} · ${myRankInfo.totalXp.toLocaleString('vi-VN')} EXP`}
                    className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFF7E8] text-[#92400E] font-bold tabular-nums text-xs xl:text-sm border border-[#D98A1C]/30 whitespace-nowrap shrink-0"
                  >
                    <RankCrestBadge tierId={myRankInfo.current.id} size={18} animated={false} />
                    <span>{myRankInfo.totalXp.toLocaleString('vi-VN')} EXP</span>
                  </div>
                )}

                <div ref={bellRef} className="relative">
                  <button
                    type="button"
                    aria-label="Nhắc nhở học tập hôm nay"
                    onClick={() => {
                      setIsBellOpen((prev) => !prev);
                      setBellSeen(true);
                    }}
                    className="w-9 h-9 xl:w-10 xl:h-10 rounded-full bg-[#FFFDF9] border border-[#E3D7C5] flex items-center justify-center text-[#382E2B] hover:bg-[#F5EFE3] transition-colors relative shrink-0 cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    {!bellSeen && (wordsDueCount > 0 || completedQuestsCount < dailyQuests.length) && (
                      <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-terracotta border-2 border-white"></span>
                    )}
                  </button>

                  {isBellOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl p-4 border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] z-30 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-dashed border-[#E6DCCE] pb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-crayonText">
                          Nhắc nhở hôm nay
                        </span>
                        <span className="text-[11px] font-bold text-sage">
                          {completedQuestsCount}/{dailyQuests.length} nhiệm vụ
                        </span>
                      </div>
                      <div className="space-y-2 text-xs">
                        {wordsDueCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIsBellOpen(false);
                              handleStartReview();
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-[#FEF5EE] hover:bg-[#FDEAE0] border border-[#F3B998] flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-bold text-[#382E2B]">
                              Còn {wordsDueCount} từ SRS đến hạn ôn tập
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-terracotta shrink-0" />
                          </button>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-[#F2F7F0] border border-[#C6DEC0] text-[#4B6540] font-semibold">
                            Bạn đã hoàn thành hết từ vựng SRS đến hạn!
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsBellOpen(false);
                            navigateTo('studio');
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-[#FAF5EB] hover:bg-[#F2E9DA] border border-[#E3D9C6] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-bold text-[#382E2B]">
                            Thử ngay Shadowing &amp; Chấm phát âm AI
                          </span>
                          <Mic className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          <main className="dashboard-desktop-main p-6 lg:p-7 flex-1">
            <div className="dashboard-desktop-grid max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-7 items-start">
              {/* Left column */}
              <div className="dashboard-desktop-column lg:col-span-7 xl:col-span-8 space-y-6">
                <CrayonCard
                  as="section"
                  padding="lg"
                  className="dashboard-desktop-card dashboard-desktop-hero relative overflow-hidden"
                >
                  {total === 0 && statsLoading ? (
                    <div className="flex items-center justify-between gap-6 py-4">
                      <div className="flex-1 space-y-3">
                        <div className="h-7 w-72 rounded-full bg-[#EFE7DA] animate-pulse" />
                        <div className="h-12 w-full max-w-md rounded-2xl bg-[#EFE7DA] animate-pulse" />
                        <div className="h-11 w-48 rounded-full bg-[#EFE7DA] animate-pulse" />
                      </div>
                      <div className="w-40 h-40 rounded-full bg-[#EFE7DA] animate-pulse shrink-0" />
                    </div>
                  ) : total === 0 && statsError ? (
                    <div className="py-5 flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h2 className="text-lg font-bold text-[#382E2B] font-heading">
                          Kết nối chậm nên chưa tải được sổ từ của bạn
                        </h2>
                        <p className="text-sm font-semibold text-[#6E6259]">
                          Nhấn tải lại để đồng bộ lịch ôn tập FSRS-6 nhé.
                        </p>
                      </div>
                      <CrayonButton variant="outline" size="md" onClick={refresh}>
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>Tải lại</span>
                      </CrayonButton>
                    </div>
                  ) : total === 0 ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-6">
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-xs font-bold">
                            <GraduationCap className="w-3.5 h-3.5" />
                            <span>Bước đầu tiên cùng Bé Hổ</span>
                          </span>
                          <h2 className="text-2xl font-bold text-[#382E2B] font-heading">
                            Chọn mục tiêu học đầu tiên của bạn
                          </h2>
                          <p className="text-sm font-semibold text-[#6E6259] max-w-lg">
                            Chạm 1 mục bên dưới để bắt đầu ngay — hệ thống FSRS-6 sẽ tự động lên lịch ôn tập giúp bạn nhớ sâu.
                          </p>
                        </div>
                        <div
                          className="w-28 h-28 shrink-0 cursor-pointer"
                          onClick={handleMascotClick}
                        >
                          <MascotSprite
                            isAngry={false}
                            mascotPlaying={mascotPlaying}
                            mascotPlayKey={mascotPlayKey}
                            width={112}
                            height={112}
                            className="w-full h-full"
                            alt="Bé Hổ xin chào"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          {
                            id: 'topics',
                            title: 'Từ vựng theo Chủ đề',
                            sub: 'Lưu 5 từ đầu tiên & Flashcard',
                            icon: FolderOpen,
                            tone: 'bg-[#FBECE7] text-[#D95D39]',
                          },
                          {
                            id: 'exercises',
                            title: 'Lộ trình thi THPT 9+',
                            sub: '48 đề thi thử & 29 chuyên đề',
                            icon: Target,
                            tone: 'bg-[#EAF4FB] text-[#2A7BA0]',
                          },
                          {
                            id: 'bilingual-reading',
                            title: 'Đọc song ngữ IELTS',
                            sub: 'Chạm từ tra & lưu trực tiếp',
                            icon: BookOpen,
                            tone: 'bg-[#E8F1E8] text-[#4D6B53]',
                          },
                        ].map((goal) => {
                          const GoalIcon = goal.icon;
                          return (
                            <button
                              key={goal.id}
                              type="button"
                              onClick={() => {
                                if (goal.id === 'bilingual-reading' && typeof window !== 'undefined') {
                                  window._bilingualEntryOrigin = 'hub';
                                  window._currentPassageId = null;
                                  window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
                                }
                                navigateTo(goal.id);
                              }}
                              className="p-3.5 rounded-2xl bg-[#FAF5EB] hover:bg-[#F5EFE3] border border-[#E3D7C5] flex flex-col gap-2 text-left transition-colors cursor-pointer"
                            >
                              <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${goal.tone}`}>
                                <GoalIcon className="w-4 h-4" />
                              </span>
                              <div>
                                <div className="text-sm font-bold text-[#382E2B]">{goal.title}</div>
                                <div className="text-xs font-semibold text-[#6E6259] mt-0.5">{goal.sub}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="relative z-1 flex flex-col md:flex-row items-center gap-5 xl:gap-6 justify-between">
                      <div className="space-y-3.5 flex-1 min-w-0">
                        <h2 className="text-2xl lg:text-[28px] font-bold text-[#382E2B] font-heading leading-tight">
                          {heroState === 'countdown' ? (
                            <>
                              Đã ôn xong hôm nay!
                              <br />
                              <span className="text-[#4D6B53] tabular-nums">
                                Quay lại sau {countdown?.displayText || `${countdown?.hours || '00'}g ${countdown?.minutes || '00'}p`}.
                              </span>
                            </>
                          ) : isAngry ? (
                            <>
                              Mau ôn tập thôi bạn ơi!
                              <br />
                              <span className="text-[#D95D39] font-mono tabular-nums">{wordsDueCount}</span>{' '}
                              <span className="text-[#D95D39]">từ vựng</span> đang dồn lại kìa!
                            </>
                          ) : (
                            <>
                              Đến giờ ôn tập rồi!
                              <br />
                              <span className="text-[#D95D39] font-mono tabular-nums">{wordsDueCount}</span>{' '}
                              <span className="text-[#D95D39]">từ vựng</span> đang chờ bạn.
                            </>
                          )}
                        </h2>
                        <div
                          className={`inline-block max-w-md rounded-2xl px-4 py-2.5 border border-dashed text-xs xl:text-sm font-semibold leading-relaxed text-[#382E2B] ${
                            isAngry
                              ? 'bg-[#FBECE7]/60 border-[#D95D39]/35'
                              : 'bg-[#FAF5EB] border-[#E3D7C5]'
                          }`}
                        >
                          <span>
                            {mascotInteracted
                              ? isAngry
                                ? 'Grừ! Mau ôn bài thôi, bé hổ đang giận vì còn nhiều từ chưa ôn đó!'
                                : 'Chào bạn nhé! Cùng bé hổ ôn tập từ vựng thật chăm chỉ nào!'
                              : heroState === 'countdown'
                              ? 'Tuyệt vời! Bạn đã hoàn thành hết từ SRS hôm nay. Học thêm từ mới hoặc luyện Shadowing nhé!'
                              : isAngry
                              ? `Hơn 100 từ tích lũy rồi (${wordsDueCount} từ), mau ôn tập cùng bé hổ ngay nhé!`
                              : wordsDueCount > 0
                              ? `Cùng bé hổ hoàn thành ${wordsDueCount} từ hôm nay nhé!`
                              : 'Hôm nay chưa có từ nào đến hạn, tiếp tục phát huy nhé!'}
                          </span>
                        </div>
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          {heroState === 'ready' && wordsDueCount > 0 ? (
                            <>
                              <CrayonButton
                                variant="primary"
                                size="lg"
                                onClick={handleStartReview}
                                className="hi-crayon-btn-highlight"
                              >
                                <Play className="w-4 h-4 fill-white shrink-0" />
                                <span>Ôn tập ngay ({wordsDueCount} từ SRS)</span>
                              </CrayonButton>
                              <span className="text-xs font-semibold text-[#6E6259] whitespace-nowrap">
                                {wordsDueCount > 15
                                  ? `Gợi ý phiên nhanh ~5 phút (15/${wordsDueCount} từ)`
                                  : `Mất tầm ~${Math.max(1, Math.round(wordsDueCount * 0.35))} phút`}
                              </span>
                            </>
                          ) : (
                            <>
                              <CrayonButton variant="primary" size="lg" onClick={() => navigateTo('topics')}>
                                <FolderOpen className="w-4 h-4 shrink-0" />
                                <span>Học từ mới theo Chủ đề</span>
                              </CrayonButton>
                              <CrayonButton variant="outline" size="lg" onClick={() => navigateTo('studio')}>
                                <Mic className="w-4 h-4 text-[#D95D39] shrink-0" />
                                <span>Luyện Shadowing 5 phút</span>
                              </CrayonButton>
                            </>
                          )}
                        </div>
                      </div>
                      <div
                        className="dashboard-desktop-mascot flex-shrink-0 w-44 h-44 xl:w-52 xl:h-52 relative flex items-center justify-center cursor-pointer group"
                        onClick={handleMascotClick}
                        title="Bấm vào bé hổ để tương tác!"
                      >
                        <div className="absolute inset-0 bg-amber-100/45 rounded-full filter blur-xl transform -rotate-6 transition-all group-hover:scale-110"></div>
                        <MascotSprite
                          isAngry={isAngry}
                          mascotPlaying={mascotPlaying}
                          mascotPlayKey={mascotPlayKey}
                          width={208}
                          height={208}
                          className="w-full h-full relative z-1 drop-shadow-sm transition-transform group-hover:scale-105 active:scale-95 duration-300"
                          alt={isAngry ? 'Bé Hổ tức giận' : 'Bé Hổ xin chào'}
                        />
                      </div>
                    </div>
                  )}
                </CrayonCard>

                {/* SRS Distribution Card — Synced with PageVocabulary FSRS-6 Bar Design */}
                <CrayonCard as="section" padding="lg" className="dashboard-desktop-card">
                  <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-dashed border-[#E3D7C5] gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <RotateCcw className="w-5 h-5 text-[#5b8fb9] shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-[#382E2B] truncate">
                          Tổng quan phân bổ trí nhớ FSRS-6
                        </h3>
                        <p className="text-xs text-[#6E6259] font-semibold truncate">
                          Nhấn vào từng cột để xem nhanh từ vựng theo cấp độ ghi nhớ
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-extrabold tabular-nums bg-[#FAF5EB] text-[#382E2B] px-2.5 py-1 rounded-full border border-[#E3D7C5] whitespace-nowrap">
                        Tổng: {total.toLocaleString('vi-VN')} từ
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateTo('vocabulary')}
                        className="text-xs font-extrabold text-[#D95D39] hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>Sổ từ</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={refresh}
                        className="p-1.5 rounded-lg text-[#6E6259] hover:bg-[#FAF5EB] hover:text-[#382E2B] transition-colors cursor-pointer"
                        title="Làm mới dữ liệu"
                        aria-label="Làm mới dữ liệu"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal('srsExplainer')}
                        className="w-6 h-6 rounded-full border border-[#6E6259] text-[#6E6259] hover:bg-[#FAF5EB] hover:text-[#382E2B] text-xs font-bold flex items-center justify-center cursor-pointer transition-colors"
                        title="Giải thích thuật toán FSRS-6"
                        aria-label="Giải thích thuật toán FSRS-6"
                      >
                        ?
                      </button>
                    </div>
                  </div>

                  {/* 6 Classic Crayon Bars Grid (Synced with PageVocabulary) */}
                  <div className="grid grid-cols-6 gap-3 items-end pt-1 text-center select-none">
                    {[0, 1, 2, 3, 4, 5].map((lvl) => {
                      const count = memoryLevels[`lv${lvl}`] || 0;
                      const barFill = LEVEL_BAR_FILLS[lvl] || LEVEL_BAR_FILLS[0];

                      return (
                        <div
                          key={lvl}
                          onClick={() => handleLevelClick(lvl)}
                          className="group flex flex-col items-center gap-1.5 cursor-pointer transition-transform hover:scale-102 active:scale-95"
                          title={`Xem từ vựng cấp độ ${lvl}`}
                        >
                          <span className="text-sm font-black tabular-nums text-[#6E6259] group-hover:text-[#D95D39] transition-colors">
                            {count}
                          </span>
                          <div className="w-full max-w-[54px] h-24 rounded-2xl border-2 p-1.5 flex flex-col justify-end bg-[#F5EDE2] border-dashed border-[#D8C8B4] group-hover:bg-[#FCECE7] group-hover:border-[#382E2B] group-hover:border-solid group-hover:shadow-[2px_2px_0px_#382E2B] transition-all">
                            <div
                              className={`w-full rounded-xl transition-all duration-300 ${barFill}`}
                              style={{ height: getBarHeight(count) }}
                            />
                          </div>
                          <div className="text-xs font-black text-[#382E2B]">
                            <span className="block group-hover:text-[#D95D39] transition-colors">
                              Lvl {lvl}
                            </span>
                            <span className="text-[10px] text-[#6E6259] font-semibold">
                              {LEVEL_INTERVALS[lvl]}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CrayonCard>

                {/* EXP Leaderboard Card (Desktop) */}
                <LeaderboardCard
                  variant="desktop"
                  onRequireLogin={() => navigateTo('login')}
                />

                {/* THPT Exam Roadmap Card */}
                <section className="dashboard-desktop-card bg-gradient-to-r from-[#eef4ee] to-[#f7eee4] rounded-3xl p-6 crayon-border relative overflow-hidden flex flex-col sm:flex-row items-center justify-between gap-5">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-sage text-white text-xs font-extrabold uppercase">
                        HOT
                      </span>
                      <span className="text-xs font-bold text-softMuted">Lộ trình 2026 - 2027</span>
                    </div>
                    <h3 className="text-xl font-black text-crayonText font-quicksand">
                      Lộ trình Ôn Thi THPT Quốc Gia (3 Quyển Sách)
                    </h3>
                    <p className="text-xs text-softMuted max-w-md">
                      Chương trình toàn diện: 38 đề trường/sở, 29 chuyên đề 9+ (kèm lý thuyết trọng tâm &amp; 1.004 câu hỏi thực chiến), và Bộ 10 đề dự đoán ma trận Bộ GD&amp;ĐT.
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-crayonText">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-sage" /> 3 quyển lộ trình
                      </span>
                      <span className="flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-terracotta" /> 48 đề thi &amp; 29 chuyên đề 9+
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('exercises')}
                    className="flex-shrink-0 bg-sage hover:bg-sage-dark text-white font-black text-sm px-5 py-3 rounded-2xl crayon-border shadow-crayon active:translate-y-0.5 transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <span>Mở lộ trình ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </section>
              </div>

              {/* Right column */}
              <div className="dashboard-desktop-column lg:col-span-5 xl:col-span-4 space-y-6">
                {/* Daily Quests Card */}
                <DailyQuestsCard
                  quests={dailyQuests}
                  completedCount={completedQuestsCount}
                  onToggle={handleToggleQuest}
                  onAction={handleQuestAction}
                  variant="desktop"
                />

                {/* Streak Calendar Card */}
                <section className="dashboard-desktop-card dashboard-desktop-calendar bg-white rounded-3xl p-5 sm:p-6 crayon-border shadow-crayonSm space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Flame className="w-6 h-6 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-crayonText font-quicksand truncate">
                          Lịch giữ lửa
                        </h3>
                        <p className="text-[11px] text-[#6E6259] truncate">
                          Chuyên cần ôn luyện mỗi ngày
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-terracotta bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200 whitespace-nowrap shrink-0">
                      {streak} ngày liên tiếp
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 bg-[#fbf8f3] rounded-2xl crayon-border text-sm font-bold text-crayonText">
                    <button
                      type="button"
                      onClick={prevMonth}
                      aria-label="Tháng trước"
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-200 text-softMuted cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-quicksand font-extrabold">{calendar.monthYear}</span>
                    <button
                      type="button"
                      onClick={nextMonth}
                      aria-label="Tháng sau"
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-200 text-softMuted cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-center text-xs font-black text-softMuted/80">
                    <span>T2</span>
                    <span>T3</span>
                    <span>T4</span>
                    <span>T5</span>
                    <span>T6</span>
                    <span>T7</span>
                    <span>CN</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-crayonText">
                    {Array.from({ length: startDayIndex }).map((_, i) => (
                      <div key={`empty-d-${i}`}></div>
                    ))}
                    {flatDays.map((day, i) => (
                      <button
                        key={day.date || i}
                        type="button"
                        onClick={() => showDayDetail(day)}
                        title={
                          (day.count || 0) > 0
                            ? `${day.date}: ${day.count} từ đã ôn`
                            : `${day.date}: Chưa có phiên học`
                        }
                        className={getCalendarDayClass(day, true)}
                      >
                        {day.day}
                      </button>
                    ))}
                  </div>
                  {calendar.hint && (
                    <div className="px-3 py-2 rounded-xl bg-[#fbf8f3] border border-dashed border-[#D9CDB8] text-xs font-bold text-crayonText">
                      {calendar.hint}
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#EFE7DA] space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-[#6E6259]">
                      <span>Mức độ:</span>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full border border-[#D5C7B2] bg-[#FAF5EB]"></span>0
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FAE3D5] border border-[#E5B49A]"></span>1-9
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#ECA43B]"></span>10-24
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#D95D39]"></span>25+
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1 tabular-nums">
                      <div className="px-3 py-1.5 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] text-xs font-bold text-[#382E2B]">
                        Đã học: <span className="text-[#D95D39] font-black">{activeDaysCount} ngày</span>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] text-xs font-bold text-[#382E2B]">
                        Tổng: <span className="text-[#D95D39] font-black">{totalWords} từ</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* IELTS Goal Card */}
                <section
                  className="dashboard-desktop-card bg-[#FFFDF9] rounded-3xl p-6 crayon-border shadow-crayonSm relative overflow-hidden cursor-pointer hover:shadow-crayon transition-all group"
                  onClick={handleOpenIELTSModal}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-black text-[#382E2B] font-quicksand">
                        Mục tiêu IELTS {ieltsGoal?.overall || '7.0'}
                      </h3>
                      <p className="text-xs text-[#6E6259] mt-0.5 font-medium">
                        {vocabStandard.description}
                      </p>
                    </div>
                    <Flag className="w-5 h-5 text-[#D95D39] shrink-0 group-hover:scale-105 transition-transform" />
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs font-bold text-crayonText">
                      <span>Tiến độ từ vựng cốt lõi</span>
                      <span className="font-black text-terracotta">{ieltsPercent}%</span>
                    </div>
                    <div className="w-full bg-[#f1ebd9] rounded-full h-3.5 p-0.5 border border-crayonText">
                      <div
                        className="bg-terracotta h-2 rounded-full transition-all duration-500"
                        style={{ width: `${ieltsPercent}%` }}
                      ></div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-softMuted pt-1">
                      <span>
                        Đã đạt <strong>{currentWordsLearned}</strong> / ~{targetWords.toLocaleString()} từ ({ieltsPercent}%)
                      </span>
                      <span className="font-bold text-terracotta">
                        {ieltsGoal?.daysLeft > 0
                          ? `Còn ${ieltsGoal.daysLeft} ngày`
                          : ieltsGoal?.examDateText
                          ? `Ngày thi: ${ieltsGoal.examDateText}`
                          : 'Chưa chọn ngày thi'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenIELTSModal();
                    }}
                    className="mt-4 w-full py-2.5 text-center text-xs font-black rounded-xl bg-cream hover:bg-[#eadecb] text-crayonText crayon-border transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tinh chỉnh band điểm mục tiêu</span>
                  </button>
                </section>

                {/* Daily Word of the Day Card (Desktop) */}
                <DailyWordCard
                  dailyWord={dailyWord}
                  onPlayAudio={handlePlayAudio}
                  onRotate={handleRotateDailyWord}
                  onSave={handleSaveDailyWord}
                  onLookup={handleLookupWord}
                  variant="desktop"
                />
              </div>
            </div>
          </main>

          <footer className="px-8 py-4 border-t-2 border-[#e6dcce] text-center text-xs text-softMuted bg-[#faf5eb] flex flex-wrap items-center justify-between gap-3">
            <p>© 2026 HiVocab! - Ứng dụng ghi nhớ từ vựng thông minh cho học sinh Việt Nam.</p>
            <div className="flex items-center gap-4 font-bold text-crayonText">
              <button
                type="button"
                onClick={() => openModal('srsExplainer')}
                className="hover:underline cursor-pointer"
              >
                Cẩm nang SRS
              </button>
              <button
                type="button"
                onClick={() => navigateTo('exercises')}
                className="hover:underline cursor-pointer"
              >
                Lộ trình THPT
              </button>
              <button
                type="button"
                onClick={() => openModal('bugReport', { initialType: 'feedback' })}
                className="hover:underline cursor-pointer"
              >
                Góp ý &amp; Hỗ trợ
              </button>
            </div>
          </footer>
        </div>
      </div>

      {/* Pop-up Lộ trình rèn luyện IELTS */}
      <IeltsGoalModal
        isOpen={isIeltsModalOpen}
        onClose={() => setIsIeltsModalOpen(false)}
        currentGoal={ieltsGoal}
        currentWords={currentWordsLearned}
        onSaveSuccess={() => {
          if (typeof refresh === 'function') {
            refresh();
          }
        }}
      />
    </div>
  );
}

export default PageDashboard;
