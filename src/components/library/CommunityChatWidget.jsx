// src/components/library/CommunityChatWidget.jsx
// Phòng Chat Cộng Đồng Realtime hợp nhất (Thư viện + Đấu trường 1v1)
// Hỗ trợ: Thẻ mời Solo 1-chạm, Chia sẻ Bộ từ & Chuỗi thắng, Reply tin nhắn, Thả reaction nhanh.
import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Plus,
  X,
  Maximize2,
  Trash2,
  BookOpen,
  Flag,
  RotateCcw,
  Swords,
  CornerUpLeft,
  SmilePlus,
  Flame,
  Trophy,
  Clock,
} from 'lucide-react';
import {
  CHAT_REACTION_EMOJIS,
  isBattleInvitePurged,
  parseBattleInviteFromMessage,
} from '../../hooks/useCommunityChat.js';

function renderCompactTime(iso) {
  if (!iso) return '';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Vừa xong';
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}p`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}g`;
  return `${Math.floor(h / 24)}n`;
}

function getInitials(name) {
  return (String(name || 'HV').trim().slice(0, 2) || 'HV').toUpperCase();
}

export function CommunityChatWidget({
  chat,
  currentUserId,
  getSafeAvatarUrl,
  onOpenTopicDetail,
  onOpenCreateTopic,
  onJoinBattleRoom,
  onCreateAndInviteBattle,
  onShareArenaStreak,
  onExpandChat,
  variant = 'card', // 'card' | 'modal' | 'drawer'
  onCloseModal,
  creatingInvite = false,
}) {
  const scrollContainerRef = useRef(null);
  const inputRef = useRef(null);
  const [openReactMsgId, setOpenReactMsgId] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const isModal = variant === 'modal' || variant === 'drawer';

  // Tick every 20s so expired battle invites flip cleanly to "Phòng đã đóng"
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 20000);
    return () => clearInterval(timer);
  }, []);

  // Auto-scroll to latest message cleanly
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chat.messages.length, chat.activeChannel]);

  // Focus input when clicking Reply
  useEffect(() => {
    if (chat.replyingTo) {
      inputRef.current?.focus();
    }
  }, [chat.replyingTo]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) {
        return;
      }
      chat.sendMessage();
    }
  };

  const activeChannelMeta =
    chat.channels.find((c) => c.id === chat.activeChannel) || chat.channels[0];
  const visibleMessages = (chat.messages || []).filter(
    (msg) => !isBattleInvitePurged(msg, nowTick)
  );

  return (
    <div
      className={
        variant === 'drawer'
          ? 'bg-gradient-to-b from-[#E7EFE3] to-[#F1F7EE] border-[2.5px] border-[#2D2824] rounded-3xl p-3 sm:p-3.5 shadow-[0_5px_0_#2D2824,0_16px_38px_rgba(30,22,18,0.28)] w-[calc(100vw-24px)] max-w-[356px] sm:max-w-[372px] h-[64dvh] max-h-[455px] sm:h-[455px] flex flex-col relative overflow-hidden font-["Quicksand",sans-serif]'
          : variant === 'modal'
            ? 'bg-gradient-to-b from-[#E7EFE3] to-[#F1F7EE] border-[2.5px] border-[#2D2824] rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 shadow-2xl w-full max-w-2xl h-[86vh] sm:h-[640px] flex flex-col relative overflow-hidden'
            : 'bg-gradient-to-b from-[#E7EFE3] to-[#F1F7EE] border-[2.5px] border-[#2D2824] rounded-3xl p-4 xl:p-5 shadow-[3px_3px_0px_#2D2824] relative overflow-hidden flex flex-col h-[480px]'
      }
    >
      {/* Mobile drag-down pill handle inside modal sheet */}
      {variant === 'modal' && (
        <div
          aria-hidden="true"
          data-sheet-handle="true"
          style={{ touchAction: 'none' }}
          className="sm:hidden -mt-1.5 mb-1.5 pt-1 pb-1 flex justify-center cursor-grab active:cursor-grabbing shrink-0"
        >
          <span className="w-10 h-1.5 rounded-full bg-[#B9C5B1]" />
        </div>
      )}

      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white border-2 border-[#2D2824] p-0.5 shadow-[1.5px_1.5px_0px_#2D2824] shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src="/mascot/mascot_cozy.png"
              alt="Bé Hổ HiVocab"
              className="w-full h-full object-contain mix-blend-multiply"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="font-black text-sm text-[#2D2824] truncate">
                {variant === 'drawer' ? 'Chat Đấu trường & Cộng đồng' : 'Chat cộng đồng'}
              </h4>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#4B6B46] bg-white/90 px-1.5 py-0.5 rounded-full border border-[#5A7E56]/40 shrink-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    chat.isRealtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span>{chat.onlineCount}</span>
              </span>
            </div>
            <p className="text-[10.5px] font-semibold text-[#5C6B57] truncate">
              {activeChannelMeta?.desc}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isModal && typeof onOpenCreateTopic === 'function' && (
            <button
              type="button"
              onClick={onOpenCreateTopic}
              title="Tạo & chia sẻ bộ từ mới"
              className="px-2 py-1 rounded-xl bg-white hover:bg-[#FAF5ED] text-[#2D2824] text-[10.5px] font-black border-2 border-[#2D2824] shadow-[1.5px_1.5px_0px_#2D2824] active:translate-y-0.5 transition-all flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Bộ từ</span>
            </button>
          )}
          {!isModal && typeof onExpandChat === 'function' && (
            <button
              type="button"
              onClick={onExpandChat}
              title="Mở rộng khung chat"
              aria-label="Mở rộng khung chat"
              className="w-7 h-7 rounded-xl bg-white hover:bg-[#FAF5ED] text-[#2D2824] border-2 border-[#2D2824] shadow-[1.5px_1.5px_0px_#2D2824] active:translate-y-0.5 transition-all flex items-center justify-center cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          {isModal && typeof onCloseModal === 'function' && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Đóng khung chat"
              className="w-8 h-8 rounded-xl bg-white hover:bg-[#FAF5ED] text-[#2D2824] border-2 border-[#2D2824] shadow-[1.5px_1.5px_0px_#2D2824] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Channel Pills + Optional 1-Click Create & Invite Button in Arena */}
      <div className="flex items-center justify-between gap-1.5 pb-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
          {chat.channels.map((ch) => {
            const isActive = chat.activeChannel === ch.id;
            const isArenaCh = ch.id === 'arena';
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => chat.setActiveChannel(ch.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black border-[1.5px] border-[#2D2824] whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? isArenaCh
                      ? 'bg-[#DE5D53] text-white shadow-[1px_1px_0px_#2D2824]'
                      : 'bg-[#2D2824] text-white shadow-[1px_1px_0px_#5A7E56]'
                    : 'bg-white/90 text-[#2D2824] hover:bg-white'
                }`}
              >
                {isArenaCh && <Swords className="w-3 h-3 shrink-0" />}
                <span>{ch.label}</span>
              </button>
            );
          })}
        </div>

        {typeof onCreateAndInviteBattle === 'function' && (
          <button
            type="button"
            disabled={creatingInvite || chat.isSending}
            onClick={onCreateAndInviteBattle}
            title="Mở phòng riêng và thả thẻ rủ solo ngay vào chat"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#DE5D53] hover:bg-[#C84E45] text-white text-[10.5px] font-black border-2 border-[#2D2824] shadow-[1.5px_1.5px_0px_#2D2824] active:translate-y-0.5 transition-all cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap"
          >
            <Swords className="w-3 h-3 shrink-0" />
            <span>{creatingInvite ? 'Đang mở...' : 'Mở phòng & Rủ'}</span>
          </button>
        )}
      </div>

      {/* Messages Feed Window */}
      <div
        ref={scrollContainerRef}
        onClick={() => openReactMsgId && setOpenReactMsgId(null)}
        className="flex-1 min-h-0 overflow-y-auto bg-white/85 rounded-2xl border-2 border-[#2D2824]/30 p-3 space-y-2.5"
      >
        {chat.isLoading ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-[#68594D]">
            <div className="w-6 h-6 border-[3px] border-[#5A7E56]/25 border-t-[#5A7E56] rounded-full animate-spin" />
            <span className="text-xs font-bold">Đang tải tin nhắn...</span>
          </div>
        ) : chat.chatError ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 p-3">
            <p className="text-xs font-bold text-rose-600">{chat.chatError}</p>
            <button
              type="button"
              onClick={chat.retryFetch}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#2D2824] text-xs font-black text-[#2D2824] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 gap-2">
            {chat.activeChannel === 'arena' ? (
              <Swords className="w-8 h-8 text-[#DE5D53]/50" />
            ) : (
              <MessageSquare className="w-8 h-8 text-[#5A7E56]/40" />
            )}
            <p className="text-xs font-bold text-[#68594D] leading-relaxed">
              Chưa có tin nhắn nào ở kênh <strong className="text-[#2D2824]">{activeChannelMeta?.label}</strong>.
              <br />
              {chat.activeChannel === 'arena'
                ? 'Thả thẻ mời solo hoặc gọi kèo 1v1 ngay nào!'
                : 'Hãy gửi lời chào hoặc hỏi đáp cùng mọi người nhé!'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const isMine = Boolean(currentUserId && msg.user_id === currentUserId);
            const avatarUrl = getSafeAvatarUrl ? getSafeAvatarUrl(msg.author_avatar) : '';
            const topicCard = msg.attached_topic?.is_public ? msg.attached_topic : null;
            const battleInvite = parseBattleInviteFromMessage(msg);
            const isInviteExpired = battleInvite ? nowTick > battleInvite.expiresAt : false;
            const streakCard =
              msg.metadata && msg.metadata.kind === 'streak_card' ? msg.metadata : null;
            const replyPreview =
              msg.reply_preview && typeof msg.reply_preview === 'object' ? msg.reply_preview : null;
            const reactionsObj =
              msg.reactions && typeof msg.reactions === 'object' ? msg.reactions : {};
            const activeReactions = CHAT_REACTION_EMOJIS.map((emoji) => ({
              emoji,
              users: Array.isArray(reactionsObj[emoji]) ? reactionsObj[emoji] : [],
            })).filter((r) => r.users.length > 0);

            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2 group ${isMine ? 'flex-row-reverse' : ''}`}
              >
                <div className="w-7 h-7 rounded-full bg-[#E8EFE5] border border-[#2D2824] flex items-center justify-center text-[10px] font-black text-[#5A7E56] shrink-0 overflow-hidden mt-0.5">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getInitials(msg.author_name)
                  )}
                </div>

                <div
                  className={`min-w-0 max-w-[84%] rounded-2xl px-3 py-2 border relative ${
                    isMine
                      ? 'bg-[#E7EFE3] border-[#5A7E56]/50 text-[#1F2A1E]'
                      : 'bg-[#FAF5ED] border-[#2D2824]/15 text-[#2D2824]'
                  }`}
                >
                  {/* Author + Meta + Hover Actions (Reply, React, Delete/Report) */}
                  <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <span className="text-[11px] font-black truncate max-w-[130px]">
                      {msg.author_name || 'Học viên'}
                    </span>
                    {msg.author_is_pro && (
                      <span className="text-[9px] font-black px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 leading-none">
                        PRO
                      </span>
                    )}
                    <span className="text-[9.5px] font-semibold text-[#786F66]">
                      {renderCompactTime(msg.created_at)}
                    </span>

                    <div className="ml-auto flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          chat.setReplyingTo({
                            id: msg.id,
                            author_name: msg.author_name || 'Học viên',
                            content: msg.content,
                          });
                        }}
                        title="Trả lời tin nhắn này"
                        className="text-[#68594D] hover:text-[#2D2824] p-0.5 cursor-pointer"
                      >
                        <CornerUpLeft className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenReactMsgId((cur) => (cur === msg.id ? null : msg.id));
                        }}
                        title="Thả biểu cảm"
                        className="text-[#68594D] hover:text-[#DE5D53] p-0.5 cursor-pointer"
                      >
                        <SmilePlus className="w-3 h-3" />
                      </button>

                      {isMine ? (
                        <button
                          type="button"
                          onClick={() => chat.deleteMessage(msg.id)}
                          title="Xóa tin nhắn"
                          className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            window.openBugReportModal?.({
                              initialType: 'feedback',
                              feature: 'Chat cộng đồng',
                              title: `Báo cáo tin nhắn của ${msg.author_name || 'thành viên'}`,
                              contextData: { message_id: msg.id, channel_id: msg.channel_id },
                            })
                          }
                          title="Báo cáo tin nhắn"
                          className="text-[#786F66] hover:text-[#E66946] p-0.5 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Reaction Picker Popover */}
                  {openReactMsgId === msg.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute -top-8 ${isMine ? 'right-1' : 'left-1'} z-20 flex items-center gap-0.5 bg-white border-2 border-[#2D2824] rounded-full px-1.5 py-0.5 shadow-[2px_2px_0px_#2D2824]`}
                    >
                      {CHAT_REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            chat.toggleReaction?.(msg.id, emoji);
                            setOpenReactMsgId(null);
                          }}
                          className="w-6 h-6 rounded-full hover:bg-[#FAF5EB] flex items-center justify-center text-xs transition-transform hover:scale-125 cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Replied Message Quote */}
                  {replyPreview && (
                    <div className="mb-1.5 px-2 py-1 rounded-lg bg-white/75 border-l-[3px] border-[#5A7E56] text-[10.5px] leading-snug">
                      <div className="font-black text-[#4B6B46] truncate">
                        Trả lời {replyPreview.author_name || 'Học viên'}
                      </div>
                      <div className="text-[#68594D] truncate">{replyPreview.content}</div>
                    </div>
                  )}

                  {/* Message Body (hide raw URL dump when rendered as rich Battle Invite Card) */}
                  {!battleInvite && (
                    <p className="text-xs font-medium leading-relaxed whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                  )}

                  {/* 1-Click Interactive Battle Invite Card */}
                  {battleInvite && (
                    <div
                      className={`mt-1 rounded-xl border-2 p-2.5 space-y-2 transition-opacity ${
                        isInviteExpired
                          ? 'bg-[#F4EFE6] border-[#2D2824]/25 opacity-70'
                          : 'bg-[#FFFDF7] border-[#2D2824] shadow-[2px_2px_0px_#2D2824]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black border ${
                                isInviteExpired
                                  ? 'bg-[#E8E0D5] text-[#6E6259] border-[#2D2824]/20'
                                  : 'bg-[#FFF0EE] text-[#C83E2B] border-[#DE5D53]/50'
                              }`}
                            >
                              <Swords className="w-2.5 h-2.5 shrink-0" />
                              <span>{battleInvite.modeLabel}</span>
                            </span>
                            <span className="font-mono text-[10.5px] font-black px-1.5 py-0.5 rounded-md bg-[#FDF4DC] text-[#3D352E] border border-[#2D2824]/30">
                              {battleInvite.roomCode}
                            </span>
                          </div>
                          <div className="text-[11.5px] font-black text-[#2D2824] mt-1 truncate">
                            {battleInvite.topicName}
                          </div>
                        </div>
                      </div>

                      {isInviteExpired ? (
                        <div className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-[#786F66]">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Phòng đã đóng / hết hạn</span>
                        </div>
                      ) : isMine ? (
                        <div className="text-[10.5px] font-extrabold text-[#4B6B46]">
                          ✓ Phòng của bạn đang mở — chờ đối thủ vào...
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof onJoinBattleRoom === 'function') {
                              onJoinBattleRoom(battleInvite.roomCode);
                            } else if (typeof window !== 'undefined') {
                              window.location.hash = `#arena?room=${encodeURIComponent(battleInvite.roomCode)}`;
                            }
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DE5D53] hover:bg-[#C84E45] text-white text-xs font-black border-2 border-[#2D2824] shadow-[1.5px_1.5px_0px_#2D2824] active:translate-y-0.5 transition-all cursor-pointer"
                        >
                          <Swords className="w-3.5 h-3.5 shrink-0" />
                          <span>Vào solo ngay</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Win Streak / Rank Achievement Card */}
                  {streakCard && (
                    <div className="mt-1.5 rounded-xl bg-gradient-to-r from-[#FFF7DF] to-[#FEF1C7] border-2 border-[#2D2824] p-2.5 shadow-[2px_2px_0px_#2D2824] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#9A5B13]">
                          <Trophy className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>{streakCard.rankName || 'Đấu trường HiVocab'}</span>
                        </span>
                        {Number(streakCard.winStreak) > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#DE5D53] text-white text-[10px] font-black border border-[#2D2824]">
                            <Flame className="w-3 h-3" />
                            <span>Chuỗi {streakCard.winStreak} thắng</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] font-extrabold text-[#5E5147] flex items-center gap-2.5">
                        <span>{streakCard.wins || 0} trận thắng</span>
                        <span>·</span>
                        <span>{Number(streakCard.exp || 0).toLocaleString('vi-VN')} EXP</span>
                      </div>
                    </div>
                  )}

                  {/* Attached Public Topic Deck Card */}
                  {topicCard && (
                    <button
                      type="button"
                      onClick={() => onOpenTopicDetail?.(topicCard.id)}
                      className="mt-1.5 w-full text-left px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#FEF8EA] border border-[#2D2824]/40 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#5A7E56] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black text-[#2D2824] truncate">
                          {topicCard.name}
                        </div>
                        <div className="text-[10px] font-semibold text-[#68594D]">
                          {topicCard.word_count || 0} từ vựng · Nhấn để xem
                        </div>
                      </div>
                    </button>
                  )}

                  {/* Active Reactions Row */}
                  {activeReactions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      {activeReactions.map(({ emoji, users }) => {
                        const iReacted = Boolean(currentUserId && users.includes(currentUserId));
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => chat.toggleReaction?.(msg.id, emoji)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10.5px] font-black border transition-all cursor-pointer ${
                              iReacted
                                ? 'bg-[#FFF3D1] border-[#2D2824] text-[#2D2824] shadow-[1px_1px_0px_#2D2824]'
                                : 'bg-white/90 border-[#2D2824]/25 text-[#554D42] hover:border-[#2D2824]'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="tabular-nums">{users.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Composer + Reply Preview + Attachment Picker */}
      <div className="pt-2.5 shrink-0 relative">
        {chat.isAttachMenuOpen && (
          <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border-2 border-[#2D2824] rounded-2xl shadow-[3px_3px_0px_#2D2824] p-2.5 z-20 max-h-56 overflow-y-auto space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-[#2D2824]">
                Đính kèm nhanh vào tin nhắn
              </span>
              <button
                type="button"
                onClick={() => chat.setIsAttachMenuOpen(false)}
                className="text-[#68594D] hover:text-[#2D2824] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {typeof onShareArenaStreak === 'function' && (
              <button
                type="button"
                onClick={() => {
                  chat.setIsAttachMenuOpen(false);
                  onShareArenaStreak();
                }}
                className="w-full text-left px-2.5 py-2 rounded-xl bg-[#FFF7DF] hover:bg-[#FDEBC1] border border-[#2D2824]/30 text-xs font-black text-[#8C5311] flex items-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Khoe hạng &amp; chuỗi thắng Đấu trường</span>
              </button>
            )}

            <div className="space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wide text-[#786F66] px-1">
                Bộ từ công khai của bạn
              </div>
              {chat.myPublicTopics.length === 0 ? (
                <p className="text-[11px] font-semibold text-[#68594D] px-1 py-0.5">
                  Chưa có bộ từ công khai nào. Bật Công khai ở mục Bộ từ của tôi để chia sẻ nhé!
                </p>
              ) : (
                chat.myPublicTopics.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      chat.setAttachedTopic(t);
                      chat.setIsAttachMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[#E7EFE3] text-xs font-bold text-[#2D2824] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{t.name}</span>
                    <span className="text-[10px] font-semibold text-[#5A7E56] shrink-0">
                      {t.word_count || 0} từ
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Replying To Banner */}
        {chat.replyingTo && (
          <div className="mb-1.5 px-2.5 py-1 rounded-xl bg-[#EEF5EC] border border-[#5A7E56]/60 flex items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0 flex items-center gap-1.5">
              <CornerUpLeft className="w-3 h-3 text-[#4B6B46] shrink-0" />
              <span className="font-black text-[#26502D] shrink-0">
                {chat.replyingTo.author_name}:
              </span>
              <span className="font-semibold text-[#554D42] truncate">
                {chat.replyingTo.content}
              </span>
            </div>
            <button
              type="button"
              onClick={() => chat.setReplyingTo(null)}
              className="text-[#68594D] hover:text-rose-600 shrink-0 cursor-pointer"
              aria-label="Hủy trả lời"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attached Topic Banner */}
        {chat.attachedTopic && (
          <div className="mb-1.5 px-2.5 py-1 rounded-xl bg-white border border-[#2D2824] flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#2D2824] truncate flex items-center gap-1">
              <BookOpen className="w-3 h-3 text-[#5A7E56] shrink-0" />
              <span className="truncate">Đính kèm: {chat.attachedTopic.name}</span>
            </span>
            <button
              type="button"
              onClick={() => chat.setAttachedTopic(null)}
              className="text-rose-500 hover:text-rose-700 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={chat.toggleAttachMenu}
            title="Đính kèm bộ từ hoặc khoe thành tích"
            className="w-9 h-9 rounded-xl bg-white hover:bg-[#FAF5ED] border-2 border-[#2D2824] text-[#2D2824] flex items-center justify-center shrink-0 shadow-[1.5px_1.5px_0px_#2D2824] active:translate-y-0.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={chat.messageInput}
            onChange={(e) => chat.setMessageInput(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={600}
            placeholder={
              chat.activeChannel === 'arena'
                ? 'Gọi kèo solo hoặc nhắn trong #Đấu-trường...'
                : 'Nhắn tin cùng cộng đồng...'
            }
            className="flex-1 min-w-0 bg-white rounded-xl px-3 py-2 text-xs font-semibold text-[#2D2824] placeholder:text-stone-400 border-2 border-[#2D2824] focus:outline-none focus:ring-2 focus:ring-[#5A7E56]"
          />

          <button
            type="button"
            onClick={chat.sendMessage}
            disabled={(!chat.messageInput.trim() && !chat.attachedTopic) || chat.isSending}
            aria-label="Gửi tin nhắn"
            className="w-9 h-9 rounded-xl bg-[#5A7E56] hover:bg-[#4B6B46] text-white border-2 border-[#2D2824] flex items-center justify-center shrink-0 shadow-[1.5px_1.5px_0px_#2D2824] disabled:opacity-45 active:scale-95 transition-all cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default CommunityChatWidget;
