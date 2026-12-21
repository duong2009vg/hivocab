// src/components/arena/BattleResultView.jsx
// Compact Centered In-Game Victory/Defeat Pop-up floating directly over the live 3D Arena Map.
// Built 100% with Official HiVocab Crayon One UI (frosted warm cream-yellow card + expandable Mistake Vault).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  ArrowLeft,
  Volume2,
  BookmarkPlus,
  Check,
  CheckCircle2,
  XCircle,
  Zap,
  Flame,
  TrendingUp,
  TrendingDown,
  BookOpen,
  ChevronLeft,
  Sparkles,
  MessageSquare,
  Send,
  Share2,
} from 'lucide-react';
import { useModal } from '../../context/ModalContext.jsx';
import { supabase } from '../../lib/supabaseClient.js';
import { getRankTier } from '../../utils/battleEngine.js';
import { getCharacterById, getOpponentCharacter } from './CharacterRoster.js';
import { ArenaRankBadge } from './PixelSprites.jsx';
import BvnFaceImg from './BvnFaceImg.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';

const FROSTED_RESULT_CARD_STYLE = {
  backgroundColor: 'rgba(250, 245, 235, 0.91)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
};

const POST_MATCH_QUICK_LINES = ['GG! 👏', 'Làm ván nữa! ⚔️', 'Đỉnh quá 🔥'];

