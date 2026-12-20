// src/components/arena/BattleMatchArena.jsx
// Full-viewport HiVocab Crayon One UI 3D/2D Battle Arena:
// - Minimalist Crayon Top HUD: 1 Bold HP Bar + 1 Slim Mana Bar per side + Center Countdown Pill + Pause button
// - Unified Warm Cream-Yellow Translucent Crayon Quiz Pop-up (`max-w-[460px]`):
//   * Dedicated high-contrast warm ivory Question Card inside pop-up (always legible on EVERY 3D map!)
//   * ALWAYS 2x2 answer grid on BOTH mobile & desktop so mobile never stacks >50% screen height
//   * Full text wrapping (zero truncation) + compact Crayon support pills (Ulti, 50/50, 0.75x, x2) below answers
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, CheckCircle2, X, Pause } from 'lucide-react';
import {
  BATTLE_EMOTES,
  BATTLE_POWERUPS,
  BATTLE_START_HP,
  getComboChainMeta,
  getModeMeta,
} from '../../utils/battleEngine.js';
import { QWERTY_ROWS, normalizeHangmanChar } from '../learning/hangmanUtils.js';
import { getCharacterById, getOpponentCharacter, getStageById } from './CharacterRoster.js';
import ArenaStageCanvas from '../arena3d/ArenaStageCanvas.jsx';
import { CrayonButton, CrayonCard } from '../ui/crayon/index.jsx';

