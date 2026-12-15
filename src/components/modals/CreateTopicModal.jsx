// src/components/modals/CreateTopicModal.jsx
// 100% Pure React Modal for Creating Topics and Folders
// Cozy Crayon Handcrafted Design System (Sáp màu & Sổ tay thủ công)
import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Folder,
  X,
  ArrowLeft,
  FolderPlus,
  AlertCircle,
  RotateCcw,
  GraduationCap,
  Library,
  Award,
  Medal,
  Globe,
  Quote,
  FolderHeart,
  Lightbulb,
  BookOpenText,
  Star,
} from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { createTopic, getCachedTopics } from '../../services/topicsService.js';
import { CrayonButton, CrayonDialog } from '../ui/crayon/index.jsx';

const AVAILABLE_ICONS = [
  { id: 'folder', Icon: Folder },
  { id: 'menu_book', Icon: BookOpen },
  { id: 'school', Icon: GraduationCap },
  { id: 'library_books', Icon: Library },
  { id: 'workspace_premium', Icon: Award },
  { id: 'military_tech', Icon: Medal },
  { id: 'public', Icon: Globe },
  { id: 'format_quote', Icon: Quote },
  { id: 'folder_special', Icon: FolderHeart },
  { id: 'lightbulb', Icon: Lightbulb },
  { id: 'auto_stories', Icon: BookOpenText },
  { id: 'star', Icon: Star },
];

