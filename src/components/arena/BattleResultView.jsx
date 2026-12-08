// src/components/arena/BattleResultView.jsx
// Post-Match Winner Showcase & Vocabulary Mistake Vault built 100% with Official HiVocab Crayon One UI.
import React from 'react';
import { RotateCcw, ArrowLeft, Volume2, BookmarkPlus, CheckCircle2, XCircle, Zap, Flame } from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { getCharacterById, getOpponentCharacter } from './CharacterRoster.js';
import { PixelIcon } from './PixelSprites.jsx';
import BvnFaceImg from './BvnFaceImg.jsx';
import { CrayonButton, CrayonCard, CrayonChip } from '../ui/crayon/index.jsx';

function computeGrade(accuracyPct, hp) {
  if (hp >= 150 && accuracyPct >= 85) return { rank: 'S', bg: '#ECA43B', text: '#3D352E' };
  if (accuracyPct >= 70) return { rank: 'A', bg: '#557A46', text: '#FFFFFF' };
  if (accuracyPct >= 50) return { rank: 'B', bg: '#2A7BA0', text: '#FFFFFF' };
  return { rank: 'C', bg: '#DE5D53', text: '#FFFFFF' };
}

export default function BattleResultView({ arena, selectedCharacter, onRollRandomStage }) {
  const { openModal } = useModal();
  const self = arena.selfPlayer;
  const opp = arena.oppPlayer;

  const isDraw = !arena.isSolo && arena.winnerUserId === null;
  const isWin = arena.isSolo ? (self?.hp || 0) > 0 : arena.winnerUserId === arena.myUserId;

  const stampTitle = arena.isSolo
    ? isWin
      ? 'HOÀN THÀNH!'
      : 'HẾT SINH LỰC!'
    : isDraw
      ? 'HÒA KỊCH TÍNH!'
      : isWin
        ? 'CHIẾN THẮNG!'
        : 'BẠI TRẬN!';

  const headline = arena.isSolo
    ? isWin
      ? 'Hoàn thành bài tự luyện xuất sắc!'
      : 'Bạn đã dừng bước — Lưu từ sai & thử lại nhé!'
    : isDraw
      ? 'Trận đấu bất phân thắng bại!'
      : isWin
        ? 'Chiến thắng vang dội 1vs1!'
        : 'Suýt nữa hạ gục đối thủ — Tái đấu ngay!';

  const totalWords = arena.reviewWords?.length || 0;
  const accuracyPct = totalWords
    ? Math.min(100, Math.round(((self?.correctCount || 0) / totalWords) * 100))
    : 0;
  const grade = computeGrade(accuracyPct, self?.hp || 0);
  const myChar = getCharacterById(selectedCharacter?.id);
  const isBotOpp =
    arena.matchType === 'bot' ||
    String(opp?.userId || '').startsWith('bot:') ||
    /churbito|bot/i.test(opp?.displayName || '');
  const oppChar = opp?.characterId
    ? getCharacterById(opp.characterId)
    : getOpponentCharacter(myChar.id, isBotOpp, opp?.userId || opp?.displayName);

  const handleRematch = () => {
    onRollRandomStage?.();
    if (arena.isSolo) arena.startSoloPractice();
    else arena.startQuickMatch();
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip font-['Quicksand',sans-serif]">
      <div className="relative z-10 max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-5">
        {/* Crayon Winner Showcase Card */}
        <CrayonCard variant="elevated" padding="lg" className="bg-[#FAF5EB] text-center space-y-4" style={{ backgroundColor: '#FAF5EB' }}>
          <div className="flex items-center justify-center gap-3 sm:gap-8">
            <div
              className={`w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center ${
                isWin || isDraw
                  ? 'border-[#3D352E] shadow-[0_4px_0_#3D352E]'
                  : 'border-[#3D352E]/40 opacity-70'
              }`}
            >
              <BvnFaceImg
                characterId={myChar.id}
                variant={isWin || isDraw ? 'win' : 'big'}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col items-center">
              <span
                className="font-crayon text-xl sm:text-3xl font-extrabold px-4 py-1.5 rounded-2xl border-2 border-[#3D352E] shadow-[0_4px_0_#3D352E]"
                style={{ backgroundColor: grade.bg, color: grade.text }}
              >
                HẠNG {grade.rank}
              </span>
              <span className="font-crayon text-xs sm:text-sm font-extrabold text-[#DE5D53] mt-2 tracking-wide">
                {stampTitle}
              </span>
            </div>
            {opp && (
              <div
                className={`w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center ${
                  !isWin || isDraw
                    ? 'border-[#3D352E] shadow-[0_4px_0_#3D352E]'
                    : 'border-[#3D352E]/40 opacity-70'
                }`}
              >
                <BvnFaceImg
                  characterId={oppChar.id}
                  variant={!isWin || isDraw ? 'win' : 'big'}
                  flip
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          <div>
            <CrayonChip tone="neutral" className="mb-1.5">
              <PixelIcon name="trophy" size={14} />
              <span>{arena.topicName}</span>
            </CrayonChip>
            <h1 className="font-crayon text-xl sm:text-3xl font-extrabold text-[#3D352E]">{headline}</h1>
            {selectedCharacter?.quote && (
              <p className="text-xs font-bold text-[#6E6259] italic mt-1">
                {selectedCharacter.name}: “{selectedCharacter.quote}”
              </p>
            )}
          </div>

          {/* 4 Unified Crayon Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 max-w-2xl mx-auto">
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[11px] font-bold text-[#6E6259]">Điểm số</div>
              <div className="font-crayon text-lg sm:text-xl font-extrabold text-[#DE5D53] mt-0.5">
                {self?.score || 0}
              </div>
            </CrayonCard>
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[11px] font-bold text-[#6E6259]">Tốc độ / Chính xác</div>
              <div className="font-crayon text-lg sm:text-xl font-extrabold text-[#2A7BA0] flex items-center justify-center gap-1 mt-0.5">
                <Zap className="w-4 h-4" />
                {self?.avgResponseMs ? `${(self.avgResponseMs / 1000).toFixed(1)}s` : `${accuracyPct}%`}
              </div>
            </CrayonCard>
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[11px] font-bold text-[#6E6259]">Chuỗi Hit cao nhất</div>
              <div className="font-crayon text-lg sm:text-xl font-extrabold text-[#ECA43B] flex items-center justify-center gap-1 mt-0.5">
                <Flame className="w-4 h-4" />
                x{self?.maxCombo || 0}
              </div>
            </CrayonCard>
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[11px] font-bold text-[#6E6259]">
                {arena.isSolo ? 'XP nhận được' : 'Biến động ELO'}
              </div>
              <div className="font-crayon text-lg sm:text-xl font-extrabold text-[#557A46] mt-0.5">
                {arena.isSolo
                  ? `+${self?.xpDelta || 25} XP`
                  : `${(self?.eloDelta || 0) >= 0 ? '+' : ''}${self?.eloDelta || 0}`}
              </div>
            </CrayonCard>
          </div>

          {opp && (
            <CrayonCard variant="compact" padding="sm" className="max-w-lg mx-auto flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
              <span className="text-[#557A46] truncate">
                {self?.displayName}: {self?.score || 0} đ ({self?.hp} HP)
              </span>
              <span className="font-crayon text-xs font-extrabold text-[#DE5D53] shrink-0">VS</span>
              <span className="text-[#DE5D53] truncate">
                {opp.displayName}: {opp.score || 0} đ ({opp.hp} HP)
              </span>
            </CrayonCard>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
            <CrayonButton variant="primary" size="md" onClick={handleRematch}>
              <RotateCcw className="w-4 h-4" />
              <span>{arena.isSolo ? 'Tự luyện lại (Mở hòm Map)' : 'Tìm trận mới'}</span>
            </CrayonButton>

            <CrayonButton variant="outline" size="md" onClick={arena.leaveMatch}>
              <ArrowLeft className="w-4 h-4 text-[#DE5D53]" />
              <span>Về Menu chính</span>
            </CrayonButton>
          </div>
        </CrayonCard>

        {/* Post-Match Vocabulary Vault */}
        <CrayonCard variant="elevated" padding="lg" className="bg-[#FAF5EB] space-y-3.5" style={{ backgroundColor: '#FAF5EB' }}>
          <div>
            <h2 className="font-crayon text-base sm:text-lg font-extrabold text-[#3D352E]">
              Kho từ vựng vừa học ({arena.reviewWords.length} từ)
            </h2>
            <p className="text-xs font-bold text-[#6E6259] mt-0.5">
              Nghe lại phát âm chuẩn và lưu ngay các từ cần nhớ vào Sổ từ FSRS-6
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
            {arena.reviewWords.map((item, idx) => {
              const myOutcome = item.byUser?.[arena.myUserId];
              const wrongOrUnanswered = myOutcome && !myOutcome.isCorrect;

              return (
                <div
                  key={`${idx}-${item.word}`}
                  className={`rounded-2xl p-3.5 border-2 flex items-start justify-between gap-3 ${
                    wrongOrUnanswered
                      ? 'bg-[#FFF0EE] border-[#DE5D53] shadow-[0_3px_0_#DE5D53]'
                      : 'bg-white border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm sm:text-base text-[#3D352E]">{item.word}</span>
                      {item.phonetic && (
                        <span className="text-xs font-bold text-[#2A7BA0]">{item.phonetic}</span>
                      )}
                      {myOutcome &&
                        (myOutcome.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-[#557A46] shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#DE5D53] shrink-0" />
                        ))}
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#5E5147]">{item.meaning}</p>
                    {item.example && (
                      <p className="text-[11px] font-semibold text-[#6E6259] italic line-clamp-2">
                        {item.example}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => arena.speakWord(item.word, 0.9)}
                      title="Nghe phát âm"
                      aria-label={`Nghe phát âm từ ${item.word}`}
                      className="w-8 h-8 rounded-full bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#2A7BA0]" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openModal('saveWordToTopic', {
                          wordData: {
                            word: item.word,
                            phonetic: item.phonetic || '',
                            meaning: item.meaning || '',
                            example_sentence: item.example || '',
                          },
                        })
                      }
                      title="Lưu vào Sổ từ"
                      aria-label={`Lưu từ ${item.word} vào Sổ từ`}
                      className="w-8 h-8 rounded-full bg-[#557A46] hover:bg-[#496A3B] text-white border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] flex items-center justify-center cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </CrayonCard>
      </div>
    </div>
  );
}
