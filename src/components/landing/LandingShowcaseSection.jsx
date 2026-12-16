// src/components/landing/LandingShowcaseSection.jsx
// Scroll-Reveal Vertical Feature Journey (Cozy Crayon Minimalist)
// Order: 1. Vocab & FSRS-6 -> 2. Shadowing AI Phoneme Popup + Dictation (300+ videos)
//        -> 3. Vocab Battle Game (fiery 2-character combat image) -> 4. THPT, Bilingual & Dictionary
import { useState } from 'react';
import CrayonPopReveal from './CrayonPopReveal.jsx';
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  Check,
  GraduationCap,
  Highlighter,
  Keyboard,
  Layers,
  Mic,
  Search,
  Sparkles,
  Swords,
  Video,
  Volume2,
  Zap,
} from 'lucide-react';

const SHADOWING_WORDS = [
  {
    word: 'Wait,',
    ipa: '/weɪt/',
    level: 'good',
    score: 96,
    heard: '/weɪt/',
    phones: [
      { p: 'w', level: 'good' },
      { p: 'eɪ', level: 'good' },
      { p: 't', level: 'good' },
    ],
    tipVi: 'Âm đuôi /t/ bật gọn, chuẩn xác.',
    tipEn: 'Crisp /t/ release, spot-on pronunciation.',
  },
  {
    word: 'did',
    ipa: '/dɪd/',
    level: 'good',
    score: 94,
    heard: '/dɪd/',
    phones: [
      { p: 'd', level: 'good' },
      { p: 'ɪ', level: 'good' },
      { p: 'd', level: 'good' },
    ],
    tipVi: 'Nguyên âm ngắn /ɪ/ tự nhiên.',
    tipEn: 'Clean short vowel /ɪ/.',
  },
  {
    word: 'you',
    ipa: '/juː/',
    level: 'good',
    score: 95,
    heard: '/juː/',
    phones: [
      { p: 'j', level: 'good' },
      { p: 'uː', level: 'good' },
    ],
    tipVi: 'Nối âm mượt, độ rõ cao.',
    tipEn: 'Smooth linking and clear vowel.',
  },
  {
    word: 'actually',
    ipa: '/ˈæktʃuəli/',
    level: 'near',
    score: 74,
    heard: '/ˈækʃuəli/',
    phones: [
      { p: 'æ', level: 'good' },
      { p: 'k', level: 'good' },
      { p: 'tʃ', level: 'near' },
      { p: 'uə', level: 'good' },
      { p: 'li', level: 'good' },
    ],
    tipVi: 'Bật rõ âm /tʃ/ ở giữa thay vì lướt sang /ʃ/.',
    tipEn: 'Sharpen the middle /tʃ/ instead of softening to /ʃ/.',
  },
  {
    word: 'think',
    ipa: '/θɪŋk/',
    level: 'bad',
    score: 52,
    heard: '/tɪŋk/',
    phones: [
      { p: 'θ', level: 'bad' },
      { p: 'ɪ', level: 'good' },
      { p: 'ŋ', level: 'good' },
      { p: 'k', level: 'good' },
    ],
    tipVi: 'Đọc /θ/ thành /t/ — đặt nhẹ đầu lưỡi giữa 2 hàm răng và thổi hơi ra.',
    tipEn: '/θ/ sounded like /t/ — place your tongue tip lightly between teeth and blow air.',
  },
  {
    word: 'through',
    ipa: '/θruː/',
    level: 'near',
    score: 76,
    heard: '/sruː/',
    phones: [
      { p: 'θ', level: 'near' },
      { p: 'r', level: 'good' },
      { p: 'uː', level: 'good' },
    ],
    tipVi: 'Âm /θ/ hơi lệch sang /s/, giữ đầu lưỡi chạm nhẹ răng trên.',
    tipEn: '/θ/ drifted toward /s/ — touch upper teeth lightly before /r/.',
  },
  {
    word: 'carefully?',
    ipa: '/ˈkerfəli/',
    level: 'good',
    score: 93,
    heard: '/ˈkerfəli/',
    phones: [
      { p: 'k', level: 'good' },
      { p: 'er', level: 'good' },
      { p: 'f', level: 'good' },
      { p: 'ə', level: 'good' },
      { p: 'li', level: 'good' },
    ],
    tipVi: 'Trọng âm đầu & ngữ điệu câu hỏi rất chuẩn.',
    tipEn: 'Great word stress and natural rising intonation.',
  },
];

