-- One-time cleanup of all existing battle invite messages + automatic 10-minute TTL purge
-- (3 minutes joinable + 7 minutes "Phòng đã đóng" grace window, then auto-deleted).

-- 1. Partial index for sub-millisecond battle invite expiration sweeps
CREATE INDEX IF NOT EXISTS idx_community_messages_battle_invites_created
  ON public.community_messages (created_at)
  WHERE (metadata->>'kind') = 'battle_invite';

-- 2. One-time purge of all previous battle invite messages from all users
DELETE FROM public.community_messages
WHERE COALESCE(metadata->>'kind', '') = 'battle_invite'
   OR content ILIKE '%#arena?room=%'
   OR content ILIKE '%mở phòng Đấu trường%'
   OR content ILIKE '⚔️ Rủ solo %';

-- 3. Cleanup function (10 minutes after creation = 3 min active + 7 min grace)
CREATE OR REPLACE FUNCTION public.cleanup_expired_battle_invites()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted integer := 0;
BEGIN
  DELETE FROM public.community_messages
  WHERE created_at < (now() - interval '10 minutes')
    AND (
      COALESCE(metadata->>'kind', '') = 'battle_invite'
      OR content ILIKE '%#arena?room=%'
      OR content ILIKE '%mở phòng Đấu trường%'
      OR content ILIKE '⚔️ Rủ solo %'
    );
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$function$;

REVOKE ALL ON FUNCTION public.cleanup_expired_battle_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_battle_invites() TO anon, authenticated;

-- 4. Automatic sweep trigger on new community messages (zero cron dependency)
CREATE OR REPLACE FUNCTION public.trg_fn_cleanup_expired_battle_invites()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.cleanup_expired_battle_invites();
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS trg_auto_purge_expired_battle_invites ON public.community_messages;
CREATE TRIGGER trg_auto_purge_expired_battle_invites
  AFTER INSERT ON public.community_messages
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.trg_fn_cleanup_expired_battle_invites();
