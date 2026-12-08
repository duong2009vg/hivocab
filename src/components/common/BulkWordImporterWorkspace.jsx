// src/components/common/BulkWordImporterWorkspace.jsx
// Shared 3-step Cozy Crayon Bulk Vocabulary Workspace (Prompt AI -> Upload Excel / Paste Table -> Live Edit & Save)
// Reused by both user BulkAddWordModal and AdminBulkImportTab without duplicate parsing/preview logic.
import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Bot,
  Upload,
  Eye,
  Copy,
  Check,
  AlertTriangle,
  Folder,
  RotateCcw,
  X,
  ArrowRight,
  Plus,
  Lightbulb,
} from 'lucide-react';
import { CrayonButton } from '../ui/crayon/index.jsx';
import {
  AI_PROMPT_TEMPLATE,
  parseBulkInput,
  parseSpreadsheetFile,
} from '../../utils/bulkWordParser.js';
import { BULK_LESSON_CHUNK_SIZE } from '../../utils/lessonProgress.js';

export function BulkWordImporterWorkspace({
  topicsList = [],
  topicId = '',
  onTopicChange,
  onOpenCreateTopic,
  topicLabel = 'Chủ đề cá nhân',
  emptyTopicWarning = 'Bạn chưa có chủ đề cá nhân nào. Hãy bấm nút tạo chủ đề mới để bắt đầu lưu từ nhé!',
  topicSearchBar = null,
  extraTopicSlot = null,
  defaultStep = 'guide',
  activeStep: controlledStep,
  onStepChange,
  rawText: controlledRawText,
  onRawTextChange,
  parsedWords: controlledParsedWords,
  onParsedWordsChange,
  lessonName: controlledLessonName,
  onLessonNameChange,
  splitIntoLessons: controlledSplitIntoLessons,
  onSplitIntoLessonsChange,
  errorMessage: controlledErrorMessage,
  onErrorMessageChange,
  isSubmitting = false,
  onSubmitValidWords,
  onToastSuccess,
}) {
  const [uncontrolledStep, setUncontrolledStep] = useState(defaultStep);
  const [uncontrolledRawText, setUncontrolledRawText] = useState('');
  const [uncontrolledParsedWords, setUncontrolledParsedWords] = useState([]);
  const [uncontrolledLessonName, setUncontrolledLessonName] = useState('');
  const [uncontrolledSplitIntoLessons, setUncontrolledSplitIntoLessons] = useState(true);
  const [uncontrolledError, setUncontrolledError] = useState('');

  const [isPromptCopied, setIsPromptCopied] = useState(false);
  const [isFileLoading, setIsFileLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const activeStep = controlledStep ?? uncontrolledStep;
  const setActiveStep = onStepChange ?? setUncontrolledStep;

  const rawText = controlledRawText ?? uncontrolledRawText;
  const setRawText = onRawTextChange ?? setUncontrolledRawText;

  const parsedWords = controlledParsedWords ?? uncontrolledParsedWords;
  const setParsedWords = onParsedWordsChange ?? setUncontrolledParsedWords;

  const lessonName = controlledLessonName ?? uncontrolledLessonName;
  const setLessonName = onLessonNameChange ?? setUncontrolledLessonName;

  const splitIntoLessons = controlledSplitIntoLessons ?? uncontrolledSplitIntoLessons;
  const setSplitIntoLessons = onSplitIntoLessonsChange ?? setUncontrolledSplitIntoLessons;

  const errorMessage = controlledErrorMessage ?? uncontrolledError;
  const setErrorMessage = onErrorMessageChange ?? setUncontrolledError;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT_TEMPLATE);
      setIsPromptCopied(true);
      onToastSuccess?.('Đã sao chép Prompt! Hãy dán vào ChatGPT hoặc Gemini nhé.');
      setTimeout(() => setIsPromptCopied(false), 3000);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = AI_PROMPT_TEMPLATE;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setIsPromptCopied(true);
      onToastSuccess?.('Đã sao chép Prompt vào clipboard!');
      setTimeout(() => setIsPromptCopied(false), 3000);
    }
  };

  const handleParseText = () => {
    if (!rawText.trim()) {
      setErrorMessage('Vui lòng dán bảng từ vựng hoặc tải lên file Excel!');
      return;
    }
    const rows = parseBulkInput(rawText);
    if (rows.length === 0) {
      setErrorMessage('Không phân tích được từ vựng nào. Bạn hãy kiểm tra lại định dạng bảng hoặc copy từ file Excel!');
      return;
    }
    setParsedWords(rows);
    setErrorMessage('');
    setActiveStep('preview');
    onToastSuccess?.(`Đã nhận diện ${rows.length} từ vựng! Hãy xem lại bảng bên dưới nhé.`);
  };

  const processFile = async (file) => {
    if (!file) return;
    setIsFileLoading(true);
    setErrorMessage('');
    try {
      const rows = await parseSpreadsheetFile(file);
      if (rows.length > 0) {
        setParsedWords(rows);
        setActiveStep('preview');
        onToastSuccess?.(`Đã nạp thành công ${rows.length} từ từ file "${file.name}"!`);
      } else {
        setErrorMessage('Không tìm thấy dữ liệu từ vựng hợp lệ trong file. Hãy kiểm tra cột word, phonetic, pos, meaning, example_sentence.');
      }
    } catch (err) {
      console.error('[BulkWordImporterWorkspace] file upload error:', err);
      setErrorMessage(err?.message || 'Không thể đọc file. Hãy kiểm tra lại định dạng.');
    } finally {
      setIsFileLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCellChange = (id, field, value) => {
    setParsedWords((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleDeleteRow = (id) => {
    setParsedWords((prev) => prev.filter((row) => row.id !== id));
  };

  const handleAddEmptyRow = () => {
    setParsedWords((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        word: '',
        phonetic: '',
        pos: '',
        meaning: '',
        english_meaning: '',
        example_sentence: '',
      },
    ]);
  };

  const validCount = parsedWords.filter((w) => w.word?.trim() && w.meaning?.trim()).length;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* 3-Step Tab Bar */}
      <div className="flex items-center border-b-2 border-[#3D352E]/15 bg-[#FAEBE1] p-1.5 gap-1.5 sm:gap-2 shrink-0 text-xs font-bold overflow-x-auto min-w-0 no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveStep('guide')}
          className={`min-h-[42px] shrink-0 sm:shrink sm:flex-1 py-2 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border-2 ${
            activeStep === 'guide'
              ? 'bg-[#3D352E] text-white border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
              : 'bg-white text-[#786F66] hover:text-[#3D352E] border-[#3D352E]/20'
          }`}
        >
          <Bot className="w-3.5 h-3.5 shrink-0" />
          <span>1. Mẫu Prompt AI</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveStep('input')}
          className={`min-h-[42px] shrink-0 sm:shrink sm:flex-1 py-2 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border-2 ${
            activeStep === 'input'
              ? 'bg-[#3D352E] text-white border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
              : 'bg-white text-[#786F66] hover:text-[#3D352E] border-[#3D352E]/20'
          }`}
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span>2. Nạp File Excel / Bảng</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (parsedWords.length > 0) setActiveStep('preview');
            else handleParseText();
          }}
          className={`min-h-[42px] shrink-0 sm:shrink sm:flex-1 py-2 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap border-2 ${
            activeStep === 'preview'
              ? 'bg-[#3D6130] text-white border-[#3D352E] shadow-[0_2px_0px_#3D352E] font-black'
              : 'bg-white text-[#786F66] hover:text-[#3D352E] border-[#3D352E]/20'
          }`}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>3. Xem lại &amp; Lưu {parsedWords.length > 0 ? `(${parsedWords.length})` : ''}</span>
        </button>
      </div>

      {/* Step Content */}
      <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
        {/* STEP 1: AI PROMPT */}
        {activeStep === 'guide' && (
          <div className="space-y-3.5 animate-in fade-in duration-150">
            <div className="bg-[#FFF8EE] p-3.5 sm:p-4 rounded-2xl border-2 border-dashed border-[#E5A13C] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-heading font-black text-sm text-[#3D352E] flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 text-[#E5A13C] shrink-0" />
                  <span>Cách lấy file Excel nhanh từ ChatGPT / Gemini:</span>
                </div>
                <p className="text-[#786F66] leading-relaxed">
                  Sao chép prompt bên dưới và gửi kèm danh sách từ. AI sẽ xuất file <strong>Excel (.xlsx)</strong> tải về hoặc bảng dữ liệu chuẩn 6 cột!
                </p>
              </div>
              <CrayonButton
                variant="secondary"
                size="sm"
                onClick={handleCopyPrompt}
                className="px-4 gap-1.5 shrink-0"
              >
                {isPromptCopied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                <span>{isPromptCopied ? 'Đã sao chép!' : 'Sao chép Prompt AI'}</span>
              </CrayonButton>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#786F66]">
                <span>Nội dung Prompt chuẩn hóa (Yêu cầu xuất Excel &amp; Bảng 6 cột):</span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="text-[#DE5D53] hover:underline cursor-pointer flex items-center gap-1"
                >
                  {isPromptCopied ? <Check className="w-3 h-3 shrink-0" /> : <Copy className="w-3 h-3 shrink-0" />}
                  <span>{isPromptCopied ? 'Đã sao chép' : 'Sao chép nhanh'}</span>
                </button>
              </div>
              <div className="p-3 bg-white rounded-2xl border-2 border-[#3D352E]/20 max-h-56 overflow-y-auto text-xs font-mono text-[#554D42] leading-relaxed whitespace-pre-wrap select-all">
                {AI_PROMPT_TEMPLATE}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <CrayonButton
                variant="primary"
                size="md"
                onClick={() => setActiveStep('input')}
                className="px-5 gap-2"
              >
                <span>Đã có file / bảng từ AI</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span>Sang bước 2: Nạp File</span>
              </CrayonButton>
            </div>
          </div>
        )}

        {/* STEP 2: UPLOAD EXCEL / PASTE */}
        {activeStep === 'input' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {topicsList.length === 0 && (
              <div className="p-3 rounded-2xl bg-[#FFF3D6] border-2 border-[#D97706]/40 text-[#92400E] text-xs font-semibold flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>{emptyTopicWarning}</span>
                </div>
                {onOpenCreateTopic && (
                  <CrayonButton
                    variant="primary"
                    size="sm"
                    onClick={onOpenCreateTopic}
                    className="px-3.5 shrink-0"
                  >
                    + Tạo chủ đề
                  </CrayonButton>
                )}
              </div>
            )}

            {/* Topic + Lesson Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-[#786F66] uppercase tracking-wider">
                    {topicLabel} <span className="text-[#DE5D53]">*</span>
                  </label>
                  {onOpenCreateTopic && (
                    <button
                      type="button"
                      onClick={onOpenCreateTopic}
                      className="text-[11px] font-bold text-[#DE5D53] hover:underline cursor-pointer"
                    >
                      + Tạo chủ đề mới
                    </button>
                  )}
                </div>

                {topicSearchBar}

                {topicsList.length === 0 ? (
                  onOpenCreateTopic ? (
                    <button
                      type="button"
                      onClick={onOpenCreateTopic}
                      className="w-full bg-[#FAF5EB] border-2 border-dashed border-[#3D352E] px-3 py-2 rounded-2xl text-[#3D352E] text-xs font-bold hover:bg-[#FAEBE1] cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Folder className="w-4 h-4 text-[#3D352E] shrink-0" />
                      <span>Bấm để tạo chủ đề mới</span>
                    </button>
                  ) : null
                ) : (
                  <select
                    value={topicId}
                    onChange={(e) => onTopicChange?.(e.target.value)}
                    className="w-full bg-[#FAF5EB]/50 border-2 border-[#3D352E] px-3 py-2 rounded-2xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors cursor-pointer"
                  >
                    {topicsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.category ? ` (${t.category})` : ''}
                        {typeof t.word_count === 'number' ? ` · ${t.word_count} từ` : ''}
                      </option>
                    ))}
                  </select>
                )}

                {extraTopicSlot}
              </div>

              <div>
                <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1.5">
                  Nhóm bài học <span className="text-[11px] font-normal text-[#786F66]">(Tùy chọn)</span>
                </label>
                <input
                  type="text"
                  value={lessonName}
                  onChange={(e) => setLessonName(e.target.value)}
                  placeholder="VD: Lesson 1, Unit 2, Topic Core..."
                  className="w-full bg-[#FAF5EB]/50 border-2 border-[#3D352E] px-3 py-2 rounded-2xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors"
                />
              </div>
            </div>

            {/* Excel Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
                const files = e.dataTransfer?.files;
                if (files && files.length > 0) processFile(files[0]);
              }}
              className={`p-5 rounded-2xl border-2 border-dashed transition-all text-center flex flex-col items-center justify-center gap-2 cursor-pointer ${
                isDragging
                  ? 'border-[#557A46] bg-[#EAF5E4] scale-[1.01]'
                  : 'border-[#3D352E]/35 bg-white hover:bg-[#FFF8EE]'
              }`}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) processFile(f);
                }}
                className="hidden"
              />

              {isFileLoading ? (
                <RotateCcw className="w-10 h-10 animate-spin text-[#557A46] shrink-0" />
              ) : (
                <FileSpreadsheet className="w-10 h-10 text-[#557A46] shrink-0" />
              )}

              <div>
                <h4 className="text-sm font-heading font-black text-[#3D352E]">
                  {isDragging ? 'Thả file Excel vào đây ngay' : 'Kéo thả file Excel vào đây, hoặc bấm để chọn'}
                </h4>
                <p className="text-xs text-[#786F66] mt-0.5">
                  Hỗ trợ <strong>.xlsx</strong>, <strong>.xls</strong>, <strong>.csv</strong>, <strong>.tsv</strong> hoặc JSON (tối đa 10 MB)
                </p>
              </div>

              <CrayonButton
                variant="outline"
                size="sm"
                disabled={isFileLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="mt-1 px-4 gap-2"
              >
                {isFileLoading ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang đọc file...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>Chọn file từ máy tính</span>
                  </>
                )}
              </CrayonButton>
            </div>

            {/* Or Paste Table */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#3D352E]/20" />
              </div>
              <div className="relative flex justify-center text-[11px] font-black uppercase tracking-wider text-[#786F66]">
                <span className="bg-[#FAF5EB] px-3">Hoặc dán bảng từ vựng trực tiếp</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Dán bảng copy từ Excel, Google Sheets, Markdown Table của AI, CSV hoặc JSON vào đây...\n\nVí dụ:\nword\tphonetic\tpos\tmeaning\texample_sentence\nresilient\t/rɪˈzɪl.jənt/\tadj\tkiên cường, bền bỉ\tShe remained resilient despite difficulties.`}
                className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] p-3 rounded-2xl outline-none text-[#3D352E] text-xs font-mono shadow-[0_2px_0px_#3D352E] transition-colors resize-y leading-relaxed"
              />
            </div>

            {errorMessage && (
              <div className="p-3 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t-2 border-dashed border-[#3D352E]/15">
              <CrayonButton
                variant="ghost"
                size="sm"
                onClick={() => setActiveStep('guide')}
                className="px-3.5"
              >
                ‹ Quay lại xem Prompt
              </CrayonButton>
              <CrayonButton
                variant="primary"
                size="md"
                onClick={handleParseText}
                className="px-5 gap-2"
              >
                <span>Phân tích &amp; Xem trước</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </CrayonButton>
            </div>
          </div>
        )}

        {/* STEP 3: EDITABLE PREVIEW & SAVE */}
        {activeStep === 'preview' && (
          <div className="space-y-3.5 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white rounded-2xl border-2 border-[#3D352E]/15 text-xs font-bold text-[#3D352E]">
              <div className="flex items-center gap-2 flex-wrap">
                <FileSpreadsheet className="w-4 h-4 text-[#557A46] shrink-0" />
                <span>Tổng số từ: <strong>{parsedWords.length}</strong></span>
                <span className="text-[#786F66]/50">|</span>
                <span className="text-[#557A46]">Hợp lệ: <strong>{validCount}</strong></span>
                {parsedWords.length - validCount > 0 && (
                  <>
                    <span className="text-[#786F66]/50">|</span>
                    <span className="text-[#DE5D53]">Thiếu từ/nghĩa: <strong>{parsedWords.length - validCount}</strong></span>
                  </>
                )}
              </div>

              <CrayonButton
                variant="outline"
                size="sm"
                onClick={handleAddEmptyRow}
                className="min-h-[32px] px-3 py-1 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm dòng</span>
              </CrayonButton>
            </div>

            <div className="border-2 border-[#3D352E] rounded-2xl overflow-hidden bg-white shadow-[0_2px_0px_#3D352E] max-h-80 overflow-y-auto">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[#786F66] uppercase font-black tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">#</th>
                      <th className="py-2.5 px-2.5 min-w-[120px]">Từ vựng *</th>
                      <th className="py-2.5 px-2.5 min-w-[100px]">Phiên âm</th>
                      <th className="py-2.5 px-2.5 w-20">Loại từ</th>
                      <th className="py-2.5 px-2.5 min-w-[150px]">Nghĩa tiếng Việt *</th>
                      <th className="py-2.5 px-2.5 min-w-[160px]">English meaning</th>
                      <th className="py-2.5 px-2.5 min-w-[180px]">Câu ví dụ</th>
                      <th className="py-2.5 px-2 w-9 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3D352E]/10">
                    {parsedWords.map((row, idx) => {
                      const isRowValid = row.word?.trim() && row.meaning?.trim();
                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-[#FAF5EB]/40 transition-colors ${!isRowValid ? 'bg-[#FDEEE9]/70' : ''}`}
                        >
                          <td className="py-2 px-3 text-center font-bold text-[#786F66]">{idx + 1}</td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.word}
                              onChange={(e) => handleCellChange(row.id, 'word', e.target.value)}
                              placeholder="Từ tiếng Anh"
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs font-bold text-[#3D352E] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.phonetic}
                              onChange={(e) => handleCellChange(row.id, 'phonetic', e.target.value)}
                              placeholder="/IPA/"
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs text-[#554D42] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.pos}
                              onChange={(e) => handleCellChange(row.id, 'pos', e.target.value)}
                              placeholder="adj/noun"
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs text-[#554D42] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.meaning}
                              onChange={(e) => handleCellChange(row.id, 'meaning', e.target.value)}
                              placeholder="Nghĩa tiếng Việt"
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs font-semibold text-[#3D352E] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.english_meaning || ''}
                              onChange={(e) => handleCellChange(row.id, 'english_meaning', e.target.value)}
                              placeholder="Định nghĩa tiếng Anh (tùy chọn)"
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs text-[#554D42] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5">
                            <input
                              type="text"
                              value={row.example_sentence}
                              onChange={(e) => handleCellChange(row.id, 'example_sentence', e.target.value)}
                              placeholder="Câu ví dụ..."
                              className="w-full px-2 py-1.5 rounded-lg border border-[#3D352E]/25 focus:border-[#557A46] text-xs text-[#554D42] outline-none"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-[#FDEEE9] text-[#DE5D53] font-bold text-xs cursor-pointer"
                              title="Xóa dòng này"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Split into Lessons Switch */}
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
              <div className="min-w-0">
                <div className="text-xs font-black text-[#3D352E]">Chia lesson</div>
                <p className="text-[11px] font-semibold text-[#786F66]">
                  {splitIntoLessons
                    ? `Bật: chia mỗi ${BULK_LESSON_CHUNK_SIZE} từ / lesson (${Math.max(1, Math.ceil(validCount / BULK_LESSON_CHUNK_SIZE))} lesson)`
                    : `Tắt: giữ toàn bộ ${validCount} từ trong 1 lesson`}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={splitIntoLessons}
                aria-label="Chia lesson"
                onClick={() => setSplitIntoLessons((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-[#3D352E] transition-colors cursor-pointer ${
                  splitIntoLessons ? 'bg-[#557A46]' : 'bg-[#E5DCD0]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white border-2 border-[#3D352E] shadow-xs transition-transform ${
                    splitIntoLessons ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t-2 border-dashed border-[#3D352E]/15">
              <CrayonButton
                variant="ghost"
                size="sm"
                onClick={() => setActiveStep('input')}
                className="px-3.5"
              >
                ‹ Quay lại nạp nguồn
              </CrayonButton>

              <CrayonButton
                variant="primary"
                size="md"
                onClick={() => onSubmitValidWords?.({
                  validWords: parsedWords.filter((w) => w.word?.trim() && w.meaning?.trim()),
                  topicId,
                  lessonName,
                  splitIntoLessons,
                })}
                disabled={isSubmitting || validCount === 0}
                className="px-5 gap-2"
              >
                {isSubmitting ? (
                  <>
                    <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                    <span>Đang lưu {validCount} từ...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Lưu tất cả {validCount} từ vào chủ đề</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </>
                )}
              </CrayonButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default BulkWordImporterWorkspace;