function BvnHpAndManaBar({
  hp,
  maxHp = BATTLE_START_HP,
  mana = 0,
  label = '',
  tone = 'p1',
  flip = false,
}) {
  const safeMax = Math.max(1, Number(maxHp) || BATTLE_START_HP);
  const safeHp = Math.max(0, Math.min(safeMax, Number(hp ?? safeMax) || 0));
  const rawPct = (safeHp / safeMax) * 100;
  const visualPct =
    safeHp <= 0
      ? 0
      : safeHp >= safeMax
        ? 100
        : Math.max(1.5, Math.min(99.2, Number(rawPct.toFixed(2))));
  const isLow = safeHp > 0 && rawPct <= 25;

  const safeMana = Math.max(0, Math.min(100, Number(mana) || 0));
  const ultiReady = safeMana >= 100;

  const mainFill = isLow
    ? 'bg-gradient-to-r from-[#DC2626] to-[#F87171]'
    : tone === 'p1'
      ? 'bg-gradient-to-r from-[#3D6130] via-[#557A46] to-[#74A161]'
      : 'bg-gradient-to-r from-[#C84E45] via-[#DE5D53] to-[#F0934F]';

  return (
    <div className="w-full space-y-1">
      {/* 1 Bold Crayon HP Bar with delayed warm honey drain trail */}
      <div
        data-testid={tone === 'p1' ? 'bvn-hp-bar-p1' : 'bvn-hp-bar-p2'}
        className="w-full h-[18px] sm:h-[21px] rounded-full bg-[#FAF5EB]/95 border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] overflow-hidden relative"
      >
        <div
          className={`absolute top-0 bottom-0 bg-[#F4D06F] transition-[width] duration-700 ease-out delay-150 ${
            flip ? 'right-0' : 'left-0'
          }`}
          style={{ width: `${visualPct}%` }}
        />
        <div
          className={`relative h-full transition-[width] duration-200 ${mainFill} ${flip ? 'ml-auto' : ''}`}
          style={{ width: `${visualPct}%` }}
        />
        <div
          className={`absolute inset-0 flex items-center justify-between px-2 sm:px-2.5 pointer-events-none ${
            flip ? 'flex-row-reverse' : ''
          }`}
        >
          <span className="text-[10px] sm:text-[11px] font-black text-white truncate max-w-[62%] drop-shadow-[0_1px_2px_rgba(30,22,18,0.92)]">
            {label}
          </span>
          <span className="text-[9.5px] sm:text-[10.5px] font-black text-white leading-none drop-shadow-[0_1px_2px_rgba(30,22,18,0.92)] tabular-nums shrink-0">
            {Math.round(safeHp)}
          </span>
        </div>
      </div>

      {/* 1 Slim Mana Bar directly below HP */}
      <div
        data-testid={tone === 'p1' ? 'bvn-mana-bar-p1' : 'bvn-mana-bar-p2'}
        title={ultiReady ? 'ULTI 100% sẵn sàng!' : `Mana: ${Math.round(safeMana)}%`}
        className={`w-[76%] h-1.5 sm:h-[7px] bg-[#FAF5EB]/90 rounded-full border-[1.5px] overflow-hidden ${
          flip ? 'ml-auto' : ''
        } ${
          ultiReady
            ? 'border-[#ECA43B] shadow-[0_0_8px_rgba(236,164,59,0.85)]'
            : 'border-[#3D352E]/85'
        }`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-200 ${flip ? 'ml-auto ' : ''}${
            ultiReady
              ? 'bg-gradient-to-r from-[#DE5D53] via-[#ECA43B] to-[#F4D06F]'
              : 'bg-gradient-to-r from-[#2A7BA0] via-[#4CA9D6] to-[#7DD3FC]'
          }`}
          style={{ width: `${safeMana}%` }}
        />
      </div>
    </div>
  );
}

function renderPromptContent(promptText) {
  const parts = String(promptText || '...').split(/(__{3,})/g);
  if (parts.length <= 1) return promptText;
  return parts.map((part, idx) =>
    /^_{3,}$/.test(part) ? (
      <span
        key={idx}
        className="inline-block mx-1 px-1.5 py-0.5 rounded-md bg-[#FDF4DC] border-b-2 border-[#DE5D53] text-[#9A4E16] font-mono font-black tracking-widest align-baseline"
      >
        ____
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function DockActionBar({ arena, myChar }) {
  const self = arena.selfPlayer;
  const selfMana = Math.max(0, Math.min(100, Number(self?.mana) || 0));
  const ultiReady = selfMana >= 100;
  const powerups = BATTLE_POWERUPS.filter(
    (pu) => !(pu.id === 'fifty_fifty' && arena.selectedMode === 'flash_match')
  );

  // Compact HiVocab Crayon support chips inside the unified warm-cream card
  return (
    <div
      data-testid="bvn-action-strip"
      className="flex items-center justify-center gap-1.5 pt-1.5 flex-wrap"
    >
      {ultiReady ? (
        <button
          type="button"
          data-testid="bvn-ulti-btn"
          onClick={() => arena.triggerUltimate(myChar.ultiName)}
          title={`Tung tuyệt chiêu: ${myChar.ultiName} (-45 HP, +200 điểm) [Phím U]`}
          className="px-focus bvn-ulti-ready-btn h-7 px-3 rounded-full border-2 border-[#3D352E] bg-gradient-to-r from-[#DE5D53] via-[#F0783C] to-[#ECA43B] text-white text-[10.5px] font-black cursor-pointer inline-flex items-center gap-1 leading-none"
        >
          <span>⚡ ULTI</span>
        </button>
      ) : (
        <span
          title="Trả lời đúng để nạp đầy 100% Mana và mở khóa Ulti!"
          className="h-6 px-2.5 rounded-full border-[1.5px] border-[#3D352E]/55 bg-white/75 text-[#3D352E] text-[10px] font-extrabold select-none inline-flex items-center gap-1 leading-none tabular-nums shadow-[0_1.5px_0px_rgba(61,53,46,0.2)]"
        >
          <span>⚡ Ulti</span>
          <span className="text-[#2A7BA0] font-black">{Math.round(selfMana)}%</span>
        </span>
      )}

      {powerups.map((pu) => {
        const count = self?.powerUps?.[pu.id] ?? 0;
        const disabled = count <= 0 || Boolean(arena.roundFeedback);
        const label = pu.id === 'fifty_fifty' ? '50/50' : pu.id === 'slow_audio' ? '0.75x' : 'x2';
        return (
          <button
            key={pu.id}
            type="button"
            disabled={disabled}
            onClick={() => arena.usePowerUp(pu.id)}
            title={pu.desc}
            className={`px-focus h-6 inline-flex items-center gap-1 px-2.5 rounded-full border-[1.5px] text-[10px] font-extrabold transition-all leading-none ${
              disabled
                ? 'bg-[#EFE7DA]/65 border-[#3D352E]/25 text-[#6E6259] cursor-not-allowed'
                : 'bg-white/78 hover:bg-[#FDF4DC]/92 border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0px_#3D352E] active:translate-y-[1px] cursor-pointer'
            }`}
          >
            <span>{label}</span>
            <span className="text-[9.5px] font-black text-[#DE5D53]">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

function SpeedOrAudioRound({ arena, myChar, disabledByPause }) {
  const q = arena.question;
  const feedback = arena.roundFeedback;
  const options = q?.options || [];
  const promptText = q?.promptTitle || '...';
  const isExtraLongPrompt = promptText.length > 88;
  const isMediumPrompt = promptText.length > 48;
  const subtitleText =
    q?.promptSubtitle && q.promptSubtitle !== 'Chọn từ tiếng Anh tương ứng' ? q.promptSubtitle : '';

  const keyStateRef = useRef(null);
  keyStateRef.current = {
    arena,
    disabledByPause,
    feedback,
    ultiName: myChar.ultiName,
    options,
  };

  useEffect(() => {
    const onKey = (e) => {
      const st = keyStateRef.current;
      if (!st || st.disabledByPause) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if ((e.key === 'u' || e.key === 'U' || e.key === 'r' || e.key === 'R') && (st.arena.selfPlayer?.mana || 0) >= 100) {
        e.preventDefault();
        st.arena.triggerUltimate(st.ultiName);
        return;
      }
      if (e.code === 'Space' && (st.arena.question?.audioWord || st.arena.question?.kind === 'audio_to_word')) {
        e.preventDefault();
        st.arena.speakWord(st.arena.question.audioWord, 0.9);
        return;
      }
      if (!st.feedback) {
        if (e.key === 'q' || e.key === 'Q') {
          if ((st.arena.selfPlayer?.powerUps?.fifty_fifty || 0) > 0) {
            e.preventDefault();
            st.arena.usePowerUp('fifty_fifty');
            return;
          }
        }
        if (e.key === 'w' || e.key === 'W') {
          if ((st.arena.selfPlayer?.powerUps?.slow_audio || 0) > 0) {
            e.preventDefault();
            st.arena.usePowerUp('slow_audio');
            return;
          }
        }
        if (e.key === 'e' || e.key === 'E') {
          if ((st.arena.selfPlayer?.powerUps?.double_strike || 0) > 0) {
            e.preventDefault();
            st.arena.usePowerUp('double_strike');
            return;
          }
        }
      }
      if (st.feedback) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx !== -1 && st.options[idx] && !st.arena.eliminatedOptions.includes(st.options[idx])) {
        e.preventDefault();
        st.arena.submitAnswer(st.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="space-y-1.5">
      {/* Compact Translucent Frosted Question Box — crisp dark text, subtle arena peek-through */}
      <div
        className="rounded-2xl border-[1.5px] border-[#3D352E]/35 px-2.5 py-1.5"
        style={{ backgroundColor: 'rgba(255, 253, 246, 0.76)' }}
      >
        <div className="text-center space-y-0.5">
          {subtitleText && (
            <p className="text-[10.5px] sm:text-[11px] font-bold text-[#6E6259] leading-tight whitespace-normal break-words">
              {subtitleText}
            </p>
          )}
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {(q?.audioWord || q?.kind === 'audio_to_word') && (
              <button
                type="button"
                onClick={() => arena.speakWord(q.audioWord, 0.9)}
                className="px-2 py-0.5 rounded-full bg-[#EAF4FB] hover:bg-[#D8ECFA] border-[1.5px] border-[#3D352E] shadow-[0_1.5px_0_#3D352E] text-[#226493] inline-flex items-center gap-1 text-[10.5px] font-black cursor-pointer shrink-0 active:translate-y-[1px]"
                title="Nghe phát âm"
              >
                <Volume2 className="w-3 h-3" />
                <span>Nghe</span>
              </button>
            )}
            <h2
              className={`text-[#3D352E] whitespace-normal break-words ${
                isExtraLongPrompt
                  ? 'text-[12px] sm:text-[13.5px] leading-snug font-extrabold'
                  : isMediumPrompt
                    ? 'text-[13px] sm:text-[15px] leading-snug font-black'
                    : 'text-[15px] sm:text-lg leading-tight font-black'
              }`}
            >
              {renderPromptContent(promptText)}
            </h2>
          </div>
        </div>
      </div>

      {/* ALWAYS 2x2 Tactile Crayon Answer Grid on BOTH mobile & desktop! */}
      <div
        className="grid grid-cols-2 gap-1.5"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
      >
        {options.map((opt, idx) => {
          const isEliminated = arena.eliminatedOptions.includes(opt);
          const isCorrectChoice =
            feedback &&
            String(opt).trim().toLowerCase() === String(feedback.correctAnswer || '').trim().toLowerCase();

          let btnCls =
            'bg-[#FFFDF7]/78 hover:bg-[#FDF4DC]/92 border-2 border-[#3D352E] text-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:-translate-y-[1px] active:translate-y-[1px] active:shadow-[0_1px_0px_#3D352E]';
          if (isEliminated) {
            btnCls =
              'bg-[#EFE7DA]/55 border-[1.5px] border-[#3D352E]/25 text-[#8A7E72] opacity-50 cursor-not-allowed line-through';
          } else if (feedback) {
            if (isCorrectChoice) {
              btnCls =
                'bg-[#EAF3E7]/95 border-2 border-[#557A46] text-[#2C4F20] shadow-[0_2px_0px_#557A46]';
            } else {
              btnCls = 'bg-[#FAF5EB]/70 border-[1.5px] border-[#3D352E]/25 text-[#786F66]';
            }
          }

          return (
            <button
              key={`${idx}-${opt}`}
              type="button"
              disabled={Boolean(feedback) || isEliminated}
              onClick={() => arena.submitAnswer(opt)}
              className={`px-focus touch-manipulation rounded-2xl px-2 sm:px-2.5 py-1.5 min-h-[44px] sm:min-h-[44px] text-left flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${btnCls}`}
            >
              <span className="w-5 h-5 rounded-full bg-[#FAF5EB] border-[1.5px] border-[#3D352E]/70 text-[#3D352E] text-[10px] font-black flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <span className="font-extrabold text-[11px] sm:text-[13px] leading-tight sm:leading-snug whitespace-normal break-words flex-1">
                {opt}
              </span>
              {feedback && isCorrectChoice && <CheckCircle2 className="w-3.5 h-3.5 text-[#557A46] shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WordDuelRound({ arena, disabledByPause }) {
  const q = arena.question;
  const feedback = arena.roundFeedback;
  const activeMask = arena.wordDuelMask || q?.pattern || '';
  const patternChars = String(activeMask).split('');
  const guessedSet = new Set(arena.wordDuelGuessed || []);
  const targetChars = feedback?.correctAnswer ? String(feedback.correctAnswer).toUpperCase().split('') : null;

  const keyStateRef = useRef(null);
  keyStateRef.current = {
    feedback,
    disabledByPause,
    guessedSet,
    submitWordDuelLetter: arena.submitWordDuelLetter,
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const st = keyStateRef.current;
      if (!st || st.feedback || st.disabledByPause) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const letter = normalizeHangmanChar(e.key);
      if (letter && !st.guessedSet.has(letter)) {
        e.preventDefault();
        st.submitWordDuelLetter(letter);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-1.5">
      <div
        className="rounded-2xl border-[1.5px] border-[#3D352E]/35 px-2.5 py-1.5 space-y-1.5 text-[#3D352E]"
        style={{ backgroundColor: 'rgba(255, 253, 246, 0.76)' }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[13px] sm:text-base font-black leading-snug whitespace-normal break-words text-[#3D352E]">
              {q?.meaning || '...'}
            </h2>
            {q?.phonetic && (
              <p className="mt-0.5 text-[10.5px] font-bold text-[#6E6259]">{q.phonetic}</p>
            )}
          </div>
          <span className="text-[10px] font-black shrink-0 px-2 py-0.5 rounded-full bg-[#FDF4DC] border border-[#3D352E]/50 text-[#DE5D53]">
            {q?.letterCount || patternChars.length} chữ
          </span>
        </div>

        <div className="flex flex-wrap justify-center gap-1">
          {(targetChars || patternChars).map((ch, idx) => {
            const revealed = Boolean(targetChars);
            const showChar = revealed ? ch : ch === '_' ? '' : ch;
            return (
              <div
                key={idx}
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg border-2 flex items-center justify-center font-mono text-xs sm:text-sm font-black ${
                  revealed
                    ? 'border-[#557A46] bg-[#EAF3E7] text-[#2C4F20]'
                    : showChar
                      ? 'border-[#3D352E] bg-[#FDF4DC] text-[#3D352E]'
                      : 'border-[#3D352E]/55 bg-white text-[#786F66]'
                }`}
              >
                {showChar}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Crayon QWERTY Keyboard */}
      <div className="space-y-1">
        {QWERTY_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-0.5 sm:gap-1">
            {row.map((letter) => {
              const used = guessedSet.has(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={Boolean(feedback) || used}
                  onClick={() => arena.submitWordDuelLetter(letter)}
                  className={`px-focus flex-1 max-w-[36px] h-9 sm:h-8 rounded-lg font-mono font-black text-xs sm:text-[11px] border-[1.5px] transition-all cursor-pointer ${
                    used
                      ? 'bg-[#EFE7DA]/65 border-[#3D352E]/20 text-[#9A8F82] cursor-default'
                      : 'bg-[#FFFDF7]/78 hover:bg-[#FDF4DC]/92 border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E] active:translate-y-[1px]'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function FlashMatchRound({ arena }) {
  const q = arena.question;
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [wrongPair, setWrongPair] = useState(null);
  const matchedSet = new Set(arena.flashMatchedIds || []);
  const matchedPairCount = (q?.leftCards || []).filter((c) => matchedSet.has(c.cardId || c.pairId)).length;

  useEffect(() => {
    setSelectedLeft(null);
    setWrongPair(null);
  }, [arena.currentRound]);

  const handlePickRight = (rightId) => {
    if (!selectedLeft || matchedSet.has(rightId) || arena.roundFeedback) return;
    if (arena.isSolo && selectedLeft !== rightId) {
      setWrongPair({ left: selectedLeft, right: rightId });
      setTimeout(() => setWrongPair(null), 450);
    }
    arena.submitFlashMatchPair(selectedLeft, rightId);
    setSelectedLeft(null);
  };

  return (
    <div className="text-[#3D352E] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-black px-2.5 py-0.5 rounded-full bg-[#FFFDF7]/80 border-[1.5px] border-[#3D352E]/55 text-[#3D352E]">
          Đợt {arena.currentRound + 1}/{arena.totalRounds} · {matchedPairCount}/{q?.pairCount || 6} cặp
        </span>
        {arena.doubleStrikeActive && (
          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#ECA43B] border border-[#3D352E] text-[#3D352E]">
            x2 Đòn
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {(q?.leftCards || []).map((card) => {
            const cardKey = card.cardId || card.pairId;
            const matched = matchedSet.has(cardKey);
            const active = selectedLeft === cardKey;
            const isWrong = wrongPair?.left === cardKey;
            return (
              <button
                key={cardKey}
                type="button"
                disabled={matched || Boolean(arena.roundFeedback)}
                onClick={() => setSelectedLeft(cardKey)}
                className={`px-focus w-full rounded-xl px-2 py-1.5 border-[1.5px] text-left transition-all cursor-pointer ${
                  matched
                    ? 'bg-[#EAF3E7]/75 border-[#557A46]/40 text-[#557A46] opacity-55 cursor-default'
                    : isWrong
                      ? 'bg-[#FFF0EE] border-[#DE5D53] text-[#A93630]'
                      : active
                        ? 'bg-[#ECA43B] border-[#3D352E] text-[#3D352E] shadow-[0_2px_0_#3D352E]'
                        : 'bg-[#FFFDF7]/78 hover:bg-[#FDF4DC]/92 border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E]'
                }`}
              >
                <span className="font-extrabold text-[11px] whitespace-normal break-words leading-tight block">
                  {card.text}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {(q?.rightCards || []).map((card) => {
            const cardKey = card.cardId || card.pairId;
            const matched = matchedSet.has(cardKey);
            const isWrong = wrongPair?.right === cardKey;
            return (
              <button
                key={cardKey}
                type="button"
                disabled={matched || Boolean(arena.roundFeedback)}
                onClick={() => handlePickRight(cardKey)}
                className={`px-focus w-full rounded-xl px-2 py-1.5 border-[1.5px] text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                  matched
                    ? 'bg-[#EAF3E7]/75 border-[#557A46]/40 text-[#557A46] opacity-55 cursor-default'
                    : isWrong
                      ? 'bg-[#FFF0EE] border-[#DE5D53] text-[#A93630]'
                      : selectedLeft
                        ? 'bg-[#FFFDF7]/80 hover:bg-[#EAF3E7]/92 border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E]'
                        : 'bg-[#FFFDF7]/75 border-[#3D352E]/50 text-[#3D352E]'
                }`}
              >
                <span className="font-extrabold text-[11px] whitespace-normal break-words leading-tight">
                  {card.text}
                </span>
                {matched && <CheckCircle2 className="w-3 h-3 text-[#557A46] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function BattleMatchArena({
  arena,
  feel,
  selectedCharacter,
  selectedStage,
  usePersistentStage = false,
  resultOverlay = null,
}) {
  const [pauseOpen, setPauseOpen] = useState(false);
  const isFinished = arena.phase === 'finished';

  const modeMeta = getModeMeta(arena.selectedMode);
  const self = arena.selfPlayer;
  const opp = arena.oppPlayer;
  const timeSec = Math.max(0, Math.ceil((arena.timeLeftMs || 0) / 1000));
  const timePct = Math.max(
    0,
    Math.min(100, Math.round(((arena.timeLeftMs || 0) / (modeMeta.roundTimeMs || 12000)) * 100))
  );
  const isBotOpp =
    !opp ||
    arena.matchType === 'bot' ||
    String(opp?.userId || '').startsWith('bot:') ||
    /churbito|bot/i.test(opp?.displayName || '');

  const myChar = getCharacterById(self?.characterId || selectedCharacter?.id);
  const oppChar = opp?.characterId
    ? getCharacterById(opp.characterId)
    : getOpponentCharacter(myChar.id, isBotOpp, opp?.userId || opp?.displayName);
  const activeStage = getStageById(arena.roomStageId || selectedStage?.id);

  useEffect(() => {
    if (isFinished) {
      setPauseOpen(false);
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPauseOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFinished]);

  const is3DMode = (feel?.graphicsMode || '3d') !== '2d';
  const pingMs = arena.pingMs;
  const pingTone =
    arena.wsStatus === 'reconnecting'
      ? 'bg-[#DE5D53] animate-pulse'
      : pingMs == null
        ? 'bg-[#94A3B8]'
        : pingMs < 120
          ? 'bg-[#22C55E]'
          : pingMs < 280
            ? 'bg-[#F59E0B]'
            : 'bg-[#EF4444]';

  return (
    <div
      className={
        is3DMode
          ? `relative z-10 h-[100dvh] w-full overflow-hidden ${usePersistentStage ? 'bg-transparent' : 'bg-[#FAF5EB]'} font-['Quicksand',sans-serif]`
          : "h-[100dvh] w-full flex flex-col overflow-hidden bg-[#FAF5EB] font-['Quicksand',sans-serif]"
      }
    >
      {/* FULL-VIEWPORT 3D STAGE OR FLUID TOP 2D STAGE (skipped when hosted persistently by PageArena!) */}
      <section
        data-testid="bvn-stage-section"
        className={
          is3DMode
            ? 'absolute inset-0 w-full h-full overflow-hidden select-none'
            : 'relative flex-1 min-h-[34dvh] sm:min-h-[42dvh] w-full overflow-hidden select-none'
        }
      >
        {(!is3DMode || !usePersistentStage) && (
          <ArenaStageCanvas
            graphicsMode={feel?.graphicsMode || '3d'}
            graphicsQuality={feel?.graphicsQuality}
            p1Id={myChar.id}
            p2Id={oppChar.id}
            stageId={activeStage.id}
            combatEvent={arena.combatEvent}
            comboCount={self?.combo || 0}
            p1Mana={self?.mana ?? 0}
            p2Mana={opp?.mana ?? 0}
            doubleStrikeActive={arena.doubleStrikeActive}
            reduceShake={feel?.reduceShake}
            reduceFlash={feel?.reduceFlash}
          />
        )}

        {/* Minimalist Crayon Top HUD: 1 Bold HP Bar + 1 Slim Mana Bar per side + Center Countdown Timer */}
        <header className="absolute top-0 inset-x-0 z-20 px-2 sm:px-6 pt-2 sm:pt-2.5 pointer-events-none pwa-safe-top">
          <div className="max-w-3xl mx-auto flex items-start gap-1.5 sm:gap-3 pointer-events-auto">
            <div className="flex-1 min-w-0">
              <BvnHpAndManaBar
                hp={self?.hp ?? BATTLE_START_HP}
                maxHp={self?.maxHp || BATTLE_START_HP}
                mana={self?.mana ?? 0}
                label={self?.displayName || myChar.shortName}
                tone="p1"
              />
            </div>

            <div className="shrink-0 flex flex-col items-center gap-0.5">
              <div
                className={`min-w-[44px] sm:min-w-[52px] h-7 sm:h-8 px-2 rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center ${
                  timeSec <= 3
                    ? 'bg-[#DE5D53] text-white animate-pulse'
                    : 'bg-white/95 text-[#3D352E]'
                }`}
              >
                <span className="text-xs sm:text-sm leading-none font-black tabular-nums">
                  {timeSec}s
                </span>
              </div>
              {!arena.isSolo && (
                <div
                  title={
                    arena.wsStatus === 'reconnecting'
                      ? 'Đang kết nối lại máy chủ...'
                      : pingMs != null
                        ? `Độ trễ mạng: ${pingMs}ms`
                        : 'Đang đo độ trễ...'
                  }
                  className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-white/85 border border-[#3D352E]/40 text-[9px] font-black text-[#3D352E] leading-none"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${pingTone}`} />
                  <span className="tabular-nums">
                    {arena.wsStatus === 'reconnecting'
                      ? 'Nối lại...'
                      : pingMs != null
                        ? `${pingMs}ms`
                        : 'Live'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <BvnHpAndManaBar
                hp={opp ? opp.hp ?? BATTLE_START_HP : arena.soloEnemyHp ?? BATTLE_START_HP}
                maxHp={opp?.maxHp || BATTLE_START_HP}
                mana={opp?.mana ?? 0}
                label={opp ? opp.displayName || oppChar.shortName : oppChar.shortName}
                tone="p2"
                flip
              />
            </div>

            {!isFinished && (
              <button
                type="button"
                onClick={() => setPauseOpen(true)}
                aria-label="Mở menu tạm dừng và cài đặt"
                title="Tạm dừng & Cài đặt (Esc)"
                className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer active:translate-y-[1px]"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* BVN Anime Fighting Arcade Combo Counter (x2 / x3 / x4+ — sleek skewed metallic HUD) */}
        {(self?.combo || 0) >= 1 && (() => {
          const chain = getComboChainMeta(self.combo, arena.selectedMode);
          const isOverdrive = chain.tier >= 4;
          const isSuper = chain.tier >= 3 && !isOverdrive;
          const isChain = chain.tier === 2;
          const barGradient = isOverdrive
            ? 'linear-gradient(135deg, #EF4444 0%, #F97316 55%, #FDE047 100%)'
            : isSuper
              ? 'linear-gradient(135deg, #F97316 0%, #FACC15 100%)'
              : isChain
                ? 'linear-gradient(135deg, #38BDF8 0%, #FDE047 100%)'
                : 'linear-gradient(135deg, #E2E8F0 0%, #93C5FD 100%)';
          const borderHex = isOverdrive
            ? '#F97316'
            : isSuper
              ? '#FACC15'
              : isChain
                ? '#38BDF8'
                : '#94A3B8';
          const tierTag = isOverdrive
            ? 'OVERDRIVE'
            : isSuper
              ? 'SUPER CHAIN'
              : isChain
                ? 'COMBO'
                : 'HIT';

          return (
            <div
              key={`hits-${self.combo}`}
              data-testid="bvn-combo-hud"
              className="bvn-hits-pop absolute top-14 sm:top-16 left-2 sm:left-6 z-20 pointer-events-none select-none"
            >
              <div
                className="bvn-arcade-plate relative pl-3.5 pr-4 py-1.5 bg-[#0B0E14]/92 border-y-2"
                style={{
                  borderColor: borderHex,
                  boxShadow: `0 4px 16px rgba(11, 14, 20, 0.48), inset 4px 0 0 ${borderHex}`,
                }}
              >
                <div className="flex items-baseline gap-1.5">
                  <span
                    className="font-bvn italic font-black text-2xl sm:text-3xl leading-none tracking-tight"
                    style={{
                      backgroundImage: barGradient,
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      color: 'transparent',
                      filter: 'drop-shadow(0 2px 0 #05070B)',
                    }}
                  >
                    {chain.label}
                  </span>
                  <div className="flex flex-col leading-none">
                    <span
                      className="font-bvn italic font-extrabold text-[10px] sm:text-[11px] tracking-[0.12em] uppercase"
                      style={{ color: borderHex }}
                    >
                      {tierTag}
                    </span>
                    <span className="text-[9.5px] sm:text-[10.5px] font-black text-white/90 tabular-nums mt-0.5">
                      {self.combo} HITS · ×{chain.damageMultiplier.toFixed(1)}
                    </span>
                  </div>
                </div>
                <div className="mt-1 h-[3px] w-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min(100, 28 + self.combo * 16)}%`,
                      backgroundImage: barGradient,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {(opp?.combo || 0) >= 2 && (() => {
          const oppChain = getComboChainMeta(opp.combo, arena.selectedMode);
          return (
            <div
              key={`opp-hits-${opp.combo}`}
              className="bvn-hits-pop absolute top-14 sm:top-16 right-2 sm:right-6 z-20 pointer-events-none select-none text-right"
            >
              <div
                className="bvn-arcade-plate-rtl relative pl-4 pr-3.5 py-1 bg-[#1A090B]/92 border-y-2 border-[#EF4444]"
                style={{
                  boxShadow: '0 4px 14px rgba(127, 29, 29, 0.45), inset -4px 0 0 #EF4444',
                }}
              >
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="font-bvn italic font-extrabold text-[9.5px] sm:text-[10px] tracking-[0.1em] text-[#FCA5A5] uppercase">
                    RIVAL
                  </span>
                  <span
                    className="font-bvn italic font-black text-lg sm:text-2xl leading-none"
                    style={{
                      backgroundImage: 'linear-gradient(135deg, #FCA5A5 0%, #EF4444 65%, #F97316 100%)',
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      color: 'transparent',
                      filter: 'drop-shadow(0 2px 0 #090506)',
                    }}
                  >
                    {oppChain.label}
                  </span>
                </div>
                <div className="text-[9px] font-black text-white/85 tabular-nums">
                  DMG ×{oppChain.damageMultiplier.toFixed(1)}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Arcade Floating Damage / Critical / Powerup Popups (upper stage zone, zero overlap with quiz dock) */}
        {Array.isArray(arena.floatingEvents) && arena.floatingEvents.length > 0 && (
          <div className="absolute inset-x-0 top-[24%] sm:top-[22%] z-20 pointer-events-none select-none">
            {arena.floatingEvents.map((ev, idx) => {
              const isSelfSide = ev.side === 'self';
              const isHealOrBuff = ev.tone === 'buff' || ev.tone === 'heal';
              const isSelfDmg = ev.tone === 'selfDmg';
              const isBigHit = /-\s*(2\d|[3-9]\d|\d{3})|ULTI|CRIT/i.test(String(ev.text || ''));
              const colorStyle = isHealOrBuff
                ? { color: '#38BDF8', textShadow: '0 2px 0 #0B0E14, 0 0 12px rgba(56,189,248,0.75)' }
                : isSelfDmg
                  ? { color: '#FB7185', textShadow: '0 2px 0 #0B0E14, 0 0 10px rgba(244,63,94,0.65)' }
                  : isBigHit
                    ? { color: '#FDE047', textShadow: '0 3px 0 #7C2D12, 0 0 16px rgba(249,115,22,0.85)' }
                    : { color: '#FFFFFF', textShadow: '0 2px 0 #0B0E14, 0 0 10px rgba(245,158,11,0.7)' };

              return (
                <div
                  key={ev.id}
                  className="bvn-dmg-float absolute"
                  style={{
                    left: isSelfSide ? '24%' : '74%',
                    top: `${(idx % 3) * 18}px`,
                    transform: 'translateX(-50%)',
                  }}
                >
                  <span
                    className={`font-bvn italic font-black tracking-tight whitespace-nowrap ${
                      isBigHit ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'
                    }`}
                    style={colorStyle}
                  >
                    {ev.text}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {arena.activeEmotes.self && (
          <div className="absolute bottom-14 left-10 bg-white text-[#3D352E] border-2 border-[#3D352E] rounded-2xl px-2 py-0.5 text-base shadow-[0_2px_0_#3D352E] animate-bounce z-20 pointer-events-none">
            {BATTLE_EMOTES.find((e) => e.id === arena.activeEmotes.self.emote)?.emoji}
          </div>
        )}
        {arena.activeEmotes.opp && (
          <div className="absolute bottom-14 right-10 bg-white text-[#3D352E] border-2 border-[#3D352E] rounded-2xl px-2 py-0.5 text-base shadow-[0_2px_0_#3D352E] animate-bounce z-20 pointer-events-none">
            {BATTLE_EMOTES.find((e) => e.id === arena.activeEmotes.opp.emote)?.emoji}
          </div>
        )}

      </section>

      {/* UNIFIED COMPACT WARM CREAM-YELLOW FROSTED CRAYON QUIZ POP-UP AT BOTTOM (hidden once match ends so live 3D map frames Result Overlay) */}
      {!isFinished && (
      <section
        data-testid="bvn-quiz-dock"
        className={
          is3DMode
            ? 'absolute inset-x-0 bottom-0 z-20 px-2 sm:px-4 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pointer-events-none'
            : 'shrink-0 max-h-[56dvh] sm:max-h-[52dvh] overflow-y-auto bg-[#FAF5EB] border-t-2 border-[#3D352E] px-2.5 sm:px-5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]'
        }
      >
        <div
          style={
            is3DMode
              ? {
                  backgroundColor: 'rgba(250, 245, 235, 0.54)',
                  backdropFilter: 'blur(2.5px)',
                  WebkitBackdropFilter: 'blur(2.5px)',
                }
              : undefined
          }
          className={
            is3DMode
              ? `pointer-events-auto max-w-[460px] w-full mx-auto ${
                  arena.selectedMode === 'flash_match' || arena.selectedMode === 'word_duel'
                    ? 'max-h-[50dvh]'
                    : 'max-h-[44dvh]'
                } overflow-y-auto overscroll-contain rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E,0_12px_28px_rgba(61,53,46,0.22)] px-2.5 sm:px-3 pt-2 pb-2`
              : 'max-w-[500px] w-full mx-auto overscroll-contain'
          }
        >
          <div className="min-w-0">
            {arena.selectedMode === 'word_duel' ? (
              <WordDuelRound arena={arena} disabledByPause={pauseOpen} />
            ) : arena.selectedMode === 'flash_match' ? (
              <FlashMatchRound arena={arena} />
            ) : (
              <SpeedOrAudioRound arena={arena} myChar={myChar} disabledByPause={pauseOpen} />
            )}
          </div>

          {/* Slim golden-terracotta countdown bar along bottom of pop-up */}
          <div className="mt-1.5 h-1.5 w-full bg-[#3D352E]/15 rounded-full overflow-hidden border border-[#3D352E]/30">
            <div
              className={`h-full transition-all duration-100 rounded-full ${
                timeSec <= 3 ? 'bg-[#DE5D53]' : timeSec <= 5 ? 'bg-[#F0783C]' : 'bg-[#ECA43B]'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          <DockActionBar arena={arena} myChar={myChar} />
        </div>
      </section>
      )}

      {/* Centered In-Game Victory/Defeat Result Pop-up floating over live 3D Stage */}
      {resultOverlay}

      {/* Pause & Settings Modal (Official HiVocab Crayon One UI) */}
      {!isFinished && pauseOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu tạm dừng trận đấu"
          className="fixed inset-0 z-50 bg-[#3D352E]/50 backdrop-blur-[4px] flex items-center justify-center p-4"
        >
          <CrayonCard
            variant="elevated"
            padding="lg"
            className="w-full max-w-sm bg-[#FAF5EB] space-y-4"
            style={{ backgroundColor: '#FAF5EB' }}
          >
            <div className="flex items-center justify-between border-b-2 border-[#E5D8CD] pb-2.5">
              <h3 className="font-crayon text-base font-extrabold text-[#3D352E]">
                Tạm dừng &amp; Cài đặt
              </h3>
              <button
                type="button"
                onClick={() => setPauseOpen(false)}
                aria-label="Đóng menu tạm dừng"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#FAEBE1] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {feel && (
              <CrayonCard variant="compact" padding="sm" className="space-y-3 text-xs font-extrabold text-[#3D352E]">
                <div className="flex items-center justify-between gap-3">
                  <span>Âm lượng SFX ({Math.round(feel.sfxVolume * 100)}%)</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(feel.sfxVolume * 100)}
                    onChange={(e) => feel.setSfxVolume(Number(e.target.value) / 100)}
                    aria-label="Âm lượng hiệu ứng SFX"
                    className="w-28 accent-[#557A46] cursor-pointer"
                  />
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Giảm rung màn hình</span>
                  <input
                    type="checkbox"
                    checked={feel.reduceShake}
                    onChange={(e) => feel.setReduceShake(e.target.checked)}
                    className="w-4 h-4 accent-[#557A46]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Giảm chớp sáng</span>
                  <input
                    type="checkbox"
                    checked={feel.reduceFlash}
                    onChange={(e) => feel.setReduceFlash(e.target.checked)}
                    className="w-4 h-4 accent-[#557A46]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5D8CD]">
                  <span>Chế độ đồ họa</span>
                  <div className="inline-flex rounded-full overflow-hidden border-2 border-[#3D352E]">
                    <button
                      type="button"
                      onClick={() => feel.setGraphicsMode?.('3d')}
                      className={`px-3 py-1 text-[11px] font-black cursor-pointer ${
                        is3DMode ? 'bg-[#557A46] text-white' : 'bg-white text-[#6E6259]'
                      }`}
                    >
                      3D Toon
                    </button>
                    <button
                      type="button"
                      onClick={() => feel.setGraphicsMode?.('2d')}
                      className={`px-3 py-1 text-[11px] font-black cursor-pointer ${
                        !is3DMode ? 'bg-[#3D352E] text-white' : 'bg-white text-[#6E6259]'
                      }`}
                    >
                      2D BVN
                    </button>
                  </div>
                </div>
              </CrayonCard>
            )}

            <div className="flex gap-2.5">
              <CrayonButton variant="primary" size="sm" onClick={() => setPauseOpen(false)} className="flex-1">
                Tiếp tục chiến đấu
              </CrayonButton>
              <CrayonButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPauseOpen(false);
                  arena.leaveMatch();
                }}
              >
                Rời trận
              </CrayonButton>
            </div>
          </CrayonCard>
        </div>
      )}
    </div>
  );
}
