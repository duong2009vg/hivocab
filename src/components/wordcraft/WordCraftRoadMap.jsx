// src/components/wordcraft/WordCraftRoadMap.jsx
// Cute Storybook Winding-Road CEFR Map (Level A1 -> C2) with Animated Driving Car.
// Clicking any level card below (or station pin on the map) drives the little car from Start
// along the C1-smooth S-curve road to that destination, then smoothly opens the level drawer!
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Flag,
  FlaskConical,
  HelpCircle,
  Loader2,
  MapPin,
  Play,
  ShieldCheck,
} from 'lucide-react';
import ResponsiveModal from './ResponsiveModal.jsx';
import { playTileSfx } from '../../services/wordCraftStorage.js';
import { SOURCE_LABELS } from '../../services/wordCraftPackLoader.js';

// Mathematically C1-continuous 3-tier winding S-curve road (viewBox 1000 x 470)
// Generous spacing between tiers (y ~ 380, y ~ 216, y ~ 92) so badges never collide.
const ROAD_PATH_D =
  'M 74 396 ' +
  'C 210 404, 340 368, 490 356 ' +
  'C 640 344, 862 356, 864 282 ' +
  'C 866 208, 690 218, 500 216 ' +
  'C 310 214, 134 226, 136 152 ' +
  'C 138 78, 320 92, 520 92 ' +
  'C 700 92, 810 86, 892 80';

// Fractional positions along the road path for the 6 CEFR stations (A1 -> C2)
const STAGE_STOP_T = {
  a1: 0.12,
  a2: 0.27,
  b1: 0.44,
  b2: 0.61,
  c1: 0.78,
  c2: 0.96,
};

const STAGE_STYLES = {
  a1: {
    pillBg: '#EAF4E4',
    pillBorder: '#4D7C4F',
    accent: '#5A9A5E',
    text: '#224724',
    cardBg: 'linear-gradient(180deg, #F5FBF0 0%, #E5F3DC 100%)',
    emoji: '🌱',
  },
  a2: {
    pillBg: '#FFF4DA',
    pillBorder: '#C7821C',
    accent: '#E39A27',
    text: '#633D05',
    cardBg: 'linear-gradient(180deg, #FFFBF0 0%, #FDECC6 100%)',
    emoji: '🌻',
  },
  b1: {
    pillBg: '#FCEBE4',
    pillBorder: '#C44F2E',
    accent: '#E06441',
    text: '#6E2612',
    cardBg: 'linear-gradient(180deg, #FFF6F2 0%, #FADED2 100%)',
    emoji: '🦊',
  },
  b2: {
    pillBg: '#E4F3FA',
    pillBorder: '#247396',
    accent: '#3292BD',
    text: '#13465E',
    cardBg: 'linear-gradient(180deg, #F3FAFD 0%, #D9EEF8 100%)',
    emoji: '⛵',
  },
  c1: {
    pillBg: '#F3EBF8',
    pillBorder: '#6C4985',
    accent: '#8A5FA8',
    text: '#3F2354',
    cardBg: 'linear-gradient(180deg, #FAF5FD 0%, #EADCF4 100%)',
    emoji: '🔭',
  },
  c2: {
    pillBg: '#FDEAF0',
    pillBorder: '#B8426A',
    accent: '#D95884',
    text: '#611932',
    cardBg: 'linear-gradient(180deg, #FFF4F8 0%, #FADAE5 100%)',
    emoji: '👑',
  },
};

const CHAPTER_BADGE = {
  1: { label: 'Biến hình', bg: '#FDF3DF', text: '#7C4B08' },
  2: { label: 'Gia đình từ', bg: '#FCECE6', text: '#8C331A' },
  3: { label: 'Cụm từ & PV', bg: '#EAF1EC', text: '#283C2C' },
  4: { label: 'Từ ghép & Idiom', bg: '#F3ECF6', text: '#412A4D' },
};

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Cute Chibi Pastel Hatchback Car rendered inside the SVG coordinate space.
 * Faces right (+X) natively; parent group flips horizontally on left-bound curves so it never drives upside down.
 */
