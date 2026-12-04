-- Revoke implicit PUBLIC execute grants so anon cannot invoke auth-only RPCs
REVOKE EXECUTE ON FUNCTION public.award_xp(text, integer, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_xp(text, integer, text, jsonb) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_user_youtube_video_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_youtube_video_limit() TO authenticated, service_role;
