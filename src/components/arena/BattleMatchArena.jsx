// src/components/arena/BattleMatchArena.jsx
// Full-viewport HiVocab Crayon One UI 3D/2D Battle Arena:
// - Minimalist Crayon Top HUD: 1 Bold HP Bar + 1 Slim Mana Bar per side + Center Countdown Pill + Pause button
// - Unified Warm Cream-Yellow Translucent Crayon Quiz Pop-up (`max-w-[460px]`):
//   * Dedicated high-contrast warm ivory Question Card inside pop-up (always legible on EVERY 3D map!)
//   * ALWAYS 2x2 answer grid on BOTH mobile & desktop so mobile never stacks >50% screen height
//   * Full text wrapping (zero truncation) + compact Crayon support pills (Ulti, 50/50, 0.75x, x2) below answers
import React, { useEffect, useState } from 'react';
import { Volume2, CheckCircle2, XCircle, X, Pause } from 'lucide-react';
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
          className="h-6 px-2.5 rounded-full border-[1.5px] border-[#3D352E]/55 bg-white text-[#3D352E] text-[10px] font-extrabold select-none inline-flex items-center gap-1 leading-none tabular-nums shadow-[0_1.5px_0px_rgba(61,53,46,0.2)]"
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
                ? 'bg-[#EFE7DA] border-[#3D352E]/25 text-[#9A8F82] cursor-not-allowed'
                : 'bg-white hover:bg-[#FDF4DC] border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0px_#3D352E] active:translate-y-[1px] cursor-pointer'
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

  useEffect(() => {
    const onKey = (e) => {
      if (disabledByPause) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if ((e.key === 'u' || e.key === 'U') && (arena.selfPlayer?.mana || 0) >= 100) {
        e.preventDefault();
        arena.triggerUltimate(myChar.ultiName);
        return;
      }
      if (feedback) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx !== -1 && options[idx] && !arena.eliminatedOptions.includes(options[idx])) {
        e.preventDefault();
        arena.submitAnswer(options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [arena, disabledByPause, feedback, myChar.ultiName, options]);

  return (
    <div className="space-y-1.5">
      {/* Compact Warm White-Yellow Question Box — question only (zero meta clutter!) */}
      <div
        className="rounded-2xl border-[1.5px] border-[#3D352E]/30 px-2.5 py-1.5"
        style={{ backgroundColor: 'rgba(255, 253, 246, 0.94)' }}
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
            'bg-white/95 hover:bg-[#FDF4DC] border-2 border-[#3D352E] text-[#3D352E] shadow-[0_2px_0px_#3D352E] hover:-translate-y-[1px] active:translate-y-[1px] active:shadow-[0_1px_0px_#3D352E]';
          if (isEliminated) {
            btnCls =
              'bg-[#EFE7DA]/70 border-[1.5px] border-[#3D352E]/25 text-[#9A8F82] opacity-50 cursor-not-allowed line-through';
          } else if (feedback) {
            if (isCorrectChoice) {
              btnCls =
                'bg-[#EAF3E7] border-2 border-[#557A46] text-[#2C4F20] shadow-[0_2px_0px_#557A46]';
            } else {
              btnCls = 'bg-[#FAF5EB]/80 border-[1.5px] border-[#3D352E]/25 text-[#8A7E72]';
            }
          }

          return (
            <button
              key={`${idx}-${opt}`}
              type="button"
              disabled={Boolean(feedback) || isEliminated}
              onClick={() => arena.submitAnswer(opt)}
              className={`px-focus rounded-2xl px-2 sm:px-2.5 py-1.5 min-h-[36px] sm:min-h-[40px] text-left flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${btnCls}`}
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

  useEffect(() => {
    const onKeyDown = (e) => {
      if (feedback || disabledByPause) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      const letter = normalizeHangmanChar(e.key);
      if (letter && !guessedSet.has(letter)) {
        e.preventDefault();
        arena.submitWordDuelLetter(letter);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="space-y-1.5">
      <div
        className="rounded-2xl border-[1.5px] border-[#3D352E]/30 px-2.5 py-1.5 space-y-1.5 text-[#3D352E]"
        style={{ backgroundColor: 'rgba(255, 253, 246, 0.94)' }}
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
                  className={`px-focus flex-1 max-w-[32px] h-7 rounded-lg font-mono font-black text-[11px] border-[1.5px] transition-all cursor-pointer ${
                    used
                      ? 'bg-[#EFE7DA] border-[#3D352E]/20 text-[#A89E92] cursor-default'
                      : 'bg-white hover:bg-[#FDF4DC] border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E] active:translate-y-[1px]'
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

  useEffect(() => {
    setSelectedLeft(null);
    setWrongPair(null);
  }, [arena.currentRound]);

  const handlePickRight = (rightPairId) => {
    if (!selectedLeft || matchedSet.has(rightPairId) || arena.roundFeedback) return;
    if (selectedLeft !== rightPairId) {
      setWrongPair({ left: selectedLeft, right: rightPairId });
      setTimeout(() => setWrongPair(null), 450);
    }
    arena.submitFlashMatchPair(selectedLeft, rightPairId);
    setSelectedLeft(null);
  };

  return (
    <div className="text-[#3D352E] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-black px-2.5 py-0.5 rounded-full bg-[#FFFDF7] border-[1.5px] border-[#3D352E]/55 text-[#3D352E]">
          Đợt {arena.currentRound + 1}/{arena.totalRounds} · {matchedSet.size}/{q?.pairCount || 6} cặp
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
            const matched = matchedSet.has(card.pairId);
            const active = selectedLeft === card.pairId;
            const isWrong = wrongPair?.left === card.pairId;
            return (
              <button
                key={card.pairId}
                type="button"
                disabled={matched || Boolean(arena.roundFeedback)}
                onClick={() => setSelectedLeft(card.pairId)}
                className={`px-focus w-full rounded-xl px-2 py-1.5 border-[1.5px] text-left transition-all cursor-pointer ${
                  matched
                    ? 'bg-[#EAF3E7]/75 border-[#557A46]/40 text-[#557A46] opacity-55 cursor-default'
                    : isWrong
                      ? 'bg-[#FFF0EE] border-[#DE5D53] text-[#A93630]'
                      : active
                        ? 'bg-[#ECA43B] border-[#3D352E] text-[#3D352E] shadow-[0_2px_0_#3D352E]'
                        : 'bg-white hover:bg-[#FDF4DC] border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E]'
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
            const matched = matchedSet.has(card.pairId);
            const isWrong = wrongPair?.right === card.pairId;
            return (
              <button
                key={card.pairId}
                type="button"
                disabled={matched || Boolean(arena.roundFeedback)}
                onClick={() => handlePickRight(card.pairId)}
                className={`px-focus w-full rounded-xl px-2 py-1.5 border-[1.5px] text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                  matched
                    ? 'bg-[#EAF3E7]/75 border-[#557A46]/40 text-[#557A46] opacity-55 cursor-default'
                    : isWrong
                      ? 'bg-[#FFF0EE] border-[#DE5D53] text-[#A93630]'
                      : selectedLeft
                        ? 'bg-white hover:bg-[#EAF3E7] border-[#3D352E] text-[#3D352E] shadow-[0_1.5px_0_#3D352E]'
                        : 'bg-[#FFFDF7] border-[#3D352E]/50 text-[#3D352E]'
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
}) {
  const [pauseOpen, setPauseOpen] = useState(false);

  const modeMeta = getModeMeta(arena.selectedMode);
  const self = arena.selfPlayer;
  const opp = arena.oppPlayer;
  const matchSec = Math.max(0, Math.ceil((arena.matchTimeLeftMs ?? 60000) / 1000));
  const matchClockText = `${Math.floor(matchSec / 60)}:${String(matchSec % 60).padStart(2, '0')}`;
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
  const activeStage = getStageById(selectedStage?.id);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPauseOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const is3DMode = (feel?.graphicsMode || '3d') !== '2d';

  return (
    <div
      className={
        is3DMode
          ? "relative h-[100dvh] w-full overflow-hidden bg-[#FAF5EB] font-['Quicksand',sans-serif]"
          : "h-[100dvh] w-full flex flex-col overflow-hidden bg-[#FAF5EB] font-['Quicksand',sans-serif]"
      }
    >
      {/* FULL-VIEWPORT 3D STAGE OR FLUID TOP 2D STAGE */}
      <section
        data-testid="bvn-stage-section"
        className={
          is3DMode
            ? 'absolute inset-0 w-full h-full overflow-hidden select-none'
            : 'relative flex-1 min-h-[34dvh] sm:min-h-[42dvh] w-full overflow-hidden select-none'
        }
      >
        <ArenaStageCanvas
          graphicsMode={feel?.graphicsMode || '3d'}
          p1Id={myChar.id}
          p2Id={oppChar.id}
          stageId={activeStage.id}
          combatEvent={arena.combatEvent}
          comboCount={self?.combo || 0}
          doubleStrikeActive={arena.doubleStrikeActive}
          reduceShake={feel?.reduceShake}
          reduceFlash={feel?.reduceFlash}
        />

        {/* Minimalist Crayon Top HUD: 1 Bold HP Bar + 1 Slim Mana Bar per side + Center Countdown Timer */}
        <header className="absolute top-0 inset-x-0 z-20 px-2 sm:px-6 pt-2 sm:pt-2.5 pointer-events-none">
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

            <div className="shrink-0 flex flex-col items-center">
              <div
                title={`Thời gian trận đấu còn lại: ${matchClockText} (câu này: ${timeSec}s)`}
                className={`min-w-[50px] sm:min-w-[58px] h-7 sm:h-8 px-2.5 rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center ${
                  matchSec <= 10
                    ? 'bg-[#DE5D53] text-white animate-pulse'
                    : 'bg-white/95 text-[#3D352E]'
                }`}
              >
                <span className="text-xs sm:text-sm leading-none font-black tabular-nums">
                  {matchClockText}
                </span>
              </div>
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

            <button
              type="button"
              onClick={() => setPauseOpen(true)}
              aria-label="Mở menu tạm dừng và cài đặt"
              title="Tạm dừng & Cài đặt (Esc)"
              className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[#3D352E] inline-flex items-center justify-center cursor-pointer active:translate-y-[1px]"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Escalating Combo Chain Badge (Crayon Style) */}
        {(self?.combo || 0) >= 1 && (() => {
          const chain = getComboChainMeta(self.combo, arena.selectedMode);
          const tierColor =
            chain.tier >= 4
              ? 'bg-[#DE5D53] text-white'
              : chain.tier >= 2
                ? 'bg-[#ECA43B] text-[#3D352E]'
                : 'bg-[#FAF5EB]/95 text-[#3D352E]';
          return (
            <div
              key={`hits-${self.combo}`}
              data-testid="bvn-combo-hud"
              className="bvn-hits-pop absolute top-14 sm:top-16 left-2.5 sm:left-6 z-20 pointer-events-none"
            >
              <div className={`px-2.5 py-1 rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] ${tierColor}`}>
                <div className="font-crayon text-sm sm:text-lg font-extrabold leading-none">
                  {chain.label} <span className="text-[10px] sm:text-[11px]">CHUỖI</span>
                </div>
                <div className="text-[9px] sm:text-[10px] font-black opacity-90 mt-0.5">
                  Sát thương ×{chain.damageMultiplier.toFixed(1)} · {self.combo} đòn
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
              className="bvn-hits-pop absolute top-14 sm:top-16 right-2.5 sm:right-6 z-20 pointer-events-none text-right"
            >
              <div className="px-2 py-0.5 rounded-2xl border-2 border-[#3D352E] bg-[#FFF0EE]/95 text-[#A93630] shadow-[0_2px_0_#3D352E]">
                <div className="font-crayon text-xs sm:text-sm font-extrabold leading-none">
                  {oppChain.label} ĐỐI THỦ
                </div>
                <div className="text-[9px] font-black">DMG ×{oppChain.damageMultiplier.toFixed(1)}</div>
              </div>
            </div>
          );
        })()}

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

        {feel?.callout && (
          <div key={feel.callout.id} className="px-callout-pop absolute inset-x-0 top-16 sm:top-20 text-center z-20 pointer-events-none">
            <span
              className={`inline-block font-crayon text-base sm:text-xl font-extrabold px-3.5 py-1 rounded-full border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] ${
                feel.callout.tone === 'gold'
                  ? 'bg-[#ECA43B] text-[#3D352E]'
                  : feel.callout.tone === 'vermilion'
                    ? 'bg-[#DE5D53] text-white'
                    : feel.callout.tone === 'arcane'
                      ? 'bg-[#A682BD] text-white'
                      : 'bg-[#EAF3E7] text-[#2C4F20]'
              }`}
            >
              {feel.callout.text}
            </span>
          </div>
        )}

        <div
          className={`absolute inset-x-0 flex justify-around px-6 pointer-events-none z-20 ${
            is3DMode ? 'top-[38%]' : 'bottom-3'
          }`}
        >
          {arena.floatingEvents.map((ev) => (
            <span
              key={ev.id}
              className={`px-damage-float text-xs sm:text-sm font-black px-2.5 py-0.5 rounded-full border-2 border-[#3D352E] bg-white shadow-[0_2px_0_#3D352E] ${
                ev.tone === 'selfDmg'
                  ? 'text-[#DC2626]'
                  : ev.tone === 'dmg'
                    ? 'text-[#DE5D53]'
                    : 'text-[#557A46]'
              }`}
            >
              {ev.text}
            </span>
          ))}
        </div>

        {arena.roundFeedback && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-30 max-w-[92%] pointer-events-none ${
              is3DMode ? 'top-[43%]' : 'bottom-2'
            }`}
          >
            <div
              className={`px-3 py-1 rounded-full border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] flex items-center gap-1.5 text-xs font-black ${
                arena.roundFeedback.isCorrect
                  ? 'bg-[#EAF3E7]/95 text-[#2C4F20]'
                  : 'bg-[#FFF0EE]/95 text-[#A93630]'
              }`}
            >
              {arena.roundFeedback.isCorrect ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="whitespace-normal break-words">
                {arena.roundFeedback.isCorrect
                  ? `${arena.roundFeedback.comboLabel || '1x'} ĐÒN!${
                      arena.roundFeedback.enemyDamage ? ` -${arena.roundFeedback.enemyDamage} HP` : ''
                    }`
                  : arena.roundFeedback.rivalFirstStrike
                    ? `Đối thủ nhanh hơn!${
                        arena.roundFeedback.correctAnswer ? ` · Đáp án: ${arena.roundFeedback.correctAnswer}` : ''
                      }`
                    : arena.roundFeedback.lostTurn
                      ? `Mất lượt (-${arena.roundFeedback.selfDamage || 10} HP) · Đáp án: ${arena.roundFeedback.correctAnswer}`
                      : arena.roundFeedback.timeout
                        ? `Hết giờ · Đáp án: ${arena.roundFeedback.correctAnswer}`
                        : `Sai rồi · Đáp án: ${arena.roundFeedback.correctAnswer}`}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* UNIFIED COMPACT WARM CREAM-YELLOW FROSTED CRAYON QUIZ POP-UP AT BOTTOM */}
      <section
        data-testid="bvn-quiz-dock"
        className={
          is3DMode
            ? 'absolute inset-x-0 bottom-0 z-20 px-2 sm:px-4 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pointer-events-none'
            : 'shrink-0 max-h-[56dvh] sm:max-h-[52dvh] overflow-y-auto bg-[#FAF5EB] border-t-2 border-[#3D352E] px-2.5 sm:px-5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]'
        }
      >
        <div
          className={
            is3DMode
              ? 'pointer-events-auto max-w-[460px] w-full mx-auto max-h-[44dvh] overflow-y-auto rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E,0_12px_28px_rgba(61,53,46,0.22)] px-2.5 sm:px-3 pt-2 pb-2'
              : 'max-w-[500px] w-full mx-auto'
          }
          style={
            is3DMode
              ? {
                  maxWidth: '460px',
                  width: '100%',
                  marginLeft: 'auto',
                  marginRight: 'auto',
                  backgroundColor: 'rgba(250, 245, 235, 0.88)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                }
              : undefined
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

      {/* Pause & Settings Modal (Official HiVocab Crayon One UI) */}
      {pauseOpen && (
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
