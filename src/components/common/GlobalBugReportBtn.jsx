import React from 'react';
import { useModal } from '../../context/ModalContext.jsx';

export function GlobalBugReportBtn() {
  const { openModal } = useModal();

  return (
    <button
      id="global-bug-report-btn"
      onClick={() => openModal('bugReport')}
      className="fixed bottom-20 sm:bottom-6 right-5 z-[80] flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] rounded-full shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] text-[#3D352E] text-xs font-extrabold hover:text-[#DE5D53] transition-all cursor-pointer group select-none"
      title="Báo lỗi hoặc góp ý phản hồi"
    >
      <span className="material-symbols-outlined text-[#DE5D53] text-[18px] group-hover:scale-110 transition-transform">flag</span>
      <span className="hidden sm:inline text-[#3D352E] group-hover:text-[#DE5D53]">Báo lỗi &amp; Góp ý</span>
    </button>
  );
}

export default GlobalBugReportBtn;
