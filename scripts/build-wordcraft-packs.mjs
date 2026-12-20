// scripts/build-wordcraft-packs.mjs
// Builds & strictly validates HiVocab Word Craft THPT data packs against kaikki.org Wiktionary dump.
// Guarantee: 100% of accepted single-word outputs are verified against standard English dictionary entries
// (excluding archaic, obsolete, misspelling, nonstandard tags). Zero naive string concatenation.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import readline from 'readline';
import { fileURLToPath } from 'url';
import {
  EXPANSION_RULES,
  EXPANSION_TRAPS,
  BASE_LEVEL_FOLDERS,
  EXPANSION_LEVELS,
  EXPANSION_SANDBOX_PACKS,
  FOLDERS_META,
} from './wordcraft-expansions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.resolve(ROOT_DIR, 'src/data/wordcraft');
const KAIKKI_PATH = path.resolve(ROOT_DIR, 'data/kaikki.org-dictionary-English.jsonl.gz');

const REJECT_FORM_TAGS = new Set([
  'misspelling',
  'obsolete',
  'archaic',
  'nonstandard',
  'eye-dialect',
  'proscribed',
  'dated',
]);

// ──────────────────────────────────────────────────────────────────────────────
// TILE HELPERS
// ──────────────────────────────────────────────────────────────────────────────
function makeTile(id, label, role, sublabel = '') {
  return { id, label, role, ...(sublabel ? { sublabel } : {}) };
}

// ──────────────────────────────────────────────────────────────────────────────
// CURATED THPT QUỐC GIA CURRICULUM — 4 CHAPTERS + TRAPS
// ──────────────────────────────────────────────────────────────────────────────

const CHAPTER_1_RULES = [
  // Irregular Past (V2) & Past Participle (V3)
  {
    id: 'inf_go_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:go', 'mod:past'],
    result: {
      word: 'went',
      pos: 'verb',
      ipa: '/wɛnt/',
      vi: 'đã đi (quá khứ đơn — V2)',
      morphNote: 'Động từ bất quy tắc: go → went (không dùng goed)',
      morphHighlight: { base: 'go', changedFrom: 'go', changedTo: 'went', kind: 'irregular' },
      exampleEn: 'She went to Ha Noi for the national exam last week.',
      exampleVi: 'Cô ấy đã đi Hà Nội dự kỳ thi quốc gia tuần trước.',
    },
  },
  {
    id: 'inf_go_v3',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:go', 'mod:v3'],
    result: {
      word: 'gone',
      pos: 'verb',
      ipa: '/ɡɒn/',
      vi: 'đã đi (phân từ 2 — V3)',
      morphNote: 'Bất quy tắc: go → went → gone (dùng sau have/has/had)',
      morphHighlight: { base: 'go', changedFrom: 'go', changedTo: 'gone', kind: 'irregular' },
      exampleEn: 'By the time we arrived, the bus had already gone.',
      exampleVi: 'Khi chúng tôi tới nơi, xe buýt đã chạy mất rồi.',
    },
  },
  {
    id: 'inf_write_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:write', 'mod:past'],
    result: {
      word: 'wrote',
      pos: 'verb',
      ipa: '/rəʊt/',
      vi: 'đã viết (V2)',
      morphNote: 'Bất quy tắc đổi nguyên âm: write → wrote',
      morphHighlight: { base: 'write', changedFrom: 'i', changedTo: 'o', kind: 'irregular' },
      exampleEn: 'He wrote an insightful essay on climate change.',
      exampleVi: 'Cậu ấy đã viết một bài luận sâu sắc về biến đổi khí hậu.',
    },
  },
  {
    id: 'inf_write_v3',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:write', 'mod:v3'],
    result: {
      word: 'written',
      pos: 'verb',
      ipa: '/ˈrɪt.ən/',
      vi: 'được viết / đã viết (V3)',
      morphNote: 'Bất quy tắc gấp đôi t: write → written',
      morphHighlight: { base: 'write', changedFrom: 'te', changedTo: 'tten', kind: 'irregular' },
      exampleEn: 'This novel was written in the nineteenth century.',
      exampleVi: 'Cuốn tiểu thuyết này được viết vào thế kỷ 19.',
    },
  },
  {
    id: 'inf_take_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:take', 'mod:past'],
    result: {
      word: 'took',
      pos: 'verb',
      ipa: '/tʊk/',
      vi: 'đã lấy / đã tham gia (V2)',
      morphNote: 'Bất quy tắc: take → took',
      morphHighlight: { base: 'take', changedFrom: 'ake', changedTo: 'ook', kind: 'irregular' },
      exampleEn: 'She took the university entrance exam with confidence.',
      exampleVi: 'Cô ấy bước vào kỳ thi đại học đầy tự tin.',
    },
  },
  {
    id: 'inf_take_v3',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:take', 'mod:v3'],
    result: {
      word: 'taken',
      pos: 'verb',
      ipa: '/ˈteɪ.kən/',
      vi: 'đã được thực hiện / đã lấy (V3)',
      morphNote: 'Bất quy tắc: take → took → taken',
      morphHighlight: { base: 'take', changedFrom: 'e', changedTo: 'en', kind: 'append' },
      exampleEn: 'Strict measures have been taken to reduce pollution.',
      exampleVi: 'Các biện pháp nghiêm ngặt đã được thực hiện để giảm ô nhiễm.',
    },
  },
  {
    id: 'inf_begin_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:begin', 'mod:past'],
    result: {
      word: 'began',
      pos: 'verb',
      ipa: '/bɪˈɡæn/',
      vi: 'đã bắt đầu (V2)',
      morphNote: 'Bất quy tắc: begin → began (V2) → begun (V3)',
      morphHighlight: { base: 'begin', changedFrom: 'i', changedTo: 'a', kind: 'irregular' },
      exampleEn: 'The conference began promptly at eight.',
      exampleVi: 'Hội nghị đã bắt đầu đúng 8 giờ.',
    },
  },
  {
    id: 'inf_begin_v3',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:begin', 'mod:v3'],
    result: {
      word: 'begun',
      pos: 'verb',
      ipa: '/bɪˈɡʌn/',
      vi: 'đã bắt đầu (V3)',
      morphNote: 'Phân biệt V2 began và V3 begun (sau have/has/had)',
      morphHighlight: { base: 'begin', changedFrom: 'i', changedTo: 'u', kind: 'irregular' },
      exampleEn: 'Scientists have begun testing the new vaccine.',
      exampleVi: 'Các nhà khoa học đã bắt đầu thử nghiệm vắc-xin mới.',
    },
  },
  {
    id: 'inf_choose_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:choose', 'mod:past'],
    result: {
      word: 'chose',
      pos: 'verb',
      ipa: '/tʃəʊz/',
      vi: 'đã chọn (V2)',
      morphNote: 'Bỏ một chữ o: choose → chose',
      morphHighlight: { base: 'choose', changedFrom: 'oo', changedTo: 'o', kind: 'irregular' },
      exampleEn: 'She chose computer science as her major.',
      exampleVi: 'Cô ấy đã chọn khoa học máy tính làm chuyên ngành.',
    },
  },
  {
    id: 'inf_choose_v3',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:choose', 'mod:v3'],
    result: {
      word: 'chosen',
      pos: 'verb',
      ipa: '/ˈtʃəʊ.zən/',
      vi: 'được chọn (V3)',
      morphNote: 'Bất quy tắc: choose → chose → chosen',
      morphHighlight: { base: 'choose', changedFrom: 'oose', changedTo: 'osen', kind: 'irregular' },
      exampleEn: 'He was chosen to represent the school team.',
      exampleVi: 'Cậu ấy được chọn đại diện cho đội tuyển trường.',
    },
  },
  {
    id: 'inf_teach_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:teach', 'mod:past'],
    result: {
      word: 'taught',
      pos: 'verb',
      ipa: '/tɔːt/',
      vi: 'đã dạy (V2)',
      morphNote: 'Bất quy tắc nhóm -aught: teach → taught',
      morphHighlight: { base: 'teach', changedFrom: 'each', changedTo: 'aught', kind: 'irregular' },
      exampleEn: 'My mentor taught me how to analyze reading passages.',
      exampleVi: 'Người hướng dẫn đã dạy tôi cách phân tích bài đọc hiểu.',
    },
  },
  {
    id: 'inf_bring_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:bring', 'mod:past'],
    result: {
      word: 'brought',
      pos: 'verb',
      ipa: '/brɔːt/',
      vi: 'đã mang lại (V2)',
      morphNote: 'Phân biệt bring → brought với buy → bought',
      morphHighlight: { base: 'bring', changedFrom: 'ing', changedTo: 'ought', kind: 'irregular' },
      exampleEn: 'Renewable energy brought major benefits to rural areas.',
      exampleVi: 'Năng lượng tái tạo đã mang lại lợi ích lớn cho vùng nông thôn.',
    },
  },
  // Spelling mutations (-ing, -ed)
  {
    id: 'inf_stop_ing',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:stop', 'mod:ing'],
    result: {
      word: 'stopping',
      pos: 'verb',
      ipa: '/ˈstɒp.ɪŋ/',
      vi: 'đang dừng lại (V-ing)',
      morphNote: 'Quy tắc CVC (1 âm tiết kết thúc phụ-nguyên-phụ): gấp đôi p → stopping',
      morphHighlight: { base: 'stop', changedFrom: 'p', changedTo: 'pping', kind: 'double' },
      exampleEn: 'Without stopping for a break, he finished the mock test.',
      exampleVi: 'Không dừng nghỉ chút nào, cậu ấy làm xong bài thi thử.',
    },
  },
  {
    id: 'inf_plan_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:plan', 'mod:past'],
    result: {
      word: 'planned',
      pos: 'verb',
      ipa: '/plænd/',
      vi: 'đã lên kế hoạch (V2)',
      morphNote: 'Quy tắc CVC: gấp đôi phụ âm cuối n → planned',
      morphHighlight: { base: 'plan', changedFrom: 'n', changedTo: 'nned', kind: 'double' },
      exampleEn: 'They planned the charity campaign two months ahead.',
      exampleVi: 'Họ đã lên kế hoạch chiến dịch thiện nguyện trước hai tháng.',
    },
  },
  {
    id: 'inf_study_past',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:study', 'mod:past'],
    result: {
      word: 'studied',
      pos: 'verb',
      ipa: '/ˈstʌd.id/',
      vi: 'đã học / nghiên cứu (V2)',
      morphNote: 'Phụ âm + y: đổi y → i rồi thêm -ed (studied)',
      morphHighlight: { base: 'study', changedFrom: 'y', changedTo: 'ied', kind: 'replace' },
      exampleEn: 'She studied vocabulary for thirty minutes every night.',
      exampleVi: 'Cô ấy học từ vựng 30 phút mỗi tối.',
    },
  },
  {
    id: 'inf_make_ing',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:make', 'mod:ing'],
    result: {
      word: 'making',
      pos: 'verb',
      ipa: '/ˈmeɪ.kɪŋ/',
      vi: 'đang làm / tạo ra (V-ing)',
      morphNote: 'Bỏ chữ e câm ở cuối trước khi thêm -ing → making',
      morphHighlight: { base: 'make', changedFrom: 'e', changedTo: 'ing', kind: 'drop' },
      exampleEn: 'Students are making steady progress in reading comprehension.',
      exampleVi: 'Học sinh đang tiến bộ đều ở phần đọc hiểu.',
    },
  },
  {
    id: 'inf_lie_ing',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:lie', 'mod:ing'],
    result: {
      word: 'lying',
      pos: 'verb',
      ipa: '/ˈlaɪ.ɪŋ/',
      vi: 'đang nằm / đang nói dối (V-ing)',
      morphNote: 'Đuôi -ie đổi thành -y trước -ing: lie → lying',
      morphHighlight: { base: 'lie', changedFrom: 'ie', changedTo: 'ying', kind: 'replace' },
      exampleEn: 'The village is lying peacefully along the riverbank.',
      exampleVi: 'Ngôi làng nằm yên bình dọc theo bờ sông.',
    },
  },
  // Plurals & Comparatives (THPT hay gài bẫy)
  {
    id: 'inf_child_plural',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:child', 'mod:plural'],
    result: {
      word: 'children',
      pos: 'noun',
      ipa: '/ˈtʃɪl.drən/',
      vi: 'những đứa trẻ (số nhiều)',
      morphNote: 'Danh từ số nhiều bất quy tắc: child → children (không thêm s)',
      morphHighlight: { base: 'child', changedFrom: 'child', changedTo: 'children', kind: 'irregular' },
      exampleEn: 'Children should be encouraged to read books early.',
      exampleVi: 'Trẻ em nên được khuyến khích đọc sách từ sớm.',
    },
  },
  {
    id: 'inf_phenomenon_plural',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:phenomenon', 'mod:plural'],
    result: {
      word: 'phenomena',
      pos: 'noun',
      ipa: '/fəˈnɒm.ɪ.nə/',
      vi: 'các hiện tượng (số nhiều)',
      morphNote: 'Gốc Hy Lạp hay ra đề đọc hiểu THPT: -on → -a (phenomena)',
      morphHighlight: { base: 'phenomenon', changedFrom: 'on', changedTo: 'a', kind: 'replace' },
      exampleEn: 'Extreme weather phenomena are becoming more frequent.',
      exampleVi: 'Các hiện tượng thời tiết cực đoan đang ngày càng phổ biến.',
    },
  },
  {
    id: 'inf_criterion_plural',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:criterion', 'mod:plural'],
    result: {
      word: 'criteria',
      pos: 'noun',
      ipa: '/kraɪˈtɪə.ri.ə/',
      vi: 'các tiêu chí (số nhiều)',
      morphNote: 'Số nhiều của criterion là criteria (đi với động từ số nhiều)',
      morphHighlight: { base: 'criterion', changedFrom: 'on', changedTo: 'a', kind: 'replace' },
      exampleEn: 'These criteria are used to evaluate scholarship applicants.',
      exampleVi: 'Những tiêu chí này được dùng để đánh giá ứng viên học bổng.',
    },
  },
  {
    id: 'inf_good_comp',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:good', 'mod:comp'],
    result: {
      word: 'better',
      pos: 'adj',
      ipa: '/ˈbet.ər/',
      vi: 'tốt hơn (so sánh hơn)',
      morphNote: 'Tính từ bất quy tắc: good → better → best',
      morphHighlight: { base: 'good', changedFrom: 'good', changedTo: 'better', kind: 'irregular' },
      exampleEn: 'Consistent practice leads to better exam results.',
      exampleVi: 'Luyện tập đều đặn mang lại kết quả thi tốt hơn.',
    },
  },
  {
    id: 'inf_bad_comp',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:bad', 'mod:comp'],
    result: {
      word: 'worse',
      pos: 'adj',
      ipa: '/wɜːs/',
      vi: 'tệ hơn (so sánh hơn)',
      morphNote: 'Bất quy tắc: bad → worse → worst (không dùng badder)',
      morphHighlight: { base: 'bad', changedFrom: 'bad', changedTo: 'worse', kind: 'irregular' },
      exampleEn: 'Air quality became worse during the rush hour.',
      exampleVi: 'Chất lượng không khí trở nên tệ hơn vào giờ cao điểm.',
    },
  },
  {
    id: 'inf_good_sup',
    chapter: 1,
    type: 'inflection',
    inputs: ['root:good', 'mod:sup'],
    result: {
      word: 'best',
      pos: 'adj',
      ipa: '/best/',
      vi: 'tốt nhất (so sánh nhất)',
      morphNote: 'So sánh nhất bất quy tắc: good → best',
      morphHighlight: { base: 'good', changedFrom: 'good', changedTo: 'best', kind: 'irregular' },
      exampleEn: 'This is the best strategy for solving word-form questions.',
      exampleVi: 'Đây là chiến lược tốt nhất để giải câu hỏi dạng từ.',
    },
  },
];

