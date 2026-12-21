// src/components/modals/BulkAddWordModal.jsx
// Modal thêm từ vựng hàng loạt - Phong cách Cozy Crayon ấm áp (Sáp màu & Sổ tay học tập)
// Dùng chung kiến trúc 3 bước BulkWordImporterWorkspace với AdminBulkImportTab.

import React, { useState, useEffect, useCallback } from 'react';
import { FileSpreadsheet, X } from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { clearTopicCache } from '../../services/topicsService.js';
import {
  checkFreeWordQuota,
  FREE_WORD_LIMIT,
  clearTopicDetailCache,
  clearLessonWordsCache,
} from '../../services/db.js';
import {
  BULK_LESSON_CHUNK_SIZE,
  buildBulkWordsPayload,
} from '../../utils/lessonProgress.js';
import { CrayonButton } from '../ui/crayon/index.jsx';
import BulkWordImporterWorkspace from '../common/BulkWordImporterWorkspace.jsx';

export { AI_PROMPT_TEMPLATE, parseBulkInput } from '../../utils/bulkWordParser.js';

export function BulkAddWordModal() {
  const { modals, openModal, closeModal } = useModal();
  const { success, error: toastError } = useToast();

  const isOpen = Boolean(modals?.bulkAdd?.open);
  const initialTopicId = modals?.bulkAdd?.topicId ?? null;

  const [activeStep, setActiveStep] = useState('guide');
  const [rawText, setRawText] = useState('');
  const [parsedWords, setParsedWords] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [lessonName, setLessonName] = useState('');
  const [splitIntoLessons, setSplitIntoLessons] = useState(true);
  const [topicsList, setTopicsList] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadTopics = useCallback(async (targetSelectId = null) => {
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
        return;
      }

      setTopicsList(editableTopics);

      if (targetSelectId && editableTopics.some((t) => t.id === targetSelectId)) {
        setTopicId(targetSelectId);
        setErrorMessage('');
      } else {
        const currentActiveTopic = typeof window !== 'undefined' ? window._currentTopicId : null;
        if (currentActiveTopic && editableTopics.some((t) => t.id === currentActiveTopic)) {
          setTopicId(currentActiveTopic);
        } else {
          setTopicId((prev) => (editableTopics.some((t) => t.id === prev) ? prev : editableTopics[0].id));
        }
      }
    } catch (err) {
      console.warn('[BulkAddWordModal] loadTopics error:', err);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveStep('guide');
    setRawText('');
    setParsedWords([]);
    setLessonName('');
    setSplitIntoLessons(true);
    setErrorMessage('');
    setIsSubmitting(false);
    loadTopics(initialTopicId);
  }, [isOpen, initialTopicId, loadTopics]);

  useEffect(() => {
    const handleTopicsUpdated = (e) => {
      const newTopicId = e?.detail?.topic?.id;
      loadTopics(newTopicId);
    };
    window.addEventListener('hi:topics-updated', handleTopicsUpdated);
    return () => window.removeEventListener('hi:topics-updated', handleTopicsUpdated);
  }, [loadTopics]);

  if (!isOpen) return null;

  const handleClose = () => {
    setErrorMessage('');
    closeModal('bulkAdd');
  };

  const handleSaveAll = async ({ validWords, topicId: targetTopicId, lessonName: targetLesson, splitIntoLessons: doSplit }) => {
    if (!targetTopicId) {
      setErrorMessage('Bạn chưa có chủ đề cá nhân để lưu từ vựng! Vui lòng quay lại Bước 2 để chọn hoặc tạo chủ đề mới nhé.');
      return;
    }

    if (!validWords || validWords.length === 0) {
      setErrorMessage('Không có từ vựng nào hợp lệ để lưu (mỗi từ phải có ít nhất Từ tiếng Anh và Nghĩa tiếng Việt).');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const quota = await checkFreeWordQuota(validWords.length);
      if (!quota.allowed) {
        const msg = `Tài khoản Miễn phí giới hạn tối đa ${FREE_WORD_LIMIT.toLocaleString('vi-VN')} từ vựng cá nhân (bạn đã có ${quota.used.toLocaleString('vi-VN')}, chỉ còn thêm được ${quota.remaining.toLocaleString('vi-VN')} từ). Nâng cấp HiVocab Pro để lưu từ không giới hạn!`;
        setErrorMessage(msg);
        toastError(msg);
        openModal('pricingModal', { defaultTier: 'pro', reason: 'word_limit' });
        return;
      }

      const { data: existingRows } = await supabase
        .from('topic_words')
        .select('lesson_order, lesson_name, word_order')
        .eq('topic_id', targetTopicId);

      const selectedTopic = topicsList.find((t) => String(t.id) === String(targetTopicId));
      const wordsPayload = buildBulkWordsPayload(validWords, {
        topicId: targetTopicId,
        lessonName: targetLesson,
        splitIntoLessons: doSplit,
        existingRows: existingRows || [],
        fallbackLessonName: selectedTopic?.name || '',
      });

      const { error: insertErr } = await supabase.rpc('bulk_upsert_topic_words', {
        p_words: wordsPayload,
      });

      if (insertErr) {
        if (insertErr.message?.includes('FREE_WORD_LIMIT_REACHED')) {
          const msg = `Tài khoản Miễn phí giới hạn tối đa ${FREE_WORD_LIMIT.toLocaleString('vi-VN')} từ vựng cá nhân. Nâng cấp HiVocab Pro để lưu từ không giới hạn!`;
          openModal('pricingModal', { defaultTier: 'pro', reason: 'word_limit' });
          throw new Error(msg);
        }
        if (insertErr.message?.includes('violates row-level security policy')) {
          throw new Error('Chủ đề này thuộc hệ thống hoặc của người dùng khác. Bạn hãy bấm "+ Tạo chủ đề mới" để lưu vào kho từ của riêng bạn nhé!');
        }
        throw insertErr;
      }

      clearTopicCache();
      clearTopicDetailCache(targetTopicId);
      clearLessonWordsCache(targetTopicId);
      const lessonSummary = doSplit
        ? `${Math.ceil(validWords.length / BULK_LESSON_CHUNK_SIZE)} lesson`
        : '1 lesson duy nhất';
      success(`Đã nạp thành công ${validWords.length} từ vựng (${lessonSummary}) vào chủ đề!`);
      handleClose();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('hivocab:words-bulk-added', {
            detail: { count: validWords.length, topicId: targetTopicId },
          })
        );
      }
    } catch (err) {
      console.error('[BulkAddWordModal] submit error:', err);
      setErrorMessage(err?.message || 'Có lỗi xảy ra khi nạp từ vựng vào cơ sở dữ liệu.');
      toastError(err?.message || 'Lỗi thêm từ hàng loạt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-in fade-in duration-150 select-none overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="w-full max-w-3xl bg-[#FAF5EB] rounded-3xl shadow-[0_6px_0px_#3D352E] overflow-hidden border-2 border-[#3D352E] flex flex-col max-h-[92dvh] font-['Quicksand',sans-serif] my-auto text-[#3D352E]">
        <div className="px-5 sm:px-6 py-3.5 border-b-2 border-[#3D352E]/15 flex items-center justify-between shrink-0 bg-white">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="w-7 h-7 text-[#557A46] shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-heading font-black text-[#3D352E]">
                Thêm từ vựng hàng loạt
              </h2>
              <p className="text-xs font-semibold text-[#786F66]">Xuất file Excel từ AI hoặc tải file từ máy tính</p>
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

        <BulkWordImporterWorkspace
          topicsList={topicsList}
          topicId={topicId}
          onTopicChange={setTopicId}
          onOpenCreateTopic={() => openModal('createTopic', { initialStep: 'topic' })}
          activeStep={activeStep}
          onStepChange={setActiveStep}
          rawText={rawText}
          onRawTextChange={setRawText}
          parsedWords={parsedWords}
          onParsedWordsChange={setParsedWords}
          lessonName={lessonName}
          onLessonNameChange={setLessonName}
          splitIntoLessons={splitIntoLessons}
          onSplitIntoLessonsChange={setSplitIntoLessons}
          errorMessage={errorMessage}
          onErrorMessageChange={setErrorMessage}
          isSubmitting={isSubmitting}
          onSubmitValidWords={handleSaveAll}
          onToastSuccess={success}
        />
      </div>
    </div>
  );
}

export default BulkAddWordModal;