function CuteCarSvg({ isDriving }) {
  return (
    <g className={isDriving ? 'wc-car-drive-bob' : 'wc-car-idle-bob'}>
      {/* Soft shadow beneath wheels */}
      <ellipse cx="0" cy="15" rx="24" ry="5.5" fill="rgba(56,46,43,0.22)" />

      {/* Cute exhaust clouds while driving */}
      {isDriving && (
        <g className="wc-car-puffs">
          <circle cx="-30" cy="8" r="5" fill="#FFFDF9" stroke="#382E2B" strokeWidth="1.5" opacity="0.9" />
          <circle cx="-40" cy="5" r="3.6" fill="#FFFDF9" stroke="#382E2B" strokeWidth="1.3" opacity="0.65" />
          <circle cx="-48" cy="3" r="2.2" fill="#FFFDF9" opacity="0.45" />
        </g>
      )}

      {/* Tiny cute luggage box on the roof rack */}
      <rect x="-11" y="-21" width="16" height="7" rx="3" fill="#F5C35A" stroke="#382E2B" strokeWidth="2.2" />
      <line x1="-6" y1="-21" x2="-6" y2="-14" stroke="#8C5314" strokeWidth="1.6" />
      <line x1="0" y1="-21" x2="0" y2="-14" stroke="#8C5314" strokeWidth="1.6" />

      {/* Car upper cabin (cream roof) */}
      <path
        d="M -17 -2 C -15 -14, -7 -16, 4 -16 C 12 -16, 17 -11, 20 -2 Z"
        fill="#FFF6E5"
        stroke="#382E2B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Windshield & side window */}
      <path
        d="M -12 -3 C -11 -11, -5 -12.5, 1 -12.5 L 1 -3 Z"
        fill="#CBEAF7"
        stroke="#382E2B"
        strokeWidth="1.8"
      />
      <path
        d="M 4 -12.5 C 10 -12.5, 14 -9, 16 -3 L 4 -3 Z"
        fill="#CBEAF7"
        stroke="#382E2B"
        strokeWidth="1.8"
      />
      {/* Cute glossy window glint */}
      <line x1="7" y1="-10" x2="11" y2="-5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />

      {/* Main rounded car body (warm coral crayon) */}
      <path
        d="M -24 9 C -26 2, -23 -3, -16 -3 L 18 -3 C 25 -3, 28 2, 27 9 C 26.5 11.5, 24 12, 21 12 L -20 12 C -23 12, -24 11, -24 9 Z"
        fill="#FF7A59"
        stroke="#382E2B"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Pastel cream racing stripe & rosy cheek */}
      <path d="M -22 4 L 25 4" stroke="#FFE5D8" strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
      <circle cx="19" cy="6.5" r="2.6" fill="#FFB3C6" opacity="0.85" />

      {/* Headlight + warm headlight beam when driving */}
      {isDriving && (
        <path d="M 27 1 L 46 -6 L 46 10 L 27 6 Z" fill="#FFE699" opacity="0.45" />
      )}
      <circle cx="25.5" cy="3" r="3.4" fill="#FFF3B0" stroke="#382E2B" strokeWidth="1.8" />

      {/* Rear wheel */}
      <g transform="translate(-13, 12)">
        <circle r="7.2" fill="#382E2B" />
        <g className={isDriving ? 'wc-wheel-spin' : ''}>
          <circle r="3.6" fill="#FFF6E5" />
          <line x1="-2.8" y1="0" x2="2.8" y2="0" stroke="#382E2B" strokeWidth="1.3" />
          <line x1="0" y1="-2.8" x2="0" y2="2.8" stroke="#382E2B" strokeWidth="1.3" />
        </g>
      </g>

      {/* Front wheel */}
      <g transform="translate(14, 12)">
        <circle r="7.2" fill="#382E2B" />
        <g className={isDriving ? 'wc-wheel-spin' : ''}>
          <circle r="3.6" fill="#FFF6E5" />
          <line x1="-2.8" y1="0" x2="2.8" y2="0" stroke="#382E2B" strokeWidth="1.3" />
          <line x1="0" y1="-2.8" x2="0" y2="2.8" stroke="#382E2B" strokeWidth="1.3" />
        </g>
      </g>
    </g>
  );
}

/**
 * Decorative cute pastel tree for the countryside backdrop
 */
function CuteTree({ x, y, scale = 1, crown = '#8AC47E', crown2 = '#A4D698' }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="22" rx="14" ry="4" fill="rgba(56,46,43,0.11)" />
      <rect x="-3.5" y="4" width="7" height="18" rx="3" fill="#9E6E47" stroke="#382E2B" strokeWidth="2" />
      <circle cx="0" cy="-6" r="15" fill={crown} stroke="#382E2B" strokeWidth="2.2" />
      <circle cx="-8" cy="-1" r="10" fill={crown2} stroke="#382E2B" strokeWidth="2" />
      <circle cx="9" cy="-1" r="9.5" fill={crown} stroke="#382E2B" strokeWidth="2" />
      <circle cx="-4" cy="-10" r="3" fill="#FFFFFF" opacity="0.35" />
    </g>
  );
}

