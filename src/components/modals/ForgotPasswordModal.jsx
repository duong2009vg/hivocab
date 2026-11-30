// src/components/modals/ForgotPasswordModal.jsx
// 100% Pure React Modal for Forgot Password via Supabase Auth
import React, { useState, useEffect } from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { TURNSTILE_SITE_KEY } from '../../config/runtime.js';
import { CrayonButton, CrayonInput } from '../ui/crayon/index.jsx';

export function ForgotPasswordModal() {
  const { modals, closeModal } = useModal();
  const { success, error: toastError } = useToast();

  const isOpen = Boolean(modals?.forgotPassword?.open);

  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen || !TURNSTILE_SITE_KEY) return;
    let intervalId = null;
    let attempts = 0;

    const renderWidget = () => {
      attempts++;
      if (typeof window === 'undefined') return true;
      const el = document.getElementById('turnstile-forgot-password');
      if (!el) return false;

      if (window.turnstile && typeof window.turnstile.render === 'function') {
        if (!el.hasChildNodes()) {
          try {
            window.turnstile.render('#turnstile-forgot-password', {
              sitekey: TURNSTILE_SITE_KEY,
              theme: 'auto',
            });
            return true;
          } catch (err) {
            console.warn('[ForgotPasswordModal] Turnstile render error:', err);
          }
        } else {
          return true;
        }
      }
      return attempts > 30;
    };

    if (!renderWidget()) {
      intervalId = setInterval(() => {
        if (renderWidget()) clearInterval(intervalId);
      }, 150);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClose = () => {
    setEmail('');
    setIsSuccess(false);
    setErrorMessage('');
    closeModal('forgotPassword');
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ!');
      return;
    }

    let captchaToken = '';
    if (typeof window !== 'undefined' && typeof window.turnstile !== 'undefined') {
      try {
        captchaToken = window.turnstile.getResponse('#turnstile-forgot-password') || window.turnstile.getResponse();
      } catch (_) {}
    }
    if (!captchaToken && typeof document !== 'undefined') {
      const hiddenInput = document.querySelector('#turnstile-forgot-password [name="cf-turnstile-response"]');
      if (hiddenInput?.value) captchaToken = hiddenInput.value;
    }

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setErrorMessage('Vui lòng hoàn thành xác thực Cloudflare CAPTCHA trước khi gửi!');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}/#reset-password` : '';
      const resetOptions = { redirectTo: redirectUrl };
      if (captchaToken) resetOptions.captchaToken = captchaToken;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), resetOptions);

      if (error) throw error;

      setIsSuccess(true);
      success('Đã gửi email khôi phục mật khẩu!');
    } catch (err) {
      setErrorMessage(err?.message || 'Không thể gửi email đặt lại mật khẩu.');
      toastError(err?.message || 'Lỗi gửi email.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#FAF5EB] rounded-3xl shadow-[0_6px_0px_#3D352E] border-2 border-[#3D352E] p-6 md:p-8 space-y-5 text-[#3D352E] font-['Quicksand',sans-serif]">
        <div className="flex items-center justify-between pb-3 border-b-2 border-[#3D352E]/15">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF5E4] text-[#557A46] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">lock_reset</span>
            </div>
            <div>
              <h2 className="text-lg font-black text-[#3D352E]">Quên mật khẩu</h2>
              <p className="text-xs font-semibold text-[#786F66]">Lấy lại quyền truy cập tài khoản</p>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={handleClose}
            className="w-9 h-9 p-0 shrink-0"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </CrayonButton>
        </div>

        {isSuccess ? (
          <div className="text-center py-4 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#EAF5E4] text-[#557A46] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">mark_email_read</span>
            </div>
            <h3 className="font-black text-[#3D352E]">Kiểm tra hộp thư của bạn</h3>
            <p className="text-xs font-semibold text-[#786F66] leading-relaxed">
              Chúng tôi đã gửi một liên kết đặt lại mật khẩu đến <strong className="text-[#3D352E]">{email}</strong>. Vui lòng kiểm tra cả thư mục Spam/Rác.
            </p>
            <CrayonButton
              variant="primary"
              size="md"
              onClick={handleClose}
              className="mt-2 px-6"
            >
              Đã hiểu
            </CrayonButton>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs font-semibold text-[#786F66] leading-relaxed">
              Nhập địa chỉ email tài khoản của bạn. Chúng tôi sẽ gửi hướng dẫn khôi phục mật khẩu.
            </p>

            <div>
              <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
                Email đăng ký
              </label>
              <CrayonInput
                type="email"
                pill={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="rounded-2xl py-2.5 text-sm shadow-[0_2px_0px_#3D352E]"
              />
            </div>

            {TURNSTILE_SITE_KEY && (
              <div className="flex justify-center pt-1">
                <div id="turnstile-forgot-password"></div>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3 border-t-2 border-dashed border-[#3D352E]/15">
              <CrayonButton
                variant="outline"
                size="sm"
                onClick={handleClose}
                className="px-4"
              >
                Hủy
              </CrayonButton>
              <CrayonButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmitting}
                className="px-5 gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined text-[16px] animate-spin">refresh</span>
                    <span>Đang gửi...</span>
                  </>
                ) : (
                  <span>Gửi liên kết</span>
                )}
              </CrayonButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default ForgotPasswordModal;