export default function BattleResultView({
  arena,
  selectedCharacter,
  onRollRandomStage,
  onShareWinToChat,
}) {
  const { openModal } = useModal();
  const [showVault, setShowVault] = useState(false);
  const [savedWordsMap, setSavedWordsMap] = useState({}); // wordLower -> 'saving' | 'saved' | 'err'
  const [chatInput, setChatInput] = useState('');
  const [sharedWin, setSharedWin] = useState(false);
  const miniChatScrollRef = useRef(null);

  const self = arena.selfPlayer;
  const opp = arena.oppPlayer;

  const sortedReviewWords = useMemo(() => {
    const list = Array.isArray(arena.reviewWords) ? [...arena.reviewWords] : [];
    return list.sort((a, b) => {
      const aWrong = a.byUser?.[arena.myUserId] && !a.byUser[arena.myUserId].isCorrect ? 0 : 1;
      const bWrong = b.byUser?.[arena.myUserId] && !b.byUser[arena.myUserId].isCorrect ? 0 : 1;
      return aWrong - bWrong;
    });
  }, [arena.reviewWords, arena.myUserId]);

  const mistakeCount = useMemo(
    () =>
      sortedReviewWords.filter((item) => {
        const out = item.byUser?.[arena.myUserId];
        return out && !out.isCorrect;
      }).length,
    [sortedReviewWords, arena.myUserId]
  );

  const handleQuickSaveWord = async (item) => {
    const key = String(item?.word || '').trim().toLowerCase();
    if (!key || savedWordsMap[key] === 'saving' || savedWordsMap[key] === 'saved') return;
    setSavedWordsMap((prev) => ({ ...prev, [key]: 'saving' }));
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData?.user?.id;
      if (!uid) {
        setSavedWordsMap((prev) => ({ ...prev, [key]: '' }));
        openModal('saveWordToTopic', {
          wordData: {
            word: item.word,
            phonetic: item.phonetic || '',
            meaning: item.meaning || '',
            example_sentence: item.example || '',
          },
        });
        return;
      }
      // Find or create user's personal "Từ sai Đấu trường" topic
      let { data: existingTopics } = await supabase
        .from('topics')
        .select('id')
        .eq('user_id', uid)
        .eq('name', 'Từ vựng Đấu trường')
        .limit(1);
      let targetTopicId = existingTopics?.[0]?.id;
      if (!targetTopicId) {
        const { data: created, error: createErr } = await supabase
          .from('topics')
          .insert({
            user_id: uid,
            name: 'Từ vựng Đấu trường',
            category: 'Từ vựng của tôi',
            icon: 'swords',
            is_public: false,
          })
          .select('id')
          .single();
        if (createErr || !created?.id) throw createErr || new Error('Không tạo được sổ từ');
        targetTopicId = created.id;
      }
      const { error: insErr } = await supabase.rpc('upsert_topic_word', {
        p_topic_id: targetTopicId,
        p_word: item.word,
        p_meaning: item.meaning || '',
        p_phonetic: item.phonetic || null,
        p_example_sentence: item.example || null,
      });
      if (insErr && !String(insErr.message || '').toLowerCase().includes('duplicate')) {
        throw insErr;
      }
      setSavedWordsMap((prev) => ({ ...prev, [key]: 'saved' }));
    } catch (_) {
      setSavedWordsMap((prev) => ({ ...prev, [key]: '' }));
      openModal('saveWordToTopic', {
        wordData: {
          word: item.word,
          phonetic: item.phonetic || '',
          meaning: item.meaning || '',
          example_sentence: item.example || '',
        },
      });
    }
  };

  const isDraw = !arena.isSolo && arena.winnerUserId === null;
  const isWin = arena.isSolo
    ? (self?.hp || 0) > 0 && arena.winnerUserId === arena.myUserId
    : arena.winnerUserId === arena.myUserId;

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
    ? { bg: '#FDF4DC', text: '#3D352E' }
    : isWin
      ? { bg: '#557A46', text: '#FFFFFF' }
      : { bg: '#DE5D53', text: '#FFFFFF' };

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

  const canDirectRematch = !arena.isSolo && !isBotOpp && Boolean(opp);
  const rematchVotes = Array.isArray(arena.rematchVotes) ? arena.rematchVotes : [];
  const iVotedRematch = rematchVotes.includes(arena.myUserId);
  const oppVotedRematch = Boolean(opp?.userId && rematchVotes.includes(opp.userId));
  const postMatchMessages = Array.isArray(arena.postMatchMessages) ? arena.postMatchMessages : [];

  useEffect(() => {
    const el = miniChatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [postMatchMessages.length]);

  const handleSendPostChat = (overrideText) => {
    const text = typeof overrideText === 'string' ? overrideText : chatInput;
    if (!text.trim()) return;
    const sent = arena.sendPostMatchChat?.(text);
    if (sent && typeof overrideText !== 'string') {
      setChatInput('');
    }
  };

  const handleRematch = () => {
    if (canDirectRematch) {
      if (!iVotedRematch) arena.requestRematch?.();
      return;
    }
    onRollRandomStage?.();
    if (arena.isSolo) arena.startSoloPractice();
    else arena.startQuickMatch();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kết quả trận đấu"
      data-testid="bvn-result-overlay"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-[#3D352E]/22 font-['Quicksand',sans-serif]"
    >
      <div
        className="w-full max-w-[420px] max-h-[84dvh] flex flex-col rounded-3xl border-2 border-[#3D352E] shadow-[0_6px_0_#3D352E,0_18px_42px_rgba(30,22,18,0.28)] overflow-hidden"
        style={FROSTED_RESULT_CARD_STYLE}
      >
        {!showVault ? (
          <div className="p-3.5 sm:p-4 text-center space-y-3 overflow-y-auto">
            {/* Compact Outcome Header + Fighter Portraits */}
            <div className="flex items-center justify-center gap-2.5 sm:gap-3.5">
              <div
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center shrink-0 ${
                  isWin || isDraw
                    ? 'border-[#3D352E] shadow-[0_3px_0_#3D352E]'
                    : 'border-[#3D352E]/40 opacity-75'
                }`}
              >
                <BvnFaceImg
                  characterId={myChar.id}
                  variant={isWin || isDraw ? 'win' : 'big'}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex flex-col items-center gap-1 min-w-0">
                <span
                  className="font-crayon text-lg sm:text-2xl font-extrabold px-4 py-1 rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] tracking-wide leading-tight"
                  style={{ backgroundColor: bannerColors.bg, color: bannerColors.text }}
                >
                  {stampTitle}
                </span>
                <span className="text-[11px] font-extrabold text-[#5E5147] truncate max-w-[190px]">
                  {arena.topicName}
                </span>
              </div>

              {opp && (
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border-2 overflow-hidden flex items-center justify-center shrink-0 ${
                    !isWin || isDraw
                      ? 'border-[#3D352E] shadow-[0_3px_0_#3D352E]'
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

            {/* Compact Rank Badge & Animated EXP Bar (with Rank-Up Celebration!) */}
            <div
              className={`rounded-2xl border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] p-2.5 sm:p-3 text-left space-y-2 relative overflow-hidden ${
                promoted ? 'ring-2 ring-[#ECA43B] ring-offset-1' : ''
              }`}
              style={{ backgroundColor: tierAfter.bg || '#FFFDF6' }}
            >
              {promoted && (
                <div className="mb-1 px-2.5 py-1 rounded-xl bg-gradient-to-r from-[#557A46] via-[#74A161] to-[#ECA43B] text-white border border-[#3D352E] flex items-center justify-center gap-1.5 text-[11px] font-black animate-pulse">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>CHÚC MỪNG THĂNG HẠNG {tierAfter.name.toUpperCase()}!</span>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-14 h-14 rounded-2xl border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E,inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center shrink-0"
                    style={{
                      background: 'radial-gradient(circle at 50% 35%, #272230 0%, #110F16 100%)',
                    }}
                  >
                    <ArenaRankBadge
                      tierId={tierAfter.tierId}
                      division={tierAfter.division}
                      size={46}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="font-crayon text-base sm:text-lg font-extrabold leading-tight"
                        style={{ color: tierAfter.color }}
                      >
                        {tierAfter.name}
                      </span>
                      {promoted && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#557A46] text-white border border-[#3D352E] text-[9px] font-black">
                          <TrendingUp className="w-2.5 h-2.5" /> THĂNG HẠNG
                        </span>
                      )}
                      {demoted && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#DE5D53] text-white border border-[#3D352E] text-[9px] font-black">
                          <TrendingDown className="w-2.5 h-2.5" /> GIẢM HẠNG
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] font-extrabold text-[#5E5147]">
                      {expAfter.toLocaleString('vi-VN')} EXP
                    </div>
                  </div>
                </div>

                <div
                  className={`px-2.5 py-1 rounded-xl border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] font-crayon text-sm sm:text-base font-extrabold shrink-0 ${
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

              <div className="space-y-1">
                <div className="h-3 w-full rounded-full bg-white border-2 border-[#3D352E] overflow-hidden p-[1.5px]">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${Math.max(4, Math.min(100, barPct))}%`,
                      backgroundColor: expDelta < 0 ? '#DE5D53' : tierAfter.color || '#557A46',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-extrabold text-[#5E5147] px-0.5">
                  {tierAfter.isMaster ? (
                    <>
                      <span>👑 Cao Thủ · Tính theo EXP</span>
                      <span className="text-[#DE5D53] font-black">{expAfter.toLocaleString('vi-VN')}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        Lên bậc tiếp:{' '}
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
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-2xl bg-white/95 border-2 border-[#3D352E] py-1.5 px-2">
                <div className="text-[10px] font-bold text-[#6E6259]">Điểm</div>
                <div className="font-crayon text-base font-extrabold text-[#DE5D53] leading-tight">
                  {self?.score || 0}
                </div>
              </div>
              <div className="rounded-2xl bg-white/95 border-2 border-[#3D352E] py-1.5 px-2">
                <div className="text-[10px] font-bold text-[#6E6259]">Tốc độ</div>
                <div className="font-crayon text-base font-extrabold text-[#2A7BA0] flex items-center justify-center gap-0.5 leading-tight">
                  <Zap className="w-3 h-3" />
                  {self?.avgResponseMs ? `${(self.avgResponseMs / 1000).toFixed(1)}s` : `${accuracyPct}%`}
                </div>
              </div>
              <div className="rounded-2xl bg-white/95 border-2 border-[#3D352E] py-1.5 px-2">
                <div className="text-[10px] font-bold text-[#6E6259]">Chuỗi</div>
                <div className="font-crayon text-base font-extrabold text-[#ECA43B] flex items-center justify-center gap-0.5 leading-tight">
                  <Flame className="w-3 h-3" />
                  x{self?.maxCombo || 0}
                </div>
              </div>
            </div>

            {opp && (
              <div className="rounded-xl bg-white/85 border-[1.5px] border-[#3D352E]/60 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-black">
                <span className="text-[#557A46] truncate">
                  {self?.displayName}: {self?.score || 0}đ ({self?.hp} HP)
                </span>
                <span className="font-crayon text-[10px] font-extrabold text-[#DE5D53] shrink-0">VS</span>
                <span className="text-[#DE5D53] truncate">
                  {opp.displayName}: {opp.score || 0}đ ({opp.hp} HP)
                </span>
              </div>
            )}

            {/* Compact Action Row */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <CrayonButton
                variant={oppVotedRematch && !iVotedRematch ? 'secondary' : 'primary'}
                size="sm"
                onClick={handleRematch}
                disabled={canDirectRematch && iVotedRematch}
                className="w-full"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {canDirectRematch
                    ? iVotedRematch
                      ? 'Đợi đối thủ (1/2)...'
                      : oppVotedRematch
                        ? 'Nhận tái đấu!'
                        : 'Tái đấu (Rematch)'
                    : arena.isSolo
                      ? 'Đấu lại'
                      : 'Trận mới'}
                </span>
              </CrayonButton>

              <CrayonButton variant="outline" size="sm" onClick={arena.leaveMatch} className="w-full bg-white">
                <ArrowLeft className="w-3.5 h-3.5 text-[#DE5D53]" />
                <span>Về Menu</span>
              </CrayonButton>
            </div>

            {/* Post-Match 1v1 Mini-Chat between the two human opponents (over live BattleRoom WebSocket) */}
            {canDirectRematch && (
              <div className="rounded-2xl bg-white/95 border-2 border-[#3D352E] p-2.5 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#3D352E] truncate">
                    <MessageSquare className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                    <span className="truncate">Nhắn nhanh với {opp?.displayName || 'đối thủ'}</span>
                  </span>
                  {oppVotedRematch && !iVotedRematch && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#FFF0EE] text-[#DE5D53] border border-[#DE5D53]/40 text-[9.5px] font-black shrink-0 animate-pulse">
                      Muốn tái đấu!
                    </span>
                  )}
                </div>

                {postMatchMessages.length > 0 && (
                  <div
                    ref={miniChatScrollRef}
                    className="max-h-[86px] overflow-y-auto space-y-1 bg-[#FAF5EB] rounded-xl p-2 border border-[#E5D8CD]"
                  >
                    {postMatchMessages.map((m) => {
                      const isMe = m.fromUserId === arena.myUserId;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[85%] px-2 py-1 rounded-xl text-[11px] font-bold leading-snug break-words ${
                              isMe
                                ? 'bg-[#E7EFE3] text-[#1F2A1E] border border-[#557A46]/40'
                                : 'bg-white text-[#2D2824] border border-[#3D352E]/20'
                            }`}
                          >
                            {!isMe && (
                              <span className="text-[9.5px] font-black text-[#DE5D53] mr-1">
                                {m.authorName}:
                              </span>
                            )}
                            <span>{m.text}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 1-tap post-match quick banter pills */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {POST_MATCH_QUICK_LINES.map((line) => (
                    <button
                      key={line}
                      type="button"
                      onClick={() => handleSendPostChat(line)}
                      className="px-2 py-0.5 rounded-full bg-[#FAF5EB] hover:bg-[#FDF4DC] border border-[#3D352E]/35 text-[10px] font-extrabold text-[#3D352E] whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                    >
                      {line}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendPostChat();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    maxLength={200}
                    placeholder="Nhắn với đối thủ..."
                    className="flex-1 min-w-0 bg-[#FAF5EB] rounded-xl px-2.5 py-1.5 text-[11.5px] font-bold text-[#3D352E] placeholder:text-[#8E8377] border-[1.5px] border-[#3D352E]/60 focus:outline-none focus:border-[#557A46]"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    aria-label="Gửi tin nhắn sau trận"
                    className="w-8 h-8 rounded-xl bg-[#557A46] hover:bg-[#496A3B] text-white border-[1.5px] border-[#3D352E] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            {isWin && typeof onShareWinToChat === 'function' && (
              <button
                type="button"
                disabled={sharedWin}
                onClick={() => {
                  setSharedWin(true);
                  onShareWinToChat();
                }}
                className="w-full py-1.5 px-3 rounded-xl bg-[#FFF7DF] hover:bg-[#FDEBC1] border-[1.5px] border-[#3D352E]/60 text-[11px] font-black text-[#8C5311] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>{sharedWin ? 'Đã khoe thành tích vào #Đấu-trường ✓' : 'Khoe chiến thắng vào Chat #Đấu-trường'}</span>
              </button>
            )}

            {totalWords > 0 && (
              <button
                type="button"
                onClick={() => setShowVault(true)}
                className={`w-full py-1.5 px-3 rounded-xl border-[1.5px] text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mistakeCount > 0
                    ? 'bg-[#FFF0EE] hover:bg-[#FDE2DF] border-[#DE5D53] text-[#A93630]'
                    : 'bg-white/80 hover:bg-[#FDF4DC] border-[#3D352E]/50 hover:border-[#3D352E] text-[#3D352E]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {mistakeCount > 0
                    ? `Ôn & lưu nhanh ${mistakeCount} từ sai (trong ${totalWords} từ)`
                    : `Xem kho từ vừa học (${totalWords} từ)`}
                </span>
              </button>
            )}
          </div>
        ) : (
          /* Inline Expandable Vocabulary Mistake Vault (stays right over the 3D map!) */
          <div className="flex flex-col max-h-[80dvh]">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b-2 border-[#E5D8CD] shrink-0">
              <button
                type="button"
                onClick={() => setShowVault(false)}
                className="inline-flex items-center gap-1 text-xs font-black text-[#3D352E] hover:text-[#DE5D53] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Quay lại kết quả</span>
              </button>
              <span className="font-crayon text-sm font-extrabold text-[#557A46]">
                Kho từ ({totalWords})
              </span>
            </div>

            <div className="p-3 space-y-2 overflow-y-auto flex-1">
              {sortedReviewWords.map((item, idx) => {
                const myOutcome = item.byUser?.[arena.myUserId];
                const wrongOrUnanswered = myOutcome && !myOutcome.isCorrect;
                const saveState = savedWordsMap[String(item.word || '').trim().toLowerCase()];

                return (
                  <div
                    key={`${idx}-${item.word}`}
                    className={`rounded-2xl p-2.5 border-2 flex items-center justify-between gap-2 ${
                      wrongOrUnanswered
                        ? 'bg-[#FFF0EE] border-[#DE5D53]'
                        : 'bg-white border-[#3D352E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-xs sm:text-sm text-[#3D352E]">{item.word}</span>
                        {item.phonetic && (
                          <span className="text-[11px] font-bold text-[#2A7BA0]">{item.phonetic}</span>
                        )}
                        {myOutcome &&
                          (myOutcome.isCorrect ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#DE5D53] shrink-0" />
                          ))}
                      </div>
                      <p className="text-[11.5px] font-bold text-[#5E5147] leading-snug mt-0.5">
                        {item.meaning}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => arena.speakWord(item.word, 0.9)}
                        title="Nghe phát âm"
                        aria-label={`Nghe phát âm từ ${item.word}`}
                        className="w-7 h-7 rounded-full bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] flex items-center justify-center cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3 text-[#2A7BA0]" />
                      </button>
                      <button
                        type="button"
                        disabled={saveState === 'saving' || saveState === 'saved'}
                        onClick={() => handleQuickSaveWord(item)}
                        title={saveState === 'saved' ? 'Đã lưu vào Từ vựng Đấu trường' : 'Lưu nhanh 1 chạm vào Từ vựng của tôi'}
                        aria-label={`Lưu nhanh từ ${item.word}`}
                        className={`h-7 px-2 rounded-full border-2 border-[#3D352E] flex items-center justify-center gap-1 text-[10px] font-black cursor-pointer transition-all ${
                          saveState === 'saved'
                            ? 'bg-[#EAF3E7] text-[#2C4F20] cursor-default'
                            : 'bg-[#557A46] hover:bg-[#496A3B] text-white'
                        }`}
                      >
                        {saveState === 'saved' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Đã lưu</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3 h-3" />
                            <span>{saveState === 'saving' ? '...' : 'Lưu'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