export function WordCraftRoadMap({
  manifest,
  progress,
  dailyPuzzleNumber = 1,
  onPrefetchStage,
  onLoadStage,
  onStartLesson,
  onStartSandbox,
  onStartDaily,
  onOpenCodex,
  onOpenHelp,
  onExit,
}) {
  const stages = useMemo(() => manifest?.stages || [], [manifest]);

  const roadPathRef = useRef(null);
  const rafRef = useRef(null);
  const arriveTimerRef = useRef(null);

  const [pathLen, setPathLen] = useState(2100);
  const [stationCoords, setStationCoords] = useState({});
  const [carState, setCarState] = useState({
    x: 74,
    y: 396,
    angle: 0,
    flipX: false,
    progressLen: 0,
  });

  const [drivingStageId, setDrivingStageId] = useState(null);
  const [arrivedStageId, setArrivedStageId] = useState(null);
  const [drawerStageId, setDrawerStageId] = useState(null);
  const [drawerPack, setDrawerPack] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const completedMap = progress?.completedLevels || {};
  const totalDiscovered = progress?.discoveredRuleIds?.length || 0;

  // Measure the exact SVG road path & compute exact coordinates for all 6 CEFR stations + Start point
  useEffect(() => {
    const pathEl = roadPathRef.current;
    if (!pathEl) return;
    const len = pathEl.getTotalLength();
    if (!len || !Number.isFinite(len)) return;
    setPathLen(len);

    const coords = {};
    for (const st of stages) {
      const t = STAGE_STOP_T[st.id] ?? 0.5;
      const pt = pathEl.getPointAtLength(len * t);
      coords[st.id] = { x: pt.x, y: pt.y, t };
    }
    setStationCoords(coords);

    const startPt = pathEl.getPointAtLength(0);
    const startAhead = pathEl.getPointAtLength(2);
    const startDeg = (Math.atan2(startAhead.y - startPt.y, startAhead.x - startPt.x) * 180) / Math.PI;
    setCarState({
      x: startPt.x,
      y: startPt.y,
      angle: startDeg,
      flipX: false,
      progressLen: 0,
    });
  }, [stages]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
    };
  }, []);

  const openStageDrawer = useCallback(
    async (stageMeta) => {
      if (!stageMeta) return;
      setDrawerStageId(stageMeta.id);
      setDrawerError('');
      setDrawerLoading(true);
      try {
        const loaded = await onLoadStage?.(stageMeta.id, stageMeta.hash);
        setDrawerPack(loaded || null);
      } catch (err) {
        setDrawerError(err?.message || 'Không tải được dữ liệu lộ trình.');
      } finally {
        setDrawerLoading(false);
      }
    },
    [onLoadStage]
  );

  /**
   * Signature animation: clicking any CEFR level route drives the cute car FROM START (t=0)
   * around all the winding bends to that level's milestone, bounces happily, and opens the route!
   */
  const handleSelectRoute = useCallback(
    (stageMeta) => {
      if (!stageMeta) return;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);

      // Kick off lazy pack prefetch immediately so the drawer opens with zero network lag
      onPrefetchStage?.(stageMeta.id, stageMeta.hash);

      const pathEl = roadPathRef.current;
      const targetT = STAGE_STOP_T[stageMeta.id] ?? 0.5;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

      if (!pathEl || prefersReduced) {
        if (pathEl) {
          const total = pathEl.getTotalLength();
          const pt = pathEl.getPointAtLength(total * targetT);
          setCarState({ x: pt.x, y: pt.y, angle: 0, flipX: false, progressLen: total * targetT });
        }
        setDrivingStageId(null);
        setArrivedStageId(stageMeta.id);
        openStageDrawer(stageMeta);
        return;
      }

      const total = pathEl.getTotalLength();
      const targetDist = total * targetT;
      // Snappy yet scenic drive duration proportional to distance (780ms for A1 -> 1500ms for C2)
      const durationMs = Math.round(720 + targetT * 820);

      setDrivingStageId(stageMeta.id);
      setArrivedStageId(null);
      setDrawerStageId(null);
      playTileSfx('pickup');

      const startTime = performance.now();

      const step = (now) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const eased = easeInOutCubic(rawT);
        const curDist = targetDist * eased;
        const pt = pathEl.getPointAtLength(curDist);
        const ahead = pathEl.getPointAtLength(Math.min(total, curDist + 3));
        const dx = ahead.x - pt.x;
        const dy = ahead.y - pt.y;
        const rad = Math.atan2(dy, dx);
        const deg = (rad * 180) / Math.PI;

        // Keep car right-side up when rounding left-bound hairpin curves!
        const movingLeft = dx < -0.05;
        const visualAngle = movingLeft ? (Math.atan2(dy, -dx) * 180) / Math.PI : deg;

        setCarState({
          x: pt.x,
          y: pt.y,
          angle: Number.isFinite(visualAngle) ? visualAngle : 0,
          flipX: movingLeft,
          progressLen: curDist,
        });

        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          setDrivingStageId(null);
          setArrivedStageId(stageMeta.id);
          playTileSfx('snap');
          // Brief celebratory arrival beat, then spring-open the level drawer!
          arriveTimerRef.current = setTimeout(() => {
            openStageDrawer(stageMeta);
          }, 260);
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [onPrefetchStage, openStageDrawer]
  );

  const activeDrawerMeta = stages.find((s) => s.id === drawerStageId) || null;
  const activeDrawerStyle = STAGE_STYLES[drawerStageId] || STAGE_STYLES.a1;

  return (
    <div
      id="page-word-craft"
      className="page active fixed inset-0 w-screen h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#FAF5EB] text-[#382E2B]"
    >
      <div className="min-h-full flex flex-col max-w-6xl mx-auto px-3 sm:px-5 py-3 sm:py-4 gap-3 sm:gap-4">
        {/* ── TOP HEADER BAR ── */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              data-testid="wc-exit-btn"
              className="h-10 px-3 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Thoát</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-base sm:text-xl font-black tracking-tight text-[#382E2B]">
                  Hành Trình Ghép Từ
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EAF1EC] border border-[#4D6B53]/50 text-[#283C2C] text-[10.5px] font-extrabold">
                  <ShieldCheck className="w-3 h-3 text-[#4D6B53]" />
                  100% Từ Điển Chuẩn
                </span>
              </div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#6E6259] truncate">
                Chọn 1 level bên dưới để chiếc xe khởi hành tới trạm &amp; mở bài ghép từ ({manifest?.totalLevels || 0} bài · A1→C2)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              onClick={onStartDaily}
              className="h-9 px-3 rounded-full bg-[#FDF3DF] hover:bg-[#FCE7B8] text-[#7C4B08] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1.5 text-xs font-extrabold transition-all cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Ngày #{dailyPuzzleNumber}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCodex}
              data-testid="wc-open-codex"
              className="h-9 px-3 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1.5 text-xs font-extrabold transition-all cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span>Sổ Giả Kim ({totalDiscovered})</span>
            </button>

            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              className="h-9 px-3 rounded-full bg-[#E6F2F7] hover:bg-[#D5E9F2] text-[#1B4F69] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1 text-xs font-extrabold transition-all cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nguồn từ điển</span>
            </button>

            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="Cách chơi"
              className="w-9 h-9 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-center transition-all cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#2A7BA0]" />
            </button>
          </div>
        </header>

        {/* ── SCENIC WINDING-ROAD MAP CANVAS ── */}
        <section
          aria-label="Bản đồ lộ trình ghép từ A1 đến C2"
          className="relative rounded-[28px] border-[2.5px] border-[#382E2B] shadow-[0_6px_0_#382E2B] overflow-hidden bg-gradient-to-b from-[#FFFDF4] via-[#F4F9E6] to-[#E6F1D1]"
        >
          {/* Status banner while car is driving */}
          {drivingStageId && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-[#FFFDF9]/95 border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] flex items-center gap-2 text-xs font-extrabold text-[#382E2B] wc-toast-enter">
              <span className="inline-block w-2 h-2 rounded-full bg-[#E06441] animate-ping" />
              <span>
                Đang lái xe tới trạm{' '}
                <strong className="text-[#D95D39]">
                  Level {drivingStageId.toUpperCase()}
                </strong>
                ...
              </span>
            </div>
          )}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 1000 470"
              className="w-full min-w-[640px] h-auto block select-none"
              role="img"
              aria-label="Con đường ngoằn ngoèo với 6 trạm Level A1 đến C2 và chiếc ô tô dễ thương"
            >
              <defs>
                <linearGradient id="wcSkyMeadow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFFDF5" />
                  <stop offset="42%" stopColor="#F4F9E7" />
                  <stop offset="100%" stopColor="#E4F0CC" />
                </linearGradient>
                <linearGradient id="wcTrailGlow" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#89C97E" />
                  <stop offset="50%" stopColor="#F5B841" />
                  <stop offset="100%" stopColor="#FF7A59" />
                </linearGradient>
              </defs>

              {/* Storybook pastel sky + soft rolling hills */}
              <rect x="0" y="0" width="1000" height="470" fill="url(#wcSkyMeadow)" />
              <path d="M 0 135 Q 240 60 500 120 T 1000 105 L 1000 470 L 0 470 Z" fill="#EDF5DA" opacity="0.8" />
              <path d="M 0 285 Q 280 230 560 285 T 1000 265 L 1000 470 L 0 470 Z" fill="#E3EFC9" opacity="0.72" />
              <path d="M 0 395 Q 320 360 660 400 T 1000 380 L 1000 470 L 0 470 Z" fill="#D7E7B8" opacity="0.65" />

              {/* Cute drifting pastel clouds */}
              <g className="wc-cloud-drift" opacity="0.9">
                <g transform="translate(88, 44)">
                  <path
                    d="M -22 8 C -28 8, -32 3, -30 -2 C -29 -7, -23 -9, -18 -8 C -15 -15, -5 -18, 3 -14 C 10 -17, 20 -13, 21 -5 C 27 -5, 31 0, 29 5 C 28 8, 24 8, 20 8 Z"
                    fill="#FFFDF9"
                    stroke="#D6C9B4"
                    strokeWidth="2"
                  />
                </g>
                <g transform="translate(650, 34) scale(0.85)">
                  <path
                    d="M -22 8 C -28 8, -32 3, -30 -2 C -29 -7, -23 -9, -18 -8 C -15 -15, -5 -18, 3 -14 C 10 -17, 20 -13, 21 -5 C 27 -5, 31 0, 29 5 C 28 8, 24 8, 20 8 Z"
                    fill="#FFFDF9"
                    stroke="#D6C9B4"
                    strokeWidth="2"
                  />
                </g>
              </g>

              {/* Cute warm sun peeking top-left */}
              <g transform="translate(46, 44)">
                <circle r="20" fill="#FFE694" stroke="#E0A526" strokeWidth="2.2" />
                <circle cx="-5" cy="-2" r="2" fill="#7C4B08" />
                <circle cx="5" cy="-2" r="2" fill="#7C4B08" />
                <path d="M -4 4 Q 0 8 4 4" fill="none" stroke="#7C4B08" strokeWidth="1.8" strokeLinecap="round" />
              </g>

              {/* Scenic pastel trees & bushes scattered away from the road */}
              <CuteTree x={350} y={425} scale={0.9} crown="#8BC67F" crown2="#A7DA9B" />
              <CuteTree x={685} y={418} scale={0.85} crown="#7CB872" crown2="#99CF8E" />
              <CuteTree x={945} y={335} scale={1.0} crown="#8BC67F" crown2="#A8DB9B" />
              <CuteTree x={58} y={248} scale={0.92} crown="#E9B85B" crown2="#F5CE7A" />
              <CuteTree x={365} y={288} scale={0.72} crown="#8AC47E" crown2="#A5D89B" />
              <CuteTree x={645} y={146} scale={0.78} crown="#7EB876" crown2="#9AD092" />
              <CuteTree x={950} y={170} scale={0.86} crown="#E8A2B8" crown2="#F5C0D1" />

              {/* Tiny cute wildflowers */}
              {[
                [150, 434, '#FF8FA3'],
                [575, 412, '#FFD166'],
                [770, 392, '#FF8FA3'],
                [262, 268, '#FFD166'],
                [745, 148, '#A0C4FF'],
                [420, 44, '#FF8FA3'],
              ].map(([fx, fy, col], i) => (
                <g key={i} transform={`translate(${fx}, ${fy})`}>
                  <circle r="4.2" fill={col} />
                  <circle r="1.7" fill="#FFFDF9" />
                </g>
              ))}

              {/* Mini Storybook Castle landmark near C2 Finish */}
              <g transform="translate(936, 56)">
                <rect x="-24" y="4" width="48" height="28" rx="4" fill="#FFF4F8" stroke="#382E2B" strokeWidth="2.2" />
                <rect x="-28" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.2" />
                <rect x="14" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.2" />
                <polygon points="-31,-12 -21,-28 -11,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.2" strokeLinejoin="round" />
                <polygon points="11,-12 21,-28 31,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M -8 32 L -8 18 A 8 8 0 0 1 8 18 L 8 32 Z" fill="#8C5332" stroke="#382E2B" strokeWidth="2" />
              </g>

              {/* ── THE WINDING C1-SMOOTH ROAD ── */}
              {/* Outer grass shoulder cushion */}
              <path
                d={ROAD_PATH_D}
                fill="none"
                stroke="#C5D9A4"
                strokeWidth="58"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Dark charcoal ink border */}
              <path
                d={ROAD_PATH_D}
                fill="none"
                stroke="#382E2B"
                strokeWidth="44"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Warm cozy asphalt surface */}
              <path
                d={ROAD_PATH_D}
                fill="none"
                stroke="#635B55"
                strokeWidth="37"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Soft inner curb highlight */}
              <path
                d={ROAD_PATH_D}
                fill="none"
                stroke="#766D66"
                strokeWidth="30"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Glowing progress ribbon trailing behind the driving car */}
              {carState.progressLen > 2 && (
                <path
                  d={ROAD_PATH_D}
                  fill="none"
                  stroke="url(#wcTrailGlow)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${carState.progressLen} ${pathLen + 100}`}
                  opacity="0.88"
                />
              )}

              {/* Crisp dashed cream center line (also serves as our measured pathRef!) */}
              <path
                ref={roadPathRef}
                d={ROAD_PATH_D}
                fill="none"
                stroke="#FFF6DF"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="14 14"
              />

              {/* Start Gate Flag at (74, 396) */}
              <g transform="translate(56, 396)">
                <line x1="-18" y1="14" x2="-18" y2="-32" stroke="#382E2B" strokeWidth="3" strokeLinecap="round" />
                <path
                  d="M -18 -32 L 10 -25 L -18 -16 Z"
                  fill="#5A9A5E"
                  stroke="#382E2B"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <rect x="-34" y="18" width="70" height="22" rx="11" fill="#FFFDF9" stroke="#382E2B" strokeWidth="2" />
                <text
                  x="1"
                  y="33"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill="#382E2B"
                >
                  XUẤT PHÁT
                </text>
              </g>

              {/* ── 6 INTERACTIVE CEFR MILESTONE STATIONS ALONG THE ROAD ── */}
              {stages.map((st) => {
                const coord = stationCoords[st.id];
                if (!coord) return null;
                const style = STAGE_STYLES[st.id] || STAGE_STYLES.a1;
                const doneCount = (st.levelPreview || []).filter((l) => completedMap[l.id]).length;
                const allDone = st.levelCount > 0 && doneCount >= st.levelCount;
                const isTarget = drivingStageId === st.id || arrivedStageId === st.id;

                // Place label above road on bottom & top tiers, slightly offset cleanly on bends
                const labelAbove = st.id !== 'b2';
                const pinOffsetY = labelAbove ? -46 : 48;

                return (
                  <g
                    key={st.id}
                    transform={`translate(${coord.x}, ${coord.y})`}
                    onClick={() => handleSelectRoute(st)}
                    onMouseEnter={() => onPrefetchStage?.(st.id, st.hash)}
                    className="cursor-pointer group"
                    role="button"
                    tabIndex={0}
                    aria-label={`Chọn lộ trình ${st.title}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectRoute(st);
                      }
                    }}
                  >
                    {/* Arrival ripple pulse */}
                    {isTarget && (
                      <circle
                        r="26"
                        fill={style.accent}
                        opacity="0.28"
                        className="wc-station-pulse"
                      />
                    )}

                    {/* Road checkpoint dot */}
                    <circle
                      r="11"
                      fill={allDone ? '#5A9A5E' : style.pillBg}
                      stroke="#382E2B"
                      strokeWidth="2.8"
                    />
                    <circle r="4.5" fill={allDone ? '#FFFDF9' : style.accent} />

                    {/* Connector stem to cute station signboard */}
                    <line
                      x1="0"
                      y1={labelAbove ? -11 : 11}
                      x2="0"
                      y2={labelAbove ? pinOffsetY + 20 : pinOffsetY - 20}
                      stroke="#382E2B"
                      strokeWidth="2.4"
                      strokeDasharray="3 3"
                    />

                    {/* Cute 3D pastel CEFR milestone badge */}
                    <g
                      transform={`translate(0, ${pinOffsetY})`}
                      className={arrivedStageId === st.id ? 'wc-station-bounce' : ''}
                    >
                      <rect
                        x="-56"
                        y="-20"
                        width="112"
                        height="40"
                        rx="16"
                        fill="#382E2B"
                        transform="translate(0, 4)"
                      />
                      <rect
                        x="-56"
                        y="-20"
                        width="112"
                        height="40"
                        rx="16"
                        fill={isTarget ? style.accent : style.pillBg}
                        stroke="#382E2B"
                        strokeWidth="2.5"
                      />
                      <text
                        x="0"
                        y="-2"
                        textAnchor="middle"
                        fontSize="13.5"
                        fontWeight="900"
                        fill={isTarget ? '#FFFFFF' : style.text}
                      >
                        {style.emoji} Level {st.cefr}
                      </text>
                      <text
                        x="0"
                        y="13"
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="800"
                        fill={isTarget ? 'rgba(255,255,255,0.92)' : '#5E534A'}
                      >
                        {allDone ? `Hoàn thành ✓` : `${doneCount}/${st.levelCount} bài`}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* ── THE CUTE ANIMATED CAR DRIVING ALONG THE WINDING CURVES ── */}
              <g
                transform={`translate(${carState.x}, ${carState.y}) rotate(${carState.angle}) scale(${carState.flipX ? -1 : 1}, 1)`}
                style={{ pointerEvents: 'none' }}
              >
                <CuteCarSvg isDriving={Boolean(drivingStageId)} />
              </g>
            </svg>
          </div>
        </section>

        {/* ── BOTTOM CEFR ROUTE SELECTOR DOCK (Click any card -> car drives from Start -> opens stage!) ── */}
        <section aria-label="Danh sách 6 lộ trình theo cấp độ từ vựng CEFR">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#6E6259] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#D95D39]" />
              Chọn lộ trình theo cấp độ từ vựng (A1 → C2)
            </h2>
            <span className="text-[11px] font-bold text-[#6E6259]">
              {manifest?.totalVerifiedRules || 0} quy tắc ghép đã kiểm chứng
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {stages.map((st) => {
              const style = STAGE_STYLES[st.id] || STAGE_STYLES.a1;
              const doneCount = (st.levelPreview || []).filter((l) => completedMap[l.id]).length;
              const pct = st.levelCount ? Math.round((doneCount / st.levelCount) * 100) : 0;
              const isDrivingHere = drivingStageId === st.id;
              const isSelected = arrivedStageId === st.id || drawerStageId === st.id;

              return (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`wc-route-card-${st.id}`}
                  onClick={() => handleSelectRoute(st)}
                  onMouseEnter={() => onPrefetchStage?.(st.id, st.hash)}
                  style={{ background: style.cardBg }}
                  className={`group text-left rounded-2xl border-2 border-[#382E2B] p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isDrivingHere || isSelected
                      ? 'shadow-[0_2px_0_#382E2B] translate-y-[2px] ring-2 ring-[#382E2B]/30'
                      : 'shadow-[0_4px_0_#382E2B] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border border-[#382E2B]/25"
                        style={{ backgroundColor: '#FFFDF9', color: style.text }}
                      >
                        <span>{style.emoji}</span>
                        <span>Level {st.cefr}</span>
                      </span>
                      <span className="text-[10.5px] font-extrabold text-[#5E534A] tabular-nums">
                        {doneCount}/{st.levelCount}
                      </span>
                    </div>

                    <p
                      className="text-xs sm:text-[13px] font-black mt-2 leading-tight"
                      style={{ color: style.text }}
                    >
                      {st.title.replace(/^Level [A-Z0-9]+ — /, '')}
                    </p>
                    <p className="text-[10.5px] font-semibold text-[#5E534A] mt-1 line-clamp-2 leading-snug">
                      {st.subtitle}
                    </p>
                  </div>

                  {/* Mini progress bar + CTA */}
                  <div className="space-y-1.5 pt-1">
                    <div className="h-2 w-full rounded-full bg-white/80 border border-[#382E2B]/25 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(pct, doneCount > 0 ? 12 : 0)}%`,
                          backgroundColor: style.accent,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] font-extrabold" style={{ color: style.text }}>
                      <span>{isDrivingHere ? 'Xe đang tới...' : 'Lái xe tới trạm'}</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* ── STAGE LESSON DRAWER MODAL (Opens smoothly right after the car arrives!) ── */}
      <ResponsiveModal
        open={Boolean(drawerStageId)}
        onClose={() => setDrawerStageId(null)}
        title={activeDrawerMeta ? `${activeDrawerStyle.emoji} ${activeDrawerMeta.title}` : 'Lộ trình'}
        subtitle={
          activeDrawerMeta
            ? `${activeDrawerMeta.levelCount} bài ghép từ · ${activeDrawerMeta.ruleCount} quy tắc kiểm chứng từ điển`
            : ''
        }
        icon={<Flag className="w-5 h-5" style={{ color: activeDrawerStyle.accent }} />}
        size="lg"
        testId="wc-stage-drawer"
        footer={
          drawerPack?.sandboxPacks?.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#6E6259]">
                Muốn tự do thử ghép từ cấp độ {activeDrawerMeta?.cefr}?
              </span>
              <button
                type="button"
                onClick={() => {
                  const sb = drawerPack.sandboxPacks[0];
                  setDrawerStageId(null);
                  onStartSandbox?.(drawerPack, sb.id);
                }}
                className="h-9 px-3.5 rounded-xl bg-[#FDF3DF] hover:bg-[#FCE7B8] text-[#7C4B08] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Mở Xưởng Tự Do {activeDrawerMeta?.cefr}
              </button>
            </div>
          ) : null
        }
      >
        {drawerLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#6E6259]">
            <Loader2 className="w-7 h-7 animate-spin text-[#D95D39]" />
            <p className="text-sm font-bold">Đang mở trạm {activeDrawerMeta?.cefr}...</p>
          </div>
        ) : drawerError ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#C44F2E]">{drawerError}</p>
            <button
              type="button"
              onClick={() => openStageDrawer(activeDrawerMeta)}
              className="px-4 py-2 rounded-xl bg-[#382E2B] text-white text-xs font-extrabold cursor-pointer"
            >
              Thử tải lại
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Quick verified provenance ribbon */}
            <div className="rounded-2xl bg-[#EAF1EC]/85 border border-[#4D6B53]/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#283C2C]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#4D6B53] shrink-0" />
                Ngữ liệu kiểm chứng chéo: Open English WordNet 2026 · MorphyNet · UniMorph · CEFR-J · IPA-Dict
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#4D6B53]/30">
                0% AI bịa từ
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(drawerPack?.levels || []).map((lv) => {
                const isDone = Boolean(completedMap[lv.id]);
                const chStyle = CHAPTER_BADGE[lv.chapter] || CHAPTER_BADGE[2];
                return (
                  <button
                    key={lv.id}
                    type="button"
                    data-testid={`wc-stage-lesson-${lv.id}`}
                    onClick={() => {
                      setDrawerStageId(null);
                      onStartLesson?.(drawerPack, lv.id);
                    }}
                    className={`text-left rounded-2xl border-2 p-3 transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                      isDone
                        ? 'bg-[#EAF1EC] border-[#4D6B53] text-[#283C2C] hover:shadow-[0_3px_0_#4D6B53]'
                        : 'bg-[#FFFDF9] border-[#E3D7C5] hover:border-[#382E2B] hover:shadow-[0_3px_0_#382E2B]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold"
                          style={{ backgroundColor: chStyle.bg, color: chStyle.text }}
                        >
                          {chStyle.label}
                        </span>
                        <span className="text-[10.5px] font-bold text-[#6E6259]">
                          {lv.targets.length} mục tiêu
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-extrabold text-[#382E2B] mt-1 truncate">
                        {lv.order}. {lv.title}
                      </p>
                      <p className="text-[11px] font-semibold text-[#6E6259] truncate mt-0.5">
                        {lv.subtitle}
                      </p>
                    </div>

                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 text-[#4D6B53]" />
                    ) : (
                      <span className="shrink-0 w-8 h-8 rounded-full bg-[#382E2B] text-white flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* ── VERIFIED DICTIONARY SOURCES & LICENSES MODAL ── */}
      <ResponsiveModal
        open={sourcesOpen}
        onClose={() => setSourcesOpen(false)}
        title="Nguồn Ngữ Liệu Từ Điển Chuẩn"
        subtitle="100% kiểm chứng chéo từ các kho ngôn ngữ học uy tín — không dùng AI tự bịa từ"
        icon={<ShieldCheck className="w-5 h-5 text-[#4D6B53]" />}
        size="md"
        testId="wc-sources-modal"
      >
        <div className="space-y-2.5">
          {(manifest?.sources || []).map((src) => (
            <div
              key={src.id}
              className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-[#382E2B]">
                  {src.name || SOURCE_LABELS[src.id] || src.id}
                </p>
                <p className="text-xs font-semibold text-[#6E6259] mt-0.5">{src.role}</p>
                {src.url && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-[11px] font-bold text-[#2A7BA0] hover:underline mt-1 break-all"
                  >
                    {src.url}
                  </a>
                )}
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#FFFDF9] border border-[#382E2B]/20 text-[10px] font-extrabold text-[#382E2B]">
                {src.license}
              </span>
            </div>
          ))}
        </div>
      </ResponsiveModal>
    </div>
  );
}

export default WordCraftRoadMap;
