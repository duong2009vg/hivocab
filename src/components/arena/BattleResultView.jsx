// src/components/arena/BattleResultView.jsx
// Post-Match Rank & EXP Showcase + Vocabulary Mistake Vault built 100% with Official HiVocab Crayon One UI.
import React, { useEffect, useState } from 'react';
import {
  RotateCcw,
  ArrowLeft,
  Volume2,
  BookmarkPlus,
  CheckCircle2,
  XCircle,
  Zap,
  Flame,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { getRankTier } from '../../utils/battleEngine.js';
import { getCharacterById, getOpponentCharacter } from './CharacterRoster.js';
import { ArenaRankBadge, PixelIcon } from './PixelSprites.jsx';
import BvnFaceImg from './BvnFaceImg.jsx';
import { CrayonButton, CrayonCard, CrayonChip } from '../ui/crayon/index.jsx';

export default function BattleResultView({ arena, selectedCharacter, onRollRandomStage }) {
  const { openModal } = useModal();
  const self = arena.selfPlayer;
  const opp = arena.oppPlayer;

  const isDraw = !arena.isSolo && arena.winnerUserId === null;
  const isWin = arena.isSolo ? (self?.hp || 0) > 0 && arena.winnerUserId === arena.myUserId : arena.winnerUserId === arena.myUserId;

  const stampTitle = arena.isSolo
    ? isWin
      ? 'CHIẾN THẮNG!'
      : 'THẤT BẠI!'
    : isDraw
      ? 'HÒA KỊCH TÍNH!'
      : isWin
        ? 'CHIẾN THẮNG!'
        : 'BẠI TRẬN!';

  const bannerColors = isDraw
    ? { bg: '#FDF4DC', text: '#3D352E', accent: '#ECA43B' }
    : isWin
      ? { bg: '#557A46', text: '#FFFFFF', accent: '#557A46' }
      : { bg: '#DE5D53', text: '#FFFFFF', accent: '#DE5D53' };

  const totalWords = arena.reviewWords?.length || 0;
  const accuracyPct = totalWords
    ? Math.min(100, Math.round(((self?.correctCount || 0) / totalWords) * 100))
    : 0;

  // Rank & EXP calculation (before -> after match)
  const fallbackExpAfter = Math.max(0, Number(arena.selfProfile?.xp) || 0);
  const expDelta = Number(self?.xpDelta ?? (arena.isSolo ? (isWin ? 20 : 0) : isDraw ? 10 : isWin ? 40 : -20));
  const expAfter = Math.max(0, Number(self?.expAfter ?? fallbackExpAfter));
  const expBefore = Math.max(0, Number(self?.expBefore ?? Math.max(0, expAfter - expDelta)));

  const tierBefore = getRankTier(expBefore);
  const tierAfter = getRankTier(expAfter);
  const rankChanged = tierBefore.name !== tierAfter.name;
  const promoted = rankChanged && expAfter > expBefore;
  const demoted = rankChanged && expAfter < expBefore;

  const [barPct, setBarPct] = useState(
    rankChanged ? (promoted ? 0 : 100) : tierBefore.progressPct
  );

  useEffect(() => {
    const startPct = rankChanged ? (promoted ? 0 : 100) : tierBefore.progressPct;
    setBarPct(startPct);
    const t = setTimeout(() => {
      setBarPct(tierAfter.progressPct);
    }, 180);
    return () => clearTimeout(t);
  }, [expBefore, expAfter, rankChanged, promoted, tierBefore.progressPct, tierAfter.progressPct]);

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
      <div className="relative z-10 max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] space-y-5">
        {/* Redesigned Crayon Win/Lose + Rank EXP Showcase Card */}
        <CrayonCard
          variant="elevated"
          padding="lg"
          className="bg-[#FAF5EB] text-center space-y-4"
          style={{ backgroundColor: '#FAF5EB' }}
        >
          {/* Outcome Header + Portraits */}
          <div className="flex items-center justify-center gap-3 sm:gap-7">
            <div
              className={`w-16 h-16 sm:w-24 sm:h-24 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center shrink-0 ${
                isWin || isDraw
                  ? 'border-[#3D352E] shadow-[0_4px_0_#3D352E]'
                  : 'border-[#3D352E]/40 opacity-75'
              }`}
            >
              <BvnFaceImg
                characterId={myChar.id}
                variant={isWin || isDraw ? 'win' : 'big'}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex flex-col items-center gap-1.5 min-w-0">
              <span
                className="font-crayon text-xl sm:text-3xl font-extrabold px-5 py-1.5 rounded-2xl border-2 border-[#3D352E] shadow-[0_4px_0_#3D352E] tracking-wide"
                style={{ backgroundColor: bannerColors.bg, color: bannerColors.text }}
              >
                {stampTitle}
              </span>
              <CrayonChip tone="neutral" className="text-[11px] py-0.5 px-2.5 max-w-[200px] sm:max-w-xs truncate">
                <PixelIcon name="trophy" size={13} />
                <span className="truncate">{arena.topicName}</span>
              </CrayonChip>
            </div>

            {opp && (
              <div
                className={`w-16 h-16 sm:w-24 sm:h-24 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center shrink-0 ${
                  !isWin || isDraw
                    ? 'border-[#3D352E] shadow-[0_4px_0_#3D352E]'
                    : 'border-[#3D352E]/40 opacity-75'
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

          {/* Dedicated Rank Badge & Animated EXP Gain/Loss Panel */}
          <div
            className="max-w-xl mx-auto rounded-2xl border-2 border-[#3D352E] shadow-[0_4px_0_#3D352E] p-3.5 sm:p-4 text-left space-y-3"
            style={{ backgroundColor: tierAfter.bg || '#FFFDF6' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] flex items-center justify-center shrink-0">
                  <ArenaRankBadge
                    tierId={tierAfter.tierId}
                    division={tierAfter.division}
                    color={tierAfter.color}
                    bg={tierAfter.bg}
                    size={46}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-black uppercase tracking-wider text-[#6E6259]">
                    Hạng hiện tại
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="font-crayon text-xl sm:text-2xl font-extrabold leading-tight"
                      style={{ color: tierAfter.color }}
                    >
                      {tierAfter.name}
                    </span>
                    {promoted && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#557A46] text-white border border-[#3D352E] text-[10px] font-black">
                        <TrendingUp className="w-3 h-3" /> THĂNG HẠNG!
                      </span>
                    )}
                    {demoted && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#DE5D53] text-white border border-[#3D352E] text-[10px] font-black">
                        <TrendingDown className="w-3 h-3" /> GIẢM HẠNG
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-extrabold text-[#5E5147] mt-0.5">
                    Tổng: {expAfter.toLocaleString('vi-VN')} EXP
                  </div>
                </div>
              </div>

              {/* EXP Delta Pill (+XX EXP or -XX EXP) */}
              <div
                className={`px-3.5 py-1.5 rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] font-crayon text-base sm:text-xl font-extrabold shrink-0 ${
                  expDelta > 0
                    ? 'bg-[#EAF3E7] text-[#2C4F20]'
                    : expDelta < 0
                      ? 'bg-[#FFF0EE] text-[#A93630]'
                      : 'bg-white text-[#5E5147]'
                }`}
              >
                {expDelta > 0 ? `+${expDelta}` : expDelta} EXP
              </div>
            </div>

            {/* EXP Progress Bar */}
            <div className="space-y-1">
              <div className="h-4 w-full rounded-full bg-white border-2 border-[#3D352E] overflow-hidden p-[2px]">
                <div
                  className="h-full rounded-full transition-all duration-700 ease-out"
                  style={{
                    width: `${Math.max(4, Math.min(100, barPct))}%`,
                    backgroundColor: expDelta < 0 ? '#DE5D53' : tierAfter.color || '#557A46',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-extrabold text-[#5E5147] px-0.5">
                {tierAfter.isMaster ? (
                  <>
                    <span>👑 Hạng Cao Thủ — Tính trực tiếp theo EXP</span>
                    <span className="text-[#DE5D53] font-black">{expAfter.toLocaleString('vi-VN')} EXP</span>
                  </>
                ) : (
                  <>
                    <span>
                      Tiến độ lên bậc tiếp theo:{' '}
                      <strong className="text-[#3D352E]">
                        {tierAfter.expInDivision}/{tierAfter.expNeededForNext} EXP
                      </strong>
                    </span>
                    <span className="font-black" style={{ color: tierAfter.color }}>
                      {tierAfter.progressPct}%
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 3 Compact Match Stats */}
          <div className="grid grid-cols-3 gap-2 max-w-xl mx-auto">
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[10.5px] font-bold text-[#6E6259]">Điểm số</div>
              <div className="font-crayon text-base sm:text-xl font-extrabold text-[#DE5D53] mt-0.5">
                {self?.score || 0}
              </div>
            </CrayonCard>
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[10.5px] font-bold text-[#6E6259]">Tốc độ / Chính xác</div>
              <div className="font-crayon text-base sm:text-xl font-extrabold text-[#2A7BA0] flex items-center justify-center gap-1 mt-0.5">
                <Zap className="w-3.5 h-3.5" />
                {self?.avgResponseMs ? `${(self.avgResponseMs / 1000).toFixed(1)}s` : `${accuracyPct}%`}
              </div>
            </CrayonCard>
            <CrayonCard variant="compact" padding="sm">
              <div className="text-[10.5px] font-bold text-[#6E6259]">Chuỗi Hit</div>
              <div className="font-crayon text-base sm:text-xl font-extrabold text-[#ECA43B] flex items-center justify-center gap-1 mt-0.5">
                <Flame className="w-3.5 h-3.5" />
                x{self?.maxCombo || 0}
              </div>
            </CrayonCard>
          </div>

          {opp && (
            <CrayonCard variant="compact" padding="sm" className="max-w-xl mx-auto flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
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
              <span>{arena.isSolo ? 'Tự luyện lại' : 'Tìm trận mới'}</span>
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
