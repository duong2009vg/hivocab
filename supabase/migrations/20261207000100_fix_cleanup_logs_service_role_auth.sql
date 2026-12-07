-- Allow PostgREST service_role requests (where session_user is authenticator and JWT role is read via auth.role() / current_user)
CREATE OR REPLACE FUNCTION public.cleanup_old_database_logs(p_error_log_days integer DEFAULT 30, p_review_log_days integer DEFAULT 180)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    auth.role(),
    ''
  );
  v_err_deleted int := 0;
  v_rev_deleted int := 0;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND current_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin or service_role required';
  END IF;

  DELETE FROM public.system_error_logs
  WHERE created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_error_log_days, 30), 7));
  GET DIAGNOSTICS v_err_deleted = ROW_COUNT;

  DELETE FROM public.word_review_logs
  WHERE reviewed_at < NOW() - make_interval(days => GREATEST(COALESCE(p_review_log_days, 180), 30));
  GET DIAGNOSTICS v_rev_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'errorLogsDeleted', v_err_deleted,
    'reviewLogsDeleted', v_rev_deleted,
    'ranAt', NOW()
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.cleanup_old_database_logs(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cleanup_old_database_logs(integer, integer) TO authenticated, service_role;