const LEVEL_STYLES = {
  good: {
    chip: 'bg-[#E8F1E8] text-[#2C4F20] border-[#4D6B53]/50',
    phone: 'bg-[#E8F1E8] text-[#2C4F20] border-[#4D6B53]',
  },
  near: {
    chip: 'bg-[#FEF3C7] text-[#92400E] border-[#D98A1C]/60',
    phone: 'bg-[#FEF3C7] text-[#92400E] border-[#D98A1C]',
  },
  bad: {
    chip: 'bg-[#FBECE7] text-[#B43E1D] border-[#D95D39]',
    phone: 'bg-[#FBECE7] text-[#B43E1D] border-[#D95D39]',
  },
};

const FSRS_BARS = [
  { lv: 'Lv1', h: 32, color: 'bg-[#E6D4B8]', intervalVi: 'Nhắc lại sau 1 giờ', intervalEn: 'Review in 1 hour' },
  { lv: 'Lv2', h: 48, color: 'bg-[#F4B41A]', intervalVi: 'Nhắc lại sau 8 giờ', intervalEn: 'Review in 8 hours' },
  { lv: 'Lv3', h: 66, color: 'bg-[#D98A1C]', intervalVi: 'Nhắc lại sau 2 ngày', intervalEn: 'Review in 2 days' },
  { lv: 'Lv4', h: 82, color: 'bg-[#6F9375]', intervalVi: 'Nhắc lại sau 7 ngày', intervalEn: 'Review in 7 days' },
  { lv: 'Lv5', h: 96, color: 'bg-[#4D6B53]', intervalVi: 'Ghi nhớ bền > 30 ngày', intervalEn: 'Mastered > 30 days' },
];

