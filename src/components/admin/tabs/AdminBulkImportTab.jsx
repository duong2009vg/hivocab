// src/components/admin/tabs/AdminBulkImportTab.jsx
// Admin Bulk Vocabulary Importer powered by the same modern 3-step BulkWordImporterWorkspace
// used in the main app (AI Prompt -> Excel / Paste Table -> Editable Preview & Lesson Splitting).
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { FileSpreadsheet, Search, Plus } from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient.js';
import { useToast } from '../../../context/ToastContext.jsx';
import { clearTopicCache } from '../../../services/topicsService.js';
import { clearTopicDetailCache, clearLessonWordsCache } from '../../../services/db.js';
import { BULK_LESSON_CHUNK_SIZE, buildBulkWordsPayload } from '../../../utils/lessonProgress.js';
import BulkWordImporterWorkspace from '../../common/BulkWordImporterWorkspace.jsx';

const INSERT_BATCH_SIZE = 300;

export function AdminBulkImportTab({ onRefresh }) {
  const { showToast } = useToast();

  const [topics, setTopics] = useState([]);
  const [topicSearch, setTopicSearch] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');

  // Quick inline new topic creator for Admin
  const [showCreateBox, setShowCreateBox] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicCategory, setNewTopicCategory] = useState('System');
  const [newTopicPublic, setNewTopicPublic] = useState(true);
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);

  // Importer workspace state
  const [activeStep, setActiveStep] = useState('input');
  const [rawText, setRawText] = useState('');
  const [parsedWords, setParsedWords] = useState([]);
  const [lessonName, setLessonName] = useState('');
  const [splitIntoLessons, setSplitIntoLessons] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadTopics = useCallback(async (preferredId = null) => {
    try {
      const { data, error } = await supabase
        .from('topics')
        .select('id, name, category, word_count, is_public, user_id')
        .order('is_public', { ascending: false })
        .order('name', { ascending: true });

      if (error) throw error;
      const mapped = (data || []).map((t) => ({
        ...t,
        word_count: t.word_count || 0,
      }));
      setTopics(mapped);

      if (preferredId && mapped.some((t) => t.id === preferredId)) {
        setSelectedTopicId(preferredId);
      } else if (mapped.length > 0) {
        setSelectedTopicId((prev) => (mapped.some((t) => t.id === prev) ? prev : mapped[0].id));
      }
    } catch (err) {
      console.warn('[AdminBulkImportTab] loadTopics error:', err);
    }
  }, []);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  const filteredTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter(
      (t) =>
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.category || '').toLowerCase().includes(q)
    );
  }, [topics, topicSearch]);

  useEffect(() => {
    if (filteredTopics.length > 0 && !filteredTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(filteredTopics[0].id);
    }
  }, [filteredTopics, selectedTopicId]);

  const handleCreateTopic = async () => {
    const name = newTopicName.trim();
    if (!name) {
      showToast('Vui lòng nhập tên chủ đề mới.', 'warning');
      return;
    }
    setIsCreatingTopic(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: created, error } = await supabase
        .from('topics')
        .insert({
          name,
          category: newTopicCategory.trim() || 'System',
          is_public: Boolean(newTopicPublic),
          user_id: newTopicPublic ? null : user?.id || null,
          icon: 'menu_book',
          word_count: 0,
        })
        .select('id')
        .single();
      if (error) throw error;

      setNewTopicName('');
      setShowCreateBox(false);
      await loadTopics(created?.id);
      showToast(`Đã tạo chủ đề "${name}"!`, 'success');
    } catch (err) {
      showToast(`Không thể tạo chủ đề: ${err?.message || err}`, 'error');
    } finally {
      setIsCreatingTopic(false);
    }
  };

  const handleAdminSaveAll = async ({
    validWords,
    topicId: targetTopicId,
    lessonName: targetLesson,
    splitIntoLessons: doSplit,
  }) => {
    if (!targetTopicId) {
      setErrorMessage('Vui lòng chọn Chủ đề đích để nạp từ!');
      return;
    }
    if (!validWords || validWords.length === 0) {
      setErrorMessage('Không có từ vựng nào hợp lệ để lưu (cần Từ tiếng Anh và Nghĩa tiếng Việt).');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const { data: existingRows } = await supabase
        .from('words')
        .select('lesson_order, lesson_name, word_order')
        .eq('topic_id', targetTopicId);

      const selectedTopic = topics.find((t) => String(t.id) === String(targetTopicId));
      const wordsPayload = buildBulkWordsPayload(validWords, {
        topicId: targetTopicId,
        lessonName: targetLesson,
        splitIntoLessons: doSplit,
        existingRows: existingRows || [],
        fallbackLessonName: selectedTopic?.name || '',
      });

      // Insert in safe 300-row batches for large Admin decks
      for (let i = 0; i < wordsPayload.length; i += INSERT_BATCH_SIZE) {
        const chunk = wordsPayload.slice(i, i + INSERT_BATCH_SIZE);
        const { error: insertErr } = await supabase.from('words').insert(chunk);
        if (insertErr) throw insertErr;
      }

      try {
        await supabase.rpc('increment_topic_word_count', {
          p_topic_id: targetTopicId,
          p_count: wordsPayload.length,
        });
      } catch (_) {}

      clearTopicCache();
      clearTopicDetailCache(targetTopicId);
      clearLessonWordsCache(targetTopicId);

      const lessonSummary = doSplit
        ? `${Math.ceil(validWords.length / BULK_LESSON_CHUNK_SIZE)} lesson`
        : '1 lesson duy nhất';
      showToast(`Đã nạp thành công ${validWords.length} từ (${lessonSummary}) vào "${selectedTopic?.name || 'chủ đề'}"!`, 'success');

      setRawText('');
      setParsedWords([]);
      setLessonName('');
      setActiveStep('input');
      await loadTopics(targetTopicId);
      onRefresh?.();
    } catch (err) {
      console.error('[AdminBulkImportTab] submit error:', err);
      setErrorMessage(err?.message || 'Lỗi khi nạp từ vựng vào CSDL.');
      showToast(`Lỗi khi nạp: ${err?.message || err}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const topicSearchBar = (
    <div className="relative">
      <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#86756C]" />
      <input
        type="text"
        value={topicSearch}
        onChange={(e) => setTopicSearch(e.target.value)}
        placeholder="Tìm nhanh chủ đề (IELTS, THPT, SAT...)"
        className="w-full h-8 pl-8 pr-3 rounded-xl bg-white border border-[#3D352E]/30 text-xs font-semibold text-[#3D352E] outline-none focus:border-[#557A46]"
      />
    </div>
  );

  const extraTopicSlot = showCreateBox ? (
    <div className="mt-2 p-3 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] space-y-2">
      <div className="flex items-center justify-between text-[11px] font-black text-[#3D352E]">
        <span>Tạo nhanh chủ đề mới</span>
        <button
          type="button"
          onClick={() => setShowCreateBox(false)}
          className="text-[#DE5D53] hover:underline cursor-pointer"
        >
          Đóng
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={newTopicName}
          onChange={(e) => setNewTopicName(e.target.value)}
          placeholder="Tên chủ đề mới..."
          className="px-2.5 py-1.5 rounded-xl border border-[#3D352E]/40 bg-white text-xs font-bold"
        />
        <input
          type="text"
          value={newTopicCategory}
          onChange={(e) => setNewTopicCategory(e.target.value)}
          placeholder="Danh mục (IELTS, THPT...)"
          className="px-2.5 py-1.5 rounded-xl border border-[#3D352E]/40 bg-white text-xs font-bold"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={newTopicPublic}
            onChange={(e) => setNewTopicPublic(e.target.checked)}
            className="accent-[#557A46]"
          />
          <span>Công khai toàn hệ thống</span>
        </label>
        <button
          type="button"
          disabled={isCreatingTopic}
          onClick={handleCreateTopic}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#557A46] text-white text-[11px] font-black border border-[#3D352E] cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3 h-3" />
          <span>{isCreatingTopic ? 'Đang tạo…' : 'Tạo ngay'}</span>
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="animate-fade-in font-nunito text-[#3D352E]">
      <div className="bg-[#FAF5EB] rounded-3xl border-2 border-[#3D352E] shadow-[3px_4px_0px_#3D352E] overflow-hidden flex flex-col">
        <div className="px-5 sm:px-6 py-4 border-b-2 border-[#3D352E]/15 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EAF5E4] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-[#557A46]" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-quicksand font-black text-[#3D352E]">
                Thêm Từ Vựng Hàng Loạt (Kiến Trúc Excel &amp; AI Mới)
              </h3>
              <p className="text-xs font-semibold text-[#786F66]">
                Đồng bộ hoàn toàn với trình nạp app: Prompt AI 6 cột, kéo thả file Excel (.xlsx/.csv), sửa bảng trực tiếp &amp; tự chia Lesson
              </p>
            </div>
          </div>

          <span className="text-[11px] font-black px-3 py-1 rounded-full bg-[#FFE8C2] border border-[#3D352E] text-[#3D352E]">
            Admin: Không giới hạn từ · Đẩy hàng loạt 300 từ/lượt
          </span>
        </div>

        <BulkWordImporterWorkspace
          topicsList={filteredTopics}
          topicId={selectedTopicId}
          onTopicChange={setSelectedTopicId}
          onOpenCreateTopic={() => setShowCreateBox((prev) => !prev)}
          topicLabel="Chủ đề đích (Hệ thống / Public)"
          emptyTopicWarning="Chưa có chủ đề khớp từ khóa tìm kiếm hoặc hệ thống chưa có chủ đề."
          topicSearchBar={topicSearchBar}
          extraTopicSlot={extraTopicSlot}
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
          onSubmitValidWords={handleAdminSaveAll}
          onToastSuccess={(msg) => showToast(msg, 'success')}
        />
      </div>
    </div>
  );
}

export default AdminBulkImportTab;
