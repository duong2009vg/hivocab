// src/components/modals/AuthErrorModal.jsx
// 100% Pure React Modal for Authentication Errors
import React from 'react';
import { useModal } from '../../context/ModalContext.jsx';
import { CrayonButton, CrayonDialog } from '../ui/crayon/index.jsx';

export function AuthErrorModal() {
  const { modals, closeModal } = useModal();
  const isOpen = Boolean(modals?.authError?.open);
  const desc = modals?.authError?.desc || 'Đã có lỗi xảy ra trong quá trình xác thực tài khoản.';

  if (!isOpen) return null;

  const handleClose = () => {
    closeModal('authError');
  };

  return (
    <CrayonDialog
      open={isOpen}
      onClose={handleClose}
      labelledBy="auth-error-modal-title"
      className="max-w-sm p-6 space-y-4 text-center"
    >
      <div className="w-14 h-14 rounded-2xl bg-[#FDEEE9] text-[#DE5D53] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center mx-auto">
        <span className="material-symbols-outlined text-3xl" aria-hidden="true">error_outline</span>
      </div>

      <h2 id="auth-error-modal-title" className="text-base sm:text-lg font-black text-[#3D352E]">Lỗi xác thực</h2>
      <p className="text-xs font-semibold text-[#786F66] leading-relaxed">{desc}</p>

      <div className="pt-2">
        <CrayonButton
          variant="primary"
          size="md"
          onClick={handleClose}
          autoFocus
          className="w-full"
        >
          Đã hiểu
        </CrayonButton>
      </div>
    </CrayonDialog>
  );
}

export default AuthErrorModal;