export function LandingShowcaseSection({ isEn = false, navigateTo }) {
  // Default to index 4 ("think") so the AI phoneme error breakdown is immediately obvious on scroll
  const [selectedWordIdx, setSelectedWordIdx] = useState(4);
  const [speakingWord, setSpeakingWord] = useState(false);
  const [activeFsrsIdx, setActiveFsrsIdx] = useState(4);
  const [dictationSolved, setDictationSolved] = useState(false);

  const activeWord = SHADOWING_WORDS[selectedWordIdx] || SHADOWING_WORDS[4];
  const activeFsrs = FSRS_BARS[activeFsrsIdx] || FSRS_BARS[4];

  const handleSpeakWord = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = 0.88;
      utter.onstart = () => setSpeakingWord(true);
      utter.onend = () => setSpeakingWord(false);
      utter.onerror = () => setSpeakingWord(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingWord(false);
    }
  };

  return (
    <div id="landing-showcase" className="mt-16 sm:mt-24 space-y-20 sm:space-y-28">
      {/* ===================================================================== */}
      {/* 01 · BỘ TỪ VỰNG & FSRS-6 (ƯU TIÊN SỐ 1)                               */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <CrayonPopReveal variant="left" className="lg:col-span-5 space-y-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#4D6B53]">
            <Layers className="w-3.5 h-3.5" />
            <span>{isEn ? '01 · Vocabulary Library' : '01 · Bộ từ vựng'}</span>
          </span>
          <h2 className="crayon-heading font-extrabold text-2xl sm:text-4xl text-[#382E2B] leading-tight">
            {isEn
              ? '115+ curated decks & FSRS-6 memory scheduling'
              : '115+ bộ từ chuẩn hóa & nhắc ôn FSRS-6'}
          </h2>
          <p className="text-sm sm:text-base font-semibold text-[#6E6259] leading-relaxed">
            {isEn
              ? 'IELTS, TOEIC, THPT, daily English, or your own custom folders — reviewed right before you forget.'
              : 'IELTS, TOEIC, THPT, Giao tiếp hoặc tự tạo bộ từ cá nhân — ôn lại đúng thời điểm sắp quên.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {(isEn
              ? ['Flashcard', '4-Type MCQ', 'Listening', 'Spelling']
              : ['Flashcard', 'Trắc nghiệm', 'Nghe gõ', 'Điền chữ']
            ).map((mode) => (
              <span
                key={mode}
                className="px-3 py-1 rounded-full bg-[#FFFDF9] border border-[#E3D7C5] text-xs font-bold text-[#382E2B]"
              >
                {mode}
              </span>
            ))}
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => navigateTo('topics')}
              className="inline-flex items-center gap-1.5 text-sm font-black text-[#D95D39] hover:text-[#B94624] transition-colors cursor-pointer"
            >
              <span>{isEn ? 'Browse vocabulary decks' : 'Khám phá kho từ vựng'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </CrayonPopReveal>

        <CrayonPopReveal variant="right" delay={70} className="lg:col-span-7">
          <div className="rounded-[28px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[4px_5px_0px_#382E2B] p-4 sm:p-6 space-y-5">
            {/* 3 Minimal Crayon Books */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {[
                {
                  tag: 'IELTS',
                  title: isEn ? 'Academic 7.0+' : 'IELTS Học thuật',
                  count: '3.200 từ',
                  bg: 'bg-[#4D6B53]',
                  text: 'text-white',
                },
                {
                  tag: 'THPT',
                  title: isEn ? 'National Exam 9+' : 'Từ vựng THPT 9+',
                  count: '2.400 từ',
                  bg: 'bg-[#D95D39]',
                  text: 'text-white',
                },
                {
                  tag: 'TOEIC',
                  title: isEn ? 'Essential 800+' : 'Giao tiếp & TOEIC',
                  count: '1.800 từ',
                  bg: 'bg-[#2A7BA0]',
                  text: 'text-white',
                },
              ].map((book) => (
                <div
                  key={book.tag}
                  onClick={() => navigateTo('topics')}
                  className={`crayon-book-tilt cursor-pointer rounded-2xl ${book.bg} ${book.text} border-2 border-[#382E2B] shadow-[2px_3px_0px_#382E2B] p-3 sm:p-4 flex flex-col justify-between min-h-[112px] sm:min-h-[132px]`}
                >
                  <span className="self-start px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-black tracking-wider">
                    {book.tag}
                  </span>
                  <div className="mt-3">
                    <p className="font-heading font-black text-xs sm:text-sm leading-snug">
                      {book.title}
                    </p>
                    <p className="text-[10.5px] font-bold opacity-85 mt-0.5 tabular-nums">
                      {book.count}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive FSRS-6 Memory Curve Strip */}
            <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#4D6B53] uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>FSRS-6 · {activeFsrs.lv}</span>
                </span>
                <p key={activeFsrs.lv} className="crayon-tab-pop text-xs sm:text-sm font-bold text-[#382E2B]">
                  {isEn ? activeFsrs.intervalEn : activeFsrs.intervalVi}
                </p>
              </div>
              <div className="flex items-end gap-2 h-14 px-2 shrink-0">
                {FSRS_BARS.map((bar, idx) => {
                  const isActive = idx === activeFsrsIdx;
                  return (
                    <button
                      key={bar.lv}
                      type="button"
                      onMouseEnter={() => setActiveFsrsIdx(idx)}
                      onClick={() => setActiveFsrsIdx(idx)}
                      className="flex flex-col items-center gap-1 cursor-pointer group focus:outline-none"
                      aria-label={bar.lv}
                    >
                      <div
                        className={`w-6 sm:w-7 rounded-t-lg border transition-all duration-200 ${bar.color} ${
                          isActive
                            ? 'border-[#382E2B] ring-2 ring-[#382E2B]/30 -translate-y-1'
                            : 'border-[#382E2B]/50 opacity-75 group-hover:opacity-100'
                        }`}
                        style={{ height: `${Math.round(bar.h * 0.42)}px` }}
                      />
                      <span
                        className={`text-[10px] font-bold transition-colors ${
                          isActive ? 'text-[#382E2B] font-black' : 'text-[#6E6259]'
                        }`}
                      >
                        {bar.lv}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </CrayonPopReveal>
      </section>

      {/* ===================================================================== */}
      {/* 02 · SHADOWING & DICTATION AI (300+ VIDEO + POP-UP CHẤM ÂM VỊ + DICTATION) */}
      {/* ===================================================================== */}
      <section className="space-y-6 sm:space-y-8">
        <CrayonPopReveal variant="up" className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#D95D39]">
            <Mic className="w-3.5 h-3.5" />
            <span>{isEn ? '02 · Shadowing & Dictation AI' : '02 · Shadowing & Dictation AI'}</span>
          </span>
          <h2 className="crayon-heading font-extrabold text-2xl sm:text-4xl text-[#382E2B] leading-tight">
            {isEn
              ? '300+ videos & AI grading down to every phoneme'
              : 'Hơn 300+ video & AI bắt lỗi từng âm vị'}
          </h2>
          <p className="text-sm sm:text-base font-semibold text-[#6E6259] leading-relaxed">
            {isEn
              ? '100% free video library. Shadow each cue for instant IPA phoneme feedback, then lock it in with sentence dictation.'
              : 'Trọn kho 300+ video YouTube miễn phí. Nhại theo từng câu để AI chấm lỗi từng âm vị IPA, sau đó luyện chép chính tả ngay bên dưới.'}
          </p>
        </CrayonPopReveal>

        {/* 2A: Featured AI Deep Phoneme Grading Popup */}
        <CrayonPopReveal variant="up" delay={60}>
          <div className="rounded-[28px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[4px_5px_0px_#382E2B] overflow-hidden">
            {/* Popup Top Bar */}
            <div className="px-4 sm:px-6 py-3.5 bg-[#FAF5EB] border-b border-[#E3D7C5] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#382E2B] text-white text-[11px] font-black tracking-wide">
                  <Sparkles className="w-3 h-3 text-[#F4B41A]" />
                  <span>{isEn ? 'AI Phoneme Report' : 'Pop-up Chấm sâu AI'}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F1E8] text-[#2C4F20] text-[11px] font-black">
                  <Video className="w-3 h-3" />
                  <span>300+ Video</span>
                </span>
              </div>

              {/* Overall Score + 3 Sub-metrics */}
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <span className="px-3 py-1 rounded-full bg-[#4D6B53] text-white font-black text-xs sm:text-sm tabular-nums border border-[#382E2B]">
                  86 / 100
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-[#6E6259] tabular-nums">
                  {isEn ? 'Phoneme 84% · Stress 90% · Fluency 88%' : 'Âm vị 84% · Trọng âm 90% · Trôi chảy 88%'}
                </span>
              </div>
            </div>

            {/* Interactive Word-Level Scoring Strip + Phoneme Inspector */}
            <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Scored sentence (tap any word) */}
              <div className="lg:col-span-6 space-y-3">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#6E6259]">
                  {isEn ? 'Tap a word to inspect phonemes' : 'Chạm vào từng từ để soi lỗi âm vị'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {SHADOWING_WORDS.map((item, idx) => {
                    const isSelected = idx === selectedWordIdx;
                    const st = LEVEL_STYLES[item.level];
                    return (
                      <button
                        key={item.word}
                        type="button"
                        onClick={() => setSelectedWordIdx(idx)}
                        className={`px-3 py-1.5 rounded-xl border-2 text-sm sm:text-base font-extrabold transition-all cursor-pointer ${st.chip} ${
                          isSelected
                            ? 'ring-2 ring-[#382E2B] ring-offset-1 -translate-y-0.5 shadow-[0_2px_0px_#382E2B]'
                            : 'hover:-translate-y-0.5'
                        }`}
                      >
                        {item.word}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-4 pt-1 text-[11px] font-bold text-[#6E6259]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#4D6B53]" />
                    {isEn ? 'Accurate' : 'Chuẩn'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D98A1C]" />
                    {isEn ? 'Close' : 'Gần đúng'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D95D39]" />
                    {isEn ? 'Fix phoneme' : 'Lỗi âm vị'}
                  </span>
                </div>
              </div>

              {/* Right: Phoneme-by-Phoneme Error Card */}
              <div
                key={activeWord.word}
                className="crayon-tab-pop lg:col-span-6 rounded-2xl bg-[#FAF5EB] border-2 border-[#382E2B] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="font-heading font-black text-lg sm:text-xl text-[#382E2B]">
                      {activeWord.word.replace(/[?,]/g, '')}
                    </span>
                    <span className="font-mono text-xs sm:text-sm font-bold text-[#6E6259]">
                      {activeWord.ipa}
                    </span>
                    {activeWord.heard !== activeWord.ipa && (
                      <span className="text-[11px] font-extrabold text-[#B43E1D] bg-[#FBECE7] px-2 py-0.5 rounded-full">
                        {isEn ? `Heard ${activeWord.heard}` : `Nghe thành ${activeWord.heard}`}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSpeakWord(activeWord.word.replace(/[?,]/g, ''))}
                    className={`w-9 h-9 rounded-full border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      speakingWord ? 'bg-[#4D6B53] text-white' : 'bg-white text-[#382E2B] hover:bg-[#FEF3C7]'
                    }`}
                    title={isEn ? 'Play native sample' : 'Nghe phát âm chuẩn'}
                    aria-label={isEn ? 'Play sample' : 'Nghe phát âm chuẩn'}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Individual Phoneme Tiles */}
                <div className="flex flex-wrap gap-2">
                  {activeWord.phones.map((ph, idx) => (
                    <div
                      key={`${ph.p}-${idx}`}
                      className={`min-w-[44px] px-3 py-1.5 rounded-xl border-2 text-center font-mono text-sm sm:text-base font-black ${LEVEL_STYLES[ph.level].phone}`}
                    >
                      /{ph.p}/
                    </div>
                  ))}
                </div>

                <p className="text-xs sm:text-[13px] font-bold text-[#382E2B] leading-relaxed">
                  {isEn ? activeWord.tipEn : activeWord.tipVi}
                </p>
              </div>
            </div>
          </div>
        </CrayonPopReveal>

        {/* 2B: Dictation Card Directly Below AI Popup on Scroll */}
        <CrayonPopReveal variant="up" delay={100}>
          <div className="rounded-[28px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4FB] border border-[#2A7BA0]/40 text-[11px] font-black text-[#2A7BA0]">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>DICTATION</span>
                </span>
                <span className="text-[11px] font-extrabold text-[#4D6B53]">
                  {isEn ? '300+ Shadowing & Dictation videos' : '300+ video Shadowing & Dictation'}
                </span>
              </div>
              <h3 className="crayon-heading font-extrabold text-xl sm:text-2xl text-[#382E2B] leading-snug">
                {isEn ? 'Cue-by-cue listening dictation' : 'Chép chính tả từng câu ngắn'}
              </h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6E6259] leading-relaxed">
                {isEn
                  ? 'Loop any line at 0.8x speed, type what you hear, and verify every word instantly.'
                  : 'Nghe lặp từng câu ở tốc độ 0.8x, gõ lại từng từ và kiểm tra chính tả ngay tức thì.'}
              </p>
              <button
                type="button"
                onClick={() => navigateTo('studio')}
                className="inline-flex items-center gap-1.5 text-sm font-black text-[#D95D39] hover:text-[#B94624] pt-1 cursor-pointer"
              >
                <span>{isEn ? 'Open 300+ Video Studio' : 'Mở Studio 300+ video miễn phí'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Dictation Slot Preview */}
            <div className="lg:col-span-7 rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#6E6259]">
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E3D7C5] text-[#382E2B] font-extrabold">
                  {isEn ? 'Cue 12 / 28 · 0.8x Slow' : 'Câu 12 / 28 · Tốc độ 0.8x'}
                </span>
                <span className="text-[#4D6B53] font-black">
                  {dictationSolved
                    ? isEn ? '7/7 Perfect · +12 EXP' : '7/7 chính xác · +12 EXP'
                    : isEn ? '6/7 words · Tap slot' : '6/7 từ · Chạm ô điền thử'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-sm sm:text-base font-extrabold">
                {['Wait,', 'did', 'you', 'actually', 'think', 'through'].map((w) => (
                  <span
                    key={w}
                    className="px-2.5 py-1 rounded-xl bg-[#E8F1E8] text-[#2C4F20] border border-[#4D6B53]/40 inline-flex items-center gap-1"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                    <span>{w}</span>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setDictationSolved((prev) => !prev)}
                  className={`px-3 py-1 rounded-xl border-2 font-mono transition-all cursor-pointer active:scale-95 ${
                    dictationSolved
                      ? 'bg-[#4D6B53] text-white border-[#382E2B] crayon-tab-pop inline-flex items-center gap-1'
                      : 'bg-white text-[#2A7BA0] border-dashed border-[#2A7BA0] hover:bg-[#EAF4FB]'
                  }`}
                >
                  {dictationSolved && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  <span>{dictationSolved ? 'carefully?' : 'caref_lly|'}</span>
                </button>
              </div>
            </div>
          </div>
        </CrayonPopReveal>
      </section>

      {/* ===================================================================== */}
      {/* 03 · GAME ĐẤU TỪ — VOCAB BATTLE ARENA (ẢNH 2 NHÂN VẬT COMBAT MÁU LỬA) */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <CrayonPopReveal variant="left" className="lg:col-span-7 order-2 lg:order-1">
          <div className="rounded-[28px] border-2 border-[#382E2B] shadow-[4px_5px_0px_#382E2B] overflow-hidden bg-[#FFFDF9]">
            {/* Real in-game Ulti Animated WebP (cleanly cropped, zero fake overlay covering real HUD) */}
            <div className="w-full bg-[#1C1613] overflow-hidden">
              <img
                src="/images/landing-battle-ulti.webp"
                alt={isEn ? 'Real gameplay clip of character unleashing Ultimate skill in Vocab Battle Arena' : 'Ảnh động gameplay thực tế nhân vật tung chiêu cuối trong Vocab Battle Arena'}
                width={680}
                height={314}
                loading="lazy"
                decoding="async"
                className="w-full h-auto block"
              />
            </div>

            {/* Clean Cozy Crayon Modes Bar below gameplay frame */}
            <div className="px-4 py-3 bg-[#FFFDF9] border-t-2 border-[#382E2B] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {['Speed Blitz', 'Word Duel', 'Flash Match'].map((mode) => (
                  <span
                    key={mode}
                    className="px-2.5 py-1 rounded-full bg-[#FAF5EB] border border-[#E3D7C5] text-[11px] font-extrabold text-[#382E2B]"
                  >
                    {mode}
                  </span>
                ))}
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#8C5311] border border-[#D98A1C]/45 text-[11px] font-black">
                <Zap className="w-3 h-3 fill-current text-[#D98A1C]" />
                <span>{isEn ? 'PvP 1v1 & Solo' : 'PvP 1v1 & Solo'}</span>
              </span>
            </div>
          </div>
        </CrayonPopReveal>

        <CrayonPopReveal variant="right" delay={70} className="lg:col-span-5 order-1 lg:order-2 space-y-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#D98A1C]">
            <Swords className="w-3.5 h-3.5" />
            <span>{isEn ? '03 · Vocab Battle Game' : '03 · Game đấu từ'}</span>
          </span>
          <h2 className="crayon-heading font-extrabold text-2xl sm:text-4xl text-[#382E2B] leading-tight">
            {isEn
              ? 'Real-time 1v1 PvP vocabulary combat'
              : 'Đấu trí PvP phản xạ từ vựng máu lửa'}
          </h2>
          <p className="text-sm sm:text-base font-semibold text-[#6E6259] leading-relaxed">
            {isEn
              ? 'Answer fast to unleash combos, knock out rivals in real time, and climb ranks from Bronze to Grandmaster.'
              : 'Trả lời nhanh để tung đòn combo, hạ gục đối thủ thời gian thực và leo rank từ Đồng lên Cao Thủ.'}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => navigateTo('arena')}
              className="inline-flex items-center gap-1.5 text-sm font-black text-[#D95D39] hover:text-[#B94624] transition-colors cursor-pointer"
            >
              <span>{isEn ? 'Enter Battle Arena' : 'Vào đấu trường ngay'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </CrayonPopReveal>
      </section>

      {/* ===================================================================== */}
      {/* 04 · CÁC TÍNH NĂNG CÒN LẠI (THPT · ĐỌC SONG NGỮ · TỪ ĐIỂN AI)         */}
      {/* ===================================================================== */}
      <section className="space-y-6">
        <CrayonPopReveal variant="up" className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#2A7BA0]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>{isEn ? '04 · Complete Study Suite' : '04 · Các tính năng còn lại'}</span>
          </span>
          <h2 className="crayon-heading font-extrabold text-2xl sm:text-3xl text-[#382E2B]">
            {isEn ? 'Everything else for exam & reading mastery' : 'Đủ trọn bộ công cụ luyện thi & đọc hiểu'}
          </h2>
        </CrayonPopReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {/* Card 1: THPT 3 Books + Yellow Highlight */}
          <CrayonPopReveal variant="up" delay={0}>
            <div
              onClick={() => navigateTo('exercises')}
              className="h-full rounded-[24px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] p-5 flex flex-col justify-between gap-4 cursor-pointer crayon-card-interactive"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#EAF4FB] border border-[#2A7BA0]/30 text-[#2A7BA0] flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-black text-lg text-[#382E2B]">
                  {isEn ? 'THPT Exam Room (3 Books)' : 'Phòng thi THPT (3 Quyển)'}
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-[#6E6259] leading-relaxed">
                  {isEn
                    ? '48 mock exams, 29 grammar topics (25-Q tests) & yellow crayon highlighting.'
                    : '48 đề thi thử, 29 chuyên đề 9+ (đề 25 câu) và bôi Highlight vàng ngay trên đề.'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 text-xs font-serif text-[#382E2B] leading-relaxed">
                ...can see the most{' '}
                <span className="bg-[#FEF08A] px-1 rounded-xs border-b border-[#EAB308] font-bold">
                  beautiful
                </span>{' '}
                parts of the country...
                <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-sans font-black text-[#8C5311]">
                  <Highlighter className="w-3 h-3" />
                </span>
              </div>
            </div>
          </CrayonPopReveal>

          {/* Card 2: Bilingual Reading */}
          <CrayonPopReveal variant="up" delay={80}>
            <div
              onClick={() => navigateTo('bilingual-reading')}
              className="h-full rounded-[24px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] p-5 flex flex-col justify-between gap-4 cursor-pointer crayon-card-interactive"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#E8F1E8] border border-[#4D6B53]/30 text-[#4D6B53] flex items-center justify-center">
                  <BookOpenText className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-black text-lg text-[#382E2B]">
                  {isEn ? 'Bilingual Reading & News' : 'Đọc Song Ngữ IELTS & Báo'}
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-[#6E6259] leading-relaxed">
                  {isEn
                    ? 'Curtain Mode translation, tap-to-lookup words & contextual gap-fill practice.'
                    : 'Chế độ Rèm che ẩn/hiện dịch từng đoạn, chạm tra từ tức thì và bài tập đục lỗ.'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 space-y-1 text-xs">
                <p className="font-bold text-[#382E2B]">AI reshapes daily learning habits.</p>
                <p className="text-[#6E6259] font-semibold">AI đang định hình lại thói quen học mỗi ngày.</p>
              </div>
            </div>
          </CrayonPopReveal>

          {/* Card 3: AI Dictionary & Community Library */}
          <CrayonPopReveal variant="up" delay={160}>
            <div
              onClick={() => navigateTo('dictionary')}
              className="h-full rounded-[24px] bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[3px_4px_0px_#382E2B] p-5 flex flex-col justify-between gap-4 cursor-pointer crayon-card-interactive"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] border border-[#D98A1C]/35 text-[#B45309] flex items-center justify-center">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-black text-lg text-[#382E2B]">
                  {isEn ? 'AI Dictionary & Community' : 'Từ điển AI & Thư viện'}
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-[#6E6259] leading-relaxed">
                  {isEn
                    ? 'Instant IPA & contextual examples, save to your deck, and share decks with peers.'
                    : 'Tra nghĩa đa tầng kèm IPA & ví dụ, lưu vào sổ từ 1 chạm và chia sẻ cùng bạn học.'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-black text-[#382E2B]">resilient</span>
                  <span className="ml-1.5 font-mono text-[11px] text-[#6E6259]">/rɪˈzɪl.jənt/</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#E8F1E8] text-[#4D6B53] font-black text-[10px]">
                  + Lưu từ
                </span>
              </div>
            </div>
          </CrayonPopReveal>
        </div>
      </section>
    </div>
  );
}

export default LandingShowcaseSection;
