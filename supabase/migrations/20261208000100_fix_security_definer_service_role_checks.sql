-- Fix PostgREST service_role detection in SECURITY DEFINER triggers/functions:
-- PostgREST populates request.jwt.claims (read via auth.role()) while session_user stays 'authenticator'
-- and request.jwt.claim.role is unset. Also remove unsafe current_user check in SECURITY DEFINER cleanup_old_database_logs.

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
 RETURNS trigger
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
BEGIN
  IF v_jwt_role = 'service_role'
     OR session_user IN ('service_role', 'postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Permission denied: cannot modify profile id';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Permission denied: cannot modify profile email directly';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Permission denied: cannot modify profile role';
  END IF;

  IF NEW.tier IS DISTINCT FROM OLD.tier THEN
    RAISE EXCEPTION 'Permission denied: cannot modify tier';
  END IF;

  IF NEW.subscription_plan IS DISTINCT FROM OLD.subscription_plan THEN
    RAISE EXCEPTION 'Permission denied: cannot modify subscription_plan';
  END IF;

  IF NEW.subscription_status IS DISTINCT FROM OLD.subscription_status THEN
    RAISE EXCEPTION 'Permission denied: cannot modify subscription_status';
  END IF;

  IF NEW.subscription_started_at IS DISTINCT FROM OLD.subscription_started_at THEN
    RAISE EXCEPTION 'Permission denied: cannot modify subscription_started_at';
  END IF;

  IF NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at THEN
    RAISE EXCEPTION 'Permission denied: cannot modify subscription_expires_at';
  END IF;

  IF (to_jsonb(NEW) ? 'is_pro' OR to_jsonb(OLD) ? 'is_pro')
     AND ((to_jsonb(NEW) ->> 'is_pro') IS DISTINCT FROM (to_jsonb(OLD) ->> 'is_pro')) THEN
    RAISE EXCEPTION 'Permission denied: cannot modify is_pro flag';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prevent_topic_gating_tampering()
 RETURNS trigger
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
BEGIN
  IF v_jwt_role = 'service_role'
     OR session_user IN ('service_role', 'postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) ? 'is_pro' OR to_jsonb(OLD) ? 'is_pro')
     AND ((to_jsonb(NEW) ->> 'is_pro') IS DISTINCT FROM (to_jsonb(OLD) ->> 'is_pro')) THEN
    RAISE EXCEPTION 'Permission denied: cannot modify topic is_pro flag';
  END IF;

  IF NEW.like_count IS DISTINCT FROM OLD.like_count THEN
    NEW.like_count := OLD.like_count;
  END IF;

  IF NEW.clone_count IS DISTINCT FROM OLD.clone_count THEN
    NEW.clone_count := OLD.clone_count;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_expired_subscriptions()
 RETURNS integer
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
  v_prev_claim_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_expired_count integer := 0;
  v_stale_free_count integer := 0;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: admin or service_role required';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  UPDATE public.profiles
  SET
    tier = 'free',
    subscription_plan = 'free',
    subscription_status = 'expired',
    updated_at = NOW()
  WHERE lower(trim(COALESCE(tier, 'free'))) IN ('pro', 'premium')
    AND lower(trim(COALESCE(subscription_plan, ''))) NOT IN ('lifetime', 'pro_lifetime')
    AND (
      subscription_expires_at IS NULL
      OR subscription_expires_at <= NOW()
      OR lower(trim(COALESCE(subscription_status, ''))) IN ('expired', 'inactive', 'cancelled', 'canceled', 'revoked')
    );
  GET DIAGNOSTICS v_expired_count = ROW_COUNT;

  UPDATE public.profiles
  SET
    subscription_plan = CASE
      WHEN lower(trim(COALESCE(subscription_plan, ''))) IN ('', 'free') THEN subscription_plan
      ELSE 'free'
    END,
    subscription_status = CASE
      WHEN lower(trim(COALESCE(subscription_status, ''))) IN ('expired', 'inactive') THEN subscription_status
      WHEN subscription_expires_at IS NOT NULL THEN 'expired'
      ELSE 'inactive'
    END,
    updated_at = NOW()
  WHERE lower(trim(COALESCE(tier, 'free'))) = 'free'
    AND (
      lower(trim(COALESCE(subscription_plan, ''))) NOT IN ('', 'free')
      OR lower(trim(COALESCE(subscription_status, ''))) NOT IN ('expired', 'inactive')
    );
  GET DIAGNOSTICS v_stale_free_count = ROW_COUNT;

  PERFORM set_config('request.jwt.claim.role', v_prev_claim_role, true);

  RETURN COALESCE(v_expired_count, 0) + COALESCE(v_stale_free_count, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_effective_tier(p_user_id uuid DEFAULT auth.uid())
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    auth.role(),
    ''
  );
  v_caller uuid := auth.uid();
  v_prof RECORD;
  v_tier text;
  v_plan text;
  v_status text;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 'free';
  END IF;

  IF p_user_id IS DISTINCT FROM v_caller
     AND v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: cannot inspect another user tier';
  END IF;

  SELECT tier, subscription_plan, subscription_status, subscription_expires_at
    INTO v_prof
  FROM public.profiles
  WHERE id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN 'free';
  END IF;

  v_tier := lower(trim(COALESCE(v_prof.tier, 'free')));
  v_plan := lower(trim(COALESCE(v_prof.subscription_plan, '')));
  v_status := lower(trim(COALESCE(v_prof.subscription_status, '')));

  IF v_status IN ('expired', 'inactive', 'cancelled', 'canceled', 'revoked') THEN
    RETURN 'free';
  END IF;

  IF v_tier = 'free' THEN
    RETURN 'free';
  END IF;

  IF v_tier = 'lifetime' OR v_plan IN ('lifetime', 'pro_lifetime') THEN
    RETURN 'lifetime';
  END IF;

  IF v_prof.subscription_expires_at IS NULL OR v_prof.subscription_expires_at <= NOW() THEN
    RETURN 'free';
  END IF;

  IF v_tier = 'premium' OR v_plan LIKE 'premium%' THEN
    RETURN 'premium';
  END IF;

  IF v_tier = 'pro' OR v_plan LIKE 'pro%' THEN
    RETURN 'pro';
  END IF;

  RETURN 'free';
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_report_tables_insert()
 RETURNS trigger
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
  v_uid uuid := auth.uid();
  v_recent_count integer := 0;
BEGIN
  IF v_jwt_role = 'service_role'
     OR session_user IN ('service_role', 'postgres', 'supabase_admin')
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'answer_reports' THEN
    NEW.exam_id := LEFT(COALESCE(NEW.exam_id, ''), 120);
    NEW.system_answer := LEFT(COALESCE(NEW.system_answer, ''), 200);
    NEW.reported_answer := LEFT(COALESCE(NEW.reported_answer, ''), 200);
    NEW.note := LEFT(COALESCE(NEW.note, ''), 2000);
    SELECT COUNT(*)::int INTO v_recent_count
    FROM public.answer_reports
    WHERE created_at > NOW() - INTERVAL '10 minutes';
    IF v_recent_count >= 20 THEN
      RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED: Quá nhiều báo cáo trong thời gian ngắn, vui lòng thử lại sau.' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'user_bug_reports' THEN
    NEW.user_id := v_uid;
    NEW.user_email := LEFT(COALESCE(NEW.user_email, ''), 254);
    NEW.report_type := LEFT(COALESCE(NEW.report_type, 'bug'), 40);
    NEW.feature_context := LEFT(COALESCE(NEW.feature_context, ''), 160);
    NEW.description := LEFT(COALESCE(NEW.description, ''), 4000);
    NEW.status := 'pending';
    NEW.admin_note := NULL;
    IF v_uid IS NOT NULL THEN
      SELECT COUNT(*)::int INTO v_recent_count
      FROM public.user_bug_reports
      WHERE user_id = v_uid AND created_at > NOW() - INTERVAL '10 minutes';
      IF v_recent_count >= 8 THEN
        RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED: Bạn gửi quá nhiều góp ý liên tiếp, vui lòng chờ vài phút.' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      SELECT COUNT(*)::int INTO v_recent_count
      FROM public.user_bug_reports
      WHERE user_id IS NULL AND created_at > NOW() - INTERVAL '10 minutes';
      IF v_recent_count >= 12 THEN
        RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED: Hệ thống góp ý đang nhận nhiều yêu cầu, vui lòng thử lại sau.' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'system_error_logs' THEN
    NEW.user_id := v_uid;
    NEW.user_email := LEFT(COALESCE(NEW.user_email, ''), 254);
    NEW.error_message := LEFT(COALESCE(NEW.error_message, ''), 2000);
    NEW.error_stack := LEFT(COALESCE(NEW.error_stack, ''), 8000);
    NEW.component := LEFT(COALESCE(NEW.component, ''), 160);
    NEW.url := LEFT(COALESCE(NEW.url, ''), 500);
    IF v_uid IS NOT NULL THEN
      SELECT COUNT(*)::int INTO v_recent_count
      FROM public.system_error_logs
      WHERE user_id = v_uid AND created_at > NOW() - INTERVAL '10 minutes';
      IF v_recent_count >= 15 THEN
        RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      SELECT COUNT(*)::int INTO v_recent_count
      FROM public.system_error_logs
      WHERE user_id IS NULL AND created_at > NOW() - INTERVAL '10 minutes';
      IF v_recent_count >= 20 THEN
        RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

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
