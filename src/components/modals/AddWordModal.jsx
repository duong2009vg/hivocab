// src/components/modals/AddWordModal.jsx
// Modal thêm từ vựng mới - Phong cách Cozy Crayon ấm áp (Sáp màu & Sổ tay học tập)

import React, { useState, useEffect, useCallback } from 'react';
import { 
  BookOpen, 
  Sparkles, 
  RotateCcw, 
  Volume2, 
  AlertTriangle, 
  Check, 
  ArrowRight, 
  X, 
  Plus 
} from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useSound } from '../../hooks/useSound.js';
import { supabase } from '../../lib/supabaseClient.js';
import { addWord } from '../../services/db.js';
import { autofillWordWithAI } from '../../services/dictionaryService.js';
import { CrayonButton } from '../ui/crayon/index.jsx';

export function AddWordModal() {
  const { modals, openModal, closeModal } = useModal();
  const { success, error: toastError } = useToast();
  const { playWord } = useSound();

  const isOpen = Boolean(modals?.addWord?.open);
  const initialTopicId = modals?.addWord?.topicId || null;
  const initialPassageId = modals?.addWord?.passageId || null;
  const initialWord = modals?.addWord?.initialWord || modals?.addWord?.word || '';
  const initialMeaning = modals?.addWord?.initialMeaning || modals?.addWord?.meaning || '';

  const [word, setWord] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [pos, setPos] = useState('');
  const [meaning, setMeaning] = useState('');
  const [englishMeaning, setEnglishMeaning] = useState('');
  const [exampleSentence, setExampleSentence] = useState('');
  const [topicId, setTopicId] = useState('');
  const [passageId, setPassageId] = useState(null);
  const [topicsList, setTopicsList] = useState([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Tải danh sách các chủ đề cá nhân
  const loadUserTopics = useCallback(async (targetSelectId = null) => {
    setIsLoadingTopics(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setTopicsList([]);
        setTopicId('');
        return;
      }

      const { data, error } = await supabase
        .from('topics')
        .select('id, name, category, user_id, is_public')
        .eq('user_id', user.id)
        .order('name', { ascending: true });

      const editableTopics = (data || []).filter((t) => !t.is_public);
      if (error || editableTopics.length === 0) {
        setTopicsList([]);
        setTopicId('');
      } else {
        setTopicsList(editableTopics);
        const currentActiveTopic = typeof window !== 'undefined' ? window._currentTopicId : null;
        if (targetSelectId && editableTopics.some((t) => t.id === targetSelectId)) {
          setTopicId(targetSelectId);
          setErrorMessage('');
        } else if (initialTopicId && editableTopics.some((t) => t.id === initialTopicId)) {
          setTopicId(initialTopicId);
        } else if (currentActiveTopic && editableTopics.some((t) => t.id === currentActiveTopic)) {
          setTopicId(currentActiveTopic);
        } else {
          setTopicId((prev) => (editableTopics.some((t) => t.id === prev) ? prev : editableTopics[0].id));
        }
      }
    } catch (err) {
      console.warn('[AddWordModal] loadUserTopics error:', err);
    } finally {
      setIsLoadingTopics(false);
    }
  }, [initialTopicId]);

  // Khởi tạo khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    setWord(initialWord || '');
    setPhonetic('');
    setPos('');
    setMeaning(initialMeaning || '');
    setEnglishMeaning('');
    setExampleSentence('');
    setErrorMessage('');
    setIsSubmitting(false);
    setPassageId(initialPassageId || (typeof window !== 'undefined' ? window._currentPassageId : null));

    loadUserTopics();
  }, [isOpen, initialTopicId, initialPassageId, initialWord, initialMeaning, loadUserTopics]);

  // Lắng nghe sự kiện khi có chủ đề mới được tạo từ CreateTopicModal
  useEffect(() => {
    const handleTopicsUpdated = (e) => {
      const newTopicId = e?.detail?.topic?.id;
      loadUserTopics(newTopicId);
    };
    window.addEventListener('hi:topics-updated', handleTopicsUpdated);
    return () => window.removeEventListener('hi:topics-updated', handleTopicsUpdated);
  }, [loadUserTopics]);

  if (!isOpen) return null;

  const handleClose = () => {
    setErrorMessage('');
    closeModal('addWord');
  };

  const handleOpenCreateTopic = () => {
    openModal('createTopic', { initialStep: 'topic' });
  };

  const handleAiLookup = async () => {
    const clean = word.trim();
    if (!clean) {
      setErrorMessage('Vui lòng nhập từ tiếng Anh trước khi bấm AI Điền tự động!');
      return;
    }

    setIsAiLoading(true);
    setErrorMessage('');

    try {
      const data = await autofillWordWithAI(clean);
      if (data && (data.meaning || data.phonetic || data.example || data.english_meaning)) {
        if (data.phonetic) setPhonetic(data.phonetic);
        if (data.pos) setPos(data.pos);
        if (data.meaning) setMeaning(data.meaning);
        if (data.english_meaning || data.englishMeaning) {
          setEnglishMeaning(data.english_meaning || data.englishMeaning);
        }
        if (data.example && !exampleSentence) {
          setExampleSentence(data.example);
        }
        success('DeepSeek AI đã tự động điền gợi ý!');
      } else {
        setErrorMessage(`Không tìm thấy gợi ý cho "${clean}". Bạn có thể tự điền thủ công nhé!`);
      }
    } catch (err) {
      console.warn('[AddWordModal] AI Lookup error:', err);
      setErrorMessage('Không thể tra tự động từ DeepSeek AI lúc này. Bạn có thể tự điền thủ công nhé!');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const cleanWord = word.trim();
    const cleanMeaning = meaning.trim();

    if (!cleanWord) {
      setErrorMessage('Vui lòng nhập từ vựng tiếng Anh!');
      return;
    }
    if (!cleanMeaning) {
      setErrorMessage('Vui lòng nhập nghĩa tiếng Việt!');
      return;
    }
    if (!topicId) {
      setErrorMessage('Bạn chưa có chủ đề cá nhân để lưu từ! Vui lòng bấm "+ Tạo chủ đề mới" bên trên.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const newWord = await addWord(topicId, {
        word: cleanWord,
        phonetic: phonetic.trim(),
        pos: pos.trim(),
        meaning: cleanMeaning,
        englishMeaning: englishMeaning.trim(),
        exampleSentence: exampleSentence.trim(),
        passageId: passageId,
      });

      success(`Đã thêm từ "${cleanWord}" vào sổ từ!`);
      handleClose();

      // Trigger custom event so page lists can reload
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:word-added', { detail: { word: newWord } }));
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Không thể lưu từ vựng.');
      toastError(err?.message || 'Lỗi thêm từ vựng.');
      if (err?.code === 'FREE_WORD_LIMIT_REACHED' || String(err?.message || '').includes('FREE_WORD_LIMIT_REACHED')) {
        handleClose();
        openModal('pricingModal', { defaultTier: 'pro', reason: 'word_limit' });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-in fade-in duration-150 select-none overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="w-full max-w-lg bg-[#FAF5EB] rounded-3xl shadow-[0_6px_0px_#3D352E] overflow-hidden border-2 border-[#3D352E] flex flex-col max-h-[90dvh] my-auto font-['Quicksand',sans-serif] text-[#3D352E]">
        {/* Header */}
        <div className="px-6 py-4 border-b-2 border-[#3D352E]/15 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <BookOpen className="w-7 h-7 text-[#DE5D53] shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-heading font-black text-[#3D352E]">Thêm từ vựng mới</h2>
              <p className="text-xs font-semibold text-[#786F66]">Lưu vào kho từ cá nhân với Spaced Repetition</p>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={handleClose}
            className="w-9 h-9 p-0 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-4 h-4 text-[#3D352E]" />
          </CrayonButton>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4">
          {/* Target Topic Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black text-[#786F66] uppercase tracking-wider">
                Chủ đề cá nhân <span className="text-[#DE5D53]">*</span>
              </label>
              <button
                type="button"
                onClick={handleOpenCreateTopic}
                className="text-xs font-extrabold text-[#DE5D53] hover:underline cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo chủ đề mới</span>
              </button>
            </div>

            {/* Thông báo nếu chưa có chủ đề cá nhân */}
            {topicsList.length === 0 && !isLoadingTopics ? (
              <div className="p-3.5 rounded-2xl bg-[#FFF3D6] border-2 border-[#D97706]/40 text-[#92400E] text-xs font-semibold flex items-center justify-between gap-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-[#B45309]">Bạn chưa có chủ đề cá nhân nào!</p>
                    <p className="text-[11px] mt-0.5">Bấm nút bên cạnh để mở pop-up tạo chủ đề &amp; chọn thư mục nhé.</p>
                  </div>
                </div>
                <CrayonButton
                  variant="primary"
                  size="sm"
                  onClick={handleOpenCreateTopic}
                  className="px-3.5 shrink-0 gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo chủ đề</span>
                </CrayonButton>
              </div>
            ) : (
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-4 py-2.5 rounded-2xl outline-none text-[#3D352E] text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors cursor-pointer"
              >
                {topicsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.category ? `(${t.category})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Word English Input with AI Button */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black text-[#786F66] uppercase tracking-wider">
                Từ tiếng Anh / Cụm từ <span className="text-[#DE5D53]">*</span>
              </label>
              <button
                type="button"
                onClick={handleAiLookup}
                disabled={isAiLoading}
                className="px-3.5 py-1.5 rounded-full text-xs font-black bg-[#FFF3D6] hover:bg-[#FFE5B4] text-[#B87C24] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center gap-1.5 transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-50"
              >
                {isAiLoading ? <RotateCcw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                <span>{isAiLoading ? 'Đang điền...' : 'AI Điền tự động'}</span>
              </button>
            </div>
            <input
              type="text"
              required
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder="Ví dụ: resilient, breakthrough..."
              className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-4 py-2.5 rounded-2xl outline-none text-[#3D352E] text-sm font-black shadow-[0_2px_0px_#3D352E] transition-colors"
            />
          </div>

          {/* Phonetic IPA & Part of Speech (POS) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
                Phiên âm IPA
              </label>
              <div className="relative flex items-center min-w-0">
                <input
                  type="text"
                  value={phonetic}
                  onChange={(e) => setPhonetic(e.target.value)}
                  placeholder="/rɪˈzɪl.jənt/"
                  className="w-full min-w-0 bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-3.5 pr-10 py-2 rounded-2xl outline-none text-[#3D352E] text-base lg:text-sm font-mono font-bold shadow-[0_2px_0px_#3D352E] transition-colors"
                />
                {word && (
                  <button
                    type="button"
                    onClick={() => playWord(word)}
                    className="absolute right-2 p-1 rounded-full text-[#3D352E] hover:bg-[#FAF5EB] transition-colors cursor-pointer text-xs"
                    title="Nghe phát âm"
                  >
                    <Volume2 className="w-4 h-4 text-[#786F66] hover:text-[#3D352E]" />
                  </button>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
                Từ loại (POS)
              </label>
              <input
                type="text"
                value={pos}
                onChange={(e) => setPos(e.target.value)}
                placeholder="noun, verb, adj..."
                className="w-full min-w-0 bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-3.5 py-2 rounded-2xl outline-none text-[#3D352E] text-base lg:text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors"
              />
            </div>
          </div>

          {/* Meaning Vietnamese */}
          <div>
            <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
              Nghĩa tiếng Việt <span className="text-[#DE5D53]">*</span>
            </label>
            <textarea
              required
              rows={2}
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder="Ví dụ: kiên cường, phục hồi nhanh sau khó khăn..."
              className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-4 py-2 rounded-2xl outline-none text-[#3D352E] text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors resize-none"
            />
          </div>

          {/* English Meaning (Optional) */}
          <div>
            <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
              Định nghĩa tiếng Anh (English meaning)
            </label>
            <textarea
              rows={2}
              value={englishMeaning}
              onChange={(e) => setEnglishMeaning(e.target.value)}
              placeholder="Ví dụ: able to withstand or recover quickly from difficult conditions"
              className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-4 py-2 rounded-2xl outline-none text-[#3D352E] text-sm font-medium shadow-[0_2px_0px_#3D352E] transition-colors resize-none"
            />
          </div>

          {/* Example Sentence */}
          <div>
            <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
              Câu ví dụ (tiếng Anh)
            </label>
            <textarea
              rows={2}
              value={exampleSentence}
              onChange={(e) => setExampleSentence(e.target.value)}
              placeholder="Ví dụ: She showed a resilient attitude in the face of difficulties."
              className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] px-4 py-2 rounded-2xl outline-none text-[#3D352E] text-sm font-medium shadow-[0_2px_0px_#3D352E] transition-colors resize-none"
            />
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Footer Action Buttons */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t-2 border-dashed border-[#3D352E]/15">
            <CrayonButton
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="px-5"
            >
              Hủy
            </CrayonButton>
            <CrayonButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isSubmitting || !topicId}
              className="px-6 gap-2"
            >
              {isSubmitting ? (
                <>
                  <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Lưu từ vựng</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </CrayonButton>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddWordModal;
