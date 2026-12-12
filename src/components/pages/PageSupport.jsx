// src/components/pages/PageSupport.jsx
// Trang hỗ trợ & CSKH HiVocab hỗ trợ song ngữ Tiếng Anh (Mặc định) và Tiếng Việt theo phong cách Cozy Crayon Handcrafted
import React, { useState } from 'react';
import {
  Bug,
  Check,
  Compass,
  Copy,
  ExternalLink,
  MessageCircle,
  Phone,
  Sparkles,
} from 'lucide-react';
import { useRoute } from '../../router/RouteContext.jsx';
import { useLandingLang } from '../../context/LandingLangContext.jsx';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { submitUserReport } from '../../services/reportService.js';
import { SUPPORT_FACEBOOK_URL, SUPPORT_ZALO_URL } from '../../config/runtime.js';
import { getBrowserDiagnosticLogs, getSanitizedCurrentUrl } from '../../utils/browserLogger.js';
import LanguageSwitcher from '../common/LanguageSwitcher.jsx';

function FacebookLogoIcon({ className = 'w-6 h-6' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H16.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.3v3H10v8h3.5z" />
    </svg>
  );
}

export function PageSupport() {
  const { navigateTo } = useRoute();
  const { isEn } = useLandingLang();
  const { user } = useAuth();

  const [copied, setCopied] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    contact: '',
    message: '',
  });

  const handleCopyZalo = () => {
    const phone = '0846407898';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(phone)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        })
        .catch(() => {
          prompt(isEn ? 'Admin Zalo / Phone:' : 'Số điện thoại Zalo Admin:', phone);
        });
    } else {
      prompt(isEn ? 'Admin Zalo / Phone:' : 'Số điện thoại Zalo Admin:', phone);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = formData.name.trim() || (isEn ? 'Friend' : 'Bạn');
    const contact = formData.contact.trim();
    const message = formData.message.trim();

    if (!message) return;

    setIsSubmitting(true);
    try {
      const validUserId = typeof user?.id === 'string' && user.id.length === 36 ? user.id : null;
      const userEmail = contact.includes('@') ? contact : user?.email || null;

      const payload = {
        user_id: validUserId,
        user_email: userEmail,
        report_type: 'Góp ý',
        feature_context: 'Trang Hỗ trợ & CSKH (/support)',
        description: `[Góp ý / CSKH] Họ tên: ${name} | Liên hệ: ${contact}\n\nNội dung: ${message}`,
        context_data: {
          fullName: name,
          contactInfo: contact,
          source: 'page_support',
          url: getSanitizedCurrentUrl(),
        },
        device_info: getBrowserDiagnosticLogs(),
        status: 'pending',
      };

      try {
        await submitUserReport(payload);
      } catch (err) {
        console.warn('[PageSupport] Submit warning:', err);
      }

      if (isEn) {
        alert(
          `Thank you ${name}! HiVocab has received your message. For urgent assistance, please message Admin via Zalo (+84 846 407 898) or our official Facebook Fanpage.`
        );
      } else {
        alert(
          `Cảm ơn ${name}! HiVocab đã tiếp nhận thông tin của bạn. Nếu cần xử lý gấp, bạn có thể nhắn qua Zalo Admin (0846 407 898) hoặc Fanpage Facebook HiVocab nhé!`
        );
      }

      setFormData({ name: '', contact: '', message: '' });
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 5000);
    } catch (err) {
      console.error('[PageSupport] Submit exception:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="page-support"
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
              onClick={() => navigateTo('reviews')}
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#5E5147] hover:text-[#3D352E] hover:bg-[#FAF5EB] rounded-full transition-all cursor-pointer"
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
              className="px-4 py-1.5 text-xs sm:text-sm font-black text-[#DE5D53] bg-[#FDEAE2] rounded-full transition-all cursor-pointer"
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
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-10 sm:py-14">
        {/* Header Intro */}
        <div className="text-center mb-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAF3E7] text-[#557A46] text-xs font-black uppercase tracking-wider border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
            <span>{isEn ? 'Support Center & Helpdesk' : 'Trung tâm hỗ trợ & CSKH'}</span>
          </div>

          <h1 className="font-quicksand font-black text-3xl sm:text-5xl text-[#3D352E] tracking-tight">
            {isEn ? 'How Can We Help You?' : 'Chúng tôi có thể giúp gì cho bạn?'}
          </h1>

          <p className="text-sm sm:text-base text-[#6E5D53] font-medium max-w-lg mx-auto leading-relaxed">
            {isEn
              ? 'HiVocab is here to support your learning journey via Zalo, Facebook Fanpage, or direct ticket.'
              : 'Admin sẵn sàng hỗ trợ kỹ thuật, giải đáp lộ trình học và lắng nghe góp ý 24/7 qua Zalo hoặc Fanpage Facebook.'}
          </p>
        </div>

        {/* ── OFFICIAL CHANNELS: ZALO & FACEBOOK FANPAGE ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
          {/* ZALO ADMIN CARD */}
          <div className="bg-white border-2 border-[#3D352E] rounded-3xl p-6 shadow-[0_5px_0px_#3D352E] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-[#0068FF] text-white border-2 border-[#3D352E] flex items-center justify-center font-black text-2xl shadow-[0_2px_0px_#3D352E] shrink-0">
                  Z
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF3E7] text-[#557A46] text-[10.5px] font-black border border-[#557A46]/30">
                    <span className="w-2 h-2 rounded-full bg-[#557A46] animate-pulse" />
                    <span>{isEn ? 'Online 24/7 • Fast Reply' : 'Trực tuyến 24/7 • Phản hồi nhanh'}</span>
                  </div>
                  <h2 className="font-quicksand font-black text-lg text-[#3D352E] mt-1">
                    {isEn ? 'Official Zalo Support' : 'Kênh Zalo Chính Thức'}
                  </h2>
                </div>
              </div>

              <div className="bg-[#FAF5EB] rounded-2xl p-3.5 mb-4 border-2 border-[#3D352E] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] text-[#78685E] font-bold block">
                    {isEn ? 'Admin Phone / Zalo:' : 'SĐT / Zalo Admin:'}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-[#DE5D53] tracking-wider font-mono">
                    0846 407 898
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyZalo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FAF5EB] text-[#3D352E] text-xs font-black border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#557A46]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? (isEn ? 'Copied!' : 'Đã chép!') : isEn ? 'Copy' : 'Sao chép'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={SUPPORT_ZALO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#0068FF] hover:bg-[#0054cc] text-white font-black text-xs sm:text-sm rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Chat on Zalo' : 'Nhắn Zalo ngay'}</span>
              </a>
              <a
                href="tel:0846407898"
                className="flex items-center justify-center gap-1.5 py-2.5 px-4 bg-white hover:bg-[#FAF5EB] text-[#3D352E] font-black text-xs sm:text-sm rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Call' : 'Gọi'}</span>
              </a>
            </div>
          </div>

          {/* FACEBOOK FANPAGE CARD */}
          <div className="bg-white border-2 border-[#3D352E] rounded-3xl p-6 shadow-[0_5px_0px_#3D352E] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-[#1877F2] text-white border-2 border-[#3D352E] flex items-center justify-center shadow-[0_2px_0px_#3D352E] shrink-0">
                  <FacebookLogoIcon className="w-7 h-7" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E8F1FD] text-[#1877F2] text-[10.5px] font-black border border-[#1877F2]/30">
                    <span>{isEn ? 'Updates & Messenger Inbox' : 'Cập nhật tính năng & Inbox'}</span>
                  </div>
                  <h2 className="font-quicksand font-black text-lg text-[#3D352E] mt-1">
                    {isEn ? 'Official Facebook Fanpage' : 'Fanpage Facebook HiVocab'}
                  </h2>
                </div>
              </div>

              <div className="bg-[#FAF5EB] rounded-2xl p-3.5 mb-4 border-2 border-[#3D352E]">
                <p className="text-xs sm:text-sm font-bold text-[#4D423A] leading-relaxed">
                  {isEn
                    ? 'Follow our Fanpage for new deck releases, 2-month Pro gift missions, or message us directly anytime.'
                    : 'Theo dõi Fanpage để nhận thông báo tính năng mới, nhiệm vụ nhận Pro miễn phí hoặc nhắn tin trực tiếp với Admin.'}
                </p>
              </div>
            </div>

            <a
              href={SUPPORT_FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 py-2.5 px-5 bg-[#1877F2] hover:bg-[#1464CC] text-white font-black text-xs sm:text-sm rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer"
            >
              <FacebookLogoIcon className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Visit Facebook Fanpage' : 'Mở Fanpage Facebook'}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
            </a>
          </div>
        </div>

        {/* ── WELCOME & GIFT NOTICE ── */}
        <div className="bg-white border-2 border-[#3D352E] rounded-2xl p-5 mb-6 shadow-[0_4px_0px_#3D352E] flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#FEF9EE] border-2 border-[#3D352E] flex items-center justify-center text-[#D97706] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="text-xs sm:text-sm leading-relaxed text-[#5C4F46]">
            <h3 className="font-quicksand font-black text-base text-[#3D352E] mb-1">
              {isEn
                ? 'Official Launch: 84,370+ Words & Pro Gift Campaign'
                : 'HiVocab đã sẵn sàng với 84.370+ từ vựng & Quà tặng Pro'}
            </h3>
            <p>
              {isEn
                ? 'If you encounter any display, audio, or sync issues while studying, take a quick screenshot and message Admin via Zalo (0846 407 898) or Facebook Fanpage for immediate help.'
                : 'Trong quá trình học, nếu gặp lỗi hiển thị, âm thanh hay đồng bộ, bạn vui lòng chụp ảnh màn hình gửi qua Zalo 0846 407 898 hoặc Fanpage Facebook để Admin hỗ trợ khắc phục ngay nhé.'}
            </p>
          </div>
        </div>

        {/* ── QUICK TOPICS ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <a
            href={SUPPORT_ZALO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border-2 border-[#3D352E] rounded-2xl p-4 flex items-center gap-3.5 shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 transition-all cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-[#FEEFEA] border-2 border-[#3D352E] flex items-center justify-center text-[#DE5D53] shrink-0">
              <Bug className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-quicksand font-black text-sm text-[#3D352E]">
                {isEn ? 'Bug & Issue Report (Zalo)' : 'Báo lỗi kỹ thuật (Zalo)'}
              </h4>
              <p className="text-[11px] font-semibold text-[#86756C]">
                {isEn ? 'Display, audio, or sync concerns' : 'Sự cố hiển thị, âm thanh, đồng bộ'}
              </p>
            </div>
          </a>

          <a
            href={SUPPORT_FACEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white border-2 border-[#3D352E] rounded-2xl p-4 flex items-center gap-3.5 shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 transition-all cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-[#E8F1FD] border-2 border-[#3D352E] flex items-center justify-center text-[#1877F2] shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-quicksand font-black text-sm text-[#3D352E]">
                {isEn ? 'Community & Updates (Fanpage)' : 'Cộng đồng & Lộ trình (Fanpage)'}
              </h4>
              <p className="text-[11px] font-semibold text-[#86756C]">
                {isEn ? 'Follow news, IELTS & THPT study tips' : 'Cập nhật tính năng, mẹo ôn IELTS & THPT'}
              </p>
            </div>
          </a>
        </div>

        {/* ── CONTACT FORM ── */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border-2 border-[#3D352E] rounded-3xl p-6 sm:p-8 flex flex-col gap-4 shadow-[0_4px_0px_#3D352E]"
        >
          <div>
            <h2 className="font-quicksand font-black text-lg text-[#3D352E]">
              {isEn ? 'Send a Message or Feedback' : 'Gửi tin nhắn hoặc góp ý'}
            </h2>
            <p className="text-xs text-[#78685E] mt-0.5">
              {isEn
                ? 'We value every suggestion to make HiVocab better each day.'
                : 'Chúng tôi trân trọng từng ý kiến đóng góp của bạn để hoàn thiện HiVocab mỗi ngày.'}
            </p>
          </div>

          {submitted && (
            <div className="p-3.5 bg-[#EAF3E7] text-[#557A46] border-2 border-[#557A46] rounded-xl text-xs font-black">
              {isEn
                ? 'Message submitted successfully! Admin will get back to you shortly.'
                : 'Đã gửi thông tin thành công! Admin sẽ phản hồi bạn trong thời gian sớm nhất.'}
            </div>
          )}

          <div>
            <label htmlFor="support-name" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
              {isEn ? 'Your Name' : 'Họ và tên'}
            </label>
            <input
              type="text"
              id="support-name"
              required
              placeholder={isEn ? 'Alex Smith' : 'Nguyễn Văn A'}
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-2.5 rounded-xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
            />
          </div>

          <div>
            <label htmlFor="support-contact" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
              {isEn ? 'Email or Phone / Zalo' : 'Email hoặc Số điện thoại (Zalo)'}
            </label>
            <input
              type="text"
              id="support-contact"
              required
              placeholder={isEn ? 'example@email.com' : 'Ví dụ: nam@gmail.com hoặc 0912...'}
              value={formData.contact}
              onChange={(e) => setFormData((prev) => ({ ...prev, contact: e.target.value }))}
              className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-2.5 rounded-xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
            />
          </div>

          <div>
            <label htmlFor="support-message" className="block text-xs font-black text-[#3D352E] uppercase tracking-wider mb-1.5">
              {isEn ? 'Message / Bug Description' : 'Nội dung câu hỏi / Báo lỗi'}
            </label>
            <textarea
              id="support-message"
              required
              placeholder={isEn ? 'Describe your question or the issue you found...' : 'Mô tả chi tiết câu hỏi hoặc lỗi bạn gặp phải...'}
              rows="4"
              value={formData.message}
              onChange={(e) => setFormData((prev) => ({ ...prev, message: e.target.value }))}
              className="w-full bg-[#FAF5EB] border-2 border-[#3D352E] focus:bg-white px-4 py-2.5 rounded-xl outline-none resize-none text-[#3D352E] text-xs sm:text-sm font-bold transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#557A46] hover:bg-[#476739] disabled:opacity-60 text-white font-black py-3.5 rounded-full border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer text-sm"
          >
            {isSubmitting && (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-1" />
            )}
            <span>{isSubmitting ? (isEn ? 'Sending...' : 'Đang gửi...') : isEn ? 'Send to Admin' : 'Gửi thông tin cho Admin'}</span>
          </button>
        </form>
      </main>

      {/* ── FOOTER ── */}
      <footer className="mt-16 border-t-2 border-dashed border-[#DECDBB] bg-[#FAF5EB]/80 text-[#6E5D53] text-xs py-8 px-4 sm:px-8 text-center">
        <p>© 2026 HiVocab (hivocab.site). {isEn ? 'All rights reserved.' : 'Bản quyền tập vẽ sáp màu được bảo lưu.'}</p>
      </footer>
    </div>
  );
}

export default PageSupport;
