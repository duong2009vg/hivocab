#!/usr/bin/env node
// scripts/qa_academic_audit.mjs
// Automated Academic QA Audit for HiVocab (read-only)
// Usage: node scripts/qa_academic_audit.mjs [--out path/to/report.json]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT_PATH = outIdx !== -1 && args[outIdx + 1] ? args[outIdx + 1] : null;

const VALID_ANS = new Set(['A', 'B', 'C', 'D']);
const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function isTemplateExplanation(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  if (s.length < 40) return true;
  if (/^Chọn đáp án [A-D] phù hợp với cấu trúc và ngữ cảnh/i.test(s)) return true;
  if (/^Đáp án đúng là [A-D]\s*\([^)]*\)\.\s*(Xét ngữ cảnh|Dựa vào thông tin ngữ cảnh)/i.test(s)) return true;
  if (s.includes('phù hợp nhất về mặt cấu trúc ngữ pháp và ngữ nghĩa')) return true;
  if (s.includes('phản ánh chính xác nhất yêu cầu của câu hỏi')) return true;
  return false;
}

function extractMentionedAnswer(text) {
  const s = String(text || '').trim();
  const m =
    s.match(/(?:Đáp án đúng là|Chọn đáp án|Đáp án đúng:|✔\s*Do đó,)\s*\**([A-D])\b/i) ||
    s.match(/^\s*Đáp án:\s*\**([A-D])\b/im);
  return m ? m[1].toUpperCase() : null;
}

function hasUnbalancedMarkup(text) {
  const s = String(text || '');
  const uOpen = (s.match(/\{\{U\}\}/g) || []).length;
  const uClose = (s.match(/\{\{\/U\}\}/g) || []).length;
  const boldCount = (s.match(/\*\*/g) || []).length;
  return uOpen !== uClose || boldCount % 2 !== 0;
}

function normalizeOpts(q) {
  if (q.options_json && typeof q.options_json === 'object') {
    return ['A', 'B', 'C', 'D'].map((k) => String(q.options_json[k] ?? '').trim());
  }
  if (q.option_a !== undefined) {
    return [q.option_a, q.option_b, q.option_c, q.option_d].map((v) => String(v ?? '').trim());
  }
  if (q.options_map && typeof q.options_map === 'object') {
    return ['A', 'B', 'C', 'D'].map((k) => String(q.options_map[k] ?? '').trim());
  }
  if (Array.isArray(q.options)) {
    return q.options.map((v) => String(v ?? '').replace(/^[A-D]\.\s*/i, '').trim());
  }
  return [];
}

function checkPassageQuestionIntegrity(prompt, passage) {
  const p = String(prompt || '').toLowerCase();
  const text = String(passage || '');
  const flags = [];

  if (/(underlined|in bold|boldface)/i.test(p) && text) {
    const hasMark = /\{\{U\}\}|\*\*[^*]+\*\*/.test(text);
    if (!hasMark) flags.push('missing_underline_or_bold_in_passage');
  }
  if (/(where in paragraph|following sentence best fits|sentence best fits|\[\s*I\s*\])/i.test(p) && text) {
    const hasMarkers = /\[I\]/.test(text) && /\[II\]/.test(text) && /\[III\]/.test(text) && /\[IV\]/.test(text);
    if (!hasMarkers) flags.push('missing_insertion_markers_I_to_IV');
  }
  if (/(closest in meaning|opposite in meaning)/i.test(p) && text) {
    const quoted = prompt.match(/["“']([^"”']+)["”']/);
    if (quoted && quoted[1]) {
      const target = quoted[1].trim().toLowerCase();
      if (target.length > 2 && !text.toLowerCase().includes(target)) {
        flags.push(`quoted_target_not_in_passage:${quoted[1]}`);
      }
    }
  }
  return flags;
}

