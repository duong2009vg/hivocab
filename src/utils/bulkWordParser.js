// src/utils/bulkWordParser.js
// Shared AI prompt template, multi-format table parser (Excel TSV, Markdown, CSV, JSON),
// and Excel (.xlsx/.xls/.csv) reader used by both BulkAddWordModal and AdminBulkImportTab.

export const AI_PROMPT_TEMPLATE = `Bạn là trợ lý học thuật tiếng Anh chuyên nghiệp cho nền tảng học từ vựng HiVocab.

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

export const MAX_SPREADSHEET_BYTES = 10 * 1024 * 1024;
export const MAX_SPREADSHEET_ROWS = 5000;
export const MAX_SPREADSHEET_CELL_CHARS = 2000;

function makeRowId(idx = 0) {
  return `row-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`;
}

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function parseBulkInput(text) {
  if (!text || !text.trim()) return [];

  const trimmed = text.trim();

  // 1. JSON array fallback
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
        return parsed
          .map((item, idx) => ({
            id: makeRowId(idx),
            word: String(item.word || item.vocab || item.term || item.Word || '').trim(),
            phonetic: String(item.phonetic || item.ipa || item.pronunciation || item.Phonetic || '').trim(),
            pos: String(item.pos || item.type || item.part_of_speech || item.POS || '').trim(),
            meaning: String(item.meaning || item.definition || item.vietnamese || item.vi || item.Meaning || '').trim(),
            english_meaning: String(item.english_meaning || item.englishMeaning || item.definition_en || item.en_meaning || '').trim(),
            example_sentence: String(item.example_sentence || item.example || item.sentence || item.Example || '').trim(),
          }))
          .filter((row) => row.word || row.meaning);
      }
    } catch (_) {
      // Fall through to tabular parser
    }
  }

  // 2. Tabular lines (Markdown, Excel TSV, CSV, dash/colon pairs)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows = [];
  let customColMap = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx].trim();

    // Skip Markdown table separator lines |---|---|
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
        id: makeRowId(idx),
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
        id: makeRowId(idx),
        word: parts[0] || '',
        phonetic: parts[1] || '',
        pos: parts[2] || '',
        meaning: parts[3] || '',
        example_sentence: parts[4] || '',
        english_meaning: parts.slice(5).join(' ') || '',
      });
    } else if (parts.length === 5) {
      rows.push({
        id: makeRowId(idx),
        word: parts[0] || '',
        phonetic: parts[1] || '',
        pos: parts[2] || '',
        meaning: parts[3] || '',
        example_sentence: parts[4] || '',
        english_meaning: '',
      });
    } else if (parts.length === 4) {
      rows.push({
        id: makeRowId(idx),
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
        id: makeRowId(idx),
        word: parts[0] || '',
        phonetic: isPos ? '' : parts[1] || '',
        pos: isPos ? parts[1] : '',
        meaning: parts[2] || '',
        example_sentence: '',
        english_meaning: '',
      });
    } else if (parts.length === 2) {
      rows.push({
        id: makeRowId(idx),
        word: parts[0] || '',
        phonetic: '',
        pos: '',
        meaning: parts[1] || '',
        example_sentence: '',
        english_meaning: '',
      });
    } else if (parts.length === 1 && parts[0]) {
      rows.push({
        id: makeRowId(idx),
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

export function spreadsheetRowsToText(rows) {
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
  const hasHeader = headerNames.some((header) =>
    [
      'word', 'english', 'english_word', 'vocab', 'vocabulary', 'term', 'tu_vung', 'tu_tieng_anh',
      'phonetic', 'ipa', 'pronunciation', 'pos', 'type', 'part_of_speech', 'tu_loai',
      'meaning', 'definition', 'vietnamese', 'vietnamese_meaning', 'meaning_vi', 'vi', 'nghia',
      'nghia_tieng_viet', 'english_meaning', 'english_definition', 'definition_en', 'en_meaning', 'meaning_en', 'en_definition',
      'example', 'example_sentence', 'sentence', 'vi_du', 'cau_vi_du',
    ].includes(header)
  );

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

export async function parseSpreadsheetFile(file) {
  if (!file) throw new Error('Không tìm thấy tệp tải lên.');
  const fileName = String(file.name || '').toLowerCase();

  if (file.size > MAX_SPREADSHEET_BYTES) {
    throw new Error('File quá lớn. Vui lòng chọn file không quá 10 MB.');
  }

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
    return parseBulkInput(rowsText);
  }

  if (fileName.endsWith('.csv') || fileName.endsWith('.tsv') || fileName.endsWith('.txt') || fileName.endsWith('.json')) {
    const text = await file.text();
    return parseBulkInput(text);
  }

  throw new Error('Định dạng file không được hỗ trợ. Vui lòng chọn .xlsx, .xls, .csv, .tsv, .txt hoặc .json');
}