export function CreateTopicModal() {
  const { modals, closeModal } = useModal();
  const { success, error: toastError } = useToast();

  const isOpen = Boolean(modals?.createTopic?.open);

  const [step, setStep] = useState('select'); // 'select' | 'topic' | 'folder'
  const [topicName, setTopicName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('folder');
  const [selectedCategory, setSelectedCategory] = useState('general');
  const [userFolders, setUserFolders] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Folder creation state
  const [folderName, setFolderName] = useState('');
  const [folderType, setFolderType] = useState('normal'); // 'normal' | 'exam'

  // Load user folders from localStorage & cached topics
  useEffect(() => {
    if (!isOpen) return;
    setStep(modals?.createTopic?.initialStep || 'select');
    setTopicName('');
    setSelectedIcon('folder');
    setFolderName('');
    setErrorMessage('');
    setIsSubmitting(false);

    try {
      const savedFolders = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
      const cached = getCachedTopics();
      const catSet = new Set(['Từ vựng của tôi', 'Cá nhân', 'IELTS', 'THPT-QG', 'Giao tiếp', 'general']);
      const defaultCat = modals?.createTopic?.defaultCategory;
      if (defaultCat) catSet.add(defaultCat);
      
      savedFolders.forEach((f) => f?.name && catSet.add(f.name));
      cached.forEach((t) => t?.category && catSet.add(t.category));

      const list = Array.from(catSet);
      setUserFolders(list);
      setSelectedCategory(defaultCat || list[0] || 'Từ vựng của tôi');
    } catch (_) {
      const defaultCat = modals?.createTopic?.defaultCategory;
      setUserFolders(defaultCat ? [defaultCat, 'Từ vựng của tôi', 'Cá nhân'] : ['Từ vựng của tôi', 'Cá nhân']);
      if (defaultCat) setSelectedCategory(defaultCat);
    }
  }, [isOpen, modals?.createTopic?.initialStep, modals?.createTopic?.defaultCategory]);

  if (!isOpen) return null;

  const handleClose = () => {
    setErrorMessage('');
    closeModal('createTopic');
  };

  const handleCreateTopicSubmit = async (e) => {
    e?.preventDefault();
    if (!topicName.trim()) {
      setErrorMessage('Vui lòng nhập tên chủ đề!');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const newTopic = await createTopic(topicName.trim(), selectedIcon, selectedCategory);
      success('Tạo chủ đề mới thành công!');
      handleClose();

      // Trigger refresh with created topic in detail
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: { topic: newTopic } }));
        window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { topic: newTopic, timestamp: Date.now() } }, window.location.origin);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Có lỗi xảy ra khi tạo chủ đề.');
      toastError(err?.message || 'Lỗi tạo chủ đề.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateFolderSubmit = (e) => {
    e?.preventDefault();
    if (!folderName.trim()) {
      setErrorMessage('Vui lòng nhập tên thư mục!');
      return;
    }

    try {
      const saved = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
      const exists = saved.some((f) => (f.name || '').toLowerCase() === folderName.trim().toLowerCase());
      if (exists) {
        setErrorMessage('Thư mục này đã tồn tại!');
        return;
      }

      saved.push({ name: folderName.trim(), isExam: folderType === 'exam' });
      localStorage.setItem('hivocab_user_folders', JSON.stringify(saved));
      success(`Đã tạo thư mục "${folderName.trim()}"!`);

      // Cập nhật lại dropdown và chuyển về tạo chủ đề với thư mục vừa tạo
      setUserFolders((prev) => [...prev, folderName.trim()]);
      setSelectedCategory(folderName.trim());
      setStep('topic');
      setErrorMessage('');

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hi:topics-updated'));
        window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { folder: folderName.trim(), timestamp: Date.now() } }, window.location.origin);
      }
    } catch (err) {
      setErrorMessage('Không thể lưu thư mục mới.');
    }
  };

  return (
    <CrayonDialog
      open={isOpen}
      onClose={handleClose}
      labelledBy="create-topic-modal-title"
      className="max-w-md p-0 select-none"
    >
      <div className="w-full flex flex-col text-[#382E2B]">
        {/* ── BƯỚC 1: Chọn tạo Chủ đề hay Thư mục ── */}
        {step === 'select' && (
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 id="create-topic-modal-title" className="text-lg sm:text-2xl font-black font-quicksand text-[#382E2B] leading-tight">
                  Bạn muốn tạo gì?
                </h2>
                <p className="text-xs font-bold text-[#6E6259] mt-1">
                  Tổ chức và lưu trữ kho từ vựng tiếng Anh
                </p>
              </div>
              <CrayonButton
                variant="outline"
                size="icon"
                onClick={handleClose}
                className="shrink-0"
                title="Đóng"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </CrayonButton>
            </div>

            {/* 2 Option Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => setStep('topic')}
                className="group flex flex-col items-center gap-2.5 sm:gap-3.5 p-3.5 sm:p-5 rounded-3xl bg-white hover:bg-[#FAF5EB]/40 border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all text-center cursor-pointer"
              >
                <BookOpen className="w-11 h-11 text-[#557A46] group-hover:scale-105 transition-transform" />
                <div>
                  <p className="font-black font-quicksand text-base text-[#3D352E]">Tạo Chủ đề</p>
                  <p className="text-[11px] font-bold text-[#786F66] mt-0.5 leading-snug">Chứa danh sách từ vựng</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep('folder')}
                className="group flex flex-col items-center gap-2.5 sm:gap-3.5 p-3.5 sm:p-5 rounded-3xl bg-white hover:bg-[#FAF5EB]/40 border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] transition-all text-center cursor-pointer"
              >
                <Folder className="w-11 h-11 text-[#D9822B] group-hover:scale-105 transition-transform" />
                <div>
                  <p className="font-black font-quicksand text-base text-[#3D352E]">Tạo Thư mục</p>
                  <p className="text-[11px] font-bold text-[#786F66] mt-0.5 leading-snug">Gom nhóm nhiều chủ đề</p>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ── BƯỚC 2A: Form Tạo Chủ đề ── */}
        {step === 'topic' && (
          <form onSubmit={handleCreateTopicSubmit} className="p-4 sm:p-6 flex flex-col flex-1 space-y-4">
            {/* Header with Back and Close */}
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#E3D7C5]">
              <CrayonButton
                variant="outline"
                size="icon"
                onClick={() => setStep('select')}
                className="shrink-0"
                title="Quay lại"
                aria-label="Quay lại"
              >
                <ArrowLeft className="w-4 h-4" />
              </CrayonButton>
              <h2 id="create-topic-modal-title" className="text-lg sm:text-xl font-black font-quicksand text-[#382E2B]">Tạo Chủ đề mới</h2>
              <CrayonButton
                variant="outline"
                size="icon"
                onClick={handleClose}
                className="ml-auto shrink-0"
                title="Đóng"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </CrayonButton>
            </div>

            {/* Topic Name */}
            <div>
              <label className="block text-xs font-black font-quicksand uppercase tracking-wider text-[#6E6259] mb-1.5">
                TÊN CHỦ ĐỀ <span className="text-[#D95D39]">*</span>
              </label>
              <input
                type="text"
                maxLength={60}
                required
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="Ví dụ: IELTS Reading Vocab Unit 1..."
                className="w-full bg-[#FFFDF9] border-[1.5px] sm:border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] px-4 py-2.5 rounded-2xl text-base sm:text-sm font-bold text-[#382E2B] focus:ring-2 focus:ring-[#4D6B53] focus:outline-none placeholder:text-[#6E6259]/60 transition-all"
              />
            </div>

            {/* Icon Picker */}
            <div>
              <label className="block text-xs font-black font-quicksand uppercase tracking-wider text-[#6E6259] mb-2">
                BIỂU TƯỢNG
              </label>
              <div className="grid grid-cols-6 gap-2">
                {AVAILABLE_ICONS.map(({ id: iconId, Icon }) => (
                  <button
                    key={iconId}
                    type="button"
                    onClick={() => setSelectedIcon(iconId)}
                    aria-label={`Biểu tượng ${iconId}`}
                    className={`h-11 w-full rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
                      selectedIcon === iconId
                        ? 'bg-[#382E2B] text-white border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B]'
                        : 'bg-[#FFFDF9] hover:bg-[#FAF5EB] text-[#382E2B] border-[1.5px] border-[#E3D7C5] hover:border-[#382E2B]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </button>
                ))}
              </div>
            </div>

            {/* Folder Dropdown */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-black font-quicksand uppercase tracking-wider text-[#6E6259]">
                  THƯ MỤC LƯU TRỮ
                </label>
                <button
                  type="button"
                  onClick={() => setStep('folder')}
                  className="text-xs font-extrabold text-[#D95D39] hover:underline cursor-pointer flex items-center gap-1 min-h-[36px]"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Tạo thư mục mới</span>
                </button>
              </div>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-[#FFFDF9] border-[1.5px] sm:border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] px-4 py-2.5 rounded-2xl text-base sm:text-sm font-bold text-[#382E2B] focus:ring-2 focus:ring-[#4D6B53] focus:outline-none cursor-pointer transition-all"
              >
                {userFolders.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-2xl bg-[#FBECE7] border-[1.5px] border-[#D95D39] text-[#D95D39] text-xs font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Buttons */}
            <div className="pt-2 flex gap-3 mt-auto">
              <CrayonButton
                variant="outline"
                size="md"
                onClick={() => setStep('select')}
                className="flex-1"
              >
                Quay lại
              </CrayonButton>
              <CrayonButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmitting}
                className="flex-1 gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin" />
                    <span>Đang tạo...</span>
                  </>
                ) : (
                  <span>Tạo chủ đề</span>
                )}
              </CrayonButton>
            </div>
          </form>
        )}

        {/* ── BƯỚC 2B: Form Tạo Thư mục ── */}
        {step === 'folder' && (
          <form onSubmit={handleCreateFolderSubmit} className="p-4 sm:p-6 flex flex-col flex-1 space-y-4">
            {/* Header with Back and Close */}
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#E3D7C5]">
              <CrayonButton
                variant="outline"
                size="icon"
                onClick={() => setStep('select')}
                className="shrink-0"
                title="Quay lại"
                aria-label="Quay lại"
              >
                <ArrowLeft className="w-4 h-4" />
              </CrayonButton>
              <h2 id="create-topic-modal-title" className="text-lg sm:text-xl font-black font-quicksand text-[#382E2B]">Tạo Thư mục mới</h2>
              <CrayonButton
                variant="outline"
                size="icon"
                onClick={handleClose}
                className="ml-auto shrink-0"
                title="Đóng"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </CrayonButton>
            </div>

            {/* Folder Name */}
            <div>
              <label className="block text-xs font-black font-quicksand uppercase tracking-wider text-[#6E6259] mb-1.5">
                TÊN THƯ MỤC <span className="text-[#D95D39]">*</span>
              </label>
              <input
                type="text"
                maxLength={60}
                required
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="Ví dụ: Destination B1-B2, Cambridge 20..."
                className="w-full bg-[#FFFDF9] border-[1.5px] sm:border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] px-4 py-2.5 rounded-2xl text-base sm:text-sm font-bold text-[#382E2B] focus:ring-2 focus:ring-[#4D6B53] focus:outline-none placeholder:text-[#6E6259]/60 transition-all"
              />
            </div>

            {/* Folder Type Radio */}
            <div>
              <label className="block text-xs font-black font-quicksand uppercase tracking-wider text-[#6E6259] mb-2">
                LOẠI THƯ MỤC
              </label>
              <div className="flex flex-col gap-2.5">
                <label
                  onClick={() => setFolderType('normal')}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                    folderType === 'normal'
                      ? 'border-[#4D6B53] bg-[#E8F1E8] shadow-[0_2px_0px_#382E2B]'
                      : 'border-[#E3D7C5] bg-[#FFFDF9] hover:bg-[#FAF5EB]'
                  }`}
                >
                  <input
                    type="radio"
                    name="folderType"
                    checked={folderType === 'normal'}
                    onChange={() => setFolderType('normal')}
                    className="mt-0.5 accent-[#4D6B53] shrink-0"
                  />
                  <div>
                    <p className="font-black font-quicksand text-xs text-[#382E2B]">Thư mục thông thường</p>
                    <p className="text-[11px] font-bold text-[#6E6259] leading-snug">Danh sách phẳng phù hợp Oxford, IELTS, Từ cá nhân...</p>
                  </div>
                </label>

                <label
                  onClick={() => setFolderType('exam')}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                    folderType === 'exam'
                      ? 'border-[#D95D39] bg-[#FBECE7] shadow-[0_2px_0px_#382E2B]'
                      : 'border-[#E3D7C5] bg-[#FFFDF9] hover:bg-[#FAF5EB]'
                  }`}
                >
                  <input
                    type="radio"
                    name="folderType"
                    checked={folderType === 'exam'}
                    onChange={() => setFolderType('exam')}
                    className="mt-0.5 accent-[#D95D39] shrink-0"
                  />
                  <div>
                    <p className="font-black font-quicksand text-xs text-[#382E2B] flex items-center gap-1.5">
                      <span>Thư mục đề thi</span>
                      <span className="text-[10px] font-black text-[#D95D39] bg-[#FBECE7] border border-[#D95D39] px-2 py-0.5 rounded-full">
                        Test → Passage
                      </span>
                    </p>
                    <p className="text-[11px] font-bold text-[#6E6259] leading-snug">Phân cấp Test và Passage (Cambridge, IELTS Actual Tests...)</p>
                  </div>
                </label>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-2xl bg-[#FBECE7] border-[1.5px] border-[#D95D39] text-[#D95D39] text-xs font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Buttons */}
            <div className="pt-2 flex gap-3 mt-auto">
              <CrayonButton
                variant="outline"
                size="md"
                onClick={() => setStep('select')}
                className="flex-1"
              >
                Quay lại
              </CrayonButton>
              <CrayonButton
                type="submit"
                variant="primary"
                size="md"
                className="flex-1"
              >
                Tạo thư mục
              </CrayonButton>
            </div>
          </form>
        )}
      </div>
    </CrayonDialog>
  );
}

export default CreateTopicModal;
