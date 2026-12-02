// src/components/modals/BulkAddWordModal.jsx
// Modal thêm từ vựng hàng loạt - Phong cách Cozy Crayon ấm áp (Sáp màu & Sổ tay học tập)
// Hỗ trợ: Tải file Excel (.xlsx, .xls, .csv) do AI xuất trực tiếp, hoặc Dán bảng từ vựng

import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Lightbulb 
} from 'lucide-react';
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

// Mẫu Prompt chuẩn hóa để người dùng sao chép gửi cho ChatGPT / Gemini / Claude
// Hướng dẫn AI xuất trực tiếp file Excel (.xlsx) tải về hoặc bảng dữ liệu chuẩn 5 cột
const AI_PROMPT_TEMPLATE = `Bạn là trợ lý học thuật tiếng Anh chuyên nghiệp cho nền tảng học từ vựng HiVocab.

NHIỆM VỤ:
Tiếp nhận danh sách từ vựng thô bên dưới, tra cứu thông tin chính xác và XUẤT RA FILE EXCEL (.xlsx) hoặc BẢNG DỮ LIỆU chuẩn 6 cột để nạp trực tiếp vào HiVocab:
1. word: Từ vựng hoặc cụm từ tiếng Anh (viết thường).
2. phonetic: Phiên âm quốc tế IPA chuẩn, đặt trong cặp dấu /.../ (ví dụ: /rɪˈzɪl.jənt/).
3. pos: Từ loại viết tắt tiếng Anh (noun, verb, adj, adv, phrase, idiom).
4. meaning: Định nghĩa tiếng Việt ngắn gọn, chuẩn xác, tự nhiên theo ngữ cảnh.
5. example_sentence: Đúng 1 câu ví dụ tiếng Anh thực tế và tự nhiên chứa từ vựng.
6. english_meaning: Định nghĩa tiếng Anh (English–English, ngắn gọn theo chuẩn từ điển học thuật; có thể để trống nếu không cần).

HƯỚNG DẪN XUẤT KẾT QUẢ (QUAN TRỌNG):
- ƯU TIÊN 1 (Nếu AI của bạn có tính năng tạo file / Python / Code Interpreter): Hãy chạy mã để tạo và gửi trực tiếp link tải FILE EXCEL (.xlsx) có tên "hivocab_words.xlsx" chứa đủ các cột trên để tôi tải về máy.
- ƯU TIÊN 2 (Nếu chỉ có thể trả lời bằng văn bản): Hãy xuất duy nhất một BẢNG DỮ LIỆU (Markdown Table) chuẩn các cột trên. Tuyệt đối không thêm lời chào, lời dẫn hay giải thích thừa để tôi sao chép trực tiếp vào HiVocab.

BẢNG CỘT MẪU:
| word | phonetic | pos | meaning | example_sentence | english_meaning |
| resilient | /rɪˈzɪl.jənt/ | adj | kiên cường, có khả năng phục hồi nhanh | She remained remarkably resilient throughout all the challenges. | able to recover quickly from difficult conditions |

DANH SÁCH TỪ VỰNG THÔ CỦA TÔI:
[DÁN DANH SÁCH TỪ VỰNG HOẶC CHỦ ĐỀ BẠN MUỐN TẠO VÀO ĐÂY]`;

