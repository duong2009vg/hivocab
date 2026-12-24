// src/components/wordcraft/WordCraftRoadMap.jsx
// Responsive Storybook Winding-Road CEFR Map (Level A1 -> C2) with Realistic Animated Driving Car.
// - Desktop (>= 768px): Scenic landscape 3-tier S-curve road (viewBox 1000x470)
// - Mobile (< 768px): Dedicated portrait winding mountain road (viewBox 420x620) fitting 100% phone width (no horizontal scroll!)
// - Real physics rAF loop: engine rev at Start -> distance-synced wheel spin -> live world-space exhaust puffs
//   -> tangent curve hugging -> glowing red brake lights at station -> celebratory pop -> opens stage lessons!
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

// Desktop Landscape C1-smooth S-curve road (viewBox 1000 x 470)
const DESKTOP_ROAD_D =
  'M 74 396 ' +
  'C 210 404, 340 368, 490 356 ' +
  'C 640 344, 862 356, 864 282 ' +
  'C 866 208, 690 218, 500 216 ' +
  'C 310 214, 134 226, 136 152 ' +
  'C 138 78, 320 92, 520 92 ' +
  'C 700 92, 810 86, 892 80';

// Mobile Portrait C1-smooth winding road (viewBox 420 x 620) — fits 100% mobile width with 0 horizontal scroll!
const MOBILE_ROAD_D =
  'M 78 566 ' +
  'C 188 572, 342 554, 342 484 ' +
  'C 342 414, 78 446, 78 374 ' +
  'C 78 302, 342 334, 342 264 ' +
  'C 342 194, 78 226, 78 156 ' +
  'C 78 86, 224 102, 328 68';

const DESKTOP_STOP_T = {
  a1: 0.12,
  a2: 0.27,
  b1: 0.44,
  b2: 0.61,
  c1: 0.78,
  c2: 0.96,
};

const MOBILE_STOP_T = {
  a1: 0.13,
  a2: 0.30,
  b1: 0.48,
  b2: 0.66,
  c1: 0.83,
  c2: 0.97,
};

