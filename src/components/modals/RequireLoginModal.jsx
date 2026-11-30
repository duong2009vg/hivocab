// src/components/modals/RequireLoginModal.jsx
// 100% Cozy Crayon Handcrafted Theme - Modal thông báo yêu cầu đăng nhập cho khách
import React from 'react';
import { LogIn, UserPlus, X, Check, ArrowRight } from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonButton, CrayonChip } from '../ui/crayon/index.jsx';

export function RequireLoginModal() {
  const { modals, closeModal } = useModal();
  const { navigateTo } = useRoute();

  const modalState = modals?.requireLogin;
  const isOpen = Boolean(modalState?.open);

  if (!isOpen) return null;

  const title = modalState?.title || 'Đăng nhập để tiếp tục';
  const message =
    modalState?.message ||
    'Bạn cần đăng nhập hoặc tạo tài khoản để lưu từ vựng, đồng bộ tiến độ học và sử dụng các tính năng nâng cao nhé!';
  const actionName = modalState?.actionName || null;

  const handleGoToLogin = (mode = 'login') => {
    if (typeof window !== 'undefined') {
      window._initialAuthMode = mode;
    }
    closeModal('requireLogin');
    navigateTo('login');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3D352E]/55 backdrop-blur-xs select-none"
      onClick={() => closeModal('requireLogin')}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#FAF5EB] rounded-3xl border-2 border-[#3D352E] shadow-[0_6px_0px_#3D352E] p-6 text-[#3D352E] font-['Quicksand',sans-serif] relative animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="flex items-center justify-between pb-3.5 mb-4 border-b-2 border-[#3D352E]/15">
          <div className="flex items-center gap-2.5">
            <LogIn className="w-7 h-7 text-[#DE5D53] shrink-0" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-[#3D352E] tracking-tight">
                {title}
              </h2>
              <span className="inline-block text-[10px] font-bold text-[#786F66] uppercase tracking-wider">
                Chế độ khách trải nghiệm
              </span>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={() => closeModal('requireLogin')}
            className="w-9 h-9 p-0 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4 text-[#3D352E]" />
          </CrayonButton>
        </div>

        {/* Center Mascot & Content */}
        <div className="flex flex-col items-center text-center py-2 px-1">
          <div className="relative mb-3 flex items-center justify-center">
            <div className="w-24 h-24 rounded-full bg-[#FDEEE9] border-2 border-dashed border-[#DE5D53]/40 absolute"></div>
            <img
              src="/mascot/mascot_cozy.png"
              alt="Bé Hổ HiVocab"
              className="w-24 h-24 object-contain relative z-10 mix-blend-multiply drop-shadow-sm select-none"
            />
          </div>

          {actionName && (
            <CrayonChip tone="coral" className="mb-2 px-3 py-1">
              Tính năng: {actionName}
            </CrayonChip>
          )}

          <p className="text-xs sm:text-sm text-[#786F66] font-semibold leading-relaxed mb-5">
            {message}
          </p>

          {/* Quick Perks Pill */}
          <div className="w-full bg-white rounded-2xl border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] p-3.5 mb-5 text-left text-xs space-y-2">
            <div className="flex items-center gap-2 text-[#3D352E] font-bold">
              <Check className="w-4 h-4 text-[#557A46] shrink-0" />
              <span>Lưu và đồng bộ từ vựng cá nhân vĩnh viễn</span>
            </div>
            <div className="flex items-center gap-2 text-[#3D352E] font-bold">
              <Check className="w-4 h-4 text-[#557A46] shrink-0" />
              <span>Ghi nhận chu kỳ ngắt quãng SRS &amp; giữ streak học tập</span>
            </div>
            <div className="flex items-center gap-2 text-[#3D352E] font-bold">
              <Check className="w-4 h-4 text-[#557A46] shrink-0" />
              <span>Dùng AI đặt câu ví dụ và giải thích từ chuyên sâu</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <CrayonButton
            variant="secondary"
            size="md"
            onClick={() => handleGoToLogin('login')}
            className="w-full gap-2"
          >
            <span>Đăng nhập ngay</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </CrayonButton>

          <CrayonButton
            variant="outline"
            size="md"
            onClick={() => handleGoToLogin('signup')}
            className="w-full bg-[#EAF5E4] hover:bg-[#dcead4] text-[#3D6130] gap-2"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Tạo tài khoản mới (Miễn phí)</span>
          </CrayonButton>

          <button
            type="button"
            onClick={() => closeModal('requireLogin')}
            className="w-full py-2 text-center text-xs font-bold text-[#786F66] hover:text-[#3D352E] transition-colors cursor-pointer"
          >
            Để sau, tôi muốn tiếp tục xem thử
          </button>
        </div>
      </div>
    </div>
  );
}

export default RequireLoginModal;
