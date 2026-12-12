// src/components/pages/PageReviews.jsx
// Trang khảo sát & đánh giá thực tế từ người dùng HiVocab (hỗ trợ song ngữ, Cozy Crayon Handcrafted)
import React, { useEffect, useState } from 'react';
import { useRoute } from '../../router/RouteContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { Star, Send, CheckCircle2, Sparkles, MessageSquareHeart } from 'lucide-react';
import { useLandingLang } from '../../context/LandingLangContext.jsx';
import LanguageSwitcher from '../common/LanguageSwitcher.jsx';
import { fetchPublishedReviews, submitUserReview } from '../../services/reviewsService.js';

const AVATAR_COLORS = [
  'bg-[#FEEFEA] text-[#DE5D53]',
  'bg-[#EAF3E7] text-[#557A46]',
  'bg-[#FEF9EE] text-[#D97706]',
  'bg-[#E6F3FB] text-[#2A7BA0]',
  'bg-[#F3E8FF] text-[#7C3AED]',
];

const FEATURE_CHOICES = [
  { id: 'flashcard_srs', vi: 'Flashcard & SRS', en: 'Flashcard & SRS' },
  { id: 'bilingual', vi: 'Đọc song ngữ IELTS', en: 'Bilingual Reading' },
  { id: 'thpt', vi: 'Luyện thi THPT', en: 'THPT Exam Prep' },
  { id: 'shadowing', vi: 'Shadowing & Dictation', en: 'Shadowing & Dictation' },
  { id: 'battle', vi: 'Vocab Battle', en: 'Vocab Battle' },
  { id: 'dictionary', vi: 'Tra cứu từ điển', en: 'Dictionary Lookup' },
];

const RATING_LABELS_VI = {
  1: 'Chưa hài lòng — cần cải thiện nhiều',
  2: 'Tạm ổn — còn vài điểm chưa mượt',
  3: 'Bình thường — dùng được',
  4: 'Hài lòng — học hiệu quả',
  5: 'Rất hài lòng — yêu thích HiVocab',
};

const RATING_LABELS_EN = {
  1: 'Poor — needs major improvements',
  2: 'Fair — several rough edges',
  3: 'Okay — gets the job done',
  4: 'Good — helps my learning',
  5: 'Excellent — love using HiVocab',
};

