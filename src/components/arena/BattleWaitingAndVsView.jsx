// src/components/arena/BattleWaitingAndVsView.jsx
// HiVocab Crayon One UI Matchmaking Room, 1v1 VS Splash Screen & Truanayangi-style MapRouletteSpinner export.
import React, { useEffect, useState } from 'react';
import { Copy, Check, ArrowLeft, Share2, Swords, MessageSquare } from 'lucide-react';
import { getModeMeta, getRankTier } from '../../utils/battleEngine.js';
import { publishBattleInviteMessage } from '../../hooks/useCommunityChat.js';
import { getCharacterById, getOpponentCharacter, getStageById } from './CharacterRoster.js';
import { PixelModeIcon, PixelRankCrest } from './PixelSprites.jsx';
import BvnFaceImg from './BvnFaceImg.jsx';
import MapRouletteSpinner from './MapRouletteSpinner.jsx';
import { CrayonButton, CrayonCard, CrayonChip } from '../ui/crayon/index.jsx';

export function MapDiceRollerModal(props) {
  return <MapRouletteSpinner {...props} />;
}

export function BattleWaitingView({ arena, user, selectedCharacter, selectedStage, onOpenArenaChat }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sharedToChat, setSharedToChat] = useState(false);
  const [sharingToChat, setSharingToChat] = useState(false);
  const modeMeta = getModeMeta(arena.selectedMode);
  const myChar = getCharacterById(selectedCharacter?.id);
  const stage = getStageById(selectedStage?.id);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/app#arena?room=${encodeURIComponent(arena.roomCode || '')}`
      : '';

  const copyText = async (text, setter) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch (_) {}
  };

  const handleShareToCommunityChat = async () => {
    if (!user || !arena.roomCode || sharedToChat || sharingToChat) return;
    setSharingToChat(true);
    try {
      await publishBattleInviteMessage({
        roomCode: arena.roomCode,
        mode: arena.selectedMode,
        modeLabel: modeMeta.label,
        topicName: arena.topicName || 'Kho Từ Vựng Chung HiVocab',
        channelId: 'arena',
      });
      setSharedToChat(true);
      window.showHiToast?.('Đã thả thẻ mời solo vào #Đấu-trường!', 'success');
    } catch (err) {
      window.showHiToast?.(err?.message || 'Không thể gửi thẻ mời lúc này.', 'error');
    } finally {
      setSharingToChat(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-3.5 sm:px-6 py-6 font-['Quicksand',sans-serif]">
      <CrayonCard
        variant="elevated"
        padding="lg"
        className="w-full max-w-lg bg-[#FAF5EB] text-center space-y-4 sm:space-y-5"
        style={{ backgroundColor: '#FAF5EB' }}
      >
        <div className="flex items-center justify-between gap-2">
          <CrayonButton variant="outline" size="sm" onClick={arena.leaveMatch}>
            <ArrowLeft className="w-3.5 h-3.5 text-[#DE5D53]" />
            <span>Rời hàng chờ</span>
          </CrayonButton>

          <CrayonChip tone="primary" className="text-xs">
            <PixelModeIcon modeId={arena.selectedMode} size={15} />
            <span>{modeMeta.label}</span>
          </CrayonChip>
        </div>

        {/* 1v1 Challenger Preview — Symmetrical Grid with Fixed Square Portraits */}
        <div className="relative rounded-2xl border-2 border-[#3D352E] overflow-hidden px-3 py-4 sm:p-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 bg-[#EFE7DA]">
          <img
            src={stage.bgUrl}
            alt=""
            aria-hidden="true"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
          />
          <div className="absolute inset-0 bg-[#FAF5EB]/65 pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center gap-1.5 min-w-0">
            <CrayonChip tone="primary" active className="text-[10px] py-0.5 px-2.5 whitespace-nowrap">
              P1 Sẵn sàng
            </CrayonChip>
            <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 aspect-square rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] overflow-hidden">
              <BvnFaceImg characterId={myChar.id} variant="big" className="w-full h-full object-cover" />
            </div>
            <span className="text-xs font-black text-[#3D352E] truncate max-w-full">{myChar.shortName}</span>
          </div>

          <div className="relative z-10 flex flex-col items-center px-1 shrink-0">
            <span className="font-crayon text-2xl sm:text-3xl font-extrabold text-[#DE5D53] leading-none">VS</span>
            <span className="text-[10px] font-extrabold text-[#5E5147] animate-pulse mt-1 whitespace-nowrap">Đang ghép...</span>
          </div>

          <div className="relative z-10 flex flex-col items-center gap-1.5 min-w-0">
            <CrayonChip tone="neutral" className="text-[10px] py-0.5 px-2.5 whitespace-nowrap">
              Đối thủ
            </CrayonChip>
            <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 aspect-square rounded-2xl bg-white/90 border-2 border-dashed border-[#3D352E]/60 flex items-center justify-center">
              <span className="font-crayon text-3xl font-extrabold text-[#ECA43B] animate-pulse">?</span>
            </div>
            <span className="text-xs font-bold text-[#6E6259] truncate max-w-full">Đang tìm...</span>
          </div>
        </div>

        <div>
          <h2 className="font-crayon text-lg sm:text-xl font-extrabold text-[#3D352E]">
            {arena.matchType === 'private' ? 'Đang chờ bạn bè vào phòng đấu...' : 'Đang tìm đối thủ 1vs1 xứng tầm...'}
          </h2>
          <p className="text-xs font-bold text-[#6E6259] mt-1">Bộ từ: {arena.topicName}</p>
        </div>

        {arena.roomCode && (
          <CrayonCard variant="compact" padding="md" className="space-y-3">
            <div className="text-[11px] font-black text-[#557A46] uppercase tracking-wider">Mã phòng mời bạn bè</div>
            <div className="flex items-center justify-center gap-2">
              <span className="font-crayon text-2xl sm:text-3xl font-extrabold tracking-[0.18em] text-[#3D352E] bg-[#FDF4DC] px-4 py-1.5 rounded-2xl border-2 border-[#3D352E]">
                {arena.roomCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(arena.roomCode, setCopiedCode)}
                className="w-10 h-10 rounded-full bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] inline-flex items-center justify-center cursor-pointer"
                title="Sao chép mã phòng"
                aria-label="Sao chép mã phòng"
              >
                {copiedCode ? <Check className="w-4 h-4 text-[#557A46]" /> : <Copy className="w-4 h-4 text-[#3D352E]" />}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <CrayonButton variant="outline" size="sm" onClick={() => copyText(inviteUrl, setCopiedLink)}>
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#557A46]" /> : <Share2 className="w-3.5 h-3.5 text-[#2A7BA0]" />}
                <span>{copiedLink ? 'Đã chép link!' : 'Chép link mời'}</span>
              </CrayonButton>

              {user && (
                <CrayonButton
                  variant="primary"
                  size="sm"
                  onClick={handleShareToCommunityChat}
                  disabled={sharedToChat || sharingToChat}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>
                    {sharedToChat
                      ? 'Đã gửi vào #Đấu-trường ✓'
                      : sharingToChat
                        ? 'Đang gửi...'
                        : 'Rủ vào #Đấu-trường'}
                  </span>
                </CrayonButton>
              )}

              {typeof onOpenArenaChat === 'function' && (
                <CrayonButton variant="outline" size="sm" onClick={onOpenArenaChat}>
                  <MessageSquare className="w-3.5 h-3.5 text-[#557A46]" />
                  <span>Mở Chat gọi kèo</span>
                </CrayonButton>
              )}
            </div>
          </CrayonCard>
        )}

        <CrayonButton
          variant={arena.botReadyOffer ? 'secondary' : 'outline'}
          size="md"
          onClick={arena.requestBotNow}
          className="w-full !whitespace-normal text-center leading-snug px-3.5 py-2.5"
        >
          <BvnFaceImg
            characterId={getOpponentCharacter(myChar.id, true).id}
            variant="bar"
            size={22}
            className="rounded-md border border-[#3D352E] shrink-0"
          />
          <span className="text-xs sm:text-sm">
            {arena.botReadyOffer ? 'Đấu ngay với Bot Churbito EX!' : 'Đấu ngay với Bot Churbito'}
          </span>
        </CrayonButton>
      </CrayonCard>
    </div>
  );
}

export function BattleVsScreen({ arena, selectedCharacter, selectedStage }) {
  const [showDiceModal, setShowDiceModal] = useState(false);
  const p1 = arena.selfPlayer;
  const p2 = arena.oppPlayer;
  const p1Exp = Math.max(0, Number(p1?.xp ?? arena.selfProfile?.xp) || 0);
  const p2Exp = Math.max(0, Number(p2?.xp) || 0);
  const t1 = getRankTier(p1Exp);
  const t2 = getRankTier(p2Exp);
  const modeMeta = getModeMeta(arena.selectedMode);
  const isBotOpp =
    arena.matchType === 'bot' ||
    String(p2?.userId || '').startsWith('bot:') ||
    /churbito|bot/i.test(p2?.displayName || '');
  const secLeft = Math.max(1, Math.ceil((arena.vsTimeLeftMs || 1000) / 1000));

  const myChar = getCharacterById(selectedCharacter?.id);
  const oppChar = p2?.characterId
    ? getCharacterById(p2.characterId)
    : getOpponentCharacter(myChar.id, isBotOpp, p2?.userId || p2?.displayName);
  const stage = getStageById(arena.roomStageId || selectedStage?.id);

  useEffect(() => {
    setShowDiceModal(false);
    const t = setTimeout(() => {
      setShowDiceModal(true);
    }, 650);
    return () => clearTimeout(t);
  }, [arena.roomId, stage.id]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-3.5 sm:px-6 py-6 font-['Quicksand',sans-serif]">
      <CrayonCard
        variant="elevated"
        padding="lg"
        className="relative w-full max-w-2xl bg-[#FAF5EB] overflow-hidden text-center space-y-5"
        style={{ backgroundColor: '#FAF5EB' }}
      >
        <div className="relative z-10 inline-flex items-center gap-1.5 flex-wrap justify-center px-3.5 py-1 rounded-full bg-white border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] text-xs font-black text-[#3D352E]">
          <PixelModeIcon modeId={arena.selectedMode} size={16} />
          <span>GHÉP TRẬN THÀNH CÔNG</span>
          <span>·</span>
          <span className="text-[#557A46]">{modeMeta.label}</span>
          <span>·</span>
          <span className="text-[#DE5D53] truncate max-w-[160px] sm:max-w-xs">{arena.topicName}</span>
        </div>

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-7 items-center gap-3.5">
          <CrayonCard variant="compact" padding="md" className="sm:col-span-3 flex flex-col items-center gap-2">
            <div className="w-full flex items-center justify-between">
              <CrayonChip tone="primary" active className="text-[10.5px] py-0.5 px-2.5">P1</CrayonChip>
              <span className="text-xs font-black text-[#557A46]">{p1Exp.toLocaleString('vi-VN')} EXP</span>
            </div>
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] overflow-hidden">
              <BvnFaceImg characterId={myChar.id} variant="big" className="w-full h-full object-cover" />
            </div>
            <div className="font-black text-sm sm:text-base text-[#3D352E] truncate max-w-full">
              {p1?.displayName || 'Bạn'} · <span className="text-[#557A46]">{myChar.shortName}</span>
            </div>
            <CrayonChip tone="neutral" className="text-[11px] py-1">
              <PixelRankCrest tierId={t1.tierId} division={t1.division} size={26} />
              <span>{t1.name}</span>
            </CrayonChip>
            {(arena.selfProfile?.winStreak || 0) >= 2 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] border border-[#D97706] text-[10px] font-black text-[#92400E]">
                🔥 Chuỗi {arena.selfProfile.winStreak} thắng
              </span>
            )}
          </CrayonCard>

          <div className="sm:col-span-1 flex flex-col items-center justify-center py-0.5">
            <div className="w-16 h-16 rounded-2xl bg-[#DE5D53] border-2 border-[#3D352E] shadow-[0_4px_0_#3D352E] flex items-center justify-center px-vs-pulse">
              <span className="font-crayon text-2xl font-extrabold text-white">VS</span>
            </div>
            <div className="mt-2.5 text-[11px] font-black bg-[#FDF4DC] text-[#3D352E] px-3 py-0.5 rounded-full border-2 border-[#3D352E]">
              {secLeft <= 1 ? 'SẴN SÀNG!' : `${secLeft}s`}
            </div>
          </div>

          <CrayonCard variant="compact" padding="md" className="sm:col-span-3 flex flex-col items-center gap-2">
            <div className="w-full flex items-center justify-between">
              <CrayonChip tone="coral" active className="text-[10.5px] py-0.5 px-2.5">
                {isBotOpp ? 'CPU' : 'P2'}
              </CrayonChip>
              <span className="text-xs font-black text-[#DE5D53]">{p2Exp.toLocaleString('vi-VN')} EXP</span>
            </div>
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[0_3px_0_#3D352E] overflow-hidden">
              <BvnFaceImg characterId={oppChar.id} variant="big" flip className="w-full h-full object-cover" />
            </div>
            <div className="font-black text-sm sm:text-base text-[#3D352E] truncate max-w-full">
              {p2?.displayName || 'Đối thủ'} · <span className="text-[#DE5D53]">{oppChar.shortName}</span>
            </div>
            <CrayonChip tone="neutral" className="text-[11px] py-1">
              <PixelRankCrest tierId={t2.tierId} division={t2.division} size={26} />
              <span>{t2.name}</span>
            </CrayonChip>
          </CrayonCard>
        </div>
      </CrayonCard>

      {showDiceModal && (
        <MapRouletteSpinner
          targetStageId={stage.id}
          soundMuted={arena.soundMuted}
          subtitle={`Ghép trận thành công (${myChar.shortName} vs ${oppChar.shortName}) — Đang mở hòm sàn đấu...`}
        />
      )}
    </div>
  );
}
