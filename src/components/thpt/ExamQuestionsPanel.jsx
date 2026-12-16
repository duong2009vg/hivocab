// src/components/thpt/ExamQuestionsPanel.jsx
// Cột bên phải phòng thi THPT: danh sách 40 câu hỏi, lựa chọn A/B/C/D, gắn cờ và giải thích chi tiết.
// Chuẩn phong cách HiVocab Exam Focus Mode: tối giản, công thái học, không gây mỏi mắt.

import React, { useEffect, useMemo } from 'react';
import {
  Flag,
  AlertCircle,
  Check,
  X,
  Lightbulb,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowRight,
  Award,
} from 'lucide-react';
import { formatPromptHtml } from '../../utils/thptPassageUtils';

const LETTERS = ['A', 'B', 'C', 'D'];
const BOILERPLATE_BLANK_RE =
  /^Mark\s+the\s+letter\s+A,\s*B,\s*C,?\s+or\s+D\s+on\s+your\s+answer\s+sheet\s+to\s+indicate\s+the\s+option\s+that\s+best\s+fits\s+(?:the\s+)?(?:numbered\s+)?blank\s*\(?\s*(\d+)\s*\)?\.?$/i;

function escapeOptionHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ---------------------------------------------------------------------------
// Option Button
// ---------------------------------------------------------------------------