export function PageReviews() {
  const { navigateTo } = useRoute();
  const { isEn } = useLandingLang();
  const { user, profile } = useAuth();

  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({ total: 0, average: 0 });
  const [loading, setLoading] = useState(true);

  const defaultAuthor =
    profile?.display_name ||
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    (user?.email ? user.email.split('@')[0] : '');

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [authorName, setAuthorName] = useState(defaultAuthor);
  const [roleOrGoal, setRoleOrGoal] = useState('');
  const [favoriteFeature, setFavoriteFeature] = useState('Flashcard & SRS');
  const [comment, setComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (defaultAuthor && !authorName) {
      setAuthorName(defaultAuthor);
    }
  }, [defaultAuthor, authorName]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublishedReviews()
      .then((res) => {
        if (!active) return;
        setReviews(Array.isArray(res?.reviews) ? res.reviews : []);
        setSummary(res?.summary || { total: 0, average: 0 });
      })
      .catch((err) => {
        console.warn('[PageReviews] Failed to load reviews:', err?.message || err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeStars = hoverRating || rating;
  const ratingDescription = isEn ? RATING_LABELS_EN[activeStars] : RATING_LABELS_VI[activeStars];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittedOk(false);

    const cleanName = authorName.trim();
    const cleanGoal = roleOrGoal.trim();
    const cleanComment = comment.trim();

    if (!cleanName) {
      setErrorMsg(isEn ? 'Please enter your name or nickname.' : 'Vui lòng nhập tên hoặc biệt danh của bạn.');
      return;
    }
    if (cleanComment.length < 5) {
      setErrorMsg(
        isEn
          ? 'Please write at least 5 characters about your experience.'
          : 'Vui lòng viết ít nhất 5 ký tự về trải nghiệm của bạn.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitUserReview({
        user_id: typeof user?.id === 'string' && user.id.length === 36 ? user.id : null,
        author_name: cleanName,
        role_or_goal: cleanGoal,
        favorite_feature: favoriteFeature,
        rating,
        comment: cleanComment,
      });

      const createdReview = res?.review || {
        id: `local-${Date.now()}`,
        author_name: cleanName,
        role_or_goal: cleanGoal,
        favorite_feature: favoriteFeature,
        rating,
        comment: cleanComment,
        created_at: new Date().toISOString(),
      };

      setReviews((prev) => {
        const next = [createdReview, ...prev];
        const sum = next.reduce((acc, item) => acc + (Number(item.rating) || 0), 0);
        setSummary({
          total: next.length,
          average: next.length > 0 ? Number((sum / next.length).toFixed(1)) : 0,
        });
        return next;
      });

      setComment('');
      setRoleOrGoal('');
      setSubmittedOk(true);
    } catch (err) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Could not submit your survey right now. Please try again.' : 'Chưa gửi được khảo sát, vui lòng thử lại.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="page-reviews"
      className="page active min-h-screen font-nunito text-[#3D352E] bg-[#FAF5EB] relative flex flex-col justify-between selection:bg-[#EBDDC8] selection:text-[#3D352E]"
      style={{
        backgroundImage: 'radial-gradient(#E2D6C3 1.2px, transparent 1.2px)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* ── TOP CRAYON HEADER & NAVIGATION BAR ── */}
      <header className="sticky top-0 z-40 w-full px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 py-3 sm:py-3.5 bg-[#FAF5EB]/95 backdrop-blur-md border-b-2 border-[#3D352E]/10 transition-all">
        <div className="w-full flex items-center justify-between gap-3 sm:gap-6">
          <div
            onClick={() => navigateTo('landing')}
            className="flex items-center gap-2 sm:gap-2.5 cursor-pointer select-none group shrink-0"
            title={isEn ? 'Back to Home' : 'Về trang chủ'}
          >
            <div className="relative w-11 h-11 sm:w-13 sm:h-13 flex items-center justify-center transition-transform group-hover:scale-105">
              <img
                src="/logo-hi-transparent.png"
                alt="HiVocab Logo"
                className="w-full h-full object-contain filter drop-shadow-xs"
                onError={(e) => {
                  e.currentTarget.src = '/mascot/mascot_cozy.png';
                }}
              />
            </div>
            <span className="font-quicksand font-bold text-sm sm:text-base md:text-lg tracking-tight text-[#3D352E] leading-none">
              HiVocab
            </span>
          </div>

          <nav
            aria-label="Điều hướng trang"
            className="hidden md:flex items-center gap-2 bg-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] rounded-full px-4 py-1.5"
          >
            <button
              type="button"
              onClick={() => navigateTo('landing')}
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#5E5147] hover:text-[#3D352E] hover:bg-[#FAF5EB] rounded-full transition-all cursor-pointer"
            >
              {isEn ? 'Home' : 'Trang chủ'}
            </button>
            <span className="text-[#DECDBB] select-none">•</span>
            <button
              type="button"
              onClick={() => navigateTo('features')}
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#5E5147] hover:text-[#3D352E] hover:bg-[#FAF5EB] rounded-full transition-all cursor-pointer"
            >
              {isEn ? 'Features' : 'Tính năng'}
            </button>
            <span className="text-[#DECDBB] select-none">•</span>
            <button
              type="button"
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#DE5D53] bg-[#FDEAE2] rounded-full transition-all cursor-pointer"
            >
              {isEn ? 'Reviews' : 'Đánh giá'}
            </button>
            <span className="text-[#DECDBB] select-none">•</span>
            <button
              type="button"
              onClick={() => navigateTo('faq')}
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#5E5147] hover:text-[#3D352E] hover:bg-[#FAF5EB] rounded-full transition-all cursor-pointer"
            >
              FAQ
            </button>
            <span className="text-[#DECDBB] select-none">•</span>
            <button
              type="button"
              onClick={() => navigateTo('support')}
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#5E5147] hover:text-[#3D352E] hover:bg-[#FAF5EB] rounded-full transition-all cursor-pointer"
            >
              {isEn ? 'Support' : 'Hỗ trợ'}
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-black rounded-full bg-[#DE5D53] hover:bg-[#C84F45] text-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>{isEn ? 'Learn Now' : 'Vào học ngay'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT ── */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-10 sm:py-14">
        {/* Header Intro */}
        <div className="text-center mb-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEF9EE] text-[#D97706] text-xs font-black uppercase tracking-wider border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
            <MessageSquareHeart className="w-3.5 h-3.5" />
            <span>{isEn ? 'Learner Feedback Survey' : 'Khảo sát trải nghiệm người dùng'}</span>
          </div>

          <h1 className="font-quicksand font-black text-3xl sm:text-5xl text-[#3D352E] tracking-tight">
            {isEn ? 'Share Your Real Experience' : 'Đánh giá & Góp ý trực tiếp'}
          </h1>

          <p className="text-sm sm:text-base text-[#6E5D53] font-medium max-w-xl mx-auto leading-relaxed">
            {isEn
              ? 'We removed all sample testimonials. Every rating and review below comes directly from learners using HiVocab.'
              : 'HiVocab ghi nhận đánh giá thực tế từ bạn học để cải thiện sản phẩm mỗi tuần. Hãy chia sẻ cảm nhận thật của bạn vào bảng khảo sát bên dưới.'}
          </p>

          <div className="inline-flex items-center gap-2.5 px-4 py-2 bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] rounded-full mt-2">
            <Star className="w-4 h-4 fill-[#F5B745] text-[#F5B745]" />
            <span className="text-xs font-black text-[#3D352E]">
              {summary.total > 0
                ? isEn
                  ? `${summary.average} / 5.0 • ${summary.total} real learner reviews`
                  : `${summary.average} / 5.0 • ${summary.total} đánh giá thực tế`
                : isEn
                  ? 'Open community survey • Be the first to review'
                  : 'Bảng khảo sát mở • Hãy là người đầu tiên gửi đánh giá'}
            </span>
          </div>
        </div>

        {/* ── SURVEY FORM CARD ── */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border-2 border-[#3D352E] rounded-[28px] p-6 sm:p-8 shadow-[0_6px_0px_#3D352E] mb-12 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b-2 border-dashed border-[#E6DAC8]">
            <div>
              <h2 className="font-quicksand font-black text-xl sm:text-2xl text-[#3D352E]">
                {isEn ? 'HiVocab Experience Survey' : 'Bảng khảo sát trải nghiệm HiVocab'}
              </h2>
              <p className="text-xs sm:text-sm text-[#78685E] font-medium mt-0.5">
                {isEn
                  ? 'Takes 30 seconds — your review appears immediately after submitting.'
                  : 'Chỉ mất 30 giây — đánh giá của bạn sẽ hiển thị ngay sau khi gửi.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-[#EAF3E7] text-[#557A46] border border-[#557A46]/30 text-[11px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEn ? '100% Real Feedback' : '100% Đánh giá thật'}</span>
            </span>
          </div>

          {/* 1. Star Rating */}
          <div>
            <label className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-2.5">
              {isEn ? '1. Overall Satisfaction' : '1. Mức độ hài lòng của bạn'}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="inline-flex items-center gap-1.5 bg-[#FAF5EB] px-3.5 py-2 rounded-2xl border-2 border-[#3D352E]"
                onMouseLeave={() => setHoverRating(0)}
              >
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const filled = starVal <= activeStars;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      onMouseEnter={() => setHoverRating(starVal)}
                      onClick={() => setRating(starVal)}
                      aria-label={`${starVal} sao`}
                      className="p-1 cursor-pointer transition-transform hover:scale-110 active:scale-95 focus:outline-none"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          filled ? 'fill-[#F5B745] text-[#D97706]' : 'text-[#C8B9A6]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-xs sm:text-sm font-extrabold text-[#5C4F46]">
                {activeStars}/5 — {ratingDescription}
              </span>
            </div>
          </div>

          {/* 2. Favorite Feature */}
          <div>
            <label className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-2.5">
              {isEn ? '2. Feature You Use or Like Most' : '2. Tính năng bạn ấn tượng hoặc dùng nhiều nhất'}
            </label>
            <div className="flex flex-wrap gap-2">
              {FEATURE_CHOICES.map((feat) => {
                const label = isEn ? feat.en : feat.vi;
                const active = favoriteFeature === label || favoriteFeature === feat.vi || favoriteFeature === feat.en;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setFavoriteFeature(label)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-black border-2 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#3D6130] text-white border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
                        : 'bg-[#FAF5EB] text-[#4D423A] border-[#DECDBB] hover:border-[#3D352E]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Name & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="review-author" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
                {isEn ? '3. Your Name / Nickname *' : '3. Tên hoặc biệt danh *'}
              </label>
              <input
                id="review-author"
                type="text"
                required
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder={isEn ? 'e.g. Minh Anh' : 'Ví dụ: Minh Anh, Hoàng...'}
                className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-2.5 rounded-xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
              />
            </div>

            <div>
              <label htmlFor="review-goal" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
                {isEn ? '4. Study Goal / Role (Optional)' : '4. Mục tiêu học tập (Không bắt buộc)'}
              </label>
              <input
                id="review-goal"
                type="text"
                maxLength={100}
                value={roleOrGoal}
                onChange={(e) => setRoleOrGoal(e.target.value)}
                placeholder={isEn ? 'e.g. IELTS 7.0, Grade 12...' : 'Ví dụ: Ôn thi THPT, IELTS 7.0...'}
                className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-2.5 rounded-xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
              />
            </div>
          </div>

          {/* 4. Review Comment */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="review-comment" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider">
                {isEn ? '5. Your Honest Feedback *' : '5. Cảm nhận & góp ý của bạn *'}
              </label>
              <span className="text-[11px] font-bold text-[#86756C] tabular-nums">
                {comment.length}/1000
              </span>
            </div>
            <textarea
              id="review-comment"
              required
              minLength={5}
              maxLength={1000}
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isEn
                  ? 'What helped you learn faster? What should we improve next?'
                  : 'Bạn thích điểm nào nhất khi học trên HiVocab, hoặc muốn Admin cải thiện thêm điều gì?'
              }
              className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-3 rounded-xl outline-none resize-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FEEFEA] border-2 border-[#DE5D53] text-[#B91C1C] text-xs font-black">
              {errorMsg}
            </div>
          )}

          {submittedOk && (
            <div className="p-3.5 rounded-xl bg-[#EAF3E7] border-2 border-[#557A46] text-[#3F6132] text-xs font-black flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'Thank you! Your review has been recorded and published below.'
                  : 'Cảm ơn bạn! Đánh giá từ khảo sát đã được ghi nhận và hiển thị ngay bên dưới.'}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-[#DE5D53] hover:bg-[#C84F45] disabled:opacity-60 text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {submitting ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? isEn
                  ? 'Submitting...'
                  : 'Đang gửi khảo sát...'
                : isEn
                  ? 'Submit Survey & Review'
                  : 'Gửi đánh giá của bạn'}
            </span>
          </button>
        </form>

        {/* ── REAL USER REVIEWS LIST ── */}
        <section aria-label={isEn ? 'Community Reviews' : 'Đánh giá từ người dùng'}>
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-quicksand font-black text-xl sm:text-2xl text-[#3D352E]">
              {isEn ? 'Submitted Learner Reviews' : 'Đánh giá thực tế từ cộng đồng'}
            </h2>
            <span className="text-xs font-black text-[#78685E] tabular-nums">
              {summary.total} {isEn ? 'responses' : 'lượt gửi'}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-3xl bg-white/70 border-2 border-[#DECDBB] animate-pulse p-6"
                />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-[#CBB8A0] rounded-3xl p-8 text-center">
              <p className="font-quicksand font-black text-base text-[#3D352E]">
                {isEn ? 'No learner reviews yet' : 'Chưa có đánh giá nào được gửi'}
              </p>
              <p className="text-xs sm:text-sm text-[#78685E] mt-1">
                {isEn
                  ? 'Fill in the survey above to share the very first real review.'
                  : 'Hãy điền bảng khảo sát phía trên để gửi cảm nhận thật đầu tiên cho HiVocab.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {reviews.map((r, idx) => {
                const name = String(r.author_name || 'Bạn học').trim();
                const initial = name.charAt(0).toUpperCase() || 'H';
                const avatarColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                const starCount = Math.min(5, Math.max(1, Number(r.rating) || 5));
                const dateLabel = r.created_at
                  ? new Date(r.created_at).toLocaleDateString(isEn ? 'en-US' : 'vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })
                  : '';

                return (
                  <article
                    key={r.id || idx}
                    className="bg-white border-2 border-[#3D352E] rounded-3xl p-6 shadow-[0_4px_0px_#3D352E] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-0.5">
                          {[...Array(starCount)].map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-[#F5B745] text-[#F5B745] shrink-0" />
                          ))}
                        </div>
                        {r.favorite_feature && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FAF5EB] border border-[#DECDBB] text-[10.5px] font-black text-[#5E5147] truncate max-w-[150px]">
                            {r.favorite_feature}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-[#4D423A] leading-relaxed mb-5 whitespace-pre-line break-words">
                        &ldquo;{r.comment}&rdquo;
                      </p>
                    </div>

                    <div className="pt-3.5 border-t-2 border-dashed border-[#DECDBB] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl border-2 border-[#3D352E] flex items-center justify-center font-black text-sm shrink-0 ${avatarColor}`}
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-quicksand font-black text-sm text-[#3D352E] truncate">
                            {name}
                          </h4>
                          <p className="text-[11px] font-bold text-[#86756C] truncate">
                            {r.role_or_goal || (isEn ? 'HiVocab Learner' : 'Học viên HiVocab')}
                          </p>
                        </div>
                      </div>
                      {dateLabel && (
                        <span className="text-[10.5px] font-bold text-[#9A8A7E] shrink-0 tabular-nums">
                          {dateLabel}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Bottom CTA Box */}
        <div className="mt-14 sm:mt-16 w-full bg-white border-2 border-[#3D352E] rounded-[32px] p-6 sm:p-10 shadow-[0_6px_0px_#3D352E] flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
          <div className="space-y-1.5">
            <h3 className="font-quicksand font-black text-xl sm:text-2xl text-[#3D352E]">
              {isEn ? 'Experience HiVocab for yourself today!' : 'Tự mình trải nghiệm HiVocab ngay hôm nay!'}
            </h3>
            <p className="text-xs sm:text-sm text-[#78685E]">
              {isEn
                ? 'Join our friendly learning club and start your joyful 15-minute daily vocabulary habit.'
                : 'Tham gia cùng hội bạn học chăm chỉ và xây dựng thói quen 15 phút ôn từ mỗi ngày.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="w-full md:w-auto px-7 py-3.5 rounded-full bg-[#557A46] hover:bg-[#476739] text-white font-black text-sm sm:text-base border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
          >
            <span>{isEn ? 'Start Studying Now' : 'Bắt đầu học ngay'}</span>
          </button>
        </div>
      </main>

      {/* ── FOOTER ── */}
      <footer className="mt-16 border-t-2 border-dashed border-[#DECDBB] bg-[#FAF5EB]/80 text-[#6E5D53] text-xs py-8 px-4 sm:px-8 text-center">
        <p>© 2026 HiVocab (hivocab.site). {isEn ? 'All rights reserved.' : 'Bản quyền tập vẽ sáp màu được bảo lưu.'}</p>
      </footer>
    </div>
  );
}

export default PageReviews;