function checkWordInExample(word, example) {
  if (!word || !example) return false;
  const ex = example.toLowerCase();
  const cleanWord = word
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\bsb\/sth\b|\bsth\/sb\b|\bsb\b|\bsth\b|\bsomeone\b|\bsomething\b|\bone's\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanWord) return true;
  if (ex.includes(cleanWord)) return true;
  // Check content tokens (>=3 chars) appear in example (handles phrasal verb inflection/separation)
  const tokens = cleanWord.split(/[^a-z]+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return true;
  const matched = tokens.filter((t) => ex.includes(t.slice(0, Math.max(3, t.length - 1))));
  return matched.length >= Math.ceil(tokens.length * 0.6);
}

async function importLocal(relPath) {
  return import(pathToFileURL(path.join(ROOT, relPath)).href);
}

async function audit29Theories() {
  const mod = await importLocal('functions/_data/hivocab_29_chuyen_de_ly_thuyet.js');
  const theories = mod.default?.theories || [];
  const issues = [];

  for (const t of theories) {
    const s = String(t.theory_and_strategy || '');
    const exCount = Array.isArray(t.examples) ? t.examples.length : 0;
    const itemIssues = [];

    if (s.length < 600) itemIssues.push(`short_content:${s.length}_chars`);
    if (exCount === 0) itemIssues.push('zero_examples');
    if (/^- [a-z]{2,6}(?:\/-[a-z]{2,6})?,/m.test(s)) itemIssues.push('suffix_hyphen_converted_to_bullet');
    if (hasUnbalancedMarkup(s)) itemIssues.push('unbalanced_bold_or_underline_markup');
    if (s !== s.normalize('NFC')) itemIssues.push('unicode_nfd');

    const cardRefs = [...s.matchAll(/\{\{EXAMPLE_CARD:(\d+)\}\}/g)].map((m) => Number(m[1]));
    for (const idx of cardRefs) {
      if (!t.examples || !t.examples[idx]) itemIssues.push(`broken_example_card_ref:${idx}`);
    }
    if (exCount > 0 && cardRefs.length === 0) itemIssues.push('examples_unreferenced_in_body');

    // Check example answers/solutions
    for (let i = 0; i < exCount; i++) {
      const ex = t.examples[i];
      if (!ex || (!ex.passage && !ex.question && !ex.questions)) {
        itemIssues.push(`empty_example_obj:${i}`);
      }
    }

    if (itemIssues.length > 0) {
      issues.push({
        exercise_id: t.exercise_id,
        title: t.title,
        len: s.length,
        examples: exCount,
        issues: itemIssues,
      });
    }
  }

  return {
    total: theories.length,
    with_issues: issues.length,
    zero_examples: theories.filter((t) => !(t.examples && t.examples.length)).length,
    short_under_600: theories.filter((t) => String(t.theory_and_strategy || '').length < 600).length,
    details: issues,
  };
}

async function audit29Questions() {
  const mod = await importLocal('functions/_data/hivocab_29_chuyen_de_questions.js');
  const qs = mod.default || [];
  const stats = {
    total: qs.length,
    invalid_answer: 0,
    empty_prompt: 0,
    bad_options: 0,
    duplicate_options: 0,
    template_hint: 0,
    real_hint: 0,
    hint_answer_mismatch: 0,
    unbalanced_markup: 0,
    passage_integrity_flags: 0,
    arrangement_issues: 0,
    duplicate_prompts_across_set: 0,
  };
  const samples = {
    invalid_answer: [],
    bad_options: [],
    hint_answer_mismatch: [],
    unbalanced_markup: [],
    passage_integrity_flags: [],
    arrangement_issues: [],
  };
  const perChapter = {};
  const promptSeen = new Map();

  for (const q of qs) {
    const exId = q.exercise_id;
    perChapter[exId] = (perChapter[exId] || 0) + 1;

    const ans = String(q.answer || '').trim().toUpperCase();
    if (!VALID_ANS.has(ans)) {
      stats.invalid_answer++;
      if (samples.invalid_answer.length < 10) samples.invalid_answer.push({ id: q.id, exId, order: q.order_index, ans });
    }

    const prompt = String(q.prompt || '').trim();
    if (!prompt) stats.empty_prompt++;

    const opts = normalizeOpts(q);
    if (opts.length !== 4 || opts.some((o) => !o)) {
      stats.bad_options++;
      if (samples.bad_options.length < 10) samples.bad_options.push({ id: q.id, exId, order: q.order_index, opts });
    } else if (new Set(opts.map((o) => o.toLowerCase())).size < 4) {
      stats.duplicate_options++;
    }

    const hint = String(q.hint || '').trim();
    if (isTemplateExplanation(hint)) {
      stats.template_hint++;
    } else {
      stats.real_hint++;
    }

    const mentioned = extractMentionedAnswer(hint);
    if (mentioned && VALID_ANS.has(ans) && mentioned !== ans) {
      stats.hint_answer_mismatch++;
      if (samples.hint_answer_mismatch.length < 10) {
        samples.hint_answer_mismatch.push({ id: q.id, exId, order: q.order_index, ans, mentioned, hint: hint.slice(0, 120) });
      }
    }

    if (hasUnbalancedMarkup(prompt) || hasUnbalancedMarkup(q.passage || '')) {
      stats.unbalanced_markup++;
      if (samples.unbalanced_markup.length < 10) {
        samples.unbalanced_markup.push({ id: q.id, exId, order: q.order_index });
      }
    }

    const pFlags = checkPassageQuestionIntegrity(prompt, q.passage);
    if (pFlags.length > 0) {
      stats.passage_integrity_flags++;
      if (samples.passage_integrity_flags.length < 15) {
        samples.passage_integrity_flags.push({ id: q.id, exId, order: q.order_index, flags: pFlags, prompt: prompt.slice(0, 120) });
      }
    }

    if (q.is_arrangement) {
      const sents = Array.isArray(q.arrangement_sentences) ? q.arrangement_sentences : [];
      if (sents.length < 3) {
        stats.arrangement_issues++;
        if (samples.arrangement_issues.length < 10) samples.arrangement_issues.push({ id: q.id, exId, order: q.order_index, sentsLen: sents.length });
      }
    }

    // Track duplicate (prompt + options)
    const sig = `${prompt.toLowerCase()}||${opts.join('|').toLowerCase()}`;
    if (promptSeen.has(sig)) {
      stats.duplicate_prompts_across_set++;
    } else {
      promptSeen.set(sig, `${exId}#${q.order_index}`);
    }
  }

  return { stats, perChapterCount: Object.keys(perChapter).length, samples };
}

function audit10PredictedExams() {
  const pPrimary = path.join(ROOT, 'data/seed_data_tn_thpt/Phan_3_Bo_10_De_Thi_THPT_HiVocab/Phan_3_Bo_10_De_Thi_THPT/hivocab_tn_thpt_10_de_thi.json');
  const pMirror = path.join(ROOT, 'data/seed_data_tn_thpt/Phan_3_Bo_10_De_Thi_THPT_HiVocab/03_Phan_3_Bo_10_De_Thi_THPT/hivocab_tn_thpt_10_de_thi.json');
  const data = JSON.parse(fs.readFileSync(pPrimary, 'utf8'));
  const exams = data.thpt_exams_table_rows || [];
  const qs = data.thpt_exam_questions_table_rows || [];

  const stats = {
    total_exams: exams.length,
    total_questions: qs.length,
    invalid_answer: 0,
    empty_prompt: 0,
    bad_options: 0,
    duplicate_options: 0,
    template_explanation: 0,
    real_explanation: 0,
    explanation_answer_mismatch: 0,
    unbalanced_markup: 0,
    passage_integrity_flags: 0,
    missing_passage_non_arr: 0,
    mirror_exists: fs.existsSync(pMirror),
  };
  const samples = {
    passage_integrity_flags: [],
    unbalanced_markup: [],
    explanation_answer_mismatch: [],
  };
  const perExam = {};

  for (const q of qs) {
    perExam[q.exam_id] = (perExam[q.exam_id] || 0) + 1;
    const ans = String(q.correct_answer || '').trim().toUpperCase();
    if (!VALID_ANS.has(ans)) stats.invalid_answer++;

    const prompt = String(q.prompt || '').trim();
    if (!prompt) stats.empty_prompt++;

    const opts = normalizeOpts(q);
    if (opts.length !== 4 || opts.some((o) => !o)) stats.bad_options++;
    else if (new Set(opts.map((o) => o.toLowerCase())).size < 4) stats.duplicate_options++;

    const exp = String(q.explanation || '').trim();
    if (isTemplateExplanation(exp)) stats.template_explanation++;
    else stats.real_explanation++;

    const mentioned = extractMentionedAnswer(exp);
    if (mentioned && VALID_ANS.has(ans) && mentioned !== ans) {
      stats.explanation_answer_mismatch++;
      if (samples.explanation_answer_mismatch.length < 10) {
        samples.explanation_answer_mismatch.push({ exam_id: q.exam_id, n: q.question_number, ans, mentioned });
      }
    }

    if (hasUnbalancedMarkup(prompt) || hasUnbalancedMarkup(q.passage_text || '')) {
      stats.unbalanced_markup++;
      if (samples.unbalanced_markup.length < 10) {
        samples.unbalanced_markup.push({ exam_id: q.exam_id, n: q.question_number });
      }
    }

    if (!q.passage_text && !q.is_arrangement) stats.missing_passage_non_arr++;

    const pFlags = checkPassageQuestionIntegrity(prompt, q.passage_text);
    if (pFlags.length > 0) {
      stats.passage_integrity_flags++;
      if (samples.passage_integrity_flags.length < 20) {
        samples.passage_integrity_flags.push({ exam_id: q.exam_id, n: q.question_number, flags: pFlags, prompt: prompt.slice(0, 120) });
      }
    }
  }

  return { stats, perExam, samples };
}

async function auditBilingual() {
  const idxMod = await importLocal('src/data/bilingualNewsIndex.js');
  const idxList = idxMod.BILINGUAL_NEWS_INDEX || idxMod.default || [];
  const idxById = new Map(idxList.map((item) => [item.id, item]));
  const newsParts = [1, 2, 3];
  const newsStats = {
    total: 0,
    missing_title_vi: 0,
    missing_content_vi: 0,
    para_mismatch: 0,
    untranslated_vi_paras: 0,
    unicode_nfd: 0,
  };
  const mismatchedNews = [];

  for (const pNum of newsParts) {
    const mod = await importLocal(`src/data/bilingualNewsPart${pNum}.js`);
    const map = mod.default || Object.values(mod)[0];
    const entries = Array.isArray(map) ? map.map((a) => [a.id, a]) : Object.entries(map || {});
    for (const [keyId, a] of entries) {
      const meta = idxById.get(keyId) || {};
      newsStats.total++;
      const enText = String(a.contentEn || a.content_en || '');
      const viText = String(a.contentVi || a.content_vi || '');
      const enParas = enText.split(/\n\s*\n|\r\n\r\n/).map((s) => s.trim()).filter(Boolean);
      const viParas = viText.split(/\n\s*\n|\r\n\r\n/).map((s) => s.trim()).filter(Boolean);

      if (!a.titleVi && !a.title_vi && !meta.titleVi) newsStats.missing_title_vi++;
      if (!viParas.length) newsStats.missing_content_vi++;
      if (viText !== viText.normalize('NFC')) newsStats.unicode_nfd++;

      if (enParas.length !== viParas.length) {
        newsStats.para_mismatch++;
        mismatchedNews.push({
          part: pNum,
          id: keyId,
          title: meta.title || a.title,
          en_paras: enParas.length,
          vi_paras: viParas.length,
          delta: enParas.length - viParas.length,
        });
      }

      for (const vp of viParas) {
        if (vp.length > 60 && !VI_DIACRITIC_RE.test(vp)) {
          newsStats.untranslated_vi_paras++;
        }
      }
    }
  }

  // Vol 10 local JSON
  const vol10Path = path.join(ROOT, 'data/vol10_processing/live_passages_supabase.json');
  const vol10 = fs.existsSync(vol10Path) ? JSON.parse(fs.readFileSync(vol10Path, 'utf8')) : [];
  let vol10Mismatch = 0;
  let vol10Untranslated = 0;
  for (const p of vol10) {
    const en = String(p.content_en || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    const vi = String(p.content_vi || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (en.length !== vi.length) vol10Mismatch++;
    for (const vp of vi) {
      if (vp.length > 60 && !VI_DIACRITIC_RE.test(vp)) vol10Untranslated++;
    }
  }

  return {
    bilingual_news: { stats: newsStats, mismatched_sample: mismatchedNews.slice(0, 15), all_mismatched_count: mismatchedNews.length },
    ielts_vol10_local: { total: vol10.length, para_mismatch: vol10Mismatch, untranslated_vi_paras: vol10Untranslated },
  };
}

function auditVocabLocal() {
  const thptPath = path.join(ROOT, 'data/seed_data_tn_thpt/Phan_1_Tu_Vung_THPT_HiVocab/Phan_1_Tu_Vung_THPT/hivocab_tn_thpt_vocab_topics.json');
  const thpt = JSON.parse(fs.readFileSync(thptPath, 'utf8'));
  const rows = thpt.words_table_rows || [];

  const thptStats = {
    total: rows.length,
    unicode_nfd: 0,
    bad_ipa: 0,
    missing_space_paren: 0,
    duplicate_word_in_topic: 0,
    example_missing_target: 0,
    template_example: 0,
  };
  const seen = new Set();
  const exampleMissingSamples = [];

  for (const w of rows) {
    const word = String(w.word || '').trim();
    const meaning = String(w.meaning || '').trim();
    const phon = String(w.phonetic || '').trim();
    const ex = String(w.example_sentence || '').trim();

    if (meaning !== meaning.normalize('NFC')) thptStats.unicode_nfd++;
    if (!/^\/[^/]+\/$/.test(phon)) thptStats.bad_ipa++;
    if (/[^\s(]\(/.test(meaning)) thptStats.missing_space_paren++;

    const key = `${w.topic_id}::${word.toLowerCase()}`;
    if (seen.has(key)) thptStats.duplicate_word_in_topic++;
    seen.add(key);

    if (!checkWordInExample(word, ex)) {
      thptStats.example_missing_target++;
      if (exampleMissingSamples.length < 15) exampleMissingSamples.push({ word, ex });
    }
    if (/plays an essential role|is an important concept/i.test(ex)) thptStats.template_example++;
  }

  const detectedIssues = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/all_detected_issues.json'), 'utf8'));
  const camProb = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/cam_problematic_words.json'), 'utf8'));

  const reasonCounts = {};
  for (const item of detectedIssues) {
    for (const r of item.reasons || []) reasonCounts[r] = (reasonCounts[r] || 0) + 1;
  }
  const camReasonCounts = {};
  for (const item of camProb) {
    const r = item.problem_reason || 'unknown';
    camReasonCounts[r] = (camReasonCounts[r] || 0) + 1;
  }

  return {
    thpt_1566: { stats: thptStats, example_missing_samples: exampleMissingSamples },
    backlog_all_detected_issues: { total: detectedIssues.length, by_reason: reasonCounts },
    backlog_cam_problematic: { total: camProb.length, by_reason: camReasonCounts },
  };
}

async function auditStudio() {
  const shadowing = (await importLocal('functions/_data/studio/shadowing-catalog.js')).default;
  const dictation = (await importLocal('functions/_data/studio/dictation-lessons.js')).default;
  const phoneme = (await importLocal('functions/_data/studio/phoneme-study.js')).default;
  const minimal = (await importLocal('functions/_data/studio/minimal-pairs.js')).default;

  const clips = shadowing?.clips || [];
  let badTimestamps = 0;
  let missingViCue = 0;
  let totalCues = 0;
  for (const c of clips) {
    for (const cue of c.cues || []) {
      totalCues++;
      if (Number(cue.end) <= Number(cue.start)) badTimestamps++;
      if (!cue.vi && !cue.translation) missingViCue++;
    }
  }

  const dLessons = Array.isArray(dictation) ? dictation : (dictation?.lessons || []);
  let dNoTranscript = 0;
  let dNoVi = 0;
  for (const l of dLessons) {
    const sents = l.sentences || l.items || l.cues || [];
    if (sents.length === 0 && !l.transcript && !l.text) dNoTranscript++;
    if (sents.length > 0 && sents.some((s) => !s.vi && !s.meaning && !s.translation)) dNoVi++;
  }

  return {
    shadowing: { clips: clips.length, total_cues: totalCues, bad_timestamps: badTimestamps, missing_vi_cue: missingViCue },
    dictation: { lessons: dLessons.length, missing_transcript: dNoTranscript, lessons_with_missing_vi: dNoVi },
    phoneme_sounds: (phoneme?.sounds || []).length,
    minimal_pair_groups: (minimal?.groups || []).length,
  };
}

async function main() {
  const report = {
    generated_at: new Date().toISOString(),
    chuyen_de_29_theories: await audit29Theories(),
    chuyen_de_29_questions: await audit29Questions(),
    predicted_10_exams: audit10PredictedExams(),
    bilingual: await auditBilingual(),
    vocab_local: auditVocabLocal(),
    studio: await auditStudio(),
  };

  if (OUT_PATH) {
    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    fs.writeFileSync(OUT_PATH, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('[qa_academic_audit] FAILED:', err);
  process.exit(1);
});
