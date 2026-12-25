// src/hooks/useCommunityChat.js
// Hook quản lý Phòng Chat Cộng Đồng Realtime (Thư viện + Đấu trường 1v1) trên Supabase Postgres + Realtime
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabaseClient.js';

export const CHAT_CHANNELS = [
  { id: 'general', label: '#Chung', title: 'Phòng Chung', desc: 'Giao lưu & hỏi đáp từ vựng mỗi ngày' },
  { id: 'arena', label: '#Đấu-trường', title: 'Đấu trường 1v1', desc: 'Gạ solo, mở phòng & khoe chuỗi thắng' },
  { id: 'ielts', label: '#IELTS', title: 'IELTS Reading', desc: 'Thảo luận bài đọc & từ học thuật' },
  { id: 'thpt', label: '#THPT', title: 'THPT-QG', desc: 'Ôn thi TN THPT & ĐGNL' },
  { id: 'decks', label: '#Bộ từ', title: 'Chia sẻ Bộ từ', desc: 'Gửi & xin bộ thẻ từ chất lượng' },
];

export const CHAT_REACTION_EMOJIS = ['🔥', '👏', '❤️', '😂'];
export const BATTLE_INVITE_TTL_MS = 3 * 60 * 1000;
export const BATTLE_INVITE_PURGE_TTL_MS = 10 * 60 * 1000;

export function isBattleInvitePurged(msg, nowMs = Date.now()) {
  const invite = parseBattleInviteFromMessage(msg);
  if (!invite) return false;
  return nowMs > invite.createdAt + BATTLE_INVITE_PURGE_TTL_MS;
}

const TOPIC_ATTACHMENT_SELECT = 'id, name, icon, word_count, is_public';
const MESSAGE_SELECT = `
  id, channel_id, user_id, author_name, author_avatar, author_is_pro,
  content, attached_topic_id, reply_to_id, reply_preview, metadata, reactions,
  is_deleted, created_at,
  attached_topic:topics!attached_topic_id(${TOPIC_ATTACHMENT_SELECT})
`;

export function parseBattleInviteFromMessage(msg) {
  if (!msg) return null;
  if (msg.metadata && msg.metadata.kind === 'battle_invite' && msg.metadata.roomCode) {
    const createdMs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
    const expiresAt = Number(msg.metadata.expiresAt) || createdMs + BATTLE_INVITE_TTL_MS;
    return {
      roomCode: String(msg.metadata.roomCode).trim().toUpperCase(),
      mode: msg.metadata.mode || 'speed_blitz',
      modeLabel: msg.metadata.modeLabel || 'Đấu trường 1v1',
      topicName: msg.metadata.topicName || 'Kho Từ Vựng Chung HiVocab',
      expiresAt,
      createdAt: createdMs,
    };
  }
  // Legacy plain-text invite fallback: Nhập mã [ABCD] ... #arena?room=ABCD
  const content = String(msg.content || '');
  const match = content.match(/#arena\?room=([A-Za-z0-9]{4,8})/i) || content.match(/mã\s*\[([A-Za-z0-9]{4,8})\]/i);
  if (!match) return null;
  const createdMs = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
  const modeMatch = content.match(/"([^"]+)"/);
  const topicMatch = content.match(/\(([^)]+)\)/);
  return {
    roomCode: match[1].toUpperCase(),
    mode: 'speed_blitz',
    modeLabel: modeMatch?.[1] || 'Đấu trường 1v1',
    topicName: topicMatch?.[1] || 'Kho Từ Vựng Chung',
    expiresAt: createdMs + BATTLE_INVITE_TTL_MS,
    createdAt: createdMs,
  };
}

async function resolveCurrentSender() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    if (typeof window !== 'undefined' && window.openRequireLoginModal) {
      window.openRequireLoginModal(
        'Đăng nhập để trò chuyện và rủ solo cùng cộng đồng nhé!',
        'Đăng nhập để tham gia Chat 💬',
        'gửi tin nhắn cộng đồng'
      );
    } else {
      window.showHiToast?.('Vui lòng đăng nhập để gửi tin nhắn!', 'error');
    }
    return null;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle();

  const authorName =
    profile?.full_name ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Học viên HiVocab';
  const authorAvatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || null;

  return { user, authorName, authorAvatar };
}