function OptionButton({
  letter,
  text,
  userAnswer,
  correctAnswer,
  isReviewMode,
  qNum,
  fontSizeClass,
  onSelectAnswer,
}) {
  const isSelected = userAnswer === letter;
  const isCorrect = correctAnswer === letter;
  const isWrong = isReviewMode && isSelected && !isCorrect;
  const optionHtml = useMemo(() => ({ __html: escapeOptionHtml(text) }), [text]);

  // Build compact modern styling
  let containerCls =
    'w-full text-left px-3 py-2.5 sm:px-3.5 sm:py-2.5 rounded-xl border-[1.5px] transition-all flex items-start gap-2.5 cursor-pointer';
  let circleCls =
    'w-6 h-6 rounded-full font-bold flex items-center justify-center shrink-0 text-[11.5px] transition-colors mt-0.5 select-none';

  if (isReviewMode) {
    if (isCorrect && isSelected) {
      containerCls += ' bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold shadow-2xs';
      circleCls += ' bg-emerald-600 text-white';
    } else if (isCorrect && !isSelected) {
      containerCls += ' bg-emerald-50/70 border-emerald-400 text-emerald-900 border-dashed';
      circleCls += ' bg-emerald-600 text-white';
    } else if (isWrong) {
      containerCls += ' bg-rose-50 border-rose-500 text-rose-950 font-semibold shadow-2xs';
      circleCls += ' bg-rose-600 text-white';
    } else {
      containerCls += ' opacity-55 border-[#EFE8D6] bg-white text-[#786F66]';
      circleCls += ' border border-[#382E2B]/20 bg-white text-[#786F66]';
    }
  } else {
    if (isSelected) {
      containerCls +=
        ' bg-[#FAF5EB] border-[#4D6B53] text-[#1E3B14] font-semibold shadow-2xs ring-1 ring-[#4D6B53]/50';
      circleCls += ' bg-[#4D6B53] text-white';
    } else {
      containerCls +=
        ' bg-[#FAF9F6] border-[#E8DFCE] hover:bg-[#F3EFE6] hover:border-[#382E2B]/35 text-[#2D2422]';
      circleCls += ' border border-[#382E2B]/25 bg-white text-[#6B5A4E]';
    }
  }

  const handleClick = () => {
    // Allow users to highlight words inside options without accidentally selecting an answer
    const selectedText = typeof window !== 'undefined' ? window.getSelection?.()?.toString().trim() : '';
    if (selectedText) return;
    if (!isReviewMode) onSelectAnswer(qNum, letter);
  };

  return (
    <div
      role="button"
      tabIndex={isReviewMode ? -1 : 0}
      className={containerCls}
      aria-disabled={isReviewMode || undefined}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (!isReviewMode && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectAnswer(qNum, letter);
        }
      }}
      aria-pressed={isSelected}
      aria-label={`Đáp án ${letter}`}
    >
      <span data-no-highlight="true" className={circleCls}>
        {isReviewMode && isCorrect ? (
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        ) : isReviewMode && isWrong ? (
          <X className="w-3.5 h-3.5 stroke-[3]" />
        ) : (
          letter
        )}
      </span>

      <span
        className={`flex-1 leading-snug text-left font-sans pt-0.5 select-text ${fontSizeClass ?? 'text-sm sm:text-[15px]'}`}
        dangerouslySetInnerHTML={optionHtml}
      />

      {/* Badges in Review Mode */}
      {isReviewMode && (
        <span data-no-highlight="true" className="ml-auto shrink-0 mt-0.5 select-none">
          {isCorrect && isSelected && (
            <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full whitespace-nowrap">
              Đúng
            </span>
          )}
          {isCorrect && !isSelected && (
            <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full whitespace-nowrap">
              Đáp án
            </span>
          )}
          {isWrong && (
            <span className="text-[10.5px] font-bold text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full whitespace-nowrap">
              Đã chọn
            </span>
          )}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Review Banner
// ---------------------------------------------------------------------------

function ReviewBanner({ qNum, userAnswer, correctAnswer, fontSizeClass }) {
  if (!userAnswer) {
    return (
      <div
        className={`flex items-center gap-2 mb-3 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 font-medium ${fontSizeClass ?? 'text-xs sm:text-sm'}`}
      >
        <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          Câu {qNum}: Chưa trả lời — Đáp án đúng là <strong>{correctAnswer}</strong>
        </span>
      </div>
    );
  }

  const isCorrect = userAnswer === correctAnswer;
  if (isCorrect) {
    return (
      <div
        className={`flex items-center gap-2 mb-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-medium ${fontSizeClass ?? 'text-xs sm:text-sm'}`}
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>Câu {qNum}: Trả lời chính xác! (+0.25 điểm)</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 mb-3 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-medium ${fontSizeClass ?? 'text-xs sm:text-sm'}`}
    >
      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
      <span>
        Câu {qNum}: Sai — Bạn chọn <strong>{userAnswer}</strong>, đáp án đúng là <strong>{correctAnswer}</strong>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Solution Box
// ---------------------------------------------------------------------------

function formatExplanation(text) {
  if (!text) return null;

  const rawLines = text.split('\n');
  const paragraphs = [];
  let current = null;

  const isOptionStart = (s) => /^[A-D]\.\s/.test(s);
  const isBulletStart = (s) => s.startsWith('•');
  const isGiaiThich = (s) => /^Gi[aả]i th[íi]ch/i.test(s) || /^Tạm dịch/i.test(s);
  const isQuoteStart = (s) => s.startsWith('"') || s.startsWith('“') || s.startsWith('”');

  const pushCurrent = () => {
    if (current) {
      paragraphs.push(current);
      current = null;
    }
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed === '') {
      pushCurrent();
      paragraphs.push({ type: 'blank', content: '' });
      continue;
    }
    if (isBulletStart(trimmed)) {
      pushCurrent();
      current = { type: 'bullet', content: trimmed.slice(1).trim() };
      continue;
    }
    if (isOptionStart(trimmed)) {
      pushCurrent();
      current = { type: 'option', content: trimmed };
      continue;
    }
    if (isGiaiThich(trimmed)) {
      pushCurrent();
      current = { type: 'header', content: trimmed };
      continue;
    }
    if (isQuoteStart(trimmed)) {
      pushCurrent();
      current = { type: 'quote', content: trimmed };
      continue;
    }
    if (current) {
      current.content = current.content + ' ' + trimmed;
    } else {
      current = { type: 'text', content: trimmed };
    }
  }
  pushCurrent();

  const elements = [];
  let key = 0;

  for (const para of paragraphs) {
    if (para.type === 'blank') {
      elements.push(<div key={key++} className="h-1.5" />);
      continue;
    }
    if (para.type === 'bullet') {
      elements.push(
        <div key={key++} className="flex items-start gap-2 pl-1 py-0.5">
          <span className="mt-[8px] w-1.5 h-1.5 rounded-full bg-[#5a7d4d] shrink-0" />
          <span className="flex-1 leading-relaxed">{highlightKeywords(para.content)}</span>
        </div>
      );
      continue;
    }
    if (para.type === 'option') {
      elements.push(
        <p key={key++} className="leading-relaxed pl-3 border-l-2 border-[#5a7d4d]/40 ml-1 py-0.5">
          {highlightKeywords(para.content)}
        </p>
      );
      continue;
    }
    if (para.type === 'header') {
      elements.push(
        <p key={key++} className="font-bold text-[#382E2B] mt-2.5 leading-relaxed">
          {highlightKeywords(para.content)}
        </p>
      );
      continue;
    }
    if (para.type === 'quote') {
      elements.push(
        <p key={key++} className="leading-relaxed italic text-[#6B5A4E] bg-[#FAF5EB] border-l-3 border-[#5a7d4d] pl-3 py-1.5 rounded-r-lg my-1">
          {para.content}
        </p>
      );
      continue;
    }
    elements.push(
      <p key={key++} className="leading-relaxed">
        {highlightKeywords(para.content)}
      </p>
    );
  }

  return elements;
}

function highlightKeywords(text) {
  const parts = text.split(/(ĐÚNG|SAI)/g);
  return parts.map((part, i) => {
    if (part === 'ĐÚNG') {
      return (
        <strong key={i} className="text-emerald-700 font-black">
          ĐÚNG
        </strong>
      );
    }
    if (part === 'SAI') {
      return (
        <strong key={i} className="text-rose-600 font-black">
          SAI
        </strong>
      );
    }
    return part;
  });
}

function SolutionBox({ explanation, fontSizeClass }) {
  if (!explanation) return null;
  return (
    <div
      className={`mt-4 p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] border border-[#EFE8D6] text-[#2D2422] space-y-2 ${fontSizeClass ?? 'text-xs sm:text-sm'}`}
    >
      <div className="font-bold text-[#557A46] flex items-center gap-2 pb-2 border-b border-[#EFE8D6]">
        <Lightbulb className="w-4 h-4 text-[#557A46] shrink-0" />
        <span className="uppercase tracking-wider text-xs">Giải thích chi tiết</span>
      </div>
      <div className="space-y-1.5 pt-1 leading-relaxed">
        {formatExplanation(explanation)}
      </div>
    </div>
  );
}

function ArrangementPrompt({ qNum, q, fontSizeClass }) {
  const raw = q.arrangement_sentences || q.raw_sentences || '';
  const letters = [];
  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      if (item && typeof item === 'object') {
        const l = String(item.letter || item.key || '').trim().toLowerCase();
        if (l) letters.push(l);
      } else if (typeof item === 'string') {
        const m = item.trim().match(/^([a-h])\./i);
        if (m) letters.push(m[1].toLowerCase());
      }
    });
  } else if (typeof raw === 'string') {
    const regex = /(?:^|\n)\s*([a-h])\./gi;
    let m;
    while ((m = regex.exec(raw)) !== null) letters.push(m[1].toLowerCase());
  }
  const labelStr = letters.length > 0 ? `(${letters.join(', ')})` : '';

  return (
    <p
      className={`italic text-[#6B5A4E] mt-1 mb-3 ${fontSizeClass ?? 'text-xs sm:text-sm'}`}
    >
      Xem câu {labelStr} ở ngữ liệu cột bên trái.
    </p>
  );
}

