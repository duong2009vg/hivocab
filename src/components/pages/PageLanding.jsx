// src/components/pages/PageLanding.jsx
// Minimalist Cozy Crayon Landing Page — Borderless Header + Scroll-Reveal Feature Journey
import { useState, useEffect, useRef } from 'react';
import { useRoute } from '../../router/RouteContext.jsx';
import { useModal } from '../../context/ModalContext.jsx';
import { useLandingLang } from '../../context/LandingLangContext.jsx';
import LanguageSwitcher from '../common/LanguageSwitcher.jsx';
import LandingShowcaseSection from '../landing/LandingShowcaseSection.jsx';
import CrayonPopReveal from '../landing/CrayonPopReveal.jsx';
import '../../styles/crayon-landing.css';
import {
  ArrowRight,
  ChevronDown,
  Crown,
  FileText,
  Gift,
  Shield,
  Sparkles,
} from 'lucide-react';

let cachedWavingBlob = null;
let wavingBlobPromise = null;

function loadWavingMascotBlob() {
  if (cachedWavingBlob) return Promise.resolve(cachedWavingBlob);
  if (!wavingBlobPromise) {
    wavingBlobPromise = fetch('/mascot/mascot_waving.webp')
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob) cachedWavingBlob = blob;
        return blob;
      })
      .catch(() => null);
  }
  return wavingBlobPromise;
}