export async function publishBattleInviteMessage({
  roomCode,
  mode = 'speed_blitz',
  modeLabel = 'Tốc Độ Thần Tốc',
  topicName = 'Kho Từ Vựng Chung HiVocab',
  channelId = 'arena',
} = {}) {
  const cleanCode = String(roomCode || '').trim().toUpperCase();
  if (!cleanCode) return null;
  const sender = await resolveCurrentSender();
  if (!sender) return null;

  const expiresAt = Date.now() + BATTLE_INVITE_TTL_MS;
  const { data: inserted, error } = await supabase
    .from('community_messages')
    .insert({
      channel_id: channelId,
      user_id: sender.user.id,
      author_name: sender.authorName,
      author_avatar: sender.authorAvatar,
      content: `⚔️ Rủ solo "${modeLabel}" (${topicName}) — Mã phòng [${cleanCode}]`,
      metadata: {
        kind: 'battle_invite',
        roomCode: cleanCode,
        mode,
        modeLabel,
        topicName,
        expiresAt,
      },
    })
    .select(MESSAGE_SELECT)
    .single();

  if (error) throw error;
  return inserted;
}

export function useCommunityChat({
  currentUserId = null,
  enabled = true,
  initialChannel = 'general',
  isOpen = true,
} = {}) {
  const [activeChannel, setActiveChannel] = useState(initialChannel);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [chatError, setChatError] = useState(null);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [unreadCount, setUnreadCount] = useState(0);

  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [attachedTopic, setAttachedTopic] = useState(null);
  const [replyingTo, setReplyingTo] = useState(null);
  const [myPublicTopics, setMyPublicTopics] = useState([]);
  const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);

  const activeChannelRef = useRef(activeChannel);
  activeChannelRef.current = activeChannel;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
    }
  }, [isOpen]);

  // Fetch initial latest 45 messages for active channel
  const fetchMessages = useCallback(async (channelId) => {
    setIsLoading(true);
    setChatError(null);
    try {
      const { data, error } = await supabase
        .from('community_messages')
        .select(MESSAGE_SELECT)
        .eq('channel_id', channelId)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(45);

      if (error) throw error;
      const nowMs = Date.now();
      const rawRows = [...(data || [])].reverse();
      const hasStaleInvites = rawRows.some((m) => isBattleInvitePurged(m, nowMs));
      const chronological = hasStaleInvites
        ? rawRows.filter((m) => !isBattleInvitePurged(m, nowMs))
        : rawRows;
      if (hasStaleInvites) {
        Promise.resolve(supabase.rpc('cleanup_expired_battle_invites')).catch(() => {});
      }
      if (activeChannelRef.current === channelId) {
        setMessages(chronological);
      }
    } catch (err) {
      console.warn('[useCommunityChat] fetchMessages error:', err);
      if (activeChannelRef.current === channelId) {
        setChatError(err.message || 'Không thể tải tin nhắn cộng đồng.');
      }
    } finally {
      if (activeChannelRef.current === channelId) {
        setIsLoading(false);
      }
    }
  }, []);

  // Load initial messages + subscribe to Supabase Realtime while enabled
  useEffect(() => {
    if (!enabled) return;

    const channelId = activeChannel;
    fetchMessages(channelId);

    const presenceKey = currentUserId || `guest-${Math.random().toString(36).slice(2, 8)}`;
    const rtChannel = supabase
      .channel(`library-chat:${channelId}`, {
        config: { presence: { key: presenceKey } },
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'community_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        async (payload) => {
          const row = payload?.new;
          if (!row || row.is_deleted) return;

          let enrichedRow = row;
          if (row.attached_topic_id && !row.attached_topic) {
            try {
              const { data: topicRow } = await supabase
                .from('topics')
                .select(TOPIC_ATTACHMENT_SELECT)
                .eq('id', row.attached_topic_id)
                .maybeSingle();
              if (topicRow) {
                enrichedRow = { ...row, attached_topic: topicRow };
              }
            } catch (_) {}
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === enrichedRow.id)) return prev;
            return [...prev, enrichedRow].slice(-60);
          });

          if (!isOpenRef.current && row.user_id !== currentUserIdRef.current) {
            setUnreadCount((c) => Math.min(99, c + 1));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'community_messages',
          filter: `channel_id=eq.${channelId}`,
        },
        (payload) => {
          const updated = payload?.new;
          if (!updated) return;
          if (updated.is_deleted) {
            setMessages((prev) => prev.filter((m) => m.id !== updated.id));
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'community_messages',
        },
        (payload) => {
          const deletedId = payload?.old?.id;
          if (!deletedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        }
      )
      .on('presence', { event: 'sync' }, () => {
        try {
          const state = rtChannel.presenceState();
          const count = Object.keys(state || {}).length;
          setOnlineCount(Math.max(1, count));
        } catch (_) {}
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setIsRealtimeConnected(true);
          try {
            await rtChannel.track({ online_at: new Date().toISOString() });
          } catch (_) {}
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setIsRealtimeConnected(false);
        }
      });

    return () => {
      setIsRealtimeConnected(false);
      supabase.removeChannel(rtChannel);
    };
  }, [enabled, activeChannel, currentUserId, fetchMessages]);

  const loadMyPublicTopics = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMyPublicTopics([]);
        return;
      }
      const { data, error } = await supabase
        .from('topics')
        .select(TOPIC_ATTACHMENT_SELECT)
        .eq('user_id', user.id)
        .eq('is_public', true)
        .order('created_at', { ascending: false })
        .limit(12);
      if (error) throw error;
      setMyPublicTopics(data || []);
    } catch (_) {
      setMyPublicTopics([]);
    }
  }, []);

  const toggleAttachMenu = useCallback(async () => {
    const next = !isAttachMenuOpen;
    setIsAttachMenuOpen(next);
    if (next) {
      await loadMyPublicTopics();
    }
  }, [isAttachMenuOpen, loadMyPublicTopics]);

  const appendMessageLocal = useCallback((inserted) => {
    if (!inserted) return;
    if (inserted.channel_id !== activeChannelRef.current) return;
    setMessages((prev) => {
      if (prev.some((m) => m.id === inserted.id)) return prev;
      return [...prev, inserted].slice(-60);
    });
  }, []);

  const sendMessage = useCallback(async () => {
    const trimmed = messageInput.trim();
    if ((!trimmed && !attachedTopic) || isSending) return false;

    const finalContent =
      trimmed || `Mình chia sẻ bộ từ "${attachedTopic?.name || 'Từ vựng'}" để mọi người cùng học nhé!`;

    setIsSending(true);
    try {
      const sender = await resolveCurrentSender();
      if (!sender) return false;

      const { data: inserted, error } = await supabase
        .from('community_messages')
        .insert({
          channel_id: activeChannel,
          user_id: sender.user.id,
          author_name: sender.authorName,
          author_avatar: sender.authorAvatar,
          content: finalContent,
          attached_topic_id: attachedTopic?.id || null,
          reply_to_id: replyingTo?.id || null,
        })
        .select(MESSAGE_SELECT)
        .single();

      if (error) throw error;

      setMessageInput('');
      setAttachedTopic(null);
      setReplyingTo(null);
      setIsAttachMenuOpen(false);
      appendMessageLocal(inserted);
      return true;
    } catch (err) {
      window.showHiToast?.(err.message || 'Không thể gửi tin nhắn lúc này.', 'error');
      return false;
    } finally {
      setIsSending(false);
    }
  }, [messageInput, attachedTopic, replyingTo, isSending, activeChannel, appendMessageLocal]);

  const sendBattleInvite = useCallback(
    async ({ roomCode, mode, modeLabel, topicName, channelId } = {}) => {
      if (!roomCode || isSending) return false;
      setIsSending(true);
      try {
        const targetChannel = channelId || activeChannelRef.current || 'arena';
        const inserted = await publishBattleInviteMessage({
          roomCode,
          mode,
          modeLabel,
          topicName,
          channelId: targetChannel,
        });
        if (!inserted) return false;
        appendMessageLocal(inserted);
        return true;
      } catch (err) {
        window.showHiToast?.(err.message || 'Không thể gửi thẻ mời solo.', 'error');
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [isSending, appendMessageLocal]
  );

  const sendStreakCard = useCallback(
    async ({ winStreak = 0, wins = 0, rankName = 'Đồng IV', exp = 0, elo = 1000, note = '' } = {}) => {
      if (isSending) return false;
      setIsSending(true);
      try {
        const sender = await resolveCurrentSender();
        if (!sender) return false;

        const safeStreak = Math.max(0, Number(winStreak) || 0);
        const safeWins = Math.max(0, Number(wins) || 0);
        const content =
          String(note || '').trim() ||
          (safeStreak >= 2
            ? `🔥 Đang giữ chuỗi ${safeStreak} trận thắng liên tiếp (${rankName})! Có ai nhận kèo không?`
            : `🏆 Thành tích Đấu trường của mình: ${rankName} · ${safeWins} trận thắng!`);

        const { data: inserted, error } = await supabase
          .from('community_messages')
          .insert({
            channel_id: activeChannel,
            user_id: sender.user.id,
            author_name: sender.authorName,
            author_avatar: sender.authorAvatar,
            content,
            metadata: {
              kind: 'streak_card',
              winStreak: safeStreak,
              wins: safeWins,
              rankName: String(rankName || 'Đồng IV'),
              exp: Math.max(0, Number(exp) || 0),
              elo: Math.max(0, Number(elo) || 1000),
            },
          })
          .select(MESSAGE_SELECT)
          .single();

        if (error) throw error;
        setIsAttachMenuOpen(false);
        appendMessageLocal(inserted);
        return true;
      } catch (err) {
        window.showHiToast?.(err.message || 'Không thể chia sẻ thành tích lúc này.', 'error');
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [isSending, activeChannel, appendMessageLocal]
  );

  const toggleReaction = useCallback(
    async (messageId, emoji) => {
      if (!messageId || !CHAT_REACTION_EMOJIS.includes(emoji)) return;
      const uid = currentUserIdRef.current;
      if (!uid) {
        if (typeof window !== 'undefined' && window.openRequireLoginModal) {
          window.openRequireLoginModal(
            'Đăng nhập để thả biểu cảm cho tin nhắn nhé!',
            'Đăng nhập để tương tác 💬',
            'thả biểu cảm tin nhắn'
          );
        }
        return;
      }

      // Optimistic local toggle
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const nextReactions = { ...(m.reactions && typeof m.reactions === 'object' ? m.reactions : {}) };
          const list = Array.isArray(nextReactions[emoji]) ? [...nextReactions[emoji]] : [];
          const idx = list.indexOf(uid);
          if (idx >= 0) {
            list.splice(idx, 1);
          } else {
            list.push(uid);
          }
          if (list.length === 0) delete nextReactions[emoji];
          else nextReactions[emoji] = list;
          return { ...m, reactions: nextReactions };
        })
      );

      try {
        const { data, error } = await supabase.rpc('toggle_community_message_reaction', {
          p_message_id: messageId,
          p_emoji: emoji,
        });
        if (error) throw error;
        if (data && typeof data === 'object') {
          setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, reactions: data } : m))
          );
        }
      } catch (err) {
        window.showHiToast?.(err.message || 'Không thể thả biểu cảm lúc này.', 'error');
        fetchMessages(activeChannelRef.current);
      }
    },
    [fetchMessages]
  );

  const deleteMessage = useCallback(
    async (messageId) => {
      if (!messageId) return;
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      try {
        const { error } = await supabase
          .from('community_messages')
          .delete()
          .eq('id', messageId);
        if (error) throw error;
      } catch (err) {
        window.showHiToast?.(err.message || 'Không thể xóa tin nhắn.', 'error');
        fetchMessages(activeChannelRef.current);
      }
    },
    [fetchMessages]
  );

  return {
    channels: CHAT_CHANNELS,
    activeChannel,
    setActiveChannel,
    messages,
    isLoading,
    chatError,
    isRealtimeConnected,
    onlineCount,
    unreadCount,
    clearUnread: () => setUnreadCount(0),
    messageInput,
    setMessageInput,
    isSending,
    attachedTopic,
    setAttachedTopic,
    replyingTo,
    setReplyingTo,
    myPublicTopics,
    isAttachMenuOpen,
    setIsAttachMenuOpen,
    toggleAttachMenu,
    sendMessage,
    sendBattleInvite,
    sendStreakCard,
    toggleReaction,
    deleteMessage,
    retryFetch: () => fetchMessages(activeChannel),
  };
}