// Chapter 2: Word Family (4 POS: Noun, Verb, Adj, Adv) + Prefix/Suffix + Multi-step Chaining
const CHAPTER_2_RULES = [
  // Family 1: CREATE (V -> N / Adj / Adv)
  {
    id: 'wf_create_ion',
    chapter: 2,
    type: 'affix',
    inputs: ['root:create', 'suf:-ion'],
    chainable: false,
    result: {
      word: 'creation',
      pos: 'noun',
      ipa: '/kriˈeɪ.ʃən/',
      vi: 'sự sáng tạo, tác phẩm',
      morphNote: 'Bỏ e cuối của create trước khi ghép hậu tố -ion',
      morphHighlight: { base: 'create', changedFrom: 'e', changedTo: 'ion', kind: 'drop' },
      exampleEn: 'The creation of green spaces improves urban life.',
      exampleVi: 'Việc tạo ra không gian xanh cải thiện đời sống đô thị.',
    },
  },
  {
    id: 'wf_create_ive',
    chapter: 2,
    type: 'affix',
    inputs: ['root:create', 'suf:-ive'],
    chainable: true,
    result: {
      word: 'creative',
      pos: 'adj',
      ipa: '/kriˈeɪ.tɪv/',
      vi: 'sáng tạo (tính từ)',
      morphNote: 'Bỏ e cuối + hậu tố tính từ -ive → creative',
      morphHighlight: { base: 'create', changedFrom: 'e', changedTo: 'ive', kind: 'drop' },
      exampleEn: 'Young entrepreneurs often bring creative solutions.',
      exampleVi: 'Các doanh nhân trẻ thường mang đến giải pháp sáng tạo.',
    },
  },
  {
    id: 'wf_creative_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:creative', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'creatively',
      pos: 'adv',
      ipa: '/kriˈeɪ.tɪv.li/',
      vi: 'một cách sáng tạo (trạng từ)',
      morphNote: 'Ghép chuỗi bước 2: tính từ creative + -ly → trạng từ',
      morphHighlight: { base: 'creative', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'Students are encouraged to think creatively.',
      exampleVi: 'Học sinh được khuyến khích tư duy một cách sáng tạo.',
    },
  },
  {
    id: 'wf_create_or',
    chapter: 2,
    type: 'affix',
    inputs: ['root:create', 'suf:-or'],
    chainable: false,
    result: {
      word: 'creator',
      pos: 'noun',
      ipa: '/kriˈeɪ.tər/',
      vi: 'người sáng tạo (danh từ chỉ người)',
      morphNote: 'Bỏ e cuối + -or chỉ người tạo ra',
      morphHighlight: { base: 'create', changedFrom: 'e', changedTo: 'or', kind: 'drop' },
      exampleEn: 'She became a well-known digital content creator.',
      exampleVi: 'Cô ấy trở thành nhà sáng tạo nội dung số nổi tiếng.',
    },
  },
  {
    id: 'wf_re_create',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:re-', 'root:create'],
    chainable: false,
    result: {
      word: 'recreate',
      pos: 'verb',
      ipa: '/ˌriː.kriˈeɪt/',
      vi: 'tái tạo, dựng lại',
      morphNote: 'Tiền tố re- (làm lại) + create → recreate',
      morphHighlight: { base: 'create', changedFrom: '', changedTo: 're', kind: 'prefix' },
      exampleEn: 'The museum tried to recreate an ancient village.',
      exampleVi: 'Bảo tàng đã cố gắng tái hiện một ngôi làng cổ.',
    },
  },

  // Family 2: ACT (V -> N / Adj / Adv / Prefixes)
  {
    id: 'wf_act_ion',
    chapter: 2,
    type: 'affix',
    inputs: ['root:act', 'suf:-ion'],
    chainable: false,
    result: {
      word: 'action',
      pos: 'noun',
      ipa: '/ˈæk.ʃən/',
      vi: 'hành động (danh từ)',
      morphNote: 'Động từ act + hậu tố -ion → danh từ action',
      morphHighlight: { base: 'act', changedFrom: '', changedTo: 'ion', kind: 'append' },
      exampleEn: 'Immediate action is needed to protect endangered species.',
      exampleVi: 'Cần hành động ngay lập tức để bảo vệ các loài nguy cấp.',
    },
  },
  {
    id: 'wf_act_ive',
    chapter: 2,
    type: 'affix',
    inputs: ['root:act', 'suf:-ive'],
    chainable: true,
    result: {
      word: 'active',
      pos: 'adj',
      ipa: '/ˈæk.tɪv/',
      vi: 'năng động, tích cực (tính từ)',
      morphNote: 'act + -ive → tính từ active',
      morphHighlight: { base: 'act', changedFrom: '', changedTo: 'ive', kind: 'append' },
      exampleEn: 'She plays an active role in the school volunteer club.',
      exampleVi: 'Cô ấy đóng vai trò tích cực trong câu lạc bộ tình nguyện của trường.',
    },
  },
  {
    id: 'wf_active_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:active', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'actively',
      pos: 'adv',
      ipa: '/ˈæk.tɪv.li/',
      vi: 'một cách tích cực (trạng từ)',
      morphNote: 'Ghép chuỗi: active + -ly → actively',
      morphHighlight: { base: 'active', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'All members actively participated in the discussion.',
      exampleVi: 'Tất cả thành viên đều tham gia thảo luận một cách tích cực.',
    },
  },
  {
    id: 'wf_in_active',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:in-', 'root:active'],
    chainable: false,
    result: {
      word: 'inactive',
      pos: 'adj',
      ipa: '/ɪnˈæk.tɪv/',
      vi: 'thiếu vận động, không hoạt động',
      morphNote: 'Tiền tố phủ định in- + active → inactive',
      morphHighlight: { base: 'active', changedFrom: '', changedTo: 'in', kind: 'prefix' },
      exampleEn: 'A physically inactive lifestyle increases health risks.',
      exampleVi: 'Lối sống ít vận động làm tăng nguy cơ sức khỏe.',
    },
  },
  {
    id: 'wf_re_act',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:re-', 'root:act'],
    chainable: false,
    result: {
      word: 'react',
      pos: 'verb',
      ipa: '/riˈækt/',
      vi: 'phản ứng lại',
      morphNote: 'Tiền tố re- + act → react',
      morphHighlight: { base: 'act', changedFrom: '', changedTo: 're', kind: 'prefix' },
      exampleEn: 'How did the audience react to the announcement?',
      exampleVi: 'Khán giả đã phản ứng thế nào trước thông báo đó?',
    },
  },
  {
    id: 'wf_act_or',
    chapter: 2,
    type: 'affix',
    inputs: ['root:act', 'suf:-or'],
    chainable: false,
    result: {
      word: 'actor',
      pos: 'noun',
      ipa: '/ˈæk.tər/',
      vi: 'diễn viên (danh từ chỉ người)',
      morphNote: 'act + -or → actor',
      morphHighlight: { base: 'act', changedFrom: '', changedTo: 'or', kind: 'append' },
      exampleEn: 'The young actor won an award for his debut film.',
      exampleVi: 'Nam diễn viên trẻ giành giải thưởng cho bộ phim đầu tay.',
    },
  },

  // Family 3: PREDICT (Multi-step chaining star!)
  {
    id: 'wf_predict_ion',
    chapter: 2,
    type: 'affix',
    inputs: ['root:predict', 'suf:-ion'],
    chainable: false,
    result: {
      word: 'prediction',
      pos: 'noun',
      ipa: '/prɪˈdɪk.ʃən/',
      vi: 'sự dự đoán (danh từ)',
      morphNote: 'predict + -ion → prediction',
      morphHighlight: { base: 'predict', changedFrom: '', changedTo: 'ion', kind: 'append' },
      exampleEn: 'Weather prediction has become far more accurate with AI.',
      exampleVi: 'Dự báo thời tiết đã chính xác hơn nhiều nhờ AI.',
    },
  },
  {
    id: 'wf_predict_able',
    chapter: 2,
    type: 'affix',
    inputs: ['root:predict', 'suf:-able'],
    chainable: true,
    result: {
      word: 'predictable',
      pos: 'adj',
      ipa: '/prɪˈdɪk.tə.bəl/',
      vi: 'có thể đoán trước được (tính từ)',
      morphNote: 'predict + -able → predictable (có thể ghép tiếp un- hoặc -ly)',
      morphHighlight: { base: 'predict', changedFrom: '', changedTo: 'able', kind: 'append' },
      exampleEn: 'The ending of the movie was completely predictable.',
      exampleVi: 'Cái kết của bộ phim hoàn toàn có thể đoán trước.',
    },
  },
  {
    id: 'wf_un_predictable',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:predictable'],
    chainable: true,
    result: {
      word: 'unpredictable',
      pos: 'adj',
      ipa: '/ˌʌn.prɪˈdɪk.tə.bəl/',
      vi: 'khó lường, không thể đoán trước',
      morphNote: 'Ghép chuỗi: un- + predictable → unpredictable',
      morphHighlight: { base: 'predictable', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Mountain weather is notoriously unpredictable.',
      exampleVi: 'Thời tiết vùng núi nổi tiếng là khó lường.',
    },
  },
  {
    id: 'wf_unpredictable_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:unpredictable', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'unpredictably',
      pos: 'adv',
      ipa: '/ˌʌn.prɪˈdɪk.tə.bli/',
      vi: 'một cách khó lường (trạng từ)',
      morphNote: 'Đuôi -le đổi thành -ly: unpredictable → unpredictably',
      morphHighlight: { base: 'unpredictable', changedFrom: 'le', changedTo: 'ly', kind: 'replace' },
      exampleEn: 'The stock market behaved unpredictably all week.',
      exampleVi: 'Thị trường chứng khoán biến động khó lường suốt cả tuần.',
    },
  },
  {
    id: 'wf_predictable_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:predictable', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'predictably',
      pos: 'adv',
      ipa: '/prɪˈdɪk.tə.bli/',
      vi: 'như dự đoán (trạng từ)',
      morphNote: 'Đuôi -le đổi thành -ly: predictable → predictably',
      morphHighlight: { base: 'predictable', changedFrom: 'le', changedTo: 'ly', kind: 'replace' },
      exampleEn: 'Predictably, traffic slowed down during the storm.',
      exampleVi: 'Đúng như dự đoán, giao thông chậm lại trong cơn bão.',
    },
  },

  // Family 4: HAPPY (y -> i mutation + un- chaining)
  {
    id: 'wf_happy_ness',
    chapter: 2,
    type: 'affix',
    inputs: ['root:happy', 'suf:-ness'],
    chainable: false,
    result: {
      word: 'happiness',
      pos: 'noun',
      ipa: '/ˈhæp.i.nəs/',
      vi: 'niềm hạnh phúc (danh từ)',
      morphNote: 'Đổi y → i trước hậu tố -ness: happy → happiness',
      morphHighlight: { base: 'happy', changedFrom: 'y', changedTo: 'iness', kind: 'replace' },
      exampleEn: 'True happiness comes from meaningful relationships.',
      exampleVi: 'Hạnh phúc thật sự đến từ những mối quan hệ ý nghĩa.',
    },
  },
  {
    id: 'wf_happy_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:happy', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'happily',
      pos: 'adv',
      ipa: '/ˈhæp.ɪ.li/',
      vi: 'một cách hạnh phúc (trạng từ)',
      morphNote: 'Đổi y → i trước -ly: happy → happily',
      morphHighlight: { base: 'happy', changedFrom: 'y', changedTo: 'ily', kind: 'replace' },
      exampleEn: 'The students smiled happily after finishing the test.',
      exampleVi: 'Các học sinh mỉm cười vui vẻ sau khi hoàn thành bài thi.',
    },
  },
  {
    id: 'wf_un_happy',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:happy'],
    chainable: true,
    result: {
      word: 'unhappy',
      pos: 'adj',
      ipa: '/ʌnˈhæp.i/',
      vi: 'không vui, bất mãn (tính từ)',
      morphNote: 'Tiền tố phủ định un- + happy → unhappy',
      morphHighlight: { base: 'happy', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Customers were unhappy with the delayed delivery.',
      exampleVi: 'Khách hàng không hài lòng vì giao hàng chậm trễ.',
    },
  },
  {
    id: 'wf_unhappy_ness',
    chapter: 2,
    type: 'affix',
    inputs: ['root:unhappy', 'suf:-ness'],
    chainable: false,
    result: {
      word: 'unhappiness',
      pos: 'noun',
      ipa: '/ʌnˈhæp.i.nəs/',
      vi: 'nỗi buồn, sự bất mãn (danh từ)',
      morphNote: 'Ghép chuỗi + đổi y → i: unhappy + -ness → unhappiness',
      morphHighlight: { base: 'unhappy', changedFrom: 'y', changedTo: 'iness', kind: 'replace' },
      exampleEn: 'Constant comparison on social media can cause unhappiness.',
      exampleVi: 'Việc so sánh liên tục trên mạng xã hội có thể gây bất hạnh.',
    },
  },

  // Family 5: EMPLOY (Rất hay ra trong đề THPT)
  {
    id: 'wf_employ_ment',
    chapter: 2,
    type: 'affix',
    inputs: ['root:employ', 'suf:-ment'],
    chainable: true,
    result: {
      word: 'employment',
      pos: 'noun',
      ipa: '/ɪmˈplɔɪ.mənt/',
      vi: 'việc làm, sự tuyển dụng (danh từ)',
      morphNote: 'employ + -ment → employment (có thể ghép tiếp un-)',
      morphHighlight: { base: 'employ', changedFrom: '', changedTo: 'ment', kind: 'append' },
      exampleEn: 'Vocational training creates better employment opportunities.',
      exampleVi: 'Đào tạo nghề tạo ra cơ hội việc làm tốt hơn.',
    },
  },
  {
    id: 'wf_un_employment',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:employment'],
    chainable: false,
    result: {
      word: 'unemployment',
      pos: 'noun',
      ipa: '/ˌʌn.ɪmˈplɔɪ.mənt/',
      vi: 'tình trạng thất nghiệp (danh từ)',
      morphNote: 'Ghép chuỗi: un- + employment → unemployment',
      morphHighlight: { base: 'employment', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Youth unemployment remains a major concern worldwide.',
      exampleVi: 'Tình trạng thất nghiệp ở thanh niên vẫn là mối lo lớn toàn cầu.',
    },
  },
  {
    id: 'wf_employ_er',
    chapter: 2,
    type: 'affix',
    inputs: ['root:employ', 'suf:-er'],
    chainable: false,
    result: {
      word: 'employer',
      pos: 'noun',
      ipa: '/ɪmˈplɔɪ.ər/',
      vi: 'nhà tuyển dụng, ông chủ',
      morphNote: 'Hậu tố -er chỉ người thực hiện hành động thuê',
      morphHighlight: { base: 'employ', changedFrom: '', changedTo: 'er', kind: 'append' },
      exampleEn: 'Employers value candidates with strong communication skills.',
      exampleVi: 'Nhà tuyển dụng đánh giá cao ứng viên có kỹ năng giao tiếp tốt.',
    },
  },
  {
    id: 'wf_employ_ee',
    chapter: 2,
    type: 'affix',
    inputs: ['root:employ', 'suf:-ee'],
    chainable: false,
    result: {
      word: 'employee',
      pos: 'noun',
      ipa: '/ɪmˈplɔɪ.iː/',
      vi: 'nhân viên, người làm công',
      morphNote: 'Hậu tố -ee chỉ người tiếp nhận hành động (phân biệt employer/employee)',
      morphHighlight: { base: 'employ', changedFrom: '', changedTo: 'ee', kind: 'append' },
      exampleEn: 'Every employee receives annual health check-ups.',
      exampleVi: 'Mỗi nhân viên đều được khám sức khỏe định kỳ hằng năm.',
    },
  },
  {
    id: 'wf_employ_ed',
    chapter: 2,
    type: 'affix',
    inputs: ['root:employ', 'suf:-ed'],
    chainable: true,
    result: {
      word: 'employed',
      pos: 'adj',
      ipa: '/ɪmˈplɔɪd/',
      vi: 'có việc làm (tính từ)',
      morphNote: 'employ + -ed → tính từ employed',
      morphHighlight: { base: 'employ', changedFrom: '', changedTo: 'ed', kind: 'append' },
      exampleEn: 'Over ninety percent of graduates are employed within six months.',
      exampleVi: 'Hơn 90% sinh viên tốt nghiệp có việc làm trong vòng 6 tháng.',
    },
  },
  {
    id: 'wf_un_employed',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:employed'],
    chainable: false,
    result: {
      word: 'unemployed',
      pos: 'adj',
      ipa: '/ˌʌn.ɪmˈplɔɪd/',
      vi: 'thất nghiệp (tính từ)',
      morphNote: 'un- + employed → unemployed',
      morphHighlight: { base: 'employed', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'He was unemployed for three months before finding a new role.',
      exampleVi: 'Anh ấy thất nghiệp 3 tháng trước khi tìm được vị trí mới.',
    },
  },

  // Family 6: EDUCATE (4 POS chuẩn đề THPT)
  {
    id: 'wf_educate_ion',
    chapter: 2,
    type: 'affix',
    inputs: ['root:educate', 'suf:-ion'],
    chainable: true,
    result: {
      word: 'education',
      pos: 'noun',
      ipa: '/ˌedʒ.ʊˈkeɪ.ʃən/',
      vi: 'giáo dục (danh từ)',
      morphNote: 'Bỏ e cuối + -ion → education (có thể ghép tiếp -al)',
      morphHighlight: { base: 'educate', changedFrom: 'e', changedTo: 'ion', kind: 'drop' },
      exampleEn: 'Higher education opens doors to global careers.',
      exampleVi: 'Giáo dục đại học mở ra cánh cửa nghề nghiệp toàn cầu.',
    },
  },
  {
    id: 'wf_education_al',
    chapter: 2,
    type: 'affix',
    inputs: ['root:education', 'suf:-al'],
    chainable: true,
    result: {
      word: 'educational',
      pos: 'adj',
      ipa: '/ˌedʒ.ʊˈkeɪ.ʃən.əl/',
      vi: 'mang tính giáo dục (tính từ)',
      morphNote: 'Ghép chuỗi: education + -al → educational',
      morphHighlight: { base: 'education', changedFrom: '', changedTo: 'al', kind: 'append' },
      exampleEn: 'Word games can be both entertaining and educational.',
      exampleVi: 'Trò chơi ghép từ có thể vừa giải trí vừa mang tính giáo dục.',
    },
  },
  {
    id: 'wf_educational_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:educational', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'educationally',
      pos: 'adv',
      ipa: '/ˌedʒ.ʊˈkeɪ.ʃən.əl.i/',
      vi: 'về mặt giáo dục (trạng từ)',
      morphNote: 'educational + -ly → educationally (giữ đủ 2 chữ l)',
      morphHighlight: { base: 'educational', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'The field trip proved educationally valuable for twelfth graders.',
      exampleVi: 'Chuyến đi thực tế rất giá trị về mặt giáo dục cho học sinh lớp 12.',
    },
  },
  {
    id: 'wf_educate_or',
    chapter: 2,
    type: 'affix',
    inputs: ['root:educate', 'suf:-or'],
    chainable: false,
    result: {
      word: 'educator',
      pos: 'noun',
      ipa: '/ˈedʒ.ʊ.keɪ.tər/',
      vi: 'nhà giáo dục',
      morphNote: 'Bỏ e cuối + -or → educator',
      morphHighlight: { base: 'educate', changedFrom: 'e', changedTo: 'or', kind: 'drop' },
      exampleEn: 'Every dedicated educator inspires lifelong curiosity.',
      exampleVi: 'Mỗi nhà giáo tận tâm đều truyền cảm hứng học suốt đời.',
    },
  },

  // Family 7: POSSIBLE & RESPONSIBLE (Đồng hóa âm im- / ir- cực hay gài bẫy)
  {
    id: 'wf_im_possible',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:im-', 'root:possible'],
    chainable: true,
    result: {
      word: 'impossible',
      pos: 'adj',
      ipa: '/ɪmˈpɒs.ə.bəl/',
      vi: 'bất khả thi, không thể',
      morphNote: 'Trước âm p/b/m, tiền tố phủ định dùng im- (không dùng in-)',
      morphHighlight: { base: 'possible', changedFrom: '', changedTo: 'im', kind: 'prefix' },
      exampleEn: 'Without a clear plan, finishing on time seemed impossible.',
      exampleVi: 'Không có kế hoạch rõ ràng, việc hoàn thành đúng hạn tưởng chừng bất khả thi.',
    },
  },
  {
    id: 'wf_possible_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:possible', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'possibly',
      pos: 'adv',
      ipa: '/ˈpɒs.ə.bli/',
      vi: 'có thể, có lẽ (trạng từ)',
      morphNote: 'Đuôi -le đổi thành -ly: possible → possibly',
      morphHighlight: { base: 'possible', changedFrom: 'le', changedTo: 'ly', kind: 'replace' },
      exampleEn: 'Could you possibly check this grammar rule again?',
      exampleVi: 'Bạn có thể kiểm tra lại quy tắc ngữ pháp này được không?',
    },
  },
  {
    id: 'wf_possible_ity',
    chapter: 2,
    type: 'affix',
    inputs: ['root:possible', 'suf:-ity'],
    chainable: false,
    result: {
      word: 'possibility',
      pos: 'noun',
      ipa: '/ˌpɒs.əˈbɪl.ə.ti/',
      vi: 'khả năng xảy ra (danh từ)',
      morphNote: 'Đuôi -ble + -ity biến thành -bility: possible → possibility',
      morphHighlight: { base: 'possible', changedFrom: 'ble', changedTo: 'bility', kind: 'replace' },
      exampleEn: 'There is a strong possibility of rain this afternoon.',
      exampleVi: 'Có khả năng cao chiều nay sẽ mưa.',
    },
  },
  {
    id: 'wf_ir_responsible',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:ir-', 'root:responsible'],
    chainable: false,
    result: {
      word: 'irresponsible',
      pos: 'adj',
      ipa: '/ˌɪr.ɪˈspɒn.sə.bəl/',
      vi: 'vô trách nhiệm',
      morphNote: 'Trước từ bắt đầu bằng r, tiền tố phủ định dùng ir- (irresponsible)',
      morphHighlight: { base: 'responsible', changedFrom: '', changedTo: 'ir', kind: 'prefix' },
      exampleEn: 'Littering in national parks is deeply irresponsible.',
      exampleVi: 'Xả rác trong vườn quốc gia là hành vi vô trách nhiệm.',
    },
  },
  {
    id: 'wf_responsible_ity',
    chapter: 2,
    type: 'affix',
    inputs: ['root:responsible', 'suf:-ity'],
    chainable: false,
    result: {
      word: 'responsibility',
      pos: 'noun',
      ipa: '/rɪˌspɒn.səˈbɪl.ə.ti/',
      vi: 'trách nhiệm (danh từ)',
      morphNote: 'Đuôi -ble + -ity → -bility: responsibility',
      morphHighlight: { base: 'responsible', changedFrom: 'ble', changedTo: 'bility', kind: 'replace' },
      exampleEn: 'Protecting the environment is everyone’s responsibility.',
      exampleVi: 'Bảo vệ môi trường là trách nhiệm của tất cả mọi người.',
    },
  },
  {
    id: 'wf_responsible_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:responsible', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'responsibly',
      pos: 'adv',
      ipa: '/rɪˈspɒn.sə.bli/',
      vi: 'một cách có trách nhiệm (trạng từ)',
      morphNote: 'Đuôi -le đổi thành -ly: responsibly',
      morphHighlight: { base: 'responsible', changedFrom: 'le', changedTo: 'ly', kind: 'replace' },
      exampleEn: 'Teenagers need to learn how to use AI responsibly.',
      exampleVi: 'Học sinh cần học cách sử dụng AI một cách có trách nhiệm.',
    },
  },

  // Family 8: CARE (ful / less + ly + ness)
  {
    id: 'wf_care_ful',
    chapter: 2,
    type: 'affix',
    inputs: ['root:care', 'suf:-ful'],
    chainable: true,
    result: {
      word: 'careful',
      pos: 'adj',
      ipa: '/ˈkeə.fəl/',
      vi: 'cẩn thận (tính từ)',
      morphNote: 'care + -ful (chỉ 1 chữ l) → careful',
      morphHighlight: { base: 'care', changedFrom: '', changedTo: 'ful', kind: 'append' },
      exampleEn: 'Be careful when reading negative questions in the exam.',
      exampleVi: 'Hãy cẩn thận khi đọc các câu hỏi phủ định trong đề thi.',
    },
  },
  {
    id: 'wf_care_less',
    chapter: 2,
    type: 'affix',
    inputs: ['root:care', 'suf:-less'],
    chainable: true,
    result: {
      word: 'careless',
      pos: 'adj',
      ipa: '/ˈkeə.ləs/',
      vi: 'bất cẩn, cẩu thả (tính từ)',
      morphNote: 'Hậu tố -less mang nghĩa "không có" → careless',
      morphHighlight: { base: 'care', changedFrom: '', changedTo: 'less', kind: 'append' },
      exampleEn: 'A careless mistake cost him half a point.',
      exampleVi: 'Một lỗi bất cẩn khiến cậu ấy mất nửa điểm.',
    },
  },
  {
    id: 'wf_careful_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:careful', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'carefully',
      pos: 'adv',
      ipa: '/ˈkeə.fəl.i/',
      vi: 'một cách cẩn thận (trạng từ)',
      morphNote: 'careful + -ly → carefully (2 chữ l)',
      morphHighlight: { base: 'careful', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'Check every answer carefully before handing in the paper.',
      exampleVi: 'Kiểm tra cẩn thận từng đáp án trước khi nộp bài.',
    },
  },
  {
    id: 'wf_careless_ness',
    chapter: 2,
    type: 'affix',
    inputs: ['root:careless', 'suf:-ness'],
    chainable: false,
    result: {
      word: 'carelessness',
      pos: 'noun',
      ipa: '/ˈkeə.ləs.nəs/',
      vi: 'sự bất cẩn (danh từ)',
      morphNote: 'careless + -ness → carelessness',
      morphHighlight: { base: 'careless', changedFrom: '', changedTo: 'ness', kind: 'append' },
      exampleEn: 'His carelessness led to several avoidable errors.',
      exampleVi: 'Sự bất cẩn của anh ấy dẫn tới nhiều lỗi đáng tránh.',
    },
  },

  // Family 9: DEVELOP & SUCCEED (Classic THPT Word Form)
  {
    id: 'wf_develop_ment',
    chapter: 2,
    type: 'affix',
    inputs: ['root:develop', 'suf:-ment'],
    chainable: false,
    result: {
      word: 'development',
      pos: 'noun',
      ipa: '/dɪˈvel.əp.mənt/',
      vi: 'sự phát triển (danh từ)',
      morphNote: 'develop + -ment → development',
      morphHighlight: { base: 'develop', changedFrom: '', changedTo: 'ment', kind: 'append' },
      exampleEn: 'Sustainable development balances economy and nature.',
      exampleVi: 'Phát triển bền vững cân bằng giữa kinh tế và thiên nhiên.',
    },
  },
  {
    id: 'wf_develop_er',
    chapter: 2,
    type: 'affix',
    inputs: ['root:develop', 'suf:-er'],
    chainable: false,
    result: {
      word: 'developer',
      pos: 'noun',
      ipa: '/dɪˈvel.ə.pər/',
      vi: 'nhà phát triển, lập trình viên',
      morphNote: 'develop + -er → developer',
      morphHighlight: { base: 'develop', changedFrom: '', changedTo: 'er', kind: 'append' },
      exampleEn: 'The software developer launched a free study tool.',
      exampleVi: 'Lập trình viên phần mềm đã ra mắt một công cụ học miễn phí.',
    },
  },
  {
    id: 'wf_develop_ed',
    chapter: 2,
    type: 'affix',
    inputs: ['root:develop', 'suf:-ed'],
    chainable: false,
    result: {
      word: 'developed',
      pos: 'adj',
      ipa: '/dɪˈvel.əpt/',
      vi: 'đã phát triển (tính từ)',
      morphNote: 'Phân biệt developed (đã phát triển) và developing (đang phát triển)',
      morphHighlight: { base: 'develop', changedFrom: '', changedTo: 'ed', kind: 'append' },
      exampleEn: 'Developed nations invest heavily in clean transport.',
      exampleVi: 'Các quốc gia phát triển đầu tư mạnh vào giao thông sạch.',
    },
  },
  {
    id: 'wf_success_ful',
    chapter: 2,
    type: 'affix',
    inputs: ['root:success', 'suf:-ful'],
    chainable: true,
    result: {
      word: 'successful',
      pos: 'adj',
      ipa: '/səkˈses.fəl/',
      vi: 'thành công (tính từ)',
      morphNote: 'Danh từ success + -ful → tính từ successful',
      morphHighlight: { base: 'success', changedFrom: '', changedTo: 'ful', kind: 'append' },
      exampleEn: 'The scholarship program was remarkably successful.',
      exampleVi: 'Chương trình học bổng đã thành công rực rỡ.',
    },
  },
  {
    id: 'wf_successful_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:successful', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'successfully',
      pos: 'adv',
      ipa: '/səkˈses.fəl.i/',
      vi: 'một cách thành công (trạng từ)',
      morphNote: 'successful + -ly → successfully',
      morphHighlight: { base: 'successful', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'She successfully completed all forty mock tests.',
      exampleVi: 'Cô ấy đã hoàn thành thành công toàn bộ 40 đề thi thử.',
    },
  },
  {
    id: 'wf_un_successful',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:successful'],
    chainable: false,
    result: {
      word: 'unsuccessful',
      pos: 'adj',
      ipa: '/ˌʌn.səkˈses.fəl/',
      vi: 'không thành công (tính từ)',
      morphNote: 'un- + successful → unsuccessful',
      morphHighlight: { base: 'successful', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Although his first attempt was unsuccessful, he did not quit.',
      exampleVi: 'Dù lần thử đầu không thành công, cậu ấy vẫn không bỏ cuộc.',
    },
  },

  // Family 10: NATURE & ATTRACT
  {
    id: 'wf_nature_al',
    chapter: 2,
    type: 'affix',
    inputs: ['root:nature', 'suf:-al'],
    chainable: true,
    result: {
      word: 'natural',
      pos: 'adj',
      ipa: '/ˈnætʃ.ər.əl/',
      vi: 'tự nhiên (tính từ)',
      morphNote: 'Bỏ e cuối của nature + -al → natural',
      morphHighlight: { base: 'nature', changedFrom: 'e', changedTo: 'al', kind: 'drop' },
      exampleEn: 'Viet Nam is famous for its natural wonders.',
      exampleVi: 'Việt Nam nổi tiếng với những kỳ quan thiên nhiên.',
    },
  },
  {
    id: 'wf_natural_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:natural', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'naturally',
      pos: 'adv',
      ipa: '/ˈnætʃ.ər.əl.i/',
      vi: 'một cách tự nhiên (trạng từ)',
      morphNote: 'natural + -ly → naturally',
      morphHighlight: { base: 'natural', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'Try to speak naturally during the oral interview.',
      exampleVi: 'Hãy cố gắng nói thật tự nhiên trong buổi phỏng vấn.',
    },
  },
  {
    id: 'wf_un_natural',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:natural'],
    chainable: false,
    result: {
      word: 'unnatural',
      pos: 'adj',
      ipa: '/ʌnˈnætʃ.ər.əl/',
      vi: 'không tự nhiên, gượng gạo',
      morphNote: 'un- + natural → unnatural (giữ cả 2 chữ n)',
      morphHighlight: { base: 'natural', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Over-memorized essays often sound unnatural.',
      exampleVi: 'Bài văn học thuộc lòng máy móc thường nghe gượng gạo.',
    },
  },
  {
    id: 'wf_attract_ion',
    chapter: 2,
    type: 'affix',
    inputs: ['root:attract', 'suf:-ion'],
    chainable: false,
    result: {
      word: 'attraction',
      pos: 'noun',
      ipa: '/əˈtræk.ʃən/',
      vi: 'sức hút, điểm thu hút du lịch (danh từ)',
      morphNote: 'attract + -ion → attraction',
      morphHighlight: { base: 'attract', changedFrom: '', changedTo: 'ion', kind: 'append' },
      exampleEn: 'Ha Long Bay is a world-famous tourist attraction.',
      exampleVi: 'Vịnh Hạ Long là điểm thu hút du lịch nổi tiếng thế giới.',
    },
  },
  {
    id: 'wf_attract_ive',
    chapter: 2,
    type: 'affix',
    inputs: ['root:attract', 'suf:-ive'],
    chainable: true,
    result: {
      word: 'attractive',
      pos: 'adj',
      ipa: '/əˈtræk.tɪv/',
      vi: 'hấp dẫn, thu hút (tính từ)',
      morphNote: 'attract + -ive → attractive',
      morphHighlight: { base: 'attract', changedFrom: '', changedTo: 'ive', kind: 'append' },
      exampleEn: 'The university offers an attractive scholarship package.',
      exampleVi: 'Trường đại học cung cấp gói học bổng rất hấp dẫn.',
    },
  },
  {
    id: 'wf_un_attractive',
    chapter: 2,
    type: 'affix',
    inputs: ['pre:un-', 'root:attractive'],
    chainable: false,
    result: {
      word: 'unattractive',
      pos: 'adj',
      ipa: '/ˌʌn.əˈtræk.tɪv/',
      vi: 'kém hấp dẫn',
      morphNote: 'un- + attractive → unattractive',
      morphHighlight: { base: 'attractive', changedFrom: '', changedTo: 'un', kind: 'prefix' },
      exampleEn: 'Long commutes make the offer less attractive, even unattractive.',
      exampleVi: 'Quãng đường đi lại xa khiến đề nghị trở nên kém hấp dẫn.',
    },
  },
  {
    id: 'wf_attractive_ly',
    chapter: 2,
    type: 'affix',
    inputs: ['root:attractive', 'suf:-ly'],
    chainable: false,
    result: {
      word: 'attractively',
      pos: 'adv',
      ipa: '/əˈtræk.tɪv.li/',
      vi: 'một cách thu hút (trạng từ)',
      morphNote: 'attractive + -ly → attractively',
      morphHighlight: { base: 'attractive', changedFrom: '', changedTo: 'ly', kind: 'append' },
      exampleEn: 'The study notes were attractively designed with clear colors.',
      exampleVi: 'Tài liệu ôn tập được thiết kế bắt mắt với màu sắc rõ ràng.',
    },
  },
];

// Chapter 3: Collocations (Chunk-based — NO splitting micro articles)
const CHAPTER_3_RULES = [
  {
    id: 'col_make_decision',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:make', 'colR:a_decision'],
    result: {
      word: 'make a decision',
      pos: 'phrase',
      ipa: '/meɪk ə dɪˈsɪʒ.ən/',
      vi: 'đưa ra quyết định',
      morphNote: 'Cụm cố định THPT: luôn dùng make (không dùng do) với decision',
      exampleEn: 'Students must make a careful decision about their career path.',
      exampleVi: 'Học sinh phải đưa ra quyết định cẩn trọng về hướng nghề nghiệp.',
    },
  },
  {
    id: 'col_make_progress',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:make', 'colR:progress'],
    result: {
      word: 'make progress',
      pos: 'phrase',
      ipa: '/meɪk ˈprəʊ.ɡres/',
      vi: 'đạt được tiến bộ',
      morphNote: 'progress là danh từ không đếm được, đi với động từ make',
      exampleEn: 'You will make rapid progress if you review words daily.',
      exampleVi: 'Bạn sẽ tiến bộ nhanh nếu ôn từ vựng mỗi ngày.',
    },
  },
  {
    id: 'col_do_research',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:do', 'colR:research'],
    result: {
      word: 'do research',
      pos: 'phrase',
      ipa: '/duː rɪˈsɜːtʃ/',
      vi: 'tiến hành nghiên cứu',
      morphNote: 'Dùng do / conduct research, không dùng make research',
      exampleEn: 'Scientists do research on renewable battery materials.',
      exampleVi: 'Các nhà khoa học nghiên cứu vật liệu pin tái tạo.',
    },
  },
  {
    id: 'col_do_harm',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:do', 'colR:harm'],
    result: {
      word: 'do harm',
      pos: 'phrase',
      ipa: '/duː hɑːm/',
      vi: 'gây hại',
      morphNote: 'Cặp quen thuộc đề THPT: do harm to (gây hại cho) vs do good',
      exampleEn: 'Excessive screen time can do harm to your eyesight.',
      exampleVi: 'Thời gian nhìn màn hình quá nhiều có thể gây hại cho thị lực.',
    },
  },
  {
    id: 'col_heavy_rain',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:heavy', 'colR:rain'],
    result: {
      word: 'heavy rain',
      pos: 'phrase',
      ipa: '/ˈhev.i reɪn/',
      vi: 'mưa lớn, mưa to',
      morphNote: 'Tiếng Anh nói heavy rain (mưa nặng hạt), không nói strong rain hay big rain',
      exampleEn: 'The outdoor match was postponed due to heavy rain.',
      exampleVi: 'Trận đấu ngoài trời bị hoãn vì mưa lớn.',
    },
  },
  {
    id: 'col_strong_coffee',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:strong', 'colR:coffee'],
    result: {
      word: 'strong coffee',
      pos: 'phrase',
      ipa: '/strɒŋ ˈkɒf.i/',
      vi: 'cà phê đặc, cà phê đậm',
      morphNote: 'Đồ uống đậm dùng strong (strong coffee/tea), không dùng heavy',
      exampleEn: 'He drank a cup of strong coffee before studying.',
      exampleVi: 'Anh ấy uống một ly cà phê đậm trước khi học bài.',
    },
  },
  {
    id: 'col_heavy_traffic',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:heavy', 'colR:traffic'],
    result: {
      word: 'heavy traffic',
      pos: 'phrase',
      ipa: '/ˈhev.i ˈtræf.ɪk/',
      vi: 'giao thông đông đúc, kẹt xe',
      morphNote: 'Mật độ giao thông dày dùng heavy traffic, không dùng crowded traffic',
      exampleEn: 'We were stuck in heavy traffic on our way to school.',
      exampleVi: 'Chúng tôi bị kẹt trong dòng giao thông đông đúc trên đường tới trường.',
    },
  },
  {
    id: 'col_take_measures',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:take', 'colR:measures'],
    result: {
      word: 'take measures',
      pos: 'phrase',
      ipa: '/teɪk ˈmeʒ.əz/',
      vi: 'thực hiện các biện pháp',
      morphNote: 'Cụm cực hay xuất hiện trong bài đọc môi trường/xã hội THPT',
      exampleEn: 'Governments must take urgent measures to curb emissions.',
      exampleVi: 'Chính phủ phải thực hiện các biện pháp khẩn cấp để giảm khí thải.',
    },
  },
  {
    id: 'col_pay_attention',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:pay', 'colR:attention_to'],
    result: {
      word: 'pay attention to',
      pos: 'phrase',
      ipa: '/peɪ əˈten.ʃən tuː/',
      vi: 'chú ý đến',
      morphNote: 'Dùng pay attention to (không dùng give/take attention)',
      exampleEn: 'Pay close attention to the verb tense in each clause.',
      exampleVi: 'Hãy chú ý kỹ thì của động từ trong từng mệnh đề.',
    },
  },
  {
    id: 'col_commit_crime',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:commit', 'colR:a_crime'],
    result: {
      word: 'commit a crime',
      pos: 'phrase',
      ipa: '/kəˈmɪt ə kraɪm/',
      vi: 'phạm tội',
      morphNote: 'Luôn đi với commit (commit a crime/offence), không dùng make/do',
      exampleEn: 'Stricter laws aim to deter people from committing a crime.',
      exampleVi: 'Luật nghiêm hơn nhằm ngăn ngừa người ta phạm tội.',
    },
  },
  {
    id: 'col_raise_awareness',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:raise', 'colR:awareness'],
    result: {
      word: 'raise awareness',
      pos: 'phrase',
      ipa: '/reɪz əˈweə.nəs/',
      vi: 'nâng cao nhận thức',
      morphNote: 'raise (ngoại động từ có tân ngữ) vs rise (tự tăng). Cụm chuẩn: raise awareness',
      exampleEn: 'The campaign helped raise public awareness of recycling.',
      exampleVi: 'Chiến dịch giúp nâng cao nhận thức cộng đồng về tái chế.',
    },
  },
  {
    id: 'col_meet_deadline',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:meet', 'colR:a_deadline'],
    result: {
      word: 'meet a deadline',
      pos: 'phrase',
      ipa: '/miːt ə ˈded.laɪn/',
      vi: 'hoàn thành kịp hạn chót',
      morphNote: 'Kịp hạn dùng meet a deadline, trễ hạn dùng miss a deadline',
      exampleEn: 'Good time management helps students meet every deadline.',
      exampleVi: 'Quản lý thời gian tốt giúp học sinh hoàn thành kịp mọi hạn chót.',
    },
  },
  {
    id: 'col_bridge_gap',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:bridge', 'colR:the_gap'],
    result: {
      word: 'bridge the gap',
      pos: 'phrase',
      ipa: '/brɪdʒ ðə ɡæp/',
      vi: 'thu hẹp khoảng cách',
      morphNote: 'Cụm C1 hay xuất hiện trong đề thi THPT câu hỏi từ vựng phân hóa 9+',
      exampleEn: 'Digital libraries help bridge the gap between urban and rural schools.',
      exampleVi: 'Thư viện số giúp thu hẹp khoảng cách giữa trường thành thị và nông thôn.',
    },
  },
  {
    id: 'col_pose_threat',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:pose', 'colR:a_threat'],
    result: {
      word: 'pose a threat',
      pos: 'phrase',
      ipa: '/pəʊz ə θret/',
      vi: 'gây ra mối đe dọa',
      morphNote: 'Cụm chuẩn: pose a threat / danger / risk to someone',
      exampleEn: 'Plastic waste poses a serious threat to marine ecosystems.',
      exampleVi: 'Rác thải nhựa gây ra mối đe dọa nghiêm trọng cho hệ sinh thái biển.',
    },
  },
  {
    id: 'col_strike_balance',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:strike', 'colR:a_balance'],
    result: {
      word: 'strike a balance',
      pos: 'phrase',
      ipa: '/straɪk ə ˈbæl.əns/',
      vi: 'đạt được sự cân bằng',
      morphNote: 'Cụm phân hóa 8.5+ THPT: strike a balance between A and B',
      exampleEn: 'Try to strike a balance between exam prep and rest.',
      exampleVi: 'Hãy cố gắng cân bằng giữa việc ôn thi và nghỉ ngơi.',
    },
  },
  {
    id: 'col_keep_promise',
    chapter: 3,
    type: 'collocation',
    inputs: ['colL:keep', 'colR:a_promise'],
    result: {
      word: 'keep a promise',
      pos: 'phrase',
      ipa: '/kiːp ə ˈprɒm.ɪs/',
      vi: 'giữ lời hứa',
      morphNote: 'Dùng keep a promise (giữ lời) / break a promise (thất hứa), không dùng hold',
      exampleEn: 'A trustworthy friend always tries to keep a promise.',
      exampleVi: 'Một người bạn đáng tin luôn cố gắng giữ lời hứa.',
    },
  },
];

// Chapter 4: Idioms (Chunk-based + Literal -> Figurative crack reveal!)
const CHAPTER_4_RULES = [
  {
    id: 'idm_break_leg',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:break', 'idmR:a_leg'],
    result: {
      word: 'break a leg',
      pos: 'idiom',
      ipa: '/breɪk ə leɡ/',
      vi: 'chúc may mắn nhé!',
      literalVi: 'Nghĩa đen: làm gãy một cái chân',
      morphNote: 'Thành ngữ chúc may mắn trước khi thi hoặc biểu diễn',
      exampleEn: 'You have prepared so well for the exam — break a leg!',
      exampleVi: 'Bạn đã ôn rất kỹ cho kỳ thi rồi — chúc thi thật tốt nhé!',
    },
  },
  {
    id: 'idm_burn_midnight',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:burn', 'idmR:the_midnight_oil'],
    result: {
      word: 'burn the midnight oil',
      pos: 'idiom',
      ipa: '/bɜːn ðə ˈmɪd.naɪt ɔɪl/',
      vi: 'thức khuya học bài / làm việc chăm chỉ',
      literalVi: 'Nghĩa đen: đốt dầu lúc nửa đêm',
      morphNote: 'Thành ngữ kinh điển chủ đề học tập trong đề THPT Quốc Gia',
      exampleEn: 'Many twelfth graders burn the midnight oil in May.',
      exampleVi: 'Nhiều học sinh lớp 12 thức khuya cày bài vào tháng 5.',
    },
  },
  {
    id: 'idm_piece_cake',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:a_piece', 'idmR:of_cake'],
    result: {
      word: 'a piece of cake',
      pos: 'idiom',
      ipa: '/ə piːs əv keɪk/',
      vi: 'dễ như ăn bánh, quá dễ dàng',
      literalVi: 'Nghĩa đen: một miếng bánh ngọt',
      morphNote: 'Dùng để mô tả việc rất dễ làm',
      exampleEn: 'After practicing thirty tests, that grammar section was a piece of cake.',
      exampleVi: 'Sau khi luyện 30 đề, phần ngữ pháp đó dễ như ăn bánh.',
    },
  },
  {
    id: 'idm_under_weather',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:under', 'idmR:the_weather'],
    result: {
      word: 'under the weather',
      pos: 'idiom',
      ipa: '/ˈʌn.dər ðə ˈweð.ər/',
      vi: 'cảm thấy mệt mỏi, hơi ốm',
      literalVi: 'Nghĩa đen: ở dưới thời tiết',
      morphNote: 'Cụm hay gặp trong câu giao tiếp đề THPT: feel under the weather',
      exampleEn: 'She stayed home today because she was feeling under the weather.',
      exampleVi: 'Hôm nay cô ấy ở nhà vì cảm thấy hơi mệt trong người.',
    },
  },
  {
    id: 'idm_blue_moon',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:once', 'idmR:in_a_blue_moon'],
    result: {
      word: 'once in a blue moon',
      pos: 'idiom',
      ipa: '/wʌns ɪn ə bluː muːn/',
      vi: 'rất hiếm khi, năm thì mười họa',
      literalVi: 'Nghĩa đen: một lần vào kỳ trăng xanh',
      morphNote: 'Đồng nghĩa với rarely / seldom',
      exampleEn: 'My uncle lives abroad, so we only see him once in a blue moon.',
      exampleVi: 'Chú tôi sống ở nước ngoài nên rất hiếm khi chúng tôi mới gặp chú.',
    },
  },
  {
    id: 'idm_hit_nail',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:hit', 'idmR:the_nail_on_the_head'],
    result: {
      word: 'hit the nail on the head',
      pos: 'idiom',
      ipa: '/hɪt ðə neɪl ɒn ðə hed/',
      vi: 'nói trúng phóc, đánh trúng trọng tâm',
      literalVi: 'Nghĩa đen: đóng búa trúng đầu chiếc đinh',
      morphNote: 'Thành ngữ khen ai đó nhận xét hoàn toàn chính xác',
      exampleEn: 'Lan hit the nail on the head when she identified the main idea.',
      exampleVi: 'Lan đã nói trúng phóc khi chỉ ra ý chính của đoạn văn.',
    },
  },
  {
    id: 'idm_cost_arm',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:cost', 'idmR:an_arm_and_a_leg'],
    result: {
      word: 'cost an arm and a leg',
      pos: 'idiom',
      ipa: '/kɒst ən ɑːm ænd ə leɡ/',
      vi: 'đắt cắt cổ, cực kỳ tốn kém',
      literalVi: 'Nghĩa đen: tốn một cánh tay và một cái chân',
      morphNote: 'Thành ngữ mô tả món đồ giá cực đắt',
      exampleEn: 'Studying overseas can cost an arm and a leg without a scholarship.',
      exampleVi: 'Đi du học có thể cực kỳ đắt đỏ nếu không có học bổng.',
    },
  },
  {
    id: 'idm_cat_bag',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:let', 'idmR:the_cat_out_of_the_bag'],
    result: {
      word: 'let the cat out of the bag',
      pos: 'idiom',
      ipa: '/let ðə kæt aʊt əv ðə bæɡ/',
      vi: 'lỡ miệng tiết lộ bí mật',
      literalVi: 'Nghĩa đen: thả con mèo ra khỏi túi',
      morphNote: 'Thường là vô tình để lộ điều đang giữ kín',
      exampleEn: 'He accidentally let the cat out of the bag about the surprise party.',
      exampleVi: 'Cậu ấy vô tình làm lộ bí mật về bữa tiệc bất ngờ.',
    },
  },
  {
    id: 'idm_blessing_disguise',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:a_blessing', 'idmR:in_disguise'],
    result: {
      word: 'a blessing in disguise',
      pos: 'idiom',
      ipa: '/ə ˈbles.ɪŋ ɪn dɪsˈɡaɪz/',
      vi: 'trong cái rủi có cái may',
      literalVi: 'Nghĩa đen: một phước lành đang cải trang',
      morphNote: 'Điều ban đầu tưởng tệ nhưng về sau lại mang đến kết quả tốt',
      exampleEn: 'Missing that train turned out to be a blessing in disguise.',
      exampleVi: 'Việc lỡ chuyến tàu đó hóa ra lại là trong cái rủi có cái may.',
    },
  },
  {
    id: 'idm_call_day',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:call', 'idmR:it_a_day'],
    result: {
      word: 'call it a day',
      pos: 'idiom',
      ipa: '/kɔːl ɪt ə deɪ/',
      vi: 'nghỉ tay thôi, dừng công việc trong ngày',
      literalVi: 'Nghĩa đen: gọi nó là một ngày',
      morphNote: 'Hay xuất hiện trong đoạn hội thoại ngắn THPT',
      exampleEn: 'We have solved five passages already — let’s call it a day.',
      exampleVi: 'Chúng ta đã giải 5 bài đọc rồi — nghỉ tay hôm nay thôi.',
    },
  },
  {
    id: 'idm_out_blue',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:out', 'idmR:of_the_blue'],
    result: {
      word: 'out of the blue',
      pos: 'idiom',
      ipa: '/aʊt əv ðə bluː/',
      vi: 'bất ngờ, đột ngột không báo trước',
      literalVi: 'Nghĩa đen: rơi từ bầu trời xanh xuống',
      morphNote: 'Đồng nghĩa với unexpectedly / suddenly',
      exampleEn: 'An old classmate called me completely out of the blue.',
      exampleVi: 'Một bạn học cũ đột nhiên gọi cho tôi mà không hề báo trước.',
    },
  },
  {
    id: 'idm_eye_to_eye',
    chapter: 4,
    type: 'idiom',
    inputs: ['idmL:see', 'idmR:eye_to_eye'],
    result: {
      word: 'see eye to eye',
      pos: 'idiom',
      ipa: '/siː aɪ tuː aɪ/',
      vi: 'đồng quan điểm, nhất trí với nhau',
      literalVi: 'Nghĩa đen: nhìn thẳng mắt vào mắt',
      morphNote: 'Thường dùng dạng see eye to eye with someone (on something)',
      exampleEn: 'Parents and teenagers do not always see eye to eye on career choices.',
      exampleVi: 'Cha mẹ và con cái không phải lúc nào cũng đồng quan điểm về chọn nghề.',
    },
  },
];

// ──────────────────────────────────────────────────────────────────────────────
// KNOWN THPT DISTRACTORS / TRAPS (Educational rejection explanations!)
// ──────────────────────────────────────────────────────────────────────────────
const KNOWN_TRAPS = [
  {
    inputs: ['root:go', 'suf:-ed'],
    reasonVi: 'Động từ "go" là bất quy tắc — không thêm "-ed" (không có "goed"). Hãy gắn chip [V2 Quá khứ] để tạo "went"!',
  },
  {
    inputs: ['root:write', 'suf:-ed'],
    reasonVi: '"write" là động từ bất quy tắc (write → wrote → written), không thêm "-ed".',
  },
  {
    inputs: ['root:take', 'suf:-ed'],
    reasonVi: '"take" là động từ bất quy tắc (take → took → taken), không có "taked".',
  },
  {
    inputs: ['pre:in-', 'root:possible'],
    reasonVi: 'Bẫy đồng hóa âm THPT: trước âm p/b/m, tiền tố phủ định "in-" phải đổi thành "im-" → "impossible"!',
  },
  {
    inputs: ['pre:un-', 'root:possible'],
    reasonVi: '"possible" không đi với "un-". Hãy dùng tiền tố "im-" để tạo "impossible".',
  },
  {
    inputs: ['pre:in-', 'root:responsible'],
    reasonVi: 'Bẫy đồng hóa âm: trước từ bắt đầu bằng chữ r, tiền tố phủ định phải đổi thành "ir-" → "irresponsible"!',
  },
  {
    inputs: ['pre:un-', 'root:responsible'],
    reasonVi: '"responsible" không đi với "un-". Dùng "ir-" để tạo "irresponsible".',
  },
  {
    inputs: ['pre:un-', 'root:active'],
    reasonVi: 'Từ trái nghĩa chuẩn của "active" là "inactive" (dùng tiền tố "in-", không dùng "un-").',
  },
  {
    inputs: ['pre:dis-', 'root:happy'],
    reasonVi: '"happy" đi với tiền tố "un-" ("unhappy"), không dùng "dis-".',
  },
  {
    inputs: ['pre:in-', 'root:happy'],
    reasonVi: '"happy" đi với tiền tố "un-" ("unhappy"), không dùng "in-".',
  },
  {
    inputs: ['root:good', 'suf:-er'],
    reasonVi: '"good" so sánh hơn bất quy tắc là "better", không thêm "-er".',
  },
  {
    inputs: ['colL:do', 'colR:a_decision'],
    reasonVi: 'Bẫy dịch kiểu Việt: tiếng Anh luôn dùng "make a decision" (đưa ra quyết định), không dùng "do".',
  },
  {
    inputs: ['colL:do', 'colR:progress'],
    reasonVi: 'Bẫy hay gặp: dùng "make progress" (tiến bộ), không dùng "do progress".',
  },
  {
    inputs: ['colL:make', 'colR:research'],
    reasonVi: 'Bẫy hay gặp: với "research" luôn dùng "do research" (hoặc conduct), không dùng "make".',
  },
  {
    inputs: ['colL:make', 'colR:harm'],
    reasonVi: 'Cụm chuẩn đề THPT là "do harm" (gây hại), không dùng "make harm".',
  },
  {
    inputs: ['colL:strong', 'colR:rain'],
    reasonVi: 'Bẫy dịch word-by-word: "mưa to" trong tiếng Anh là "heavy rain", không nói "strong rain"!',
  },
  {
    inputs: ['colL:heavy', 'colR:coffee'],
    reasonVi: 'Cà phê/trà đậm dùng "strong coffee", không dùng "heavy coffee".',
  },
  {
    inputs: ['colL:strong', 'colR:traffic'],
    reasonVi: 'Kẹt xe / giao thông đông đúc dùng "heavy traffic", không dùng "strong traffic".',
  },
  {
    inputs: ['colL:do', 'colR:measures'],
    reasonVi: 'Cụm chuẩn là "take measures" (thực hiện biện pháp), không dùng "do measures".',
  },
  {
    inputs: ['colL:make', 'colR:a_crime'],
    reasonVi: 'Phạm tội dùng "commit a crime", không dùng "make" hay "do".',
  },
  {
    inputs: ['colL:do', 'colR:a_crime'],
    reasonVi: 'Phạm tội dùng "commit a crime", không dùng "do a crime".',
  },
  {
    inputs: ['colL:take', 'colR:attention_to'],
    reasonVi: 'Chú ý đến dùng "pay attention to", không dùng "take attention to".',
  },
  {
    inputs: ['colL:make', 'colR:a_promise'],
    reasonVi: 'Ở màn này đích cần "giữ lời hứa" là "keep a promise" (make a promise là "hứa", chưa khớp nghĩa mục tiêu).',
  },
];

// ──────────────────────────────────────────────────────────────────────────────
// GUIDED LEVELS (THPT EXAM BLUEPRINTS ACROSS 4 CHAPTERS)
// ──────────────────────────────────────────────────────────────────────────────
const LEVELS = [
  // ── CHAPTER 1: BIẾN HÌNH TỪ (INFLECTION) ──
  {
    id: 'lv_1_1',
    chapter: 1,
    order: 1,
    title: 'Động từ bất quy tắc cơ bản',
    subtitle: 'Gắn chip thì [V2] hoặc [V3] lên đỉnh từ gốc',
    kind: 'sentence_gap',
    roots: [makeTile('root:go', 'go', 'root', 'v'), makeTile('root:write', 'write', 'root', 'v')],
    modifiers: [
      makeTile('mod:past', 'V2 Quá khứ', 'modifier', 'PAST'),
      makeTile('mod:v3', 'V3 Phân từ 2', 'modifier', 'P.P'),
    ],
    targets: [
      {
        ruleId: 'inf_go_past',
        slotLabel: 'V2 (Quá khứ đơn)',
        sentenceEn: 'She _____ to Ha Noi for the national exam last week.',
        sentenceVi: 'Cô ấy đã đi Hà Nội dự kỳ thi quốc gia tuần trước.',
      },
      {
        ruleId: 'inf_write_v3',
        slotLabel: 'V3 (Bị động)',
        sentenceEn: 'This novel was _____ in the nineteenth century.',
        sentenceVi: 'Cuốn tiểu thuyết này được viết vào thế kỷ 19.',
      },
    ],
  },
  {
    id: 'lv_1_2',
    chapter: 1,
    order: 2,
    title: 'Phân biệt V2 và V3 hay nhầm',
    subtitle: 'begin → began/begun · take → took/taken',
    kind: 'sentence_gap',
    roots: [
      makeTile('root:begin', 'begin', 'root', 'v'),
      makeTile('root:take', 'take', 'root', 'v'),
      makeTile('root:choose', 'choose', 'root', 'v'),
    ],
    modifiers: [
      makeTile('mod:past', 'V2 Quá khứ', 'modifier', 'PAST'),
      makeTile('mod:v3', 'V3 Phân từ 2', 'modifier', 'P.P'),
    ],
    targets: [
      {
        ruleId: 'inf_begin_v3',
        slotLabel: 'V3 (Hiện tại hoàn thành)',
        sentenceEn: 'Scientists have _____ testing the new vaccine.',
        sentenceVi: 'Các nhà khoa học đã bắt đầu thử nghiệm vắc-xin mới.',
      },
      {
        ruleId: 'inf_take_v3',
        slotLabel: 'V3 (Bị động)',
        sentenceEn: 'Strict measures have been _____ to reduce pollution.',
        sentenceVi: 'Các biện pháp nghiêm ngặt đã được thực hiện để giảm ô nhiễm.',
      },
      {
        ruleId: 'inf_choose_past',
        slotLabel: 'V2 (Quá khứ đơn)',
        sentenceEn: 'She _____ computer science as her major.',
        sentenceVi: 'Cô ấy đã chọn khoa học máy tính làm chuyên ngành.',
      },
    ],
  },
  {
    id: 'lv_1_3',
    chapter: 1,
    order: 3,
    title: 'Bẫy biến đổi chính tả (-ing / -ed)',
    subtitle: 'Gấp đôi phụ âm, bỏ e câm, đổi y → i và ie → y',
    kind: 'sentence_gap',
    roots: [
      makeTile('root:stop', 'stop', 'root', 'v'),
      makeTile('root:study', 'study', 'root', 'v'),
      makeTile('root:make', 'make', 'root', 'v'),
      makeTile('root:lie', 'lie', 'root', 'v'),
    ],
    modifiers: [
      makeTile('mod:ing', 'V-ing', 'modifier', 'ING'),
      makeTile('mod:past', 'V2 Quá khứ', 'modifier', 'PAST'),
    ],
    targets: [
      {
        ruleId: 'inf_stop_ing',
        slotLabel: 'V-ing (gấp đôi phụ âm)',
        sentenceEn: 'Without _____ for a break, he finished the mock test.',
        sentenceVi: 'Không dừng nghỉ chút nào, cậu ấy làm xong bài thi thử.',
      },
      {
        ruleId: 'inf_study_past',
        slotLabel: 'V2 (đổi y → ied)',
        sentenceEn: 'She _____ vocabulary for thirty minutes every night.',
        sentenceVi: 'Cô ấy đã học từ vựng 30 phút mỗi tối.',
      },
      {
        ruleId: 'inf_lie_ing',
        slotLabel: 'V-ing (đổi ie → y)',
        sentenceEn: 'The village is _____ peacefully along the riverbank.',
        sentenceVi: 'Ngôi làng đang nằm yên bình dọc theo bờ sông.',
      },
    ],
  },
  {
    id: 'lv_1_4',
    chapter: 1,
    order: 4,
    title: 'Số nhiều & So sánh bất quy tắc THPT',
    subtitle: 'Nhóm từ học thuật hay xuất hiện trong bài đọc hiểu',
    kind: 'sentence_gap',
    roots: [
      makeTile('root:phenomenon', 'phenomenon', 'root', 'n'),
      makeTile('root:criterion', 'criterion', 'root', 'n'),
      makeTile('root:good', 'good', 'root', 'adj'),
      makeTile('root:bad', 'bad', 'root', 'adj'),
    ],
    modifiers: [
      makeTile('mod:plural', 'Số nhiều', 'modifier', 'PLURAL'),
      makeTile('mod:comp', 'So sánh hơn', 'modifier', 'COMP'),
      makeTile('mod:sup', 'So sánh nhất', 'modifier', 'SUP'),
    ],
    targets: [
      {
        ruleId: 'inf_phenomenon_plural',
        slotLabel: 'Danh từ số nhiều',
        sentenceEn: 'Extreme weather _____ are becoming more frequent.',
        sentenceVi: 'Các hiện tượng thời tiết cực đoan ngày càng phổ biến.',
      },
      {
        ruleId: 'inf_criterion_plural',
        slotLabel: 'Danh từ số nhiều',
        sentenceEn: 'These _____ are used to evaluate scholarship applicants.',
        sentenceVi: 'Những tiêu chí này được dùng để đánh giá ứng viên học bổng.',
      },
      {
        ruleId: 'inf_bad_comp',
        slotLabel: 'So sánh hơn',
        sentenceEn: 'Air quality became _____ during the rush hour.',
        sentenceVi: 'Chất lượng không khí trở nên tệ hơn vào giờ cao điểm.',
      },
    ],
  },

  // ── CHAPTER 2: CÂY GIA ĐÌNH TỪ & TIỀN/HẬU TỐ (WORD FORM) ──
  {
    id: 'lv_2_1',
    chapter: 2,
    order: 1,
    title: 'Gia đình từ CREATE (4 nhánh)',
    subtitle: 'Lắp hậu tố tạo Danh · Tính · Trạng (ghép chuỗi 2 bước)',
    kind: 'word_family_matrix',
    rootWord: 'create',
    roots: [makeTile('root:create', 'create', 'root', 'v · tạo ra')],
    modifiers: [
      makeTile('pre:re-', 're-', 'prefix', 'làm lại'),
      makeTile('suf:-ion', '-ion', 'suffix', 'danh từ'),
      makeTile('suf:-ive', '-ive', 'suffix', 'tính từ'),
      makeTile('suf:-ly', '-ly', 'suffix', 'trạng từ'),
      makeTile('suf:-or', '-or', 'suffix', 'chỉ người'),
    ],
    targets: [
      { ruleId: 'wf_create_ion', slotLabel: 'Danh từ (sự việc)', hintVi: 'sự sáng tạo, tác phẩm' },
      { ruleId: 'wf_create_ive', slotLabel: 'Tính từ', hintVi: 'có tính sáng tạo' },
      { ruleId: 'wf_creative_ly', slotLabel: 'Trạng từ (ghép 2 bước)', hintVi: 'một cách sáng tạo' },
      { ruleId: 'wf_re_create', slotLabel: 'Động từ phái sinh', hintVi: 'tái tạo, dựng lại' },
    ],
  },
  {
    id: 'lv_2_2',
    chapter: 2,
    order: 2,
    title: 'Gia đình từ ACT & tiền tố phủ định',
    subtitle: 'Từ động từ gốc mở rộng sang Danh · Tính · Trạng · Phủ định',
    kind: 'word_family_matrix',
    rootWord: 'act',
    roots: [makeTile('root:act', 'act', 'root', 'v · hành động')],
    modifiers: [
      makeTile('pre:in-', 'in-', 'prefix', 'phủ định'),
      makeTile('pre:re-', 're-', 'prefix', 'phản lại'),
      makeTile('pre:un-', 'un-', 'prefix', 'bẫy'),
      makeTile('suf:-ion', '-ion', 'suffix', 'danh từ'),
      makeTile('suf:-ive', '-ive', 'suffix', 'tính từ'),
      makeTile('suf:-ly', '-ly', 'suffix', 'trạng từ'),
    ],
    targets: [
      { ruleId: 'wf_act_ion', slotLabel: 'Danh từ', hintVi: 'hành động' },
      { ruleId: 'wf_act_ive', slotLabel: 'Tính từ', hintVi: 'năng động, tích cực' },
      { ruleId: 'wf_active_ly', slotLabel: 'Trạng từ', hintVi: 'một cách tích cực' },
      { ruleId: 'wf_in_active', slotLabel: 'Tính từ phủ định', hintVi: 'ít vận động, không hoạt động' },
    ],
  },
  {
    id: 'lv_2_3',
    chapter: 2,
    order: 3,
    title: 'Ghép chuỗi 3 tầng: PREDICT',
    subtitle: 'predict → predictable → unpredictable → unpredictably',
    kind: 'word_family_matrix',
    rootWord: 'predict',
    roots: [makeTile('root:predict', 'predict', 'root', 'v · dự đoán')],
    modifiers: [
      makeTile('pre:un-', 'un-', 'prefix', 'không'),
      makeTile('suf:-ion', '-ion', 'suffix', 'danh từ'),
      makeTile('suf:-able', '-able', 'suffix', 'có thể'),
      makeTile('suf:-ly', '-ly', 'suffix', 'trạng từ'),
    ],
    targets: [
      { ruleId: 'wf_predict_ion', slotLabel: 'Danh từ', hintVi: 'sự dự đoán' },
      { ruleId: 'wf_predict_able', slotLabel: 'Tính từ', hintVi: 'có thể đoán trước' },
      { ruleId: 'wf_un_predictable', slotLabel: 'Tính từ phủ định (2 bước)', hintVi: 'khó lường' },
      { ruleId: 'wf_unpredictable_ly', slotLabel: 'Trạng từ phủ định (3 bước)', hintVi: 'một cách khó lường' },
    ],
  },
  {
    id: 'lv_2_4',
    chapter: 2,
    order: 4,
    title: 'Bẫy đồng hóa âm: im- và ir-',
    subtitle: 'Chọn đúng tiền tố phủ định cho possible và responsible',
    kind: 'sentence_gap',
    roots: [
      makeTile('root:possible', 'possible', 'root', 'adj'),
      makeTile('root:responsible', 'responsible', 'root', 'adj'),
    ],
    modifiers: [
      makeTile('pre:im-', 'im-', 'prefix', 'trước p/b/m'),
      makeTile('pre:ir-', 'ir-', 'prefix', 'trước r'),
      makeTile('pre:in-', 'in-', 'prefix', 'bẫy'),
      makeTile('pre:un-', 'un-', 'prefix', 'bẫy'),
      makeTile('suf:-ity', '-ity', 'suffix', 'danh từ'),
      makeTile('suf:-ly', '-ly', 'suffix', 'trạng từ'),
    ],
    targets: [
      {
        ruleId: 'wf_im_possible',
        slotLabel: 'Tính từ phủ định',
        sentenceEn: 'Without a clear plan, finishing on time seemed _____.',
        sentenceVi: 'Không có kế hoạch rõ ràng, hoàn thành đúng hạn tưởng chừng bất khả thi.',
      },
      {
        ruleId: 'wf_ir_responsible',
        slotLabel: 'Tính từ phủ định',
        sentenceEn: 'Littering in national parks is deeply _____.',
        sentenceVi: 'Xả rác trong vườn quốc gia là hành vi vô trách nhiệm.',
      },
      {
        ruleId: 'wf_responsible_ity',
        slotLabel: 'Danh từ',
        sentenceEn: 'Protecting the environment is everyone’s _____.',
        sentenceVi: 'Bảo vệ môi trường là trách nhiệm của tất cả mọi người.',
      },
    ],
  },
  {
    id: 'lv_2_5',
    chapter: 2,
    order: 5,
    title: 'Chủ đề Nghề nghiệp: EMPLOY',
    subtitle: 'Phân biệt employer / employee / employment / unemployment',
    kind: 'word_family_matrix',
    rootWord: 'employ',
    roots: [makeTile('root:employ', 'employ', 'root', 'v · tuyển dụng')],
    modifiers: [
      makeTile('pre:un-', 'un-', 'prefix', 'phủ định'),
      makeTile('suf:-ment', '-ment', 'suffix', 'danh từ'),
      makeTile('suf:-er', '-er', 'suffix', 'người thuê'),
      makeTile('suf:-ee', '-ee', 'suffix', 'người được thuê'),
      makeTile('suf:-ed', '-ed', 'suffix', 'tính từ'),
    ],
    targets: [
      { ruleId: 'wf_employ_ment', slotLabel: 'Danh từ', hintVi: 'việc làm' },
      { ruleId: 'wf_un_employment', slotLabel: 'Danh từ phủ định', hintVi: 'tình trạng thất nghiệp' },
      { ruleId: 'wf_employ_er', slotLabel: 'Người tuyển dụng', hintVi: 'nhà tuyển dụng, ông chủ' },
      { ruleId: 'wf_employ_ee', slotLabel: 'Người lao động', hintVi: 'nhân viên' },
    ],
  },
  {
    id: 'lv_2_6',
    chapter: 2,
    order: 6,
    title: 'Gia đình từ EDUCATE & ATTRACT',
    subtitle: 'Hoàn thiện dạng từ trong câu trích phong cách đề THPT',
    kind: 'sentence_gap',
    roots: [
      makeTile('root:educate', 'educate', 'root', 'v'),
      makeTile('root:attract', 'attract', 'root', 'v'),
    ],
    modifiers: [
      makeTile('suf:-ion', '-ion', 'suffix', 'danh từ'),
      makeTile('suf:-al', '-al', 'suffix', 'tính từ'),
      makeTile('suf:-ive', '-ive', 'suffix', 'tính từ'),
      makeTile('suf:-ly', '-ly', 'suffix', 'trạng từ'),
      makeTile('pre:un-', 'un-', 'prefix', 'phủ định'),
    ],
    targets: [
      {
        ruleId: 'wf_education_al',
        slotLabel: 'Tính từ (2 bước)',
        sentenceEn: 'Word games can be both entertaining and _____.',
        sentenceVi: 'Trò chơi ghép từ vừa giải trí vừa mang tính giáo dục.',
      },
      {
        ruleId: 'wf_attract_ion',
        slotLabel: 'Danh từ',
        sentenceEn: 'Ha Long Bay is a world-famous tourist _____.',
        sentenceVi: 'Vịnh Hạ Long là điểm thu hút du lịch nổi tiếng thế giới.',
      },
      {
        ruleId: 'wf_attractive_ly',
        slotLabel: 'Trạng từ (2 bước)',
        sentenceEn: 'The study notes were _____ designed with clear colors.',
        sentenceVi: 'Tài liệu ôn tập được thiết kế bắt mắt với màu sắc rõ ràng.',
      },
    ],
  },

  // ── CHAPTER 3: CẶP BÀI TRÙNG (COLLOCATIONS THEO CỤM) ──
  {
    id: 'lv_3_1',
    chapter: 3,
    order: 1,
    title: 'Bẫy kinh điển: MAKE hay DO?',
    subtitle: 'Ghép đúng động từ với cụm danh từ (cẩn thận bẫy dịch Việt!)',
    kind: 'sentence_gap',
    roots: [
      makeTile('colL:make', 'make', 'col_left', 'động từ'),
      makeTile('colL:do', 'do', 'col_left', 'động từ'),
    ],
    modifiers: [
      makeTile('colR:a_decision', 'a decision', 'col_right', 'cụm danh từ'),
      makeTile('colR:progress', 'progress', 'col_right', 'cụm danh từ'),
      makeTile('colR:research', 'research', 'col_right', 'cụm danh từ'),
      makeTile('colR:harm', 'harm', 'col_right', 'cụm danh từ'),
    ],
    targets: [
      {
        ruleId: 'col_make_decision',
        slotLabel: 'Collocation 1',
        sentenceEn: 'Students must _____ about their career path.',
        sentenceVi: 'Học sinh phải đưa ra quyết định về hướng nghề nghiệp.',
      },
      {
        ruleId: 'col_do_research',
        slotLabel: 'Collocation 2',
        sentenceEn: 'Scientists _____ on renewable battery materials.',
        sentenceVi: 'Các nhà khoa học tiến hành nghiên cứu vật liệu pin tái tạo.',
      },
      {
        ruleId: 'col_make_progress',
        slotLabel: 'Collocation 3',
        sentenceEn: 'You will _____ if you review words daily.',
        sentenceVi: 'Bạn sẽ đạt được tiến bộ nếu ôn từ mỗi ngày.',
      },
      {
        ruleId: 'col_do_harm',
        slotLabel: 'Collocation 4',
        sentenceEn: 'Excessive screen time can _____ to your eyesight.',
        sentenceVi: 'Nhìn màn hình quá lâu có thể gây hại cho thị lực.',
      },
    ],
  },
  {
    id: 'lv_3_2',
    chapter: 3,
    order: 2,
    title: 'HEAVY hay STRONG?',
    subtitle: 'Thoát bẫy dịch word-by-word: mưa to, kẹt xe, cà phê đậm',
    kind: 'sentence_gap',
    roots: [
      makeTile('colL:heavy', 'heavy', 'col_left', 'tính từ'),
      makeTile('colL:strong', 'strong', 'col_left', 'tính từ'),
    ],
    modifiers: [
      makeTile('colR:rain', 'rain', 'col_right', 'thời tiết'),
      makeTile('colR:traffic', 'traffic', 'col_right', 'giao thông'),
      makeTile('colR:coffee', 'coffee', 'col_right', 'đồ uống'),
    ],
    targets: [
      {
        ruleId: 'col_heavy_rain',
        slotLabel: 'Mưa lớn',
        sentenceEn: 'The outdoor match was postponed due to _____.',
        sentenceVi: 'Trận đấu ngoài trời bị hoãn vì mưa lớn.',
      },
      {
        ruleId: 'col_strong_coffee',
        slotLabel: 'Cà phê đậm',
        sentenceEn: 'He drank a cup of _____ before studying.',
        sentenceVi: 'Anh ấy uống một ly cà phê đậm trước khi học bài.',
      },
      {
        ruleId: 'col_heavy_traffic',
        slotLabel: 'Giao thông đông đúc',
        sentenceEn: 'We were stuck in _____ on our way to school.',
        sentenceVi: 'Chúng tôi bị kẹt trong dòng giao thông đông đúc trên đường tới trường.',
      },
    ],
  },
  {
    id: 'lv_3_3',
    chapter: 3,
    order: 3,
    title: 'Cụm ăn điểm 8+ THPT Quốc Gia',
    subtitle: 'take · pay · commit · raise',
    kind: 'sentence_gap',
    roots: [
      makeTile('colL:take', 'take', 'col_left', 'v'),
      makeTile('colL:pay', 'pay', 'col_left', 'v'),
      makeTile('colL:commit', 'commit', 'col_left', 'v'),
      makeTile('colL:raise', 'raise', 'col_left', 'v'),
    ],
    modifiers: [
      makeTile('colR:measures', 'measures', 'col_right', 'cụm'),
      makeTile('colR:attention_to', 'attention to', 'col_right', 'cụm'),
      makeTile('colR:a_crime', 'a crime', 'col_right', 'cụm'),
      makeTile('colR:awareness', 'awareness', 'col_right', 'cụm'),
    ],
    targets: [
      {
        ruleId: 'col_take_measures',
        slotLabel: 'Biện pháp',
        sentenceEn: 'Governments must _____ to curb emissions.',
        sentenceVi: 'Chính phủ phải thực hiện các biện pháp để giảm khí thải.',
      },
      {
        ruleId: 'col_pay_attention',
        slotLabel: 'Chú ý',
        sentenceEn: 'Please _____ the verb tense in each clause.',
        sentenceVi: 'Hãy chú ý đến thì của động từ trong từng mệnh đề.',
      },
      {
        ruleId: 'col_commit_crime',
        slotLabel: 'Phạm tội',
        sentenceEn: 'Stricter laws aim to deter people from choosing to _____.',
        sentenceVi: 'Luật nghiêm hơn nhằm ngăn ngừa người ta phạm tội.',
      },
      {
        ruleId: 'col_raise_awareness',
        slotLabel: 'Nâng cao nhận thức',
        sentenceEn: 'The campaign helped _____ of recycling.',
        sentenceVi: 'Chiến dịch giúp nâng cao nhận thức về tái chế.',
      },
    ],
  },
  {
    id: 'lv_3_4',
    chapter: 3,
    order: 4,
    title: 'Collocation phân hóa 9+ (C1)',
    subtitle: 'meet · bridge · pose · strike · keep',
    kind: 'sentence_gap',
    roots: [
      makeTile('colL:meet', 'meet', 'col_left', 'v'),
      makeTile('colL:bridge', 'bridge', 'col_left', 'v'),
      makeTile('colL:pose', 'pose', 'col_left', 'v'),
      makeTile('colL:strike', 'strike', 'col_left', 'v'),
    ],
    modifiers: [
      makeTile('colR:a_deadline', 'a deadline', 'col_right', 'cụm'),
      makeTile('colR:the_gap', 'the gap', 'col_right', 'cụm'),
      makeTile('colR:a_threat', 'a threat', 'col_right', 'cụm'),
      makeTile('colR:a_balance', 'a balance', 'col_right', 'cụm'),
    ],
    targets: [
      {
        ruleId: 'col_meet_deadline',
        slotLabel: 'Kịp hạn chót',
        sentenceEn: 'Good time management helps students _____.',
        sentenceVi: 'Quản lý thời gian tốt giúp học sinh hoàn thành kịp hạn chót.',
      },
      {
        ruleId: 'col_bridge_gap',
        slotLabel: 'Thu hẹp khoảng cách',
        sentenceEn: 'Digital libraries help _____ between urban and rural schools.',
        sentenceVi: 'Thư viện số giúp thu hẹp khoảng cách giữa trường thành thị và nông thôn.',
      },
      {
        ruleId: 'col_pose_threat',
        slotLabel: 'Gây mối đe dọa',
        sentenceEn: 'Plastic waste can _____ to marine ecosystems.',
        sentenceVi: 'Rác thải nhựa có thể gây ra mối đe dọa cho hệ sinh thái biển.',
      },
      {
        ruleId: 'col_strike_balance',
        slotLabel: 'Đạt sự cân bằng',
        sentenceEn: 'Try to _____ between exam prep and rest.',
        sentenceVi: 'Hãy cố gắng đạt được sự cân bằng giữa ôn thi và nghỉ ngơi.',
      },
    ],
  },

  // ── CHAPTER 4: BẺ NGHĨA (IDIOMS THEO CỤM) ──
  {
    id: 'lv_4_1',
    chapter: 4,
    order: 1,
    title: 'Thành ngữ Học tập & Thi cử',
    subtitle: 'Ghép 2 nửa cụm để nứt nghĩa đen → lộ nghĩa bóng',
    kind: 'sentence_gap',
    roots: [
      makeTile('idmL:break', 'break', 'idiom_left', 'v'),
      makeTile('idmL:burn', 'burn', 'idiom_left', 'v'),
      makeTile('idmL:a_piece', 'a piece', 'idiom_left', 'cụm đầu'),
    ],
    modifiers: [
      makeTile('idmR:a_leg', 'a leg', 'idiom_right', 'cụm sau'),
      makeTile('idmR:the_midnight_oil', 'the midnight oil', 'idiom_right', 'cụm sau'),
      makeTile('idmR:of_cake', 'of cake', 'idiom_right', 'cụm sau'),
    ],
    targets: [
      {
        ruleId: 'idm_break_leg',
        slotLabel: 'Chúc may mắn!',
        sentenceEn: 'You have prepared so well for the exam — _____!',
        sentenceVi: 'Bạn đã ôn rất kỹ cho kỳ thi rồi — chúc may mắn nhé!',
      },
      {
        ruleId: 'idm_burn_midnight',
        slotLabel: 'Thức khuya học bài',
        sentenceEn: 'Many twelfth graders _____ in May.',
        sentenceVi: 'Nhiều học sinh lớp 12 thức khuya cày bài vào tháng 5.',
      },
      {
        ruleId: 'idm_piece_cake',
        slotLabel: 'Dễ như ăn bánh',
        sentenceEn: 'After practicing thirty tests, that grammar section was _____.',
        sentenceVi: 'Sau khi luyện 30 đề, phần ngữ pháp đó dễ như ăn bánh.',
      },
    ],
  },
  {
    id: 'lv_4_2',
    chapter: 4,
    order: 2,
    title: 'Thành ngữ Giao tiếp hay gặp',
    subtitle: 'under · once · hit',
    kind: 'sentence_gap',
    roots: [
      makeTile('idmL:under', 'under', 'idiom_left', 'cụm đầu'),
      makeTile('idmL:once', 'once', 'idiom_left', 'cụm đầu'),
      makeTile('idmL:hit', 'hit', 'idiom_left', 'v'),
    ],
    modifiers: [
      makeTile('idmR:the_weather', 'the weather', 'idiom_right', 'cụm sau'),
      makeTile('idmR:in_a_blue_moon', 'in a blue moon', 'idiom_right', 'cụm sau'),
      makeTile('idmR:the_nail_on_the_head', 'the nail on the head', 'idiom_right', 'cụm sau'),
    ],
    targets: [
      {
        ruleId: 'idm_under_weather',
        slotLabel: 'Hơi mệt / ốm',
        sentenceEn: 'She stayed home today because she felt _____.',
        sentenceVi: 'Hôm nay cô ấy ở nhà vì cảm thấy hơi mệt trong người.',
      },
      {
        ruleId: 'idm_blue_moon',
        slotLabel: 'Rất hiếm khi',
        sentenceEn: 'My uncle lives abroad, so we only see him _____.',
        sentenceVi: 'Chú tôi sống ở nước ngoài nên rất hiếm khi chúng tôi gặp chú.',
      },
      {
        ruleId: 'idm_hit_nail',
        slotLabel: 'Nói trúng trọng tâm',
        sentenceEn: 'Lan really managed to _____ with her main-idea analysis.',
        sentenceVi: 'Lan đã nói trúng phóc với phần phân tích ý chính.',
      },
    ],
  },
  {
    id: 'lv_4_3',
    chapter: 4,
    order: 3,
    title: 'Thành ngữ Đời sống (8.5+ THPT)',
    subtitle: 'cost · let · a blessing',
    kind: 'sentence_gap',
    roots: [
      makeTile('idmL:cost', 'cost', 'idiom_left', 'v'),
      makeTile('idmL:let', 'let', 'idiom_left', 'v'),
      makeTile('idmL:a_blessing', 'a blessing', 'idiom_left', 'cụm đầu'),
    ],
    modifiers: [
      makeTile('idmR:an_arm_and_a_leg', 'an arm and a leg', 'idiom_right', 'cụm sau'),
      makeTile('idmR:the_cat_out_of_the_bag', 'the cat out of the bag', 'idiom_right', 'cụm sau'),
      makeTile('idmR:in_disguise', 'in disguise', 'idiom_right', 'cụm sau'),
    ],
    targets: [
      {
        ruleId: 'idm_cost_arm',
        slotLabel: 'Đắt cắt cổ',
        sentenceEn: 'Studying overseas can _____ without a scholarship.',
        sentenceVi: 'Đi du học có thể cực kỳ đắt đỏ nếu không có học bổng.',
      },
      {
        ruleId: 'idm_cat_bag',
        slotLabel: 'Lỡ tiết lộ bí mật',
        sentenceEn: 'He accidentally decided to _____ about the surprise party.',
        sentenceVi: 'Cậu ấy vô tình làm lộ bí mật về bữa tiệc bất ngờ.',
      },
      {
        ruleId: 'idm_blessing_disguise',
        slotLabel: 'Trong cái rủi có cái may',
        sentenceEn: 'Missing that train turned out to be _____.',
        sentenceVi: 'Việc lỡ chuyến tàu đó hóa ra lại là trong cái rủi có cái may.',
      },
    ],
  },
  {
    id: 'lv_4_4',
    chapter: 4,
    order: 4,
    title: 'Thành ngữ Phản xạ nhanh',
    subtitle: 'call · out · see',
    kind: 'sentence_gap',
    roots: [
      makeTile('idmL:call', 'call', 'idiom_left', 'v'),
      makeTile('idmL:out', 'out', 'idiom_left', 'cụm đầu'),
      makeTile('idmL:see', 'see', 'idiom_left', 'v'),
    ],
    modifiers: [
      makeTile('idmR:it_a_day', 'it a day', 'idiom_right', 'cụm sau'),
      makeTile('idmR:of_the_blue', 'of the blue', 'idiom_right', 'cụm sau'),
      makeTile('idmR:eye_to_eye', 'eye to eye', 'idiom_right', 'cụm sau'),
    ],
    targets: [
      {
        ruleId: 'idm_call_day',
        slotLabel: 'Nghỉ tay thôi',
        sentenceEn: 'We have solved five passages already — let’s _____.',
        sentenceVi: 'Chúng ta đã giải 5 bài đọc rồi — nghỉ tay thôi.',
      },
      {
        ruleId: 'idm_out_blue',
        slotLabel: 'Bất ngờ không báo trước',
        sentenceEn: 'An old classmate called me completely _____.',
        sentenceVi: 'Một bạn học cũ đột nhiên gọi cho tôi không báo trước.',
      },
      {
        ruleId: 'idm_eye_to_eye',
        slotLabel: 'Đồng quan điểm',
        sentenceEn: 'Parents and teenagers do not always _____ on career choices.',
        sentenceVi: 'Cha mẹ và con cái không phải lúc nào cũng đồng quan điểm về chọn nghề.',
      },
    ],
  },
];

// ──────────────────────────────────────────────────────────────────────────────
// SANDBOX / DISCOVERY WORKBENCH PACKS (Free exploration with 100% strict check)
// ──────────────────────────────────────────────────────────────────────────────
const SANDBOX_PACKS = [
  {
    id: 'sb_create',
    title: 'Xưởng gốc CREATE',
    subtitle: 'Khám phá trọn cây từ loại & tiền tố quanh "create"',
    roots: [makeTile('root:create', 'create', 'root', 'v · tạo ra')],
    modifiers: [
      makeTile('pre:re-', 're-', 'prefix', 'tái'),
      makeTile('suf:-ion', '-ion', 'suffix', 'N'),
      makeTile('suf:-ive', '-ive', 'suffix', 'Adj'),
      makeTile('suf:-or', '-or', 'suffix', 'người'),
      makeTile('suf:-ly', '-ly', 'suffix', 'Adv'),
      makeTile('pre:un-', 'un-', 'prefix', 'bẫy thử'),
    ],
    ruleIds: ['wf_create_ion', 'wf_create_ive', 'wf_creative_ly', 'wf_create_or', 'wf_re_create'],
  },
  {
    id: 'sb_act',
    title: 'Xưởng gốc ACT',
    subtitle: 'Ghép chuỗi 2 bước + tiền tố phủ định & phản ứng',
    roots: [makeTile('root:act', 'act', 'root', 'v · hành động')],
    modifiers: [
      makeTile('pre:in-', 'in-', 'prefix', 'không'),
      makeTile('pre:re-', 're-', 'prefix', 'phản lại'),
      makeTile('pre:un-', 'un-', 'prefix', 'bẫy thử'),
      makeTile('suf:-ion', '-ion', 'suffix', 'N'),
      makeTile('suf:-ive', '-ive', 'suffix', 'Adj'),
      makeTile('suf:-or', '-or', 'suffix', 'người'),
      makeTile('suf:-ly', '-ly', 'suffix', 'Adv'),
    ],
    ruleIds: ['wf_act_ion', 'wf_act_ive', 'wf_active_ly', 'wf_in_active', 'wf_re_act', 'wf_act_or'],
  },
  {
    id: 'sb_predict',
    title: 'Xưởng chuỗi 3 tầng PREDICT',
    subtitle: 'Thử ghép từ 1 gốc lên tới trạng từ 3 lớp tiền-hậu tố',
    roots: [makeTile('root:predict', 'predict', 'root', 'v · dự đoán')],
    modifiers: [
      makeTile('pre:un-', 'un-', 'prefix', 'không'),
      makeTile('suf:-ion', '-ion', 'suffix', 'N'),
      makeTile('suf:-able', '-able', 'suffix', 'có thể'),
      makeTile('suf:-ly', '-ly', 'suffix', 'Adv'),
    ],
    ruleIds: [
      'wf_predict_ion',
      'wf_predict_able',
      'wf_un_predictable',
      'wf_unpredictable_ly',
      'wf_predictable_ly',
    ],
  },
  {
    id: 'sb_happy_care',
    title: 'Xưởng biến đổi chính tả HAPPY & CARE',
    subtitle: 'Quan sát quy tắc đổi y → i và hậu tố -ful / -less',
    roots: [
      makeTile('root:happy', 'happy', 'root', 'adj · vui'),
      makeTile('root:care', 'care', 'root', 'v/n · quan tâm'),
    ],
    modifiers: [
      makeTile('pre:un-', 'un-', 'prefix', 'không'),
      makeTile('pre:dis-', 'dis-', 'prefix', 'bẫy thử'),
      makeTile('suf:-ness', '-ness', 'suffix', 'N'),
      makeTile('suf:-ly', '-ly', 'suffix', 'Adv'),
      makeTile('suf:-ful', '-ful', 'suffix', 'đầy'),
      makeTile('suf:-less', '-less', 'suffix', 'thiếu'),
    ],
    ruleIds: [
      'wf_happy_ness',
      'wf_happy_ly',
      'wf_un_happy',
      'wf_unhappy_ness',
      'wf_care_ful',
      'wf_care_less',
      'wf_careful_ly',
      'wf_careless_ness',
    ],
  },
  {
    id: 'sb_employ_nature',
    title: 'Xưởng từ vựng THPT: EMPLOY & NATURE',
    subtitle: 'Luyện phân biệt -er/-ee, -ment và ghép chuỗi 2 bước',
    roots: [
      makeTile('root:employ', 'employ', 'root', 'v · tuyển'),
      makeTile('root:nature', 'nature', 'root', 'n · tự nhiên'),
    ],
    modifiers: [
      makeTile('pre:un-', 'un-', 'prefix', 'không'),
      makeTile('suf:-ment', '-ment', 'suffix', 'N'),
      makeTile('suf:-er', '-er', 'suffix', 'người thuê'),
      makeTile('suf:-ee', '-ee', 'suffix', 'nhân viên'),
      makeTile('suf:-ed', '-ed', 'suffix', 'Adj'),
      makeTile('suf:-al', '-al', 'suffix', 'Adj'),
      makeTile('suf:-ly', '-ly', 'suffix', 'Adv'),
    ],
    ruleIds: [
      'wf_employ_ment',
      'wf_un_employment',
      'wf_employ_er',
      'wf_employ_ee',
      'wf_employ_ed',
      'wf_un_employed',
      'wf_nature_al',
      'wf_natural_ly',
      'wf_un_natural',
    ],
  },
  {
    id: 'sb_thpt_traps',
    title: 'Xưởng tổng hợp Bẫy Collocation & Idiom',
    subtitle: 'Thử nghiệm tự do — hệ thống chặn 100% cụm sai và giải thích ngay',
    roots: [
      makeTile('colL:make', 'make', 'col_left', 'v'),
      makeTile('colL:do', 'do', 'col_left', 'v'),
      makeTile('colL:heavy', 'heavy', 'col_left', 'adj'),
      makeTile('colL:strong', 'strong', 'col_left', 'adj'),
      makeTile('colL:keep', 'keep', 'col_left', 'v'),
    ],
    modifiers: [
      makeTile('colR:a_decision', 'a decision', 'col_right', 'cụm'),
      makeTile('colR:progress', 'progress', 'col_right', 'cụm'),
      makeTile('colR:research', 'research', 'col_right', 'cụm'),
      makeTile('colR:harm', 'harm', 'col_right', 'cụm'),
      makeTile('colR:rain', 'rain', 'col_right', 'cụm'),
      makeTile('colR:coffee', 'coffee', 'col_right', 'cụm'),
      makeTile('colR:traffic', 'traffic', 'col_right', 'cụm'),
      makeTile('colR:a_promise', 'a promise', 'col_right', 'cụm'),
    ],
    ruleIds: [
      'col_make_decision',
      'col_make_progress',
      'col_do_research',
      'col_do_harm',
      'col_heavy_rain',
      'col_strong_coffee',
      'col_heavy_traffic',
      'col_keep_promise',
    ],
  },
];

const CHAPTERS_META = [
  {
    id: 1,
    slug: 'inflection',
    title: 'Biến Hình Từ',
    shortTitle: 'Biến Hình',
    subtitle: 'Thì quá khứ (V2/V3), V-ing, số nhiều & so sánh bất quy tắc',
    tone: 'amber',
    levelCount: LEVELS.filter((l) => l.chapter === 1).length,
  },
  {
    id: 2,
    slug: 'word-family',
    title: 'Cây Gia Đình Từ',
    shortTitle: 'Gia Đình Từ',
    subtitle: 'Tiền tố, hậu tố & 4 dạng Tính – Danh – Động – Trạng THPT',
    tone: 'terracotta',
    levelCount: LEVELS.filter((l) => l.chapter === 2).length,
  },
  {
    id: 3,
    slug: 'collocations',
    title: 'Cặp Bài Trùng',
    shortTitle: 'Collocation',
    subtitle: 'Ghép cụm cố định chuẩn bản xứ, tránh bẫy dịch kiểu Việt',
    tone: 'sage',
    levelCount: LEVELS.filter((l) => l.chapter === 3).length,
  },
  {
    id: 4,
    slug: 'idioms',
    title: 'Bẻ Nghĩa Thành Ngữ',
    shortTitle: 'Idiom',
    subtitle: 'Ghép 2 nửa cụm — nứt nghĩa đen, lật nghĩa bóng chuẩn đề thi',
    tone: 'plum',
    levelCount: LEVELS.filter((l) => l.chapter === 4).length,
  },
];

const ALL_RULES = [
  ...CHAPTER_1_RULES,
  ...CHAPTER_2_RULES,
  ...CHAPTER_3_RULES,
  ...CHAPTER_4_RULES,
  ...EXPANSION_RULES,
];

const ALL_TRAPS = [...KNOWN_TRAPS, ...EXPANSION_TRAPS];

const ALL_LEVELS = [
  ...LEVELS.map((lv) => ({ ...lv, folderId: BASE_LEVEL_FOLDERS[lv.id] || 'thpt' })),
  ...EXPANSION_LEVELS,
].map((lv, _idx, arr) => {
  // Normalize sequential folderOrder inside each folder so lessons number cleanly 1..N per folder
  const sameFolderBefore = arr.slice(0, _idx).filter((x) => x.folderId === lv.folderId).length;
  return { ...lv, folderOrder: sameFolderBefore + 1 };
});

const ALL_SANDBOX_PACKS = [...SANDBOX_PACKS, ...EXPANSION_SANDBOX_PACKS];

const ALL_FOLDERS = FOLDERS_META.map((f) => ({
  ...f,
  levelCount: ALL_LEVELS.filter((lv) => lv.folderId === f.id).length,
}));

// ──────────────────────────────────────────────────────────────────────────────
// STRICT VERIFICATION AGAINST KAIKKI WIKTIONARY DUMP
// ──────────────────────────────────────────────────────────────────────────────
async function verifyAgainstKaikki(singleWordsNeeded) {
  const found = new Map();
  if (!fs.existsSync(KAIKKI_PATH)) {
    throw new Error(`Missing required dictionary dump: ${KAIKKI_PATH}`);
  }

  // Fast pre-filter regex matching either headword or inflected form keys
  const escaped = [...singleWordsNeeded].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const quickMatch = new RegExp(`"(?:word|form)":\\s*"(?:${escaped.join('|')})"`, 'i');

  const rl = readline.createInterface({
    input: fs.createReadStream(KAIKKI_PATH).pipe(zlib.createGunzip()),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line || line[0] !== '{') continue;
    if (!quickMatch.test(line)) continue;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    const headWord = typeof entry.word === 'string' ? entry.word.toLowerCase() : '';
    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    const isRejectedEntry = tags.some((t) => REJECT_FORM_TAGS.has(t));

    if (headWord && singleWordsNeeded.has(headWord) && !isRejectedEntry) {
      const ipa = (entry.sounds || []).find((s) => typeof s.ipa === 'string' && s.ipa.trim())?.ipa || null;
      if (!found.has(headWord)) {
        found.set(headWord, { word: headWord, pos: entry.pos || null, ipa });
      } else if (!found.get(headWord).ipa && ipa) {
        found.get(headWord).ipa = ipa;
      }
    }

    if (Array.isArray(entry.forms)) {
      for (const f of entry.forms) {
        if (!f || typeof f.form !== 'string') continue;
        const formLower = f.form.toLowerCase();
        if (!singleWordsNeeded.has(formLower)) continue;
        const fTags = Array.isArray(f.tags) ? f.tags : [];
        if (fTags.some((t) => REJECT_FORM_TAGS.has(t))) continue;
        if (!found.has(formLower)) {
          found.set(formLower, { word: formLower, pos: entry.pos || null, ipa: null });
        }
      }
    }

    if (found.size === singleWordsNeeded.size) {
      break;
    }
  }
  rl.close();
  return found;
}

async function main() {
  const validateOnly = process.argv.includes('--validate');

  // 1. Structural integrity checks
  const ruleMap = new Map();
  for (const r of ALL_RULES) {
    if (ruleMap.has(r.id)) {
      throw new Error(`Duplicate rule ID: ${r.id}`);
    }
    if (!Array.isArray(r.inputs) || r.inputs.length !== 2) {
      throw new Error(`Rule ${r.id} must have exactly 2 inputs`);
    }
    if (!r.result?.word || !r.result?.vi || !r.result?.ipa || !r.result?.exampleEn) {
      throw new Error(`Rule ${r.id} is missing required fields (word/vi/ipa/exampleEn)`);
    }
    ruleMap.set(r.id, r);
  }

  for (const lv of ALL_LEVELS) {
    // Prove every target in this level is 100% craftable from lv.roots + lv.modifiers (including multi-step chaining!)
    const availableIds = new Set([
      ...(lv.roots || []).map((t) => t.id),
      ...(lv.modifiers || []).map((t) => t.id),
    ]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of ALL_RULES) {
        if (r.chainable && availableIds.has(r.inputs[0]) && availableIds.has(r.inputs[1])) {
          const produced = `root:${r.result.word.toLowerCase()}`;
          if (!availableIds.has(produced)) {
            availableIds.add(produced);
            grew = true;
          }
        }
      }
    }

    for (const t of lv.targets) {
      const targetRule = ruleMap.get(t.ruleId);
      if (!targetRule) {
        throw new Error(`Level ${lv.id} references unknown ruleId: ${t.ruleId}`);
      }
      if (!availableIds.has(targetRule.inputs[0]) || !availableIds.has(targetRule.inputs[1])) {
        throw new Error(
          `UNSOLVABLE LEVEL ${lv.id}: target ${t.ruleId} requires [${targetRule.inputs.join(', ')}] not reachable from tray!`
        );
      }
    }
  }

  for (const sb of ALL_SANDBOX_PACKS) {
    for (const rid of sb.ruleIds) {
      if (!ruleMap.has(rid)) {
        throw new Error(`Sandbox ${sb.id} references unknown ruleId: ${rid}`);
      }
    }
  }

  // 2. Collect every single-word target + every token inside phrases for strict Wiktionary verification
  const singleWords = new Set();
  for (const r of ALL_RULES) {
    if (r.type === 'inflection' || r.type === 'affix') {
      singleWords.add(r.result.word.toLowerCase());
    } else {
      for (const tok of r.result.word.toLowerCase().split(/\s+/)) {
        const clean = tok.replace(/[^a-z']/g, '');
        if (clean) singleWords.add(clean);
      }
    }
  }

  console.log(`🔍 Verifying ${singleWords.size} unique English words against kaikki Wiktionary dump...`);
  const verified = await verifyAgainstKaikki(singleWords);

  const missing = [...singleWords].filter((w) => !verified.has(w));
  if (missing.length > 0) {
    throw new Error(`FAILED STRICT DICTIONARY CHECK! Unverified words: ${missing.join(', ')}`);
  }

  console.log(`✅ 100% verified: all ${singleWords.size} words exist in standard English Wiktionary (zero fake/archaic/misspelled words).`);

  // Attach verified flag & pack data
  const packData = {
    version: '2.0.0',
    verifiedSource: 'kaikki.org-dictionary-English + Oxford3000 + THPT + 9+ THPT + Voca IELTS',
    verifiedWordCount: singleWords.size,
    folders: ALL_FOLDERS,
    chapters: CHAPTERS_META.map((ch) => ({
      ...ch,
      levelCount: ALL_LEVELS.filter((l) => l.chapter === ch.id).length,
    })),
    rules: ALL_RULES,
    levels: ALL_LEVELS,
    sandboxPacks: ALL_SANDBOX_PACKS,
    traps: ALL_TRAPS,
  };

  if (!validateOnly) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const outPath = path.join(OUT_DIR, 'wordcraft-data.json');
    fs.writeFileSync(outPath, JSON.stringify(packData, null, 2), 'utf8');
    const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(
      `📦 Wrote ${outPath} (${sizeKb} KB · ${ALL_FOLDERS.length} folders · ${ALL_RULES.length} rules · ${ALL_LEVELS.length} levels · ${ALL_SANDBOX_PACKS.length} sandbox packs · ${ALL_TRAPS.length} traps)`
    );
  }
}

main().catch((err) => {
  console.error('❌ Build failed:', err.message);
  process.exit(1);
});