// ---------------------------------------------------------------------------
// Question Card
// ---------------------------------------------------------------------------

function QuestionCard({
  q,
  exam,
  qIndex,
  totalQ,
  currentQIndex,
  answers,
  flags,
  isReviewMode,
  results,
  fontSizeClass,
  onSelectAnswer,
  onToggleFlag,
  onJumpToQuestion,
  onNextQuestion,
  onOpenResults,
  onReportAnswer,
}) {
  const qNum = q.number;
  const isCurrent = qIndex === currentQIndex;
  const userAnswer = answers?.[qNum] ?? null;
  const isFlagged = Boolean(flags?.[qNum]);
  const isExercise = Boolean(exam?.is_exercise);
  const rawPrompt = String(q.prompt || q.question || '').trim();
  const blankPromptMatch = rawPrompt.match(BOILERPLATE_BLANK_RE);

  // Ở chế độ luyện tập 29 chuyên đề: hiển thị giải thích và kết quả ngay khi chọn đáp án
  const showReview = isReviewMode || (isExercise && Boolean(userAnswer));

  const correctAnswer = useMemo(() => {
    if (results?.answers) return results.answers[qNum] ?? q.correct_answer ?? null;
    return q.correct_answer ?? null;
  }, [results, qNum, q.correct_answer]);

  const isArrangement = q.type === 'arrangement' || Boolean(q.is_arrangement);
  const promptHtmlObj = useMemo(() => ({ __html: formatPromptHtml(rawPrompt) }), [rawPrompt]);

  const optionTexts = useMemo(
    () =>
      LETTERS.map((letter) => {
        const optKey = `option_${letter.toLowerCase()}`;
        return String(q[optKey] ?? q.options?.[letter] ?? q.choices?.[letter] ?? '');
      }),
    [q]
  );

  // Use compact 2-column grid on sm+ when all 4 options are short (word formation, vocab, prepositions, etc.)
  const useTwoColOptions = useMemo(
    () =>
      !showReview &&
      optionTexts.every((t) => {
        const clean = t.trim();
        return clean.length > 0 && clean.length <= 24 && !clean.includes('\n');
      }),
    [optionTexts, showReview]
  );

  let cardCls =
    'question-card scroll-mt-3 p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF9] border transition-all duration-200';
  if (isCurrent) {
    cardCls += ' border-[#4D6B53]/70 border-l-[3px] border-l-[#4D6B53] shadow-[0_2px_10px_rgba(77,107,83,0.10)]';
  } else {
    cardCls += ' border-[#E3D7C5] hover:border-[#382E2B]/35';
  }

  return (
    <div id={`q-card-${qNum}`} className={cardCls}>
      {/* ── Header row: Câu hỏi + Cờ + Báo lỗi ───────────────────────── */}
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="flex-1 min-w-0">
          <button
            type="button"
            data-no-highlight="true"
            className="text-[11.5px] font-bold text-[#4D6B53] bg-[#E8F1E8] hover:bg-[#D8E8D8] border border-[#4D6B53]/25 rounded-full px-2.5 py-0.5 mr-2 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1 select-none"
            onClick={() => onJumpToQuestion(qNum)}
            title="Nhảy đến câu này"
          >
            <span>Câu {qNum}</span>
          </button>
          {blankPromptMatch ? (
            <span
              title={rawPrompt}
              className={`font-bold text-[#382E2B] leading-snug font-sans select-text ${fontSizeClass ?? 'text-sm sm:text-[15px]'}`}
            >
              Chỗ trống <span className="font-mono text-[#2A7BA0]">({blankPromptMatch[1]})</span> — chọn từ điền phù hợp
            </span>
          ) : (
            <span
              className={`font-bold text-[#2D2422] leading-snug font-sans whitespace-pre-line select-text ${fontSizeClass ?? 'text-sm sm:text-[15px]'}`}
              dangerouslySetInnerHTML={promptHtmlObj}
            />
          )}
        </div>

        {/* Action buttons */}
        <div data-no-highlight="true" className="flex items-center gap-1 shrink-0 select-none">
          <button
            type="button"
            onClick={() => onToggleFlag(qNum)}
            title={isFlagged ? 'Bỏ đánh dấu cờ' : 'Đánh dấu cờ câu này để xem lại sau'}
            className={`w-8 h-8 sm:w-auto sm:h-7 px-1.5 sm:px-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
              isFlagged
                ? 'bg-amber-100/90 text-amber-800 border-amber-300'
                : 'text-[#8C827A] bg-[#FAF9F6] border-[#EFE8D6] hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200'
            }`}
          >
            <Flag className={`w-3.5 h-3.5 ${isFlagged ? 'fill-current text-amber-600' : ''}`} />
            <span className="hidden lg:inline">{isFlagged ? 'Đã cờ' : 'Cờ'}</span>
          </button>

          <button
            type="button"
            onClick={() => onReportAnswer(qNum, q)}
            title="Báo lỗi nội dung hoặc đáp án câu hỏi này"
            className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg border text-[#8C827A] bg-[#FAF9F6] border-[#EFE8D6] hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer flex items-center justify-center"
          >
            <AlertCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Arrangement note ────────────────────────────────────────── */}
      {isArrangement && <ArrangementPrompt qNum={qNum} q={q} fontSizeClass={fontSizeClass} />}

      {/* ── Review banner ───────────────────────────────────────────── */}
      {showReview && (
        <ReviewBanner
          qNum={qNum}
          userAnswer={userAnswer}
          correctAnswer={correctAnswer}
          fontSizeClass={fontSizeClass}
        />
      )}

      {/* ── Options A / B / C / D (Auto 2-col for short options) ─────── */}
      <div
        className={`${
          useTwoColOptions ? 'grid grid-cols-1 sm:grid-cols-2 gap-1.5' : 'flex flex-col gap-1.5'
        } ${fontSizeClass ?? ''}`}
      >
        {LETTERS.map((letter, optIdx) => (
          <OptionButton
            key={letter}
            letter={letter}
            text={optionTexts[optIdx]}
            userAnswer={userAnswer}
            correctAnswer={showReview ? correctAnswer : null}
            isReviewMode={showReview}
            qNum={qNum}
            fontSizeClass={fontSizeClass}
            onSelectAnswer={onSelectAnswer}
          />
        ))}
      </div>

      {/* ── Solution box ────────────────────────────────────────────── */}
      {showReview && <SolutionBox explanation={q.explanation} fontSizeClass={fontSizeClass} />}

      {/* ── Next question quick action in immediate-feedback Exercise mode ── */}
      {showReview && isExercise && !isReviewMode && (
        <div className="mt-3 flex justify-end">
          {qIndex + 1 < totalQ ? (
            <button
              type="button"
              onClick={() => onNextQuestion?.()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3F5944] text-white text-xs font-bold border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 inline-flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>Câu tiếp theo</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenResults?.()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D95D39] hover:brightness-105 text-white text-xs font-bold border-[1.5px] border-[#382E2B] shadow-[0_2px_0px_#382E2B] active:translate-y-0.5 inline-flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>Xem tổng kết</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export function ExamQuestionsPanel({
  exam,
  answers,
  flags,
  currentQIndex,
  isReviewMode,
  results,
  fontSizeClass,
  isFullWidth = false,
  questionsPaneRef,
  onSelectAnswer,
  onToggleFlag,
  onJumpToQuestion,
  onNextQuestion,
  onOpenResults,
  onReportAnswer,
}) {
  if (!exam) return null;

  const questions = exam.questions ?? [];

  useEffect(() => {
    if (currentQIndex == null || currentQIndex < 0 || currentQIndex >= questions.length) return;
    if (currentQIndex === 0 && questionsPaneRef?.current) {
      questionsPaneRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const q = questions[currentQIndex];
    if (!q) return;
    const qNum = q.number ?? q.question_number ?? (currentQIndex + 1);
    const el = document.getElementById(`q-card-${qNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [currentQIndex, questions, questionsPaneRef]);

  return (
    <div
      ref={questionsPaneRef}
      data-highlightable="true"
      data-hl-key="questions"
      className="questions-panel h-full overflow-y-auto px-2.5 sm:px-4 py-2.5 sm:py-3"
    >
      <div className={isFullWidth ? 'max-w-5xl mx-auto w-full space-y-2.5' : 'space-y-2.5'}>
        {questions.map((q, idx) => (
          <QuestionCard
            key={q.number ?? idx}
            q={q}
            exam={exam}
            qIndex={idx}
            totalQ={questions.length}
            currentQIndex={currentQIndex}
            answers={answers}
            flags={flags}
            isReviewMode={isReviewMode}
            results={results}
            fontSizeClass={fontSizeClass}
            onSelectAnswer={onSelectAnswer}
            onToggleFlag={onToggleFlag}
            onJumpToQuestion={onJumpToQuestion}
            onNextQuestion={onNextQuestion}
            onOpenResults={onOpenResults}
            onReportAnswer={onReportAnswer}
          />
        ))}

        {/* Quiet Desktop Keyboard Shortcuts Strip */}
        <div className="hidden lg:flex items-center justify-center gap-4 pt-2 pb-4 text-[12px] font-semibold text-[#6E6259]/80">
          <span><kbd className="font-mono font-bold text-[#382E2B]">A–D</kbd> / <kbd className="font-mono font-bold text-[#382E2B]">1–4</kbd> Chọn đáp án</span>
          <span aria-hidden="true">·</span>
          <span><kbd className="font-mono font-bold text-[#382E2B]">← →</kbd> Chuyển câu</span>
          <span aria-hidden="true">·</span>
          <span><kbd className="font-mono font-bold text-[#382E2B]">F</kbd> Gắn cờ</span>
        </div>
      </div>
    </div>
  );
}

export default ExamQuestionsPanel;