function LandingWavingMascot({ playKey, playing, alt }) {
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

    if (!playing) {
      const oldUrl = activeUrlRef.current;
      activeUrlRef.current = null;
      setAnimState({ src: null, decoded: false });
      revokeDelayed(oldUrl);
      return undefined;
    }

    let cancelled = false;
    loadWavingMascotBlob().then((blob) => {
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
  }, [playing, playKey]);

  return (
    <span className="relative inline-block w-full h-full">
      <img
        src="/mascot/mascot_waving_static.webp"
        alt={alt}
        width={208}
        height={208}
        decoding="sync"
        fetchPriority="high"
        draggable={false}
        className="w-full h-full object-contain drop-shadow-xs select-none pointer-events-none"
        onError={(e) => {
          e.currentTarget.src = '/mascot/mascot_waving.png';
        }}
      />
      {animState.src && (
        <img
          src={animState.src}
          alt=""
          aria-hidden="true"
          width={208}
          height={208}
          decoding="sync"
          draggable={false}
          onLoad={() => setAnimState((prev) => (prev.src === animState.src ? { ...prev, decoded: true } : prev))}
          className={`absolute inset-0 w-full h-full object-contain drop-shadow-xs select-none pointer-events-none transition-opacity duration-75 ${
            animState.decoded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </span>
  );
}

function useCountUp(end, duration = 1400, delay = 0) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let animationFrameId = null;
    let startTime = null;

    const timer = setTimeout(() => {
      const step = (timestamp) => {
        if (!startTime) startTime = timestamp;
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 4);
        setCount(Math.floor(ease * end));

        if (progress < 1) {
          animationFrameId = requestAnimationFrame(step);
        } else {
          setCount(end);
        }
      };
      animationFrameId = requestAnimationFrame(step);
    }, delay);

    return () => {
      clearTimeout(timer);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [end, duration, delay]);

  return count;
}

const formatNumber = (num) => num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function PageLanding() {
  const { navigateTo } = useRoute();
  const { openModal } = useModal();
  const { isEn } = useLandingLang();

  const vocabCount = useCountUp(84370, 1400, 100);
  const studioCount = useCountUp(300, 1200, 300);
  const examCount = useCountUp(48, 1100, 450);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [tigerTapIdx, setTigerTapIdx] = useState(0);
  const [tigerPlaying, setTigerPlaying] = useState(true);
  const [tigerPlayKey, setTigerPlayKey] = useState(0);

  // Play waving animation on mount & replay periodically so Bé Hổ feels alive
  useEffect(() => {
    setTigerPlaying(true);
    const stopTimer = setTimeout(() => setTigerPlaying(false), 2100);
    return () => clearTimeout(stopTimer);
  }, [tigerPlayKey]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTigerPlayKey((k) => k + 1);
    }, 5500);
    return () => clearInterval(interval);
  }, []);

  const triggerTigerWave = () => {
    setTigerTapIdx((i) => (i + 1) % tigerLines.length);
    setTigerPlayKey((k) => k + 1);
  };

  const tigerLines = isEn
    ? [
        '15 minutes a day — zero stress, real progress.',
        'Tap "View Pricing" to claim 2 months Pro free!',
        'Scroll down to test AI phoneme grading & Battle!',
      ]
    : [
        '15 phút mỗi ngày — nhớ sâu, nói chuẩn, học vui.',
        'Mở Bảng giá để nhận 2 tháng Pro miễn phí nha!',
        'Lướt xuống thử chạm soi lỗi âm vị AI & xem ulti!',
      ];

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const scrollToShowcase = () => {
    const el = document.getElementById('landing-showcase');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigateTo('features');
    }
  };

  return (
    <div
      id="page-landing"
      className="page active min-h-screen overflow-x-clip font-nunito text-[#382E2B] bg-[#FAF5EB] relative flex flex-col justify-between selection:bg-[#EBDDC8] selection:text-[#382E2B]"
    >
      {/* Hidden SVG filter for authentic wax-crayon underline */}
      <svg aria-hidden="true" className="absolute w-0 h-0 overflow-hidden pointer-events-none">
        <defs>
          <filter id="crayon-wax-stroke" x="-10%" y="-20%" width="120%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {/* ── HEADER HÒA NỀN (KHÔNG VIÊN THUỐC TRẮNG) ── */}
      <header className="sticky top-0 z-40 w-full px-4 sm:px-8 lg:px-12 xl:px-16 py-3 sm:py-3.5 bg-[#FAF5EB]/92 backdrop-blur-md border-b border-[#E3D7C5]/80 transition-all">
        <div className="max-w-[1280px] mx-auto flex items-center justify-between gap-3">
          {/* Logo */}
          <button
            type="button"
            onClick={() => navigateTo('landing')}
            className="flex items-center gap-2 cursor-pointer select-none group shrink-0"
            title="HiVocab"
          >
            <img
              src="/logo-hi-transparent.png"
              alt="HiVocab Logo"
              width={44}
              height={44}
              decoding="async"
              className="w-9 h-9 sm:w-11 sm:h-11 object-contain transition-transform group-hover:scale-105"
              onError={(e) => {
                e.currentTarget.src = '/mascot/mascot_cozy.png';
              }}
            />
            <span className="crayon-heading font-extrabold text-lg sm:text-xl text-[#382E2B] tracking-tight hidden xs:inline">
              HiVocab
            </span>
          </button>

          {/* Borderless Desktop Navigation Links blended into #FAF5EB */}
          <nav
            aria-label="Điều hướng trang giới thiệu"
            className="hidden md:flex items-center gap-7 lg:gap-8"
          >
            <button
              type="button"
              onClick={scrollToShowcase}
              className="crayon-nav-link text-sm font-extrabold text-[#5E5147] hover:text-[#382E2B] cursor-pointer"
            >
              {isEn ? 'Features' : 'Tính năng'}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('word-craft')}
              className="crayon-nav-link text-sm font-extrabold text-[#4D6B53] hover:text-[#283C2C] cursor-pointer inline-flex items-center gap-1"
            >
              <span>{isEn ? 'Word Craft' : 'Ghép từ'}</span>
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#FCECE6] text-[#D95D39] border border-[#D95D39]/35 leading-none">
                {isEn ? 'Free' : 'Mới'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openModal('pricingModal')}
              className="crayon-nav-link text-sm font-extrabold text-[#D95D39] hover:text-[#B94624] cursor-pointer"
            >
              {isEn ? 'Pricing' : 'Bảng giá'}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('reviews')}
              className="crayon-nav-link text-sm font-extrabold text-[#5E5147] hover:text-[#382E2B] cursor-pointer"
            >
              {isEn ? 'Reviews' : 'Đánh giá'}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('faq')}
              className="crayon-nav-link text-sm font-extrabold text-[#5E5147] hover:text-[#382E2B] cursor-pointer"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => navigateTo('support')}
              className="crayon-nav-link text-sm font-extrabold text-[#5E5147] hover:text-[#382E2B] cursor-pointer"
            >
              {isEn ? 'Support' : 'Hỗ trợ'}
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <LanguageSwitcher compact className="sm:hidden" />
            <LanguageSwitcher className="hidden sm:inline-flex" />

            <button
              type="button"
              onClick={() => navigateTo('login')}
              className="crayon-nav-link text-xs sm:text-sm font-extrabold text-[#382E2B] hover:text-[#D95D39] cursor-pointer whitespace-nowrap px-1 py-1.5"
            >
              {isEn ? 'Log in' : 'Đăng nhập'}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="px-4 sm:px-5 min-h-[38px] sm:min-h-[40px] text-xs sm:text-sm font-black rounded-full bg-[#D95D39] hover:bg-[#C44D2B] text-white border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
            >
              {isEn ? 'Get Started' : 'Bắt đầu'}
            </button>
          </div>
        </div>
        {/* Live Cozy Crayon scroll progress bar */}
        <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-transparent overflow-hidden pointer-events-none" aria-hidden="true">
          <div
            className="h-full bg-gradient-to-r from-[#D95D39] via-[#F4B41A] to-[#4D6B53] transition-[width] duration-75"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </header>

      {/* ── MAIN LANDING BODY ── */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 lg:px-10 pt-8 sm:pt-14 pb-16 sm:pb-24">
        {/* ── HERO TỐI GIẢN ── */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-5 text-left">
            <div className="crayon-hero-pop inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFE8C2] border border-[#382E2B]/30 text-[11px] sm:text-xs font-black text-[#8C5311]">
              <Gift className="w-3.5 h-3.5 text-[#D95D39] shrink-0" />
              <span>
                {isEn
                  ? 'Free 2-month Pro gift for new accounts'
                  : 'Tặng ngay 2 tháng Pro miễn phí cho thành viên mới'}
              </span>
            </div>

            <h1
              className="crayon-hero-pop crayon-heading font-extrabold text-3xl sm:text-5xl lg:text-[52px] text-[#382E2B] leading-[1.18]"
              style={{ '--cr-delay': '40ms' }}
            >
              {isEn ? (
                <>
                  Master English the{' '}
                  <span className="crayon-wax-word crayon-marker-highlight text-[#D95D39] relative inline-block">
                    joyful way
                    <svg
                      aria-hidden="true"
                      className="absolute -bottom-2 left-0 w-full h-3.5 text-[#F4B41A] pointer-events-none overflow-visible"
                      viewBox="0 0 240 22"
                      preserveAspectRatio="none"
                      fill="none"
                      style={{ filter: 'url(#crayon-wax-stroke)' }}
                    >
                      <path
                        d="M3 15 C 58 6, 154 5, 237 13"
                        stroke="currentColor"
                        strokeWidth="6"
                        strokeLinecap="round"
                        className="crayon-draw-path"
                      />
                    </svg>
                  </span>{' '}
                  every day.
                </>
              ) : (
                <>
                  Học tiếng Anh{' '}
                  <span className="crayon-wax-word crayon-marker-highlight text-[#D95D39] relative inline-block">
                    dễ nhớ hơn
                    <svg
                      aria-hidden="true"
                      className="absolute -bottom-2 left-0 w-full h-3.5 text-[#F4B41A] pointer-events-none overflow-visible"
                      viewBox="0 0 240 22"
                      preserveAspectRatio="none"
                      fill="none"
                      style={{ filter: 'url(#crayon-wax-stroke)' }}
                    >
                      <path
                        d="M3 15 C 58 6, 154 5, 237 13"
                        stroke="currentColor"
                        strokeWidth="6"
                        strokeLinecap="round"
                        className="crayon-draw-path"
                      />
                    </svg>
                  </span>{' '}
                  mỗi ngày.
                </>
              )}
            </h1>

            <p
              className="crayon-hero-pop text-sm sm:text-lg font-semibold text-[#6E6259] max-w-xl leading-relaxed"
              style={{ '--cr-delay': '90ms' }}
            >
              {isEn
                ? 'FSRS-6 vocabulary, 300+ Shadowing & Dictation videos with AI phoneme grading, PvP games & THPT exams.'
                : 'Bộ từ vựng FSRS-6, 300+ video Shadowing & Dictation chấm lỗi từng âm vị AI, game đấu từ và luyện đề THPT.'}
            </p>

            <div
              className="crayon-hero-pop flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
              style={{ '--cr-delay': '130ms' }}
            >
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="crayon-heading min-h-[48px] px-7 py-3 rounded-full bg-[#D95D39] hover:bg-[#C44D2B] text-white font-extrabold text-sm sm:text-base border-2 border-[#382E2B] shadow-[0_4px_0px_#382E2B] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>{isEn ? 'Start Learning Free' : 'Bắt đầu học miễn phí'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => openModal('pricingModal')}
                className="crayon-heading min-h-[48px] px-6 py-3 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] font-extrabold text-sm sm:text-base border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Crown className="w-4 h-4 text-[#D98A1C] shrink-0" />
                <span>{isEn ? 'View Pricing' : 'Xem bảng giá'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('word-craft')}
                className="crayon-heading min-h-[48px] px-5 py-3 rounded-full bg-[#EAF1EC] hover:bg-[#DCE8E0] text-[#283C2C] font-extrabold text-sm sm:text-base border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[#4D6B53] shrink-0" />
                <span>{isEn ? 'Play Word Craft' : 'Chơi thử Ghép từ'}</span>
              </button>
            </div>

            {/* Clean inline real stats */}
            <div
              className="crayon-hero-pop flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs sm:text-sm font-extrabold text-[#6E6259] tabular-nums"
              style={{ '--cr-delay': '170ms' }}
            >
              <span>
                <strong className="text-[#382E2B]">{formatNumber(vocabCount)}+</strong>{' '}
                {isEn ? 'words' : 'từ vựng'}
              </span>
              <span>
                <strong className="text-[#382E2B]">{studioCount}+</strong>{' '}
                {isEn ? 'Shadowing & Dictation videos' : 'video Shadowing & Dictation'}
              </span>
              <span>
                <strong className="text-[#382E2B]">{examCount}</strong>{' '}
                {isEn ? 'THPT exams' : 'đề thi THPT'}
              </span>
            </div>
          </div>

          {/* Right: Interactive Waving Bé Hổ Churbito Card with Cozy Crayon Botanicals */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[350px] sm:max-w-[390px]">
              {/* Decorative floating speech bubble */}
              <div
                aria-hidden="true"
                className="crayon-float-slow absolute -top-4 -right-2 sm:-right-4 z-20 px-3.5 py-1.5 rounded-full bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[2px_3px_0px_#382E2B] text-xs font-black text-[#D95D39] inline-flex items-center gap-1.5 select-none pointer-events-none"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#F4B41A] fill-[#F4B41A]" />
                <span>{isEn ? 'Hi there!' : 'Chào bạn học!'}</span>
              </div>

              {/* Floating botanical leaf sticker bottom-left */}
              <div
                aria-hidden="true"
                className="crayon-float-alt hidden sm:flex absolute -bottom-3 -left-4 z-20 px-3 py-1 rounded-full bg-[#E8F1E8] border-2 border-[#382E2B] shadow-[2px_2.5px_0px_#382E2B] text-[11px] font-black text-[#2C4F20] select-none pointer-events-none"
              >
                {isEn ? 'Tap me to wave!' : 'Chạm để vẫy tay!'}
              </div>

              <button
                type="button"
                onClick={triggerTigerWave}
                onMouseEnter={() => setTigerPlayKey((k) => k + 1)}
                className="crayon-hero-pop crayon-card-interactive relative w-full rounded-[32px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[5px_6px_0px_#382E2B] p-5 sm:p-6 text-center space-y-3 cursor-pointer group overflow-hidden"
                style={{ '--cr-delay': '110ms' }}
                title={isEn ? 'Tap Churbito to wave!' : 'Chạm vào Bé Hổ để vẫy tay chào!'}
              >
                {/* Botanical Cozy Crayon Corner Leaves & Blossoms (Top-Left) */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 110 110"
                  className="pointer-events-none absolute -top-2 -left-2 w-24 h-24 opacity-95 select-none"
                  fill="none"
                >
                  <path d="M12 68 C 22 44, 42 26, 68 18" stroke="#382E2B" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M26 52 C 12 42, 10 24, 24 22 C 34 26, 36 42, 26 52 Z" fill="#6F9375" stroke="#382E2B" strokeWidth="2" />
                  <path d="M44 35 C 34 20, 42 6, 56 12 C 62 20, 56 32, 44 35 Z" fill="#4D6B53" stroke="#382E2B" strokeWidth="2" />
                  <path d="M42 40 C 56 34, 72 38, 68 50 C 58 54, 46 48, 42 40 Z" fill="#8FB392" stroke="#382E2B" strokeWidth="2" />
                  {/* Tiny cozy marigold blossom */}
                  <circle cx="22" cy="76" r="5" fill="#F4B41A" stroke="#382E2B" strokeWidth="1.8" />
                  <circle cx="22" cy="76" r="1.8" fill="#D95D39" />
                  <circle cx="76" cy="22" r="3.5" fill="#D95D39" stroke="#382E2B" strokeWidth="1.5" />
                </svg>

                {/* Botanical Cozy Crayon Corner Leaves & Blossoms (Bottom-Right) */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 110 110"
                  className="pointer-events-none absolute -bottom-2 -right-2 w-24 h-24 opacity-95 select-none rotate-180"
                  fill="none"
                >
                  <path d="M12 68 C 22 44, 42 26, 68 18" stroke="#382E2B" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M26 52 C 12 42, 10 24, 24 22 C 34 26, 36 42, 26 52 Z" fill="#8FB392" stroke="#382E2B" strokeWidth="2" />
                  <path d="M44 35 C 34 20, 42 6, 56 12 C 62 20, 56 32, 44 35 Z" fill="#4D6B53" stroke="#382E2B" strokeWidth="2" />
                  <circle cx="74" cy="24" r="4.8" fill="#F4B41A" stroke="#382E2B" strokeWidth="1.8" />
                  <circle cx="74" cy="24" r="1.6" fill="#D95D39" />
                </svg>

                {/* Sunlit Cozy Frame with Animated Waving Bé Hổ */}
                <div
                  className="relative w-48 h-48 sm:w-56 sm:h-56 mx-auto rounded-[28px] border-2 border-[#E6D4B8] flex items-center justify-center p-3 overflow-hidden"
                  style={{
                    background: 'radial-gradient(circle at 50% 45%, #FFF4D2 0%, #FAF5EB 72%)',
                  }}
                >
                  {/* Twinkling crayon stars inside frame */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="crayon-float-slow pointer-events-none absolute top-3 left-3 w-5 h-5 text-[#F4B41A]"
                    fill="currentColor"
                  >
                    <path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z" stroke="#382E2B" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="crayon-float-alt pointer-events-none absolute bottom-3 right-3 w-4 h-4 text-[#D95D39]"
                    fill="currentColor"
                  >
                    <path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z" stroke="#382E2B" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 right-5 w-2.5 h-2.5 rounded-full bg-[#6F9375]/70 border border-[#382E2B]/50"
                  />

                  <div className="w-full h-full transition-transform duration-300 group-hover:scale-105 group-active:scale-95">
                    <LandingWavingMascot
                      playing={tigerPlaying}
                      playKey={tigerPlayKey}
                      alt="Bé Hổ Churbito vẫy tay chào"
                    />
                  </div>
                </div>

                <div className="relative z-10 space-y-1">
                  <h2 className="crayon-heading font-extrabold text-xl text-[#382E2B]">
                    {isEn ? 'Churbito the Tiger' : 'Bé Hổ Churbito'}
                  </h2>
                  <p
                    key={tigerTapIdx}
                    className="crayon-tab-pop text-xs sm:text-sm font-semibold text-[#6E6259] min-h-[2.5rem] flex items-center justify-center px-2"
                  >
                    {tigerLines[tigerTapIdx]}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Subtle interactive scroll cue */}
        <div className="flex justify-center mt-8 sm:mt-10">
          <button
            type="button"
            onClick={scrollToShowcase}
            className="crayon-scroll-cue inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFFDF9] border border-[#E3D7C5] text-xs font-extrabold text-[#6E6259] hover:text-[#382E2B] hover:border-[#382E2B] transition-colors cursor-pointer"
          >
            <span>{isEn ? 'Scroll to explore features' : 'Lướt xuống khám phá tính năng'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#D95D39]" />
          </button>
        </div>

        {/* ── SCROLL-REVEAL FULL FEATURE JOURNEY (NO HIDDEN TABS) ── */}
        <LandingShowcaseSection isEn={isEn} navigateTo={navigateTo} />

        {/* ── COMPACT FINAL CTA BANNER ── */}
        <section className="mt-20 sm:mt-28">
          <CrayonPopReveal variant="up">
            <div className="w-full rounded-[30px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[4px_5px_0px_#382E2B] p-6 sm:p-9 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div className="w-20 h-20 rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-2 shrink-0 flex items-center justify-center">
                  <img
                    src="/mascot/mascot_celebrating.png"
                    alt="Bé Hổ Churbito ăn mừng"
                    width={80}
                    height={80}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-contain mix-blend-multiply"
                    onError={(e) => {
                      e.currentTarget.src = '/mascot/mascot_cozy.png';
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <h3 className="crayon-heading font-extrabold text-xl sm:text-2xl text-[#382E2B]">
                    {isEn
                      ? 'Ready to unlock 2 months of HiVocab Pro free?'
                      : 'Nhận ngay 2 tháng HiVocab Pro miễn phí hôm nay?'}
                  </h3>
                  <p className="text-xs sm:text-sm font-semibold text-[#6E6259]">
                    {isEn
                      ? 'Sign in once and unlock immediately — zero tasks required.'
                      : 'Đăng nhập lần đầu và mở khóa ngay trong 1 chạm — không cần làm nhiệm vụ.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="crayon-heading min-h-[46px] px-6 py-2.5 rounded-full bg-[#D95D39] hover:bg-[#C44D2B] text-white font-extrabold text-sm border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <span>{isEn ? 'Open App Now' : 'Vào học ngay'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => openModal('pricingModal')}
                  className="crayon-heading min-h-[46px] px-5 py-2.5 rounded-full bg-[#FAF5EB] hover:bg-[#EFE6D6] text-[#382E2B] font-extrabold text-sm border-2 border-[#382E2B] shadow-[0_3px_0px_#382E2B] active:translate-y-0.5 transition-all cursor-pointer"
                >
                  {isEn ? 'Pricing' : 'Bảng giá'}
                </button>
              </div>
            </div>
          </CrayonPopReveal>
        </section>
      </main>

      {/* ── MINIMALIST FOOTER ── */}
      <footer className="border-t border-[#E3D7C5] bg-[#FAF5EB] text-[#6E6259] text-xs py-8 px-4 sm:px-8 lg:px-12">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <div className="md:col-span-2 space-y-2">
            <div className="flex items-center gap-2">
              <img
                src="/logo-hi-transparent.png"
                alt="HiVocab Logo"
                width={36}
                height={36}
                loading="lazy"
                decoding="async"
                className="h-9 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.src = '/mascot/mascot_cozy.png';
                }}
              />
              <span className="crayon-heading font-extrabold text-base text-[#382E2B]">HiVocab</span>
            </div>
            <p className="text-xs text-[#6E6259] max-w-sm leading-relaxed">
              {isEn
                ? 'FSRS-6 vocabulary, 300+ Shadowing & Dictation AI videos, PvP Vocab Battle & THPT Exam Rooms.'
                : 'Từ vựng FSRS-6, 300+ video Shadowing & Dictation AI, Game đấu từ & Phòng thi THPT.'}
            </p>
            <div className="text-[11px] text-[#86756C] space-y-0.5 pt-1">
              <p>
                <strong>{isEn ? 'Support:' : 'Hỗ trợ:'}</strong>{' '}
                <a href="mailto:support@hivocab.site" className="text-[#D95D39] hover:underline font-bold">
                  support@hivocab.site
                </a>{' '}
                · Zalo: 0846 407 898
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-[#382E2B]">
              {isEn ? 'Explore' : 'Khám phá'}
            </h4>
            <ul className="space-y-1.5 font-bold">
              <li>
                <a onClick={() => navigateTo('features')} className="cursor-pointer hover:text-[#D95D39]">
                  {isEn ? 'Features' : 'Tính năng'}
                </a>
              </li>
              <li>
                <a onClick={() => openModal('pricingModal')} className="cursor-pointer hover:text-[#D95D39]">
                  {isEn ? 'Pricing' : 'Bảng giá'}
                </a>
              </li>
              <li>
                <a onClick={() => navigateTo('reviews')} className="cursor-pointer hover:text-[#D95D39]">
                  {isEn ? 'Reviews' : 'Đánh giá'}
                </a>
              </li>
              <li>
                <a onClick={() => navigateTo('faq')} className="cursor-pointer hover:text-[#D95D39]">
                  FAQ
                </a>
              </li>
              <li>
                <a onClick={() => navigateTo('support')} className="cursor-pointer hover:text-[#D95D39]">
                  {isEn ? 'Support' : 'Hỗ trợ'}
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-[#382E2B]">
              {isEn ? 'Legal' : 'Pháp lý'}
            </h4>
            <ul className="space-y-1.5 font-bold">
              <li>
                <a href="/privacy" className="hover:text-[#D95D39] inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Privacy Policy' : 'Quyền riêng tư'}</span>
                </a>
              </li>
              <li>
                <a href="/terms" className="hover:text-[#D95D39] inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Terms of Service' : 'Điều khoản dịch vụ'}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-[1200px] mx-auto pt-4 border-t border-[#E3D7C5]/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#86756C] font-semibold">
          <p>© 2026 HiVocab (hivocab.site).</p>
          <div className="flex items-center gap-3">
            <a href="/privacy" className="hover:underline">
              {isEn ? 'Privacy' : 'Quyền riêng tư'}
            </a>
            <span>·</span>
            <a href="/terms" className="hover:underline">
              {isEn ? 'Terms' : 'Điều khoản'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default PageLanding;
