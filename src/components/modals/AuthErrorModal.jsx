// src/components/modals/AuthErrorModal.jsx
// 100% Pure React Modal for Authentication Errors
import React from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';

export function AuthErrorModal() {
  const { modals, closeModal } = useModal();
  const isOpen = Boolean(modals?.authError?.open);
  const desc = modals?.authError?.desc || 'Đã có lỗi xảy ra trong quá trình xác thực tài khoản.';

  if (!isOpen) return null;

  const handleClose = () => {
    closeModal('authError');
  };

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="w-full max-w-sm bg-[#FAF5EB] rounded-3xl shadow-[0_6px_0px_#3D352E] overflow-hidden border-2 border-[#3D352E] p-6 space-y-4 text-center text-[#3D352E] font-['Quicksand',sans-serif]">
        <div className="w-14 h-14 rounded-2xl bg-[#FDEEE9] text-[#DE5D53] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-3xl">error_outline</span>
        </div>

        <h3 className="text-base sm:text-lg font-black text-[#3D352E]">Lỗi xác thực</h3>
        <p className="text-xs font-semibold text-[#786F66] leading-relaxed">{desc}</p>

        <div className="pt-2">
          <CrayonButton
            variant="primary"
            size="md"
            onClick={handleClose}
            className="w-full"
          >
            Đã hiểu
          </CrayonButton>
        </div>
      </div>
    </div>
  );
}

export default AuthErrorModal;