// Hàm phân tích dữ liệu đa năng: TSV (Excel), CSV, Markdown table (và fallback JSON an toàn)
export function parseBulkInput(text) {
  if (!text || !text.trim()) return [];

  const trimmed = text.trim();

  // 1. Silent fallback nhận diện JSON (nếu người dùng vô tình dán JSON cũ)
  let cleanJson = trimmed;
  if (cleanJson.includes('```')) {
    cleanJson = cleanJson.replace(/```(?:json)?([\s\S]*?)```/g, '$1').trim();
  }

  const jsonStart = cleanJson.indexOf('[');
  const jsonEnd = cleanJson.lastIndexOf(']');
  if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
    try {
      const jsonSlice = cleanJson.substring(jsonStart, jsonEnd + 1);
      const parsed = JSON.parse(jsonSlice);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => ({
          id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          word: String(item.word || item.vocab || item.term || item.Word || '').trim(),
          phonetic: String(item.phonetic || item.ipa || item.pronunciation || item.Phonetic || '').trim(),
          pos: String(item.pos || item.type || item.part_of_speech || item.POS || '').trim(),
          meaning: String(item.meaning || item.definition || item.vietnamese || item.vi || item.Meaning || '').trim(),
          english_meaning: String(item.english_meaning || item.englishMeaning || item.definition_en || item.en_meaning || '').trim(),
          example_sentence: String(item.example_sentence || item.example || item.sentence || item.Example || '').trim(),
        })).filter(row => row.word || row.meaning);
      }
    } catch (_) {}
  }

  // 2. Tách từng dòng (Bảng Markdown, Tab Excel, CSV, hoặc Dấu gạch ngang)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows = [];
  let customColMap = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx].trim();

    // Bỏ qua dòng kẻ bảng Markdown |---|---|
    if (/^\|?\s*[-:]+[-|\s:]+$/.test(line)) continue;

    let parts = [];
    let isDelimitedTable = false;

    if (line.includes('|')) {
      isDelimitedTable = true;
      parts = line
        .split('|')
        .map((s) => s.trim())
        .filter((s, i, a) => !(i === 0 && s === '') && !(i === a.length - 1 && s === ''));
    } else if (line.includes('\t')) {
      isDelimitedTable = true;
      parts = line.split('\t').map((s) => s.trim());
    } else if (line.includes(',') && !line.includes(' - ')) {
      isDelimitedTable = true;
      parts = line.match(/(?:[^\s,"]+|"[^"]*")+/g) || line.split(',');
      parts = parts.map((s) => s.trim().replace(/^"|"$/g, ''));
    } else if (line.includes(' - ')) {
      parts = line.split(' - ').map((s) => s.trim());
    } else if (line.includes(' : ')) {
      parts = line.split(' : ').map((s) => s.trim());
    } else if (line.includes(':')) {
      parts = line.split(':').map((s) => s.trim());
    } else {
      parts = [line];
    }

    if (isDelimitedTable && parts.length >= 2) {
      const normCols = parts.map(normalizeHeader);
      const isHeader = normCols[0] === 'word' || normCols[0] === 'tu_vung' || normCols.includes('english_meaning');
      if (isHeader) {
        const findCol = (aliases) => normCols.findIndex((h) => aliases.includes(h));
        customColMap = {
          word: findCol(['word', 'english', 'english_word', 'vocab', 'vocabulary', 'term', 'tu_vung', 'tu_tieng_anh', 'tu']),
          phonetic: findCol(['phonetic', 'ipa', 'pronunciation', 'phien_am']),
          pos: findCol(['pos', 'type', 'part_of_speech', 'tu_loai']),
          meaning: findCol(['meaning', 'definition', 'vietnamese', 'vietnamese_meaning', 'meaning_vi', 'vi', 'nghia', 'nghia_tieng_viet']),
          english_meaning: findCol(['english_meaning', 'english_definition', 'definition_en', 'en_meaning', 'meaning_en', 'en_definition']),
          example_sentence: findCol(['example', 'example_sentence', 'sentence', 'vi_du', 'cau_vi_du']),
        };
        continue;
      }
    }

    if (customColMap && isDelimitedTable) {
      const getVal = (k, fallbackIdx = -1) => {
        const i = customColMap[k] >= 0 ? customColMap[k] : fallbackIdx;
        return i >= 0 && i < parts.length ? parts[i] || '' : '';
      };
      const wVal = getVal('word', 0);
      if (!wVal) continue;
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: wVal,
        phonetic: getVal('phonetic', 1),
        pos: getVal('pos', 2),
        meaning: getVal('meaning', 3),
        english_meaning: getVal('english_meaning', -1),
        example_sentence: getVal('example_sentence', 4),
      });
      continue;
    }

    if (parts.length >= 6) {
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0] || '',
        phonetic: parts[1] || '',
        pos: parts[2] || '',
        meaning: parts[3] || '',
        example_sentence: parts[4] || '',
        english_meaning: parts.slice(5).join(' ') || '',
      });
    } else if (parts.length === 5) {
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0] || '',
        phonetic: parts[1] || '',
        pos: parts[2] || '',
        meaning: parts[3] || '',
        example_sentence: parts[4] || '',
        english_meaning: '',
      });
    } else if (parts.length === 4) {
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0] || '',
        phonetic: parts[1] || '',
        pos: parts[2] || '',
        meaning: parts[3] || '',
        example_sentence: '',
        english_meaning: '',
      });
    } else if (parts.length === 3) {
      const isPos = /^(n|v|adj|adv|prep|conj|noun|verb|adjective|adverb|phrase|idiom)$/i.test(parts[1]);
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0] || '',
        phonetic: isPos ? '' : parts[1] || '',
        pos: isPos ? parts[1] : '',
        meaning: parts[2] || '',
        example_sentence: '',
        english_meaning: '',
      });
    } else if (parts.length === 2) {
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0] || '',
        phonetic: '',
        pos: '',
        meaning: parts[1] || '',
        example_sentence: '',
        english_meaning: '',
      });
    } else if (parts.length === 1 && parts[0]) {
      rows.push({
        id: `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        word: parts[0],
        phonetic: '',
        pos: '',
        meaning: '',
        example_sentence: '',
        english_meaning: '',
      });
    }
  }

  return rows;
}

const MAX_SPREADSHEET_BYTES = 10 * 1024 * 1024;
const MAX_SPREADSHEET_ROWS = 5000;
const MAX_SPREADSHEET_CELL_CHARS = 2000;

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function spreadsheetRowsToText(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  if (rows.length > MAX_SPREADSHEET_ROWS + 1) {
    throw new Error(`File Excel vượt quá giới hạn ${MAX_SPREADSHEET_ROWS.toLocaleString('vi-VN')} dòng.`);
  }

  const firstRow = Array.isArray(rows[0]) ? rows[0] : [];
  const headerNames = firstRow.map(normalizeHeader);
  const findColumn = (names, fallback) => {
    const index = headerNames.findIndex((header) => names.includes(header));
    return index >= 0 ? index : fallback;
  };
  const columns = [
    findColumn(['word', 'english', 'english_word', 'vocab', 'vocabulary', 'term', 'tu_vung', 'tu_tieng_anh', 'tu'], 0),
    findColumn(['phonetic', 'ipa', 'pronunciation', 'phien_am'], 1),
    findColumn(['pos', 'type', 'part_of_speech', 'tu_loai'], 2),
    findColumn(['meaning', 'definition', 'vietnamese', 'vietnamese_meaning', 'meaning_vi', 'vi', 'nghia', 'nghia_tieng_viet'], 3),
    findColumn(['example', 'example_sentence', 'sentence', 'vi_du', 'cau_vi_du'], 4),
    findColumn(['english_meaning', 'english_definition', 'definition_en', 'en_meaning', 'meaning_en', 'en_definition'], -1),
  ];
  const hasHeader = headerNames.some((header) => [
    'word', 'english', 'english_word', 'vocab', 'vocabulary', 'term', 'tu_vung', 'tu_tieng_anh',
    'phonetic', 'ipa', 'pronunciation', 'pos', 'type', 'part_of_speech', 'tu_loai',
    'meaning', 'definition', 'vietnamese', 'vietnamese_meaning', 'meaning_vi', 'vi', 'nghia',
    'nghia_tieng_viet', 'english_meaning', 'english_definition', 'definition_en', 'en_meaning', 'meaning_en', 'en_definition',
    'example', 'example_sentence', 'sentence', 'vi_du', 'cau_vi_du'
  ].includes(header));

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const cellToText = (value) => {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    return String(value).replace(/[\r\n]+/g, ' ').slice(0, MAX_SPREADSHEET_CELL_CHARS);
  };

  return dataRows
    .map((row) =>
      columns
        .map((column) => (column >= 0 && Array.isArray(row) ? cellToText(row[column]) : ''))
        .join('\t')
    )
    .filter((row) => row.replace(/\t/g, '').trim())
    .join('\n');
}

export function BulkAddWordModal() {
  const { modals, openModal, closeModal } = useModal();
  const { success, error: toastError } = useToast();

  const isOpen = Boolean(modals?.bulkAdd?.open);

  // Bước hiện tại: 'guide' (Bước 1: Prompt AI), 'input' (Bước 2: Nạp File Excel / Bảng), 'preview' (Bước 3: Xem trước & Lưu)
  const [activeStep, setActiveStep] = useState('guide');

  // Input & Data
  const [rawText, setRawText] = useState('');
  const [parsedWords, setParsedWords] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [lessonName, setLessonName] = useState('');
  const [splitIntoLessons, setSplitIntoLessons] = useState(true);
  const [topicsList, setTopicsList] = useState([]);

  // Trạng thái
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPromptCopied, setIsPromptCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isFileLoading, setIsFileLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);

  // Tải danh sách chủ đề do người dùng tự tạo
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
        .select('id, name, category, user_id')
        .eq('user_id', user.id)
        .order('name', { ascending: true });

      if (error || !data || data.length === 0) {
        setTopicsList([]);
        setTopicId('');
        return;
      }

      setTopicsList(data);

      if (targetSelectId && data.some((t) => t.id === targetSelectId)) {
        setTopicId(targetSelectId);
        setErrorMessage('');
      } else {
        const currentActiveTopic = typeof window !== 'undefined' ? window._currentTopicId : null;
        if (currentActiveTopic && data.some((t) => t.id === currentActiveTopic)) {
          setTopicId(currentActiveTopic);
        } else {
          setTopicId((prev) => (data.some((t) => t.id === prev) ? prev : data[0].id));
        }
      }
    } catch (err) {
      console.warn('[BulkAddWordModal] loadTopics error:', err);
    }
  }, []);

  // Khởi tạo khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    setActiveStep('guide');
    setRawText('');
    setParsedWords([]);
    setLessonName('');
    setSplitIntoLessons(true);
    setErrorMessage('');
    setIsSubmitting(false);
    setIsDragging(false);

    loadTopics();
  }, [isOpen, loadTopics]);

  // Lắng nghe sự kiện tạo chủ đề mới từ CreateTopicModal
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

  // 1. Sao chép Prompt cho AI
  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT_TEMPLATE);
      setIsPromptCopied(true);
      success('Đã sao chép Prompt! Hãy dán vào ChatGPT hoặc Gemini nhé.');
      setTimeout(() => setIsPromptCopied(false), 3000);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = AI_PROMPT_TEMPLATE;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setIsPromptCopied(true);
      success('Đã sao chép Prompt vào clipboard!');
      setTimeout(() => setIsPromptCopied(false), 3000);
    }
  };

  // 2. Phân tích văn bản khi người dùng dán bảng tính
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
    success(`Đã nhận diện ${rows.length} từ vựng! Hãy xem lại bảng bên dưới nhé.`);
  };

  // 3. Xử lý đọc file Excel (.xlsx, .xls) hoặc CSV
  const processFile = async (file) => {
    if (!file) return;

    setIsFileLoading(true);
    setErrorMessage('');

    try {
      const fileName = file.name.toLowerCase();

      if (file.size > MAX_SPREADSHEET_BYTES) {
        throw new Error('File quá lớn. Vui lòng chọn file không quá 10 MB.');
      }

      // File Excel (.xlsx / .xls)
      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const { default: xlsxModule } = await import('@e965/xlsx/dist/xlsx.mini.min.js');
        const XLSX = xlsxModule?.default || xlsxModule;
        const workbook = XLSX.read(await file.arrayBuffer(), {
          type: 'array',
          dense: true,
          cellFormula: false,
          cellHTML: false,
          cellStyles: false,
          bookVBA: false,
        });
        const firstSheetName = workbook.SheetNames?.[0];
        if (!firstSheetName) throw new Error('File Excel không có sheet dữ liệu.');
        const sheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: false,
          defval: '',
          blankrows: false,
        });
        const rowsText = spreadsheetRowsToText(rows);
        const parsedRows = parseBulkInput(rowsText);
        if (parsedRows.length > 0) {
          setParsedWords(parsedRows);
          setActiveStep('preview');
          success(`Đã đọc thành công ${parsedRows.length} từ từ file Excel "${file.name}"!`);
        } else {
          setErrorMessage('Không tìm thấy dữ liệu từ vựng hợp lệ trong file Excel. Hãy kiểm tra các cột word, phonetic, pos, meaning, example_sentence.');
        }
      }
      // File CSV / TSV / TXT
      else if (fileName.endsWith('.csv') || fileName.endsWith('.tsv') || fileName.endsWith('.txt')) {
        const text = await file.text();
        const rows = parseBulkInput(text);
        if (rows.length > 0) {
          setParsedWords(rows);
          setActiveStep('preview');
          success(`Đã nạp thành công ${rows.length} từ từ file "${file.name}"!`);
        } else {
          setErrorMessage('Không phân tích được từ vựng từ file này.');
        }
      } else {
        setErrorMessage('Định dạng file không được hỗ trợ. Vui lòng chọn file Excel (.xlsx, .xls) hoặc .csv');
      }
    } catch (err) {
      console.error('[BulkAddWordModal] file upload error:', err);
      setErrorMessage(err?.message || 'Không thể đọc file Excel. Hãy kiểm tra lại file của bạn.');
    } finally {
      setIsFileLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      processFile(files[0]);
    }
  };

  // 4. Mở pop-up Tạo chủ đề mới
  const handleOpenCreateTopic = () => {
    openModal('createTopic', { initialStep: 'topic' });
  };

  // 5. Chỉnh sửa bảng Live Preview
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

  // 6. Lưu tất cả từ vào CSDL Supabase
  const handleSaveAll = async () => {
    if (!topicId) {
      setErrorMessage('Bạn chưa có chủ đề cá nhân để lưu từ vựng! Vui lòng quay lại Bước 2 để chọn hoặc tạo chủ đề mới nhé.');
      return;
    }

    const validWords = parsedWords.filter((w) => w.word?.trim() && w.meaning?.trim());
    if (validWords.length === 0) {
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
        .from('words')
        .select('lesson_order, lesson_name, word_order')
        .eq('topic_id', topicId);

      const selectedTopic = topicsList.find((t) => String(t.id) === String(topicId));
      const wordsPayload = buildBulkWordsPayload(validWords, {
        topicId,
        lessonName,
        splitIntoLessons,
        existingRows: existingRows || [],
        fallbackLessonName: selectedTopic?.name || '',
      });

      const { error: insertErr } = await supabase
        .from('words')
        .insert(wordsPayload);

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
      clearTopicDetailCache(topicId);
      clearLessonWordsCache(topicId);
      const lessonSummary = splitIntoLessons
        ? `${Math.ceil(validWords.length / BULK_LESSON_CHUNK_SIZE)} lesson`
        : '1 lesson duy nhất';
      success(`Đã nạp thành công ${validWords.length} từ vựng (${lessonSummary}) vào chủ đề!`);
      handleClose();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('hivocab:words-bulk-added', {
            detail: { count: validWords.length, topicId },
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

  const validCount = parsedWords.filter((w) => w.word?.trim() && w.meaning?.trim()).length;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-[#3D352E]/55 backdrop-blur-xs animate-in fade-in duration-150 select-none overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="w-full max-w-3xl bg-[#FAF5EB] rounded-3xl shadow-[0_6px_0px_#3D352E] overflow-hidden border-2 border-[#3D352E] flex flex-col max-h-[92vh] font-['Quicksand',sans-serif] my-auto text-[#3D352E]">
        {/* Header Modal gọn gàng */}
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

        {/* Thanh chuyển bước tinh giản (3 Steps) */}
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

        {/* Nội dung các bước */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* ════════════ BƯỚC 1: LẤY PROMPT AI XUẤT EXCEL ════════════ */}
          {activeStep === 'guide' && (
            <div className="space-y-3.5 animate-in fade-in duration-150">
              {/* Thẻ hướng dẫn 2 bước ngắn gọn */}
              <div className="bg-[#FFF8EE] p-3.5 sm:p-4 rounded-2xl border-2 border-dashed border-[#E5A13C] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-heading font-black text-sm text-[#3D352E] flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-[#E5A13C] shrink-0" />
                    <span>Cách lấy file Excel nhanh từ ChatGPT / Gemini:</span>
                  </div>
                  <p className="text-[#786F66] leading-relaxed">
                    Sao chép prompt bên dưới và gửi kèm danh sách từ của bạn. AI sẽ xuất file <strong>Excel (.xlsx)</strong> để tải về hoặc bảng dữ liệu chuẩn 5 cột!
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

              {/* Khung nội dung Prompt */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#786F66]">
                  <span>Nội dung Prompt chuẩn hóa (Yêu cầu xuất Excel &amp; Bảng 5 cột):</span>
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

              {/* Nút chuyển sang Bước 2 */}
              <div className="pt-2 flex justify-end">
                <CrayonButton
                  variant="primary"
                  size="md"
                  onClick={() => setActiveStep('input')}
                  className="px-5 gap-2"
                >
                  <span>Đã có file từ AI</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                  <span>Sang bước 2: Nạp File</span>
                </CrayonButton>
              </div>
            </div>
          )}

          {/* ════════════ BƯỚC 2: NẠP FILE EXCEL / DÁN BẢNG ════════════ */}
          {activeStep === 'input' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Cảnh báo chưa có chủ đề */}
              {topicsList.length === 0 && (
                <div className="p-3 rounded-2xl bg-[#FFF3D6] border-2 border-[#D97706]/40 text-[#92400E] text-xs font-semibold flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                    <span>Bạn chưa có chủ đề cá nhân nào. Hãy bấm nút tạo chủ đề mới để bắt đầu lưu từ nhé!</span>
                  </div>
                  <CrayonButton
                    variant="primary"
                    size="sm"
                    onClick={handleOpenCreateTopic}
                    className="px-3.5 shrink-0"
                  >
                    + Tạo chủ đề
                  </CrayonButton>
                </div>
              )}

              {/* Chọn Chủ đề & Tên bài học */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-black text-[#786F66] uppercase tracking-wider">
                      Chủ đề cá nhân <span className="text-[#DE5D53]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleOpenCreateTopic}
                      className="text-[11px] font-bold text-[#DE5D53] hover:underline cursor-pointer"
                    >
                      + Tạo chủ đề mới
                    </button>
                  </div>

                  {topicsList.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleOpenCreateTopic}
                      className="w-full bg-[#FAF5EB] border-2 border-dashed border-[#3D352E] px-3 py-2 rounded-2xl text-[#3D352E] text-xs font-bold hover:bg-[#FAEBE1] cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Folder className="w-4 h-4 text-[#3D352E] shrink-0" />
                      <span>Bấm để tạo chủ đề &amp; chọn thư mục</span>
                    </button>
                  ) : (
                    <select
                      value={topicId}
                      onChange={(e) => setTopicId(e.target.value)}
                      className="w-full bg-[#FAF5EB]/50 border-2 border-[#3D352E] px-3 py-2 rounded-2xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors cursor-pointer"
                    >
                      {topicsList.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.category ? `(${t.category})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-black text-[#786F66] uppercase tracking-wider mb-1">
                    Nhóm bài học <span className="text-[11px] font-normal text-[#786F66]">(Tùy chọn)</span>
                  </label>
                  <input
                    type="text"
                    value={lessonName}
                    onChange={(e) => setLessonName(e.target.value)}
                    placeholder="VD: Lesson 1, Unit 2, Từ ngày..."
                    className="w-full bg-[#FAF5EB]/50 border-2 border-[#3D352E] px-3 py-2 rounded-2xl outline-none text-[#3D352E] text-xs sm:text-sm font-bold shadow-[0_2px_0px_#3D352E] transition-colors"
                  />
                </div>
              </div>

              {/* KHU VỰC CHÍNH: TẢI FILE EXCEL TRỰC TIẾP */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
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
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileInputChange}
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
                    Hỗ trợ file <strong>.xlsx</strong>, <strong>.xls</strong> hoặc <strong>.csv</strong> tải từ AI hoặc chuẩn bị sẵn (tối đa 10 MB)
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
                      <span>Đang đọc file Excel...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>Chọn file từ máy tính</span>
                    </>
                  )}
                </CrayonButton>
              </div>

              {/* HOẶC DÁN BẢNG TỪ VỰNG */}
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#3D352E]/20"></div>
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
                  placeholder={`Dán trực tiếp bảng từ copy từ Excel, Google Sheets hoặc bảng của AI vào đây...\n\nVí dụ định dạng:\nword\tphonetic\tpos\tmeaning\texample_sentence\nresilient\t/rɪˈzɪl.jənt/\tadj\tkiên cường, bền bỉ\tShe remained resilient despite difficulties.`}
                  className="w-full bg-white border-2 border-[#3D352E] focus:border-[#557A46] p-3 rounded-2xl outline-none text-[#3D352E] text-xs font-mono shadow-[0_2px_0px_#3D352E] transition-colors resize-none leading-relaxed"
                />
              </div>

              {/* Thông báo lỗi nếu có */}
              {errorMessage && (
                <div className="p-3 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Điều hướng */}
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

          {/* ════════════ BƯỚC 3: XEM TRƯỚC (LIVE PREVIEW) ════════════ */}
          {activeStep === 'preview' && (
            <div className="space-y-3.5 animate-in fade-in duration-150">
              {/* Thống kê từ vựng & nút thêm dòng */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white rounded-2xl border-2 border-[#3D352E]/15 text-xs font-bold text-[#3D352E]">
                <div className="flex items-center gap-2">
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

              {/* Bảng xem trước có thể sửa trực tiếp */}
              <div className="border-2 border-[#3D352E] rounded-2xl overflow-hidden bg-white shadow-[0_2px_0px_#3D352E] max-h-72 overflow-y-auto">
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
                            className={`hover:bg-[#FAF5EB]/40 transition-colors ${
                              !isRowValid ? 'bg-[#FDEEE9]/70' : ''
                            }`}
                          >
                            <td className="py-2 px-3 text-center font-bold text-[#786F66]">
                              {idx + 1}
                            </td>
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

              {/* Nút gạt Chia lesson / Không chia */}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white border-2 border-[#3D352E]/15">
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#3D352E]">
                    Chia lesson
                  </div>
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

              {/* Thông báo lỗi nếu có */}
              {errorMessage && (
                <div className="p-3 rounded-2xl bg-[#FDEEE9] border-2 border-[#DE5D53] text-[#DE5D53] text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#DE5D53] shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Điều hướng lưu */}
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
                  onClick={handleSaveAll}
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
                      <span>Lưu tất cả {validCount} từ vào bộ từ</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </CrayonButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default BulkAddWordModal;