// Carefully tuned label offset (dx, dy) for mobile portrait bends so no pin clips outside [0..420]
const MOBILE_PIN_OFFSET = {
  a1: { dx: -8, dy: -44 },
  a2: { dx: 12, dy: -44 },
  b1: { dx: -10, dy: -44 },
  b2: { dx: 14, dy: -44 },
  c1: { dx: -4, dy: -44 },
  c2: { dx: -26, dy: 44 },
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

// Realistic ease-in-out with gentle braking tail
function easeDrivePhysics(t) {
  if (t < 0.16) {
    // Smooth launch acceleration
    const p = t / 0.16;
    return 0.08 * p * p;
  }
  if (t > 0.82) {
    // Soft realistic braking into station
    const p = (1 - t) / 0.18;
    return 1 - 0.11 * p * p;
  }
  // Steady scenic cruise across middle bends
  const p = (t - 0.16) / 0.66;
  return 0.08 + p * 0.81;
}

/**
 * Detailed, realistic-yet-adorable 3D-shaded Chibi Mini-Cooper / Camper Car SVG.
 * - Distance-synced spinning alloy wheels (`wheelAngle`)
 * - Cute little driver inside window
 * - Warm sweeping headlight beams when moving
 * - Glowing red brake taillights when decelerating into a stop
 * - Subtle chassis pitch & bounce
 */
function CuteCarSvg({ phase, wheelAngle = 0, scale = 1 }) {
  const isDriving = phase === 'driving';
  const isRevving = phase === 'revving';
  const isBraking = phase === 'braking';
  const bodyAnimClass = isDriving
    ? 'wc-car-drive-bob'
    : isRevving
      ? 'wc-car-rev-shake'
      : 'wc-car-idle-bob';

  return (
    <g transform={`scale(${scale})`}>
      {/* Soft contact shadow grounded under tires */}
      <ellipse cx="0" cy="16.5" rx="28" ry="6.2" fill="rgba(42,31,26,0.28)" />
      <ellipse cx="0" cy="16.5" rx="21" ry="3.2" fill="rgba(42,31,26,0.22)" />

      {/* Warm headlight beam cone projected forward on asphalt while moving */}
      {(isDriving || isRevving) && (
        <path
          d="M 27 2 L 64 -10 L 66 15 L 27 8 Z"
          fill="url(#wcHeadlightBeam)"
          opacity={isDriving ? '0.68' : '0.45'}
        />
      )}

      {/* Red brake glow behind taillights when stopping at a station */}
      {isBraking && (
        <ellipse cx="-29" cy="5.5" rx="10" ry="7" fill="#FF3B30" opacity="0.48" />
      )}

      <g className={bodyAnimClass}>
        {/* Cute roof rack + travel suitcase */}
        <line x1="-13" y1="-15.5" x2="7" y2="-15.5" stroke="#382E2B" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="-12" y="-23.5" width="17" height="8" rx="3" fill="#F5C04F" stroke="#382E2B" strokeWidth="2.1" />
        <rect x="-10" y="-22" width="13" height="2.2" rx="1" fill="#FFE7A8" opacity="0.7" />
        <line x1="-7" y1="-23.5" x2="-7" y2="-15.5" stroke="#8C5314" strokeWidth="1.6" />
        <line x1="0" y1="-23.5" x2="0" y2="-15.5" stroke="#8C5314" strokeWidth="1.6" />

        {/* Cream upper cabin */}
        <path
          d="M -18 -2 C -16 -14.5, -8 -16.5, 4 -16.5 C 13 -16.5, 18.5 -11.5, 21.5 -2 Z"
          fill="url(#wcCarRoof)"
          stroke="#382E2B"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* Rear & front tinted sky-blue windows */}
        <path
          d="M -13 -3 C -12 -11, -6 -13, 0.5 -13 L 0.5 -3 Z"
          fill="#BFE6F7"
          stroke="#382E2B"
          strokeWidth="1.7"
        />
        <path
          d="M 3.5 -13 C 10.5 -13, 15 -9.5, 17.5 -3 L 3.5 -3 Z"
          fill="#CBEBF9"
          stroke="#382E2B"
          strokeWidth="1.7"
        />

        {/* Cute smiling chibi bear driver peeking out front window! */}
        <g transform="translate(9.5, -7.2)">
          <circle cx="-3.3" cy="-3.2" r="2" fill="#D99B66" stroke="#382E2B" strokeWidth="1.1" />
          <circle cx="3.3" cy="-3.2" r="2" fill="#D99B66" stroke="#382E2B" strokeWidth="1.1" />
          <circle cx="0" cy="0" r="4.1" fill="#E6AE7A" stroke="#382E2B" strokeWidth="1.2" />
          <circle cx="1.6" cy="-0.4" r="0.85" fill="#382E2B" />
          <circle cx="-1" cy="-0.4" r="0.85" fill="#382E2B" />
          <circle cx="2.5" cy="1.1" r="0.9" fill="#FF9EB5" opacity="0.8" />
        </g>

        {/* Windshield glossy streak */}
        <line x1="12" y1="-11" x2="15.5" y2="-5.5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" opacity="0.85" />

        {/* Rounded glossy coral-red main chassis */}
        <path
          d="M -25.5 9.5 C -27 2.5, -24 -3, -17 -3 L 19 -3 C 26.5 -3, 29.5 2.5, 28.5 9.5 C 28 12, 25.5 13, 22 13 L -21.5 13 C -24.5 13, -25.5 11.8, -25.5 9.5 Z"
          fill="url(#wcCarBody)"
          stroke="#382E2B"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* Top glossy reflection highlight along hood & door */}
        <path
          d="M -18 -0.5 L 18.5 -0.5"
          stroke="#FFB89E"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.75"
        />

        {/* Door seam + cute chrome door handle + side mirror */}
        <line x1="2" y1="-2.5" x2="2" y2="11.5" stroke="#B83E1E" strokeWidth="1.3" opacity="0.65" />
        <rect x="-3.5" y="1.5" width="4" height="1.8" rx="0.9" fill="#FFF6E5" stroke="#382E2B" strokeWidth="1" />
        <ellipse cx="16.5" cy="-2.2" rx="2.6" ry="1.8" fill="#FFF6E5" stroke="#382E2B" strokeWidth="1.3" />

        {/* Cream racing side trim + cute bumper */}
        <path d="M -23 5.5 L 26 5.5" stroke="#FFF4E2" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
        <rect x="23" y="9" width="6.5" height="3.2" rx="1.6" fill="#E8E1D5" stroke="#382E2B" strokeWidth="1.4" />
        <rect x="-27.5" y="9" width="5.5" height="3.2" rx="1.6" fill="#E8E1D5" stroke="#382E2B" strokeWidth="1.4" />

        {/* Taillight (bright glowing red when braking!) */}
        <rect
          x="-26.2"
          y="2.5"
          width="3.6"
          height="5"
          rx="1.5"
          fill={isBraking ? '#FF2D20' : '#D93829'}
          stroke="#382E2B"
          strokeWidth="1.4"
        />

        {/* Headlight */}
        <ellipse
          cx="26.8"
          cy="3.6"
          rx="3.2"
          ry="3.8"
          fill={isDriving || isRevving ? '#FFF7B8' : '#FFEFA3'}
          stroke="#382E2B"
          strokeWidth="1.7"
        />

        {/* Wheel arches (dark inner wells) */}
        <path d="M -21.5 13 A 8.8 8.8 0 0 1 -5.5 13 Z" fill="#2A221F" />
        <path d="M 6.5 13 A 8.8 8.8 0 0 1 22.5 13 Z" fill="#2A221F" />
      </g>

      {/* Rear wheel — spins proportionally to real distance traveled! */}
      <g transform="translate(-13.5, 13)">
        <circle r="7.8" fill="#2D2522" stroke="#1E1816" strokeWidth="1.2" />
        <circle r="5.6" fill="none" stroke="#4D423D" strokeWidth="1.1" strokeDasharray="3 3" />
        <g transform={`rotate(${wheelAngle})`}>
          <circle r="4" fill="#FFF7E8" stroke="#382E2B" strokeWidth="1.2" />
          <line x1="-3.2" y1="0" x2="3.2" y2="0" stroke="#382E2B" strokeWidth="1.4" />
          <line x1="0" y1="-3.2" x2="0" y2="3.2" stroke="#382E2B" strokeWidth="1.4" />
          <circle r="1.3" fill="#D95D39" />
        </g>
      </g>

      {/* Front wheel — spins proportionally to real distance traveled! */}
      <g transform="translate(14.5, 13)">
        <circle r="7.8" fill="#2D2522" stroke="#1E1816" strokeWidth="1.2" />
        <circle r="5.6" fill="none" stroke="#4D423D" strokeWidth="1.1" strokeDasharray="3 3" />
        <g transform={`rotate(${wheelAngle})`}>
          <circle r="4" fill="#FFF7E8" stroke="#382E2B" strokeWidth="1.2" />
          <line x1="-3.2" y1="0" x2="3.2" y2="0" stroke="#382E2B" strokeWidth="1.4" />
          <line x1="0" y1="-3.2" x2="0" y2="3.2" stroke="#382E2B" strokeWidth="1.4" />
          <circle r="1.3" fill="#D95D39" />
        </g>
      </g>
    </g>
  );
}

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
  dailyDateLabel = '',
  dailyLoading = false,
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

  const mapSectionRef = useRef(null);
  const roadPathRef = useRef(null);
  const rafRef = useRef(null);
  const arriveTimerRef = useRef(null);
  const puffIdRef = useRef(1);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  const roadD = isMobile ? MOBILE_ROAD_D : DESKTOP_ROAD_D;
  const stopTMap = isMobile ? MOBILE_STOP_T : DESKTOP_STOP_T;

  const [pathLen, setPathLen] = useState(2100);
  const [stationCoords, setStationCoords] = useState({});
  const [carState, setCarState] = useState({
    x: isMobile ? 78 : 74,
    y: isMobile ? 566 : 396,
    angle: 0,
    flipX: false,
    progressLen: 0,
    wheelAngle: 0,
  });
  const [carPhase, setCarPhase] = useState('idle'); // 'idle' | 'revving' | 'driving' | 'braking'
  const [exhaustPuffs, setExhaustPuffs] = useState([]);

  const [activeTab, setActiveTab] = useState('roadmap'); // 'roadmap' | 'wordform' | 'daily'
  const [allStagePacks, setAllStagePacks] = useState({});
  const [labsLoading, setLabsLoading] = useState(false);

  const [drivingStageId, setDrivingStageId] = useState(null);
  const [arrivedStageId, setArrivedStageId] = useState(null);
  const [drawerStageId, setDrawerStageId] = useState(null);
  const [drawerPack, setDrawerPack] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const completedMap = progress?.completedLevels || {};
  const discoveredSet = useMemo(() => new Set(progress?.discoveredRuleIds || []), [progress?.discoveredRuleIds]);
  const totalDiscovered = discoveredSet.size;
  const dailyStreak = progress?.dailyStreak || 0;

  // Load all 6 CEFR packs when user opens the Săn Word Form tab (cached after 1st open!)
  useEffect(() => {
    if (activeTab !== 'wordform' || stages.length === 0) return undefined;
    const missing = stages.filter((st) => !allStagePacks[st.id]);
    if (missing.length === 0) return undefined;

    let alive = true;
    setLabsLoading(true);
    Promise.all(
      missing.map(async (st) => {
        const pack = await onLoadStage?.(st.id, st.hash);
        return [st.id, pack];
      })
    )
      .then((entries) => {
        if (!alive) return;
        setAllStagePacks((prev) => {
          const next = { ...prev };
          for (const [id, pack] of entries) {
            if (pack) next[id] = pack;
          }
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLabsLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [activeTab, stages, allStagePacks, onLoadStage]);

  // Measure the active SVG road path whenever layout (mobile/desktop), tab, or stages change
  useEffect(() => {
    if (activeTab !== 'roadmap') return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);
    setDrivingStageId(null);
    setCarPhase('idle');
    setExhaustPuffs([]);

    const pathEl = roadPathRef.current;
    if (!pathEl) return;
    const len = pathEl.getTotalLength();
    if (!len || !Number.isFinite(len)) return;
    setPathLen(len);

    const coords = {};
    for (const st of stages) {
      const t = stopTMap[st.id] ?? 0.5;
      const pt = pathEl.getPointAtLength(len * t);
      coords[st.id] = { x: pt.x, y: pt.y, t };
    }
    setStationCoords(coords);

    const startPt = pathEl.getPointAtLength(0);
    const startAhead = pathEl.getPointAtLength(3);
    const startDeg = (Math.atan2(startAhead.y - startPt.y, startAhead.x - startPt.x) * 180) / Math.PI;
    setCarState({
      x: startPt.x,
      y: startPt.y,
      angle: Number.isFinite(startDeg) ? startDeg : 0,
      flipX: false,
      progressLen: 0,
      wheelAngle: 0,
    });
  }, [stages, isMobile, stopTMap, activeTab]);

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
   * Signature real-feeling driving animation:
   * 1. Smoothly scrolls the map into full view (especially helpful on mobile!)
   * 2. Places car at Start (t = 0) with a cute engine rev + twin puffs
   * 3. Drives smoothly along all curves with distance-synced wheels, sweeping headlights, & world-space smoke trail
   * 4. Brakes smoothly with glowing red taillights into the chosen level station
   * 5. Celebrates arrival, then pops open that level's lessons drawer!
   */
  const handleSelectRoute = useCallback(
    (stageMeta) => {
      if (!stageMeta) return;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (arriveTimerRef.current) clearTimeout(arriveTimerRef.current);

      // Prefetch stage JSON immediately so drawer opens with zero delay after car parks
      onPrefetchStage?.(stageMeta.id, stageMeta.hash);

      // Ensure the map is clearly visible while the car drives (crucial on small phones!)
      if (mapSectionRef.current) {
        mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      const pathEl = roadPathRef.current;
      const targetT = stopTMap[stageMeta.id] ?? 0.5;
      if (!pathEl) {
        openStageDrawer(stageMeta);
        return;
      }

      const total = pathEl.getTotalLength();
      if (!total || !Number.isFinite(total)) {
        openStageDrawer(stageMeta);
        return;
      }

      const targetDist = total * targetT;
      const revMs = 150;
      // Scenic, unmistakably real driving duration (1.05s for A1 -> 2.15s for C2)
      const driveMs = Math.round(920 + targetT * 1200);

      setDrivingStageId(stageMeta.id);
      setArrivedStageId(null);
      setDrawerStageId(null);
      setCarPhase('revving');
      setExhaustPuffs([]);
      playTileSfx('pickup');

      const startPt = pathEl.getPointAtLength(0);
      const startAhead = pathEl.getPointAtLength(3);
      const initDeg = (Math.atan2(startAhead.y - startPt.y, startAhead.x - startPt.x) * 180) / Math.PI;
      setCarState({
        x: startPt.x,
        y: startPt.y,
        angle: Number.isFinite(initDeg) ? initDeg : 0,
        flipX: false,
        progressLen: 0,
        wheelAngle: 0,
      });

      const animStart = performance.now();
      let lastPuffAt = 0;

      const step = (now) => {
        const elapsed = now - animStart;

        // Phase 1: Cute engine rev at Start line
        if (elapsed < revMs) {
          if (elapsed - lastPuffAt > 65) {
            lastPuffAt = elapsed;
            const pid = puffIdRef.current++;
            setExhaustPuffs((prev) => [
              ...prev.slice(-7),
              {
                id: pid,
                x: startPt.x - 24,
                y: startPt.y + 7,
                r: 4.5 + (pid % 3),
              },
            ]);
          }
          rafRef.current = requestAnimationFrame(step);
          return;
        }

        // Phase 2 & 3: Driving along curves + braking into station
        const driveElapsed = elapsed - revMs;
        const rawT = Math.min(1, driveElapsed / driveMs);
        const eased = easeDrivePhysics(rawT);
        const curDist = targetDist * eased;

        // Centered tangent around curDist for silky curve-hugging rotation
        const backDist = Math.max(0, curDist - 3);
        const fwdDist = Math.min(total, curDist + 3);
        const pt = pathEl.getPointAtLength(curDist);
        const ptBack = pathEl.getPointAtLength(backDist);
        const ptFwd = pathEl.getPointAtLength(fwdDist);

        const dx = ptFwd.x - ptBack.x;
        const dy = ptFwd.y - ptBack.y;
        const movingLeft = dx < -0.15;
        // When flipped via scale(-1, 1), nose is (-1, 0) so rotate(A) maps nose to (-cos A, -sin A) -> A = atan2(-dy, -dx)
        const visualAngle = movingLeft
          ? (Math.atan2(-dy, -dx) * 180) / Math.PI
          : (Math.atan2(dy, dx) * 180) / Math.PI;

        // Distance-synced wheel rotation (circumference ~ 48 SVG units -> ~7.5 deg/unit)
        const wheelAngle = (curDist * 5.2) % 360;

        setCarPhase(rawT > 0.8 ? 'braking' : 'driving');
        setCarState({
          x: pt.x,
          y: pt.y,
          angle: Number.isFinite(visualAngle) ? visualAngle : 0,
          flipX: movingLeft,
          progressLen: curDist,
          wheelAngle,
        });

        // Spawn live world-space exhaust puffs behind tailpipe every ~75ms while moving
        if (rawT < 0.88 && now - lastPuffAt > 78) {
          lastPuffAt = now;
          const tailOffset = movingLeft ? 20 : -20;
          const pid = puffIdRef.current++;
          setExhaustPuffs((prev) => [
            ...prev.slice(-8),
            {
              id: pid,
              x: pt.x + tailOffset,
              y: pt.y + 8,
              r: 4 + (pid % 3) * 1.1,
            },
          ]);
        }

        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          setCarPhase('braking');
          setDrivingStageId(null);
          setArrivedStageId(stageMeta.id);
          playTileSfx('snap');

          arriveTimerRef.current = setTimeout(() => {
            setCarPhase('idle');
            setExhaustPuffs([]);
            openStageDrawer(stageMeta);
          }, 340);
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [onPrefetchStage, openStageDrawer, stopTMap]
  );

  const activeDrawerMeta = stages.find((s) => s.id === drawerStageId) || null;
  const activeDrawerStyle = STAGE_STYLES[drawerStageId] || STAGE_STYLES.a1;

  const viewBox = isMobile ? '0 0 420 620' : '0 0 1000 470';

  return (
    <div
      id="page-word-craft"
      className="page active fixed inset-0 w-screen h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#FAF5EB] text-[#382E2B]"
    >
      <div className="min-h-full flex flex-col max-w-6xl mx-auto px-2.5 sm:px-5 py-2.5 sm:py-4 gap-2.5 sm:gap-4">
        {/* ── TOP HEADER BAR ── */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExit}
              data-testid="wc-exit-btn"
              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Thoát</span>
            </button>

            <div className="min-w-0">
              <h1 className="text-sm sm:text-xl font-black tracking-tight text-[#382E2B] truncate">
                Hành Trình Ghép Từ
              </h1>
              <p className="text-[10.5px] sm:text-xs font-semibold text-[#6E6259] truncate">
                Chạm 1 Level để xe chạy tới trạm &amp; mở bài ({manifest?.totalLevels || 0} bài · A1→C2)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenCodex}
              data-testid="wc-open-codex"
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#4D6B53]" />
              <span className="hidden xs:inline">Sổ ({totalDiscovered})</span>
              <span className="xs:hidden">{totalDiscovered}</span>
            </button>

            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              aria-label="Nguồn từ điển"
              title="Nguồn từ điển chuẩn"
              className="h-8 sm:h-9 px-2 sm:px-3 rounded-full bg-[#E6F2F7] hover:bg-[#D5E9F2] text-[#1B4F69] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Nguồn từ điển</span>
            </button>

            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="Cách chơi"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-center transition-all cursor-pointer"
            >
              <HelpCircle className="w-4 h-4 text-[#2A7BA0]" />
            </button>
          </div>
        </header>

        {/* ── 3-TAB DASHBOARD SWITCHER (Lộ trình A1–C2 | Săn Word Form | Thử thách hôm nay) ── */}
        <nav
          aria-label="Chế độ chơi Ghép từ"
          className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-[#EFE6D5] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B]"
        >
          {[
            { id: 'roadmap', label: 'Lộ trình A1–C2', shortLabel: 'Lộ trình', icon: MapPin, accent: '#4D6B53' },
            { id: 'wordform', label: 'Săn Word Form', shortLabel: 'Word Form', icon: FlaskConical, accent: '#D98A1C' },
            {
              id: 'daily',
              label: 'Thử thách hôm nay',
              shortLabel: 'Hôm nay',
              icon: CalendarDays,
              accent: '#D95D39',
              badge: dailyStreak > 0 ? `🔥${dailyStreak}` : dailyDateLabel,
            },
          ].map((tabItem) => {
            const TabIcon = tabItem.icon;
            const isActive = activeTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                data-testid={`wc-dash-tab-${tabItem.id}`}
                onClick={() => setActiveTab(tabItem.id)}
                className={`min-h-[40px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 rounded-xl text-[11.5px] sm:text-sm font-black transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  isActive
                    ? 'bg-[#FFFDF9] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B]'
                    : 'text-[#6E6259] hover:text-[#382E2B] hover:bg-[#FFFDF9]/50 border-2 border-transparent'
                }`}
              >
                <TabIcon
                  className="w-4 h-4 shrink-0"
                  style={{ color: isActive ? tabItem.accent : undefined }}
                />
                <span className="hidden sm:inline truncate">{tabItem.label}</span>
                <span className="sm:hidden truncate">{tabItem.shortLabel}</span>
                {tabItem.badge && (
                  <span
                    className={`hidden md:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      dailyStreak > 0
                        ? 'bg-[#D95D39] text-white'
                        : 'bg-[#FDF3DF] text-[#7C4B08] border border-[#382E2B]/20'
                    }`}
                  >
                    {tabItem.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* ── TAB 1: SCENIC WINDING-ROAD MAP + 6 CEFR LEVEL CARDS ── */}
        {activeTab === 'roadmap' && (
        <>
        <section
          ref={mapSectionRef}
          aria-label="Bản đồ lộ trình ghép từ A1 đến C2"
          className="relative rounded-[22px] sm:rounded-[28px] border-[2.5px] border-[#382E2B] shadow-[0_5px_0_#382E2B] sm:shadow-[0_6px_0_#382E2B] overflow-hidden bg-gradient-to-b from-[#FFFDF4] via-[#F4F9E6] to-[#E6F1D1]"
        >
          {/* Live driving status pill */}
          {drivingStageId && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[#FFFDF9]/95 border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold text-[#382E2B] whitespace-nowrap wc-toast-enter">
              <span className="inline-block w-2 h-2 rounded-full bg-[#E06441] animate-ping" />
              <span>
                {carPhase === 'revving'
                  ? 'Nổ máy xuất phát...'
                  : carPhase === 'braking'
                    ? `Đang cập bến Level ${drivingStageId.toUpperCase()}!`
                    : `Đang chạy tới Level ${drivingStageId.toUpperCase()}...`}
              </span>
            </div>
          )}

          <svg
            viewBox={viewBox}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Con đường ngoằn ngoèo với 6 trạm Level A1 đến C2 và chiếc ô tô đang chạy"
          >
            <defs>
              <linearGradient id="wcSkyMeadow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFDF5" />
                <stop offset="40%" stopColor="#F3F9E5" />
                <stop offset="100%" stopColor="#E1EFC6" />
              </linearGradient>
              <linearGradient id="wcTrailGlow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7DC672" />
                <stop offset="50%" stopColor="#F5B841" />
                <stop offset="100%" stopColor="#FF7A59" />
              </linearGradient>
              <linearGradient id="wcCarBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF8E6B" />
                <stop offset="55%" stopColor="#F26844" />
                <stop offset="100%" stopColor="#D94F2E" />
              </linearGradient>
              <linearGradient id="wcCarRoof" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFDF7" />
                <stop offset="100%" stopColor="#F5E8CE" />
              </linearGradient>
              <linearGradient id="wcHeadlightBeam" x1="0" y1="0.5" x2="1" y2="0.5">
                <stop offset="0%" stopColor="#FFF4A3" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#FFF4A3" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* ── BACKDROP SCENERY (Tailored separately for Mobile Portrait vs Desktop Landscape) ── */}
            {isMobile ? (
              <>
                <rect x="0" y="0" width="420" height="620" fill="url(#wcSkyMeadow)" />
                <path d="M 0 120 Q 130 75 260 112 T 420 96 L 420 620 L 0 620 Z" fill="#EDF5DA" opacity="0.82" />
                <path d="M 0 295 Q 150 250 290 292 T 420 278 L 420 620 L 0 620 Z" fill="#E3EFC9" opacity="0.72" />
                <path d="M 0 465 Q 140 430 280 472 T 420 452 L 420 620 L 0 620 Z" fill="#D7E7B8" opacity="0.65" />

                {/* Drifting pastel cloud */}
                <g className="wc-cloud-drift" opacity="0.9">
                  <g transform="translate(155, 36) scale(0.82)">
                    <path
                      d="M -22 8 C -28 8, -32 3, -30 -2 C -29 -7, -23 -9, -18 -8 C -15 -15, -5 -18, 3 -14 C 10 -17, 20 -13, 21 -5 C 27 -5, 31 0, 29 5 C 28 8, 24 8, 20 8 Z"
                      fill="#FFFDF9"
                      stroke="#D6C9B4"
                      strokeWidth="2"
                    />
                  </g>
                </g>

                {/* Cute smiling sun top-left */}
                <g transform="translate(42, 42)">
                  <circle r="18" fill="#FFE694" stroke="#E0A526" strokeWidth="2.2" />
                  <circle cx="-4.5" cy="-2" r="1.9" fill="#7C4B08" />
                  <circle cx="4.5" cy="-2" r="1.9" fill="#7C4B08" />
                  <path d="M -3.8 3.6 Q 0 7.2 3.8 3.6" fill="none" stroke="#7C4B08" strokeWidth="1.7" strokeLinecap="round" />
                </g>

                {/* Mobile pastel trees tucked neatly in curve pockets */}
                <CuteTree x={378} y={562} scale={0.78} crown="#8BC67F" crown2="#A7DA9B" />
                <CuteTree x={36} y={468} scale={0.72} crown="#E9B85B" crown2="#F5CE7A" />
                <CuteTree x={382} y={356} scale={0.76} crown="#7CB872" crown2="#99CF8E" />
                <CuteTree x={36} y={248} scale={0.72} crown="#8AC47E" crown2="#A5D89B" />
                <CuteTree x={384} y={168} scale={0.74} crown="#E8A2B8" crown2="#F5C0D1" />

                {/* Tiny wildflowers */}
                {[
                  [212, 594, '#FF8FA3'],
                  [215, 495, '#FFD166'],
                  [206, 392, '#A0C4FF'],
                  [216, 286, '#FF8FA3'],
                  [205, 178, '#FFD166'],
                ].map(([fx, fy, col], i) => (
                  <g key={i} transform={`translate(${fx}, ${fy})`}>
                    <circle r="3.6" fill={col} />
                    <circle r="1.4" fill="#FFFDF9" />
                  </g>
                ))}

                {/* Cute Storybook Castle near C2 top-right */}
                <g transform="translate(374, 48) scale(0.82)">
                  <rect x="-24" y="4" width="48" height="28" rx="4" fill="#FFF4F8" stroke="#382E2B" strokeWidth="2.4" />
                  <rect x="-28" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.4" />
                  <rect x="14" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.4" />
                  <polygon points="-31,-12 -21,-28 -11,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.4" strokeLinejoin="round" />
                  <polygon points="11,-12 21,-28 31,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.4" strokeLinejoin="round" />
                  <path d="M -8 32 L -8 18 A 8 8 0 0 1 8 18 L 8 32 Z" fill="#8C5332" stroke="#382E2B" strokeWidth="2.2" />
                </g>
              </>
            ) : (
              <>
                <rect x="0" y="0" width="1000" height="470" fill="url(#wcSkyMeadow)" />
                <path d="M 0 135 Q 240 60 500 120 T 1000 105 L 1000 470 L 0 470 Z" fill="#EDF5DA" opacity="0.8" />
                <path d="M 0 285 Q 280 230 560 285 T 1000 265 L 1000 470 L 0 470 Z" fill="#E3EFC9" opacity="0.72" />
                <path d="M 0 395 Q 320 360 660 400 T 1000 380 L 1000 470 L 0 470 Z" fill="#D7E7B8" opacity="0.65" />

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

                <g transform="translate(46, 44)">
                  <circle r="20" fill="#FFE694" stroke="#E0A526" strokeWidth="2.2" />
                  <circle cx="-5" cy="-2" r="2" fill="#7C4B08" />
                  <circle cx="5" cy="-2" r="2" fill="#7C4B08" />
                  <path d="M -4 4 Q 0 8 4 4" fill="none" stroke="#7C4B08" strokeWidth="1.8" strokeLinecap="round" />
                </g>

                <CuteTree x={350} y={425} scale={0.9} crown="#8BC67F" crown2="#A7DA9B" />
                <CuteTree x={685} y={418} scale={0.85} crown="#7CB872" crown2="#99CF8E" />
                <CuteTree x={945} y={335} scale={1.0} crown="#8BC67F" crown2="#A8DB9B" />
                <CuteTree x={58} y={248} scale={0.92} crown="#E9B85B" crown2="#F5CE7A" />
                <CuteTree x={365} y={288} scale={0.72} crown="#8AC47E" crown2="#A5D89B" />
                <CuteTree x={645} y={146} scale={0.78} crown="#7EB876" crown2="#9AD092" />
                <CuteTree x={950} y={170} scale={0.86} crown="#E8A2B8" crown2="#F5C0D1" />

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

                <g transform="translate(936, 56)">
                  <rect x="-24" y="4" width="48" height="28" rx="4" fill="#FFF4F8" stroke="#382E2B" strokeWidth="2.2" />
                  <rect x="-28" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.2" />
                  <rect x="14" y="-12" width="14" height="44" rx="2" fill="#FADAE5" stroke="#382E2B" strokeWidth="2.2" />
                  <polygon points="-31,-12 -21,-28 -11,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.2" strokeLinejoin="round" />
                  <polygon points="11,-12 21,-28 31,-12" fill="#D95884" stroke="#382E2B" strokeWidth="2.2" strokeLinejoin="round" />
                  <path d="M -8 32 L -8 18 A 8 8 0 0 1 8 18 L 8 32 Z" fill="#8C5332" stroke="#382E2B" strokeWidth="2" />
                </g>
              </>
            )}

            {/* ── THE WINDING C1-SMOOTH ROAD ── */}
            {/* Grass shoulder border */}
            <path
              d={roadD}
              fill="none"
              stroke="#C5D9A4"
              strokeWidth={isMobile ? 48 : 58}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Charcoal ink curb outline */}
            <path
              d={roadD}
              fill="none"
              stroke="#382E2B"
              strokeWidth={isMobile ? 36 : 44}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Asphalt roadbed */}
            <path
              d={roadD}
              fill="none"
              stroke="#5C544F"
              strokeWidth={isMobile ? 30 : 37}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Subtle crown highlight */}
            <path
              d={roadD}
              fill="none"
              stroke="#726962"
              strokeWidth={isMobile ? 22 : 29}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Glowing driven-path ribbon right behind the car */}
            {carState.progressLen > 2 && (
              <path
                d={roadD}
                fill="none"
                stroke="url(#wcTrailGlow)"
                strokeWidth={isMobile ? 9.5 : 12}
                strokeLinecap="round"
                strokeDasharray={`${carState.progressLen} ${pathLen + 100}`}
                opacity="0.9"
              />
            )}

            {/* Crisp dashed cream center line (also serves as measured pathRef!) */}
            <path
              ref={roadPathRef}
              d={roadD}
              fill="none"
              stroke="#FFF6DF"
              strokeWidth={isMobile ? 2.8 : 3.5}
              strokeLinecap="round"
              strokeDasharray={isMobile ? '11 11' : '14 14'}
            />

            {/* Start Gate Flag */}
            <g transform={isMobile ? 'translate(58, 566)' : 'translate(56, 396)'}>
              <line x1="-16" y1="12" x2="-16" y2="-30" stroke="#382E2B" strokeWidth="2.8" strokeLinecap="round" />
              <path
                d="M -16 -30 L 10 -23 L -16 -14 Z"
                fill="#5A9A5E"
                stroke="#382E2B"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect x="-34" y="16" width="68" height="21" rx="10.5" fill="#FFFDF9" stroke="#382E2B" strokeWidth="2" />
              <text x="0" y="30" textAnchor="middle" fontSize="9.8" fontWeight="800" fill="#382E2B">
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

              const desktopLabelAbove = st.id !== 'b2';
              const mobOff = MOBILE_PIN_OFFSET[st.id] || { dx: 0, dy: -44 };
              const pinDx = isMobile ? mobOff.dx : 0;
              const pinDy = isMobile ? mobOff.dy : desktopLabelAbove ? -46 : 48;
              const badgeW = isMobile ? 96 : 112;
              const badgeH = isMobile ? 35 : 40;

              return (
                <g
                  key={st.id}
                  transform={`translate(${coord.x}, ${coord.y})`}
                  onClick={() => handleSelectRoute(st)}
                  onMouseEnter={() => onPrefetchStage?.(st.id, st.hash)}
                  className="cursor-pointer"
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
                  {isTarget && (
                    <circle r={isMobile ? 22 : 26} fill={style.accent} opacity="0.3" className="wc-station-pulse" />
                  )}

                  {/* Road checkpoint dot */}
                  <circle
                    r={isMobile ? 9.5 : 11}
                    fill={allDone ? '#5A9A5E' : style.pillBg}
                    stroke="#382E2B"
                    strokeWidth="2.6"
                  />
                  <circle r={isMobile ? 4 : 4.5} fill={allDone ? '#FFFDF9' : style.accent} />

                  {/* Dashed stem to station signboard */}
                  <line
                    x1="0"
                    y1={pinDy < 0 ? -9 : 9}
                    x2={pinDx}
                    y2={pinDy < 0 ? pinDy + badgeH / 2 : pinDy - badgeH / 2}
                    stroke="#382E2B"
                    strokeWidth="2.2"
                    strokeDasharray="3 3"
                  />

                  {/* Cute 3D pastel CEFR milestone badge */}
                  <g
                    transform={`translate(${pinDx}, ${pinDy})`}
                    className={arrivedStageId === st.id ? 'wc-station-bounce' : ''}
                  >
                    <rect
                      x={-badgeW / 2}
                      y={-badgeH / 2}
                      width={badgeW}
                      height={badgeH}
                      rx="14"
                      fill="#382E2B"
                      transform="translate(0, 3.5)"
                    />
                    <rect
                      x={-badgeW / 2}
                      y={-badgeH / 2}
                      width={badgeW}
                      height={badgeH}
                      rx="14"
                      fill={isTarget ? style.accent : style.pillBg}
                      stroke="#382E2B"
                      strokeWidth="2.3"
                    />
                    <text
                      x="0"
                      y={isMobile ? -1.5 : -2}
                      textAnchor="middle"
                      fontSize={isMobile ? '12' : '13.5'}
                      fontWeight="900"
                      fill={isTarget ? '#FFFFFF' : style.text}
                    >
                      {style.emoji} Level {st.cefr}
                    </text>
                    <text
                      x="0"
                      y={isMobile ? 11.5 : 13}
                      textAnchor="middle"
                      fontSize={isMobile ? '8.8' : '9.5'}
                      fontWeight="800"
                      fill={isTarget ? 'rgba(255,255,255,0.94)' : '#5E534A'}
                    >
                      {allDone ? 'Hoàn thành ✓' : `${doneCount}/${st.levelCount} bài`}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* ── LIVE WORLD-SPACE EXHAUST SMOKE PUFFS BEHIND THE CAR ── */}
            {exhaustPuffs.map((puff) => (
              <g key={puff.id} transform={`translate(${puff.x}, ${puff.y})`} style={{ pointerEvents: 'none' }}>
                <circle
                  r={puff.r}
                  fill="#FFFDF9"
                  stroke="#382E2B"
                  strokeWidth="1.2"
                  className="wc-puff-float"
                />
              </g>
            ))}

            {/* ── REALISTIC ANIMATED CUTE CAR DRIVING ALONG THE CURVES ── */}
            <g
              transform={`translate(${carState.x}, ${carState.y}) rotate(${carState.angle}) scale(${carState.flipX ? -1 : 1}, 1)`}
              style={{ pointerEvents: 'none' }}
            >
              <CuteCarSvg
                phase={carPhase}
                wheelAngle={carState.wheelAngle}
                scale={isMobile ? 0.88 : 1.05}
              />
            </g>
          </svg>
        </section>

        {/* ── BOTTOM CEFR ROUTE SELECTOR DOCK (Click any level -> car drives from Start -> opens stage!) ── */}
        <section aria-label="Danh sách 6 lộ trình theo cấp độ từ vựng CEFR" className="pb-2">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-[11px] sm:text-sm font-extrabold uppercase tracking-wider text-[#6E6259] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D95D39]" />
              Chọn lộ trình theo cấp độ từ (A1 → C2)
            </h2>
            <span className="text-[10.5px] sm:text-[11px] font-bold text-[#6E6259]">
              {manifest?.totalLevels || 0} bài học
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5">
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
                  className={`group text-left rounded-2xl border-2 border-[#382E2B] p-2.5 sm:p-3 transition-all cursor-pointer flex flex-col justify-between gap-1.5 sm:gap-2 ${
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
                      <span className="text-[10px] sm:text-[10.5px] font-extrabold text-[#5E534A] tabular-nums">
                        {doneCount}/{st.levelCount}
                      </span>
                    </div>

                    <p
                      className="text-xs sm:text-[13px] font-black mt-1.5 sm:mt-2 leading-tight"
                      style={{ color: style.text }}
                    >
                      {st.title.replace(/^Level [A-Z0-9]+ — /, '')}
                    </p>
                    <p className="text-[10px] sm:text-[10.5px] font-semibold text-[#5E534A] mt-0.5 sm:mt-1 line-clamp-2 leading-snug">
                      {st.subtitle}
                    </p>
                  </div>

                  <div className="space-y-1 pt-0.5">
                    <div className="h-1.5 sm:h-2 w-full rounded-full bg-white/80 border border-[#382E2B]/25 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(pct, doneCount > 0 ? 12 : 0)}%`,
                          backgroundColor: style.accent,
                        }}
                      />
                    </div>
                    <div
                      className="flex items-center justify-between text-[10px] sm:text-[10.5px] font-extrabold"
                      style={{ color: style.text }}
                    >
                      <span>{isDrivingHere ? 'Xe đang chạy...' : 'Lái xe tới trạm'}</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
        </>
        )}

        {/* ── TAB 2: SĂN WORD FORM (12 High-Yield Word Family Alchemy Labs grouped A1 -> C2) ── */}
        {activeTab === 'wordform' && (
          <section
            aria-label="Danh sách 12 xưởng Săn Word Form A1 đến C2"
            data-testid="wc-tab-panel-wordform"
            className="space-y-4 pb-4"
          >
            <div className="rounded-3xl bg-gradient-to-r from-[#FFF9EB] via-[#FFFDF7] to-[#F3F9F4] border-2 border-[#382E2B] shadow-[0_4px_0_#382E2B] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#7C4B08]">
                  <FlaskConical className="w-4 h-4 text-[#D98A1C]" />
                  Săn Word Form · Chế độ ghép tự do
                </div>
                <p className="text-xs sm:text-sm font-bold text-[#382E2B] mt-1">
                  Chọn 1 xưởng bên dưới để tự do phối gốc từ &amp; tiền/hậu tố, săn trọn bộ Word Form chuẩn từ điển!
                </p>
              </div>
              <span className="shrink-0 px-3 py-1 rounded-full bg-[#FFFDF9] border-2 border-[#382E2B] text-xs font-black text-[#382E2B]">
                12 Xưởng · A1 → C2
              </span>
            </div>

            {labsLoading && Object.keys(allStagePacks).length === 0 ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-[#6E6259]">
                <Loader2 className="w-8 h-8 animate-spin text-[#D98A1C]" />
                <p className="text-sm font-bold">Đang mở 12 xưởng Săn Word Form...</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {stages.map((st) => {
                  const style = STAGE_STYLES[st.id] || STAGE_STYLES.a1;
                  const pack = allStagePacks[st.id];
                  const labs = pack?.sandboxPacks || [];
                  return (
                    <div
                      key={st.id}
                      className="rounded-3xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_4px_0_#382E2B] p-3.5 sm:p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black border border-[#382E2B]/25 shrink-0"
                            style={{ backgroundColor: style.pillBg, color: style.text }}
                          >
                            <span>{style.emoji}</span>
                            <span>Level {st.cefr}</span>
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-[#382E2B] truncate">
                            {st.title.replace(/^Level [A-Z0-9]+ — /, '')}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[#6E6259] shrink-0">
                          {labs.length} xưởng
                        </span>
                      </div>

                      {labs.length === 0 ? (
                        <div className="py-3 flex items-center gap-2 text-xs font-semibold text-[#6E6259]">
                          <Loader2 className="w-4 h-4 animate-spin text-[#D98A1C]" />
                          Đang tải xưởng Level {st.cefr}...
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {labs.map((sb) => {
                            const rIds = Array.isArray(sb.ruleIds) ? sb.ruleIds : [];
                            const found = rIds.filter((id) => discoveredSet.has(id)).length;
                            const pct = rIds.length ? Math.round((found / rIds.length) * 100) : 0;
                            const allFound = rIds.length > 0 && found >= rIds.length;
                            return (
                              <button
                                key={sb.id}
                                type="button"
                                data-testid={`wc-wf-lab-${sb.id}`}
                                onClick={() => onStartSandbox?.(pack, sb.id)}
                                style={{ background: allFound ? '#EAF1EC' : style.cardBg }}
                                className="group text-left rounded-2xl border-2 border-[#382E2B] p-3 shadow-[0_3px_0_#382E2B] hover:-translate-y-0.5 hover:shadow-[0_5px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] transition-all cursor-pointer flex flex-col justify-between gap-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-black text-[#382E2B] truncate">
                                      {sb.title}
                                    </p>
                                    <p className="text-[11px] font-semibold text-[#5E534A] mt-0.5 line-clamp-1">
                                      {sb.subtitle}
                                    </p>
                                  </div>
                                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#382E2B]/25 text-[11px] font-black text-[#382E2B] tabular-nums">
                                    {found}/{rIds.length} từ
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-2 rounded-full bg-white/80 border border-[#382E2B]/20 overflow-hidden">
                                    <div
                                      className="h-full rounded-full transition-all duration-300"
                                      style={{
                                        width: `${Math.max(pct, found > 0 ? 12 : 0)}%`,
                                        backgroundColor: allFound ? '#4D6B53' : style.accent,
                                      }}
                                    />
                                  </div>
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[11px] font-black shrink-0"
                                    style={{ color: style.text }}
                                  >
                                    {allFound ? 'Săn lại' : 'Vào săn'}
                                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ── TAB 3: THỬ THÁCH HÔM NAY (4-Tier Escalating A1->C2 Daily Run) ── */}
        {activeTab === 'daily' && (
          <section
            aria-label="Thử thách ghép từ hôm nay"
            data-testid="wc-tab-panel-daily"
            className="pb-4"
          >
            <div className="rounded-[28px] bg-gradient-to-br from-[#FFFBF0] via-[#FFFDF9] to-[#FCECE6] border-[2.5px] border-[#382E2B] shadow-[0_6px_0_#382E2B] p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF3DF] border-2 border-[#382E2B] text-xs font-black text-[#7C4B08]">
                      <CalendarDays className="w-3.5 h-3.5" />
                      Thử thách hôm nay {dailyDateLabel ? `· ${dailyDateLabel}` : ''}
                    </span>
                    {dailyStreak > 0 && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#D95D39] border-2 border-[#382E2B] text-xs font-black text-white">
                        🔥 Chuỗi {dailyStreak} ngày
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#382E2B] pt-1">
                    4 Chặng Leo Thang A1 → C2
                  </h2>
                  <p className="text-xs sm:text-sm font-semibold text-[#5E534A] max-w-xl">
                    Mỗi ngày vào 00:00 sẽ mở 1 bộ đề chung cho toàn bộ người học HiVocab. Vượt qua cả 4 chặng để giữ chuỗi 🔥 Streak và khoe bảng kết quả!
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onStartDaily}
                  disabled={dailyLoading}
                  data-testid="wc-daily-challenge-btn"
                  className="h-12 px-5 sm:px-6 rounded-2xl bg-[#D95D39] hover:bg-[#C24D2B] text-white border-2 border-[#382E2B] shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center justify-center gap-2 text-sm sm:text-base font-black transition-all cursor-pointer disabled:opacity-65 w-full sm:w-auto"
                >
                  {dailyLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Đang chuẩn bị 4 chặng...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5 fill-current" />
                      <span>Bắt đầu Thử thách hôm nay</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  {
                    step: 'Chặng 1',
                    level: 'Level A1 – A2',
                    title: 'Khởi động',
                    desc: 'Biến hình từ & từ ghép cơ bản làm nóng tay',
                    style: STAGE_STYLES.a1,
                  },
                  {
                    step: 'Chặng 2',
                    level: 'Level B1',
                    title: 'Tăng tốc',
                    desc: 'Gia đình từ 4 từ loại & cụm động từ thông dụng',
                    style: STAGE_STYLES.b1,
                  },
                  {
                    step: 'Chặng 3',
                    level: 'Level B2',
                    title: 'Vượt đèo',
                    desc: 'Đồng hóa âm im-/il-/ir- & Collocation bản xứ',
                    style: STAGE_STYLES.b2,
                  },
                  {
                    step: 'Chặng 4',
                    level: 'Level C1 – C2',
                    title: 'Chốt hạ',
                    desc: 'Từ vựng học thuật nâng cao & thành ngữ',
                    style: STAGE_STYLES.c2,
                  },
                ].map((tier, idx) => (
                  <div
                    key={tier.step}
                    style={{ background: tier.style.cardBg }}
                    className="rounded-2xl border-2 border-[#382E2B] p-3.5 shadow-[0_3px_0_#382E2B] flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-[#5E534A]">
                        {tier.step}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#382E2B]/20 text-[10.5px] font-black"
                        style={{ color: tier.style.text }}
                      >
                        {tier.style.emoji} {tier.level}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-black" style={{ color: tier.style.text }}>
                        {idx + 1}. {tier.title}
                      </p>
                      <p className="text-xs font-semibold text-[#5E534A] mt-0.5 leading-snug">
                        {tier.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* ── STAGE LESSON DRAWER MODAL (Opens smoothly right after the car parks at the station!) ── */}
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
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7C4B08]">
                  <FlaskConical className="w-3.5 h-3.5 text-[#D98A1C]" />
                  Săn Word Form · Level {activeDrawerMeta?.cefr}
                </span>
                <span className="text-[10.5px] font-semibold text-[#6E6259]">
                  Ghép tự do khám phá trọn bộ Word Form
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {drawerPack.sandboxPacks.map((sb) => {
                  const totalIds = sb.ruleIds || [];
                  const found = totalIds.filter((id) => discoveredSet.has(id)).length;
                  const allFound = totalIds.length > 0 && found >= totalIds.length;
                  return (
                    <button
                      key={sb.id}
                      type="button"
                      data-testid={`wc-stage-lab-${sb.id}`}
                      onClick={() => {
                        setDrawerStageId(null);
                        onStartSandbox?.(drawerPack, sb.id);
                      }}
                      className={`text-left px-3 py-2 rounded-xl border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] active:translate-y-[2px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        allFound
                          ? 'bg-[#EAF1EC] hover:bg-[#DFECE2] text-[#283C2C]'
                          : 'bg-[#FDF3DF] hover:bg-[#FCE7B8] text-[#693F06]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{sb.title}</p>
                        <p className="text-[10.5px] font-semibold opacity-80 truncate">{sb.subtitle}</p>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#382E2B]/25 text-[10.5px] font-black tabular-nums">
                        {found}/{totalIds.length} từ
                      </span>
                    </button>
                  );
                })}
              </div>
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
