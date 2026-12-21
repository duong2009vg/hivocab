-- Upgrade Community Chat for Vocab Battle integration (#arena channel, 1-click battle invite cards,
-- win-streak cards, message replies, and emoji reactions via safe SECURITY DEFINER RPC).

-- 1. Expand channel_id constraint to include 'arena' (#Đấu-trường)
DO $$
DECLARE
  v_constraint_name text;
BEGIN
  SELECT c.conname INTO v_constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'community_messages'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%channel_id%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.community_messages DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.community_messages
  ADD CONSTRAINT community_messages_channel_id_check
  CHECK (channel_id IN ('general', 'arena', 'ielts', 'thpt', 'decks'));

-- 2. Add reply, metadata (battle invite / win streak cards), and reactions columns
ALTER TABLE public.community_messages
  ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES public.community_messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reply_preview jsonb,
  ADD COLUMN IF NOT EXISTS metadata jsonb,
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_community_messages_reply_to
  ON public.community_messages (reply_to_id)
  WHERE reply_to_id IS NOT NULL;

-- 3. Update integrity trigger to sanitize reply_preview, metadata, and force clean reactions on INSERT
CREATE OR REPLACE FUNCTION public.enforce_community_message_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_profile_name text;
  v_recent_count integer;
  v_dup_exists boolean;
  v_parent record;
BEGIN
  IF v_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Authentication required to send community chat messages' USING ERRCODE = 'P0001';
  END IF;

  NEW.content := btrim(COALESCE(NEW.content, ''));
  IF char_length(NEW.content) < 1 OR char_length(NEW.content) > 600 THEN
    RAISE EXCEPTION 'Nội dung tin nhắn phải từ 1 đến 600 ký tự' USING ERRCODE = 'P0001';
  END IF;

  -- Rate limit: max 6 messages per 10 seconds per user
  SELECT count(*)::int INTO v_recent_count
  FROM public.community_messages
  WHERE user_id = v_uid
    AND created_at > (now() - interval '10 seconds');
  IF v_recent_count >= 6 THEN
    RAISE EXCEPTION 'Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi vài giây!' USING ERRCODE = 'P0001';
  END IF;

  -- Duplicate check within 12 seconds (skip for battle_invite cards with unique roomCode)
  IF COALESCE(NEW.metadata->>'kind', '') <> 'battle_invite' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.community_messages
      WHERE user_id = v_uid
        AND is_deleted = false
        AND channel_id = NEW.channel_id
        AND content = NEW.content
        AND created_at > (now() - interval '12 seconds')
    ) INTO v_dup_exists;
    IF v_dup_exists THEN
      RAISE EXCEPTION 'Bạn vừa gửi nội dung tương tự, vui lòng đợi một chút.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT full_name INTO v_profile_name
  FROM public.profiles
  WHERE id = v_uid;

  NEW.author_name := COALESCE(NULLIF(btrim(v_profile_name), ''), NULLIF(btrim(NEW.author_name), ''), 'Học viên HiVocab');
  NEW.author_is_pro := COALESCE(public.is_pro(), false);
  NEW.is_deleted := false;
  NEW.reactions := '{}'::jsonb;

  IF NEW.attached_topic_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.topics t
      WHERE t.id = NEW.attached_topic_id AND t.is_public = true
    ) THEN
      NEW.attached_topic_id := NULL;
    END IF;
  END IF;

  -- Populate safe reply snapshot from parent row if reply_to_id is set
  IF NEW.reply_to_id IS NOT NULL THEN
    SELECT id, author_name, content
    INTO v_parent
    FROM public.community_messages
    WHERE id = NEW.reply_to_id AND is_deleted = false;

    IF v_parent.id IS NOT NULL THEN
      NEW.reply_preview := jsonb_build_object(
        'id', v_parent.id,
        'author_name', v_parent.author_name,
        'content', left(v_parent.content, 120)
      );
    ELSE
      NEW.reply_to_id := NULL;
      NEW.reply_preview := NULL;
    END IF;
  ELSE
    NEW.reply_preview := NULL;
  END IF;

  -- Bound metadata payload size and allow only known structured kinds
  IF NEW.metadata IS NOT NULL THEN
    IF jsonb_typeof(NEW.metadata) <> 'object'
       OR octet_length(NEW.metadata::text) > 2048
       OR COALESCE(NEW.metadata->>'kind', '') NOT IN ('battle_invite', 'streak_card') THEN
      NEW.metadata := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Safe atomic reaction toggle RPC (allows any authenticated learner to react without broad UPDATE RLS)
CREATE OR REPLACE FUNCTION public.toggle_community_message_reaction(
  p_message_id uuid,
  p_emoji text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid text := auth.uid()::text;
  v_reactions jsonb;
  v_users jsonb;
  v_next_users jsonb;
  v_exists boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Đăng nhập để thả biểu cảm nhé!' USING ERRCODE = 'P0001';
  END IF;

  IF p_emoji NOT IN ('🔥', '👏', '❤️', '😂') THEN
    RAISE EXCEPTION 'Biểu cảm không hợp lệ' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(reactions, '{}'::jsonb)
  INTO v_reactions
  FROM public.community_messages
  WHERE id = p_message_id AND is_deleted = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tin nhắn không tồn tại' USING ERRCODE = 'P0001';
  END IF;

  v_users := COALESCE(v_reactions -> p_emoji, '[]'::jsonb);
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(v_users) AS u(val)
    WHERE u.val = v_uid
  ) INTO v_exists;

  IF v_exists THEN
    SELECT COALESCE(jsonb_agg(u.val), '[]'::jsonb)
    INTO v_next_users
    FROM jsonb_array_elements_text(v_users) AS u(val)
    WHERE u.val <> v_uid;
  ELSE
    v_next_users := v_users || to_jsonb(v_uid);
  END IF;

  IF jsonb_array_length(v_next_users) = 0 THEN
    v_reactions := v_reactions - p_emoji;
  ELSE
    v_reactions := jsonb_set(v_reactions, ARRAY[p_emoji], v_next_users, true);
  END IF;

  UPDATE public.community_messages
  SET reactions = v_reactions
  WHERE id = p_message_id;

  RETURN v_reactions;
END;
$function$;

REVOKE ALL ON FUNCTION public.toggle_community_message_reaction(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.toggle_community_message_reaction(uuid, text) TO authenticated;
