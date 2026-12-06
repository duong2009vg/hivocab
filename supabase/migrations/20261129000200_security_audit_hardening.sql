-- ============================================================================
-- HiVocab Migration: Security Audit Remediation & Least-Privilege Hardening
-- Migration: 20261129000200_security_audit_hardening.sql
-- ============================================================================
-- 1. Add safe public non-Pro word pool RPC for Battle Arena (no private/Pro leak)
-- 2. Harden get_effective_tier() against cross-user tier enumeration
-- 3. Fix passage/test-level Pro paywall bypass in get_words_in_lesson() and align
--    get_words_in_passage / clone_public_topic / lookup_dictionary_word(_v2)
-- 4. Revoke PUBLIC/anon EXECUTE on triggers, admin RPCs & auth-only RPCs
-- 5. Add DB-level anti-spam rate & payload size guards on public report tables
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Safe Battle Arena General Word Pool RPC (system non-Pro topics ONLY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_battle_general_word_pool(p_limit integer DEFAULT 200)
RETURNS TABLE (
  id uuid,
  word text,
  phonetic text,
  meaning text,
  example_sentence text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
  SELECT
    w.id,
    w.word,
    w.phonetic,
    w.meaning,
    w.example_sentence
  FROM public.words w
  INNER JOIN public.topics t ON t.id = w.topic_id
  LEFT JOIN public.passages p ON p.id = w.passage_id
  LEFT JOIN public.tests te ON te.id = p.test_id
  WHERE t.user_id IS NULL
    AND NOT COALESCE(t.is_pro, false)
    AND NOT COALESCE(p.is_pro, false)
    AND NOT COALESCE(te.is_pro, false)
    AND w.word IS NOT NULL
    AND w.meaning IS NOT NULL
    AND w.phonetic IS NOT NULL
    AND w.example_sentence IS NOT NULL
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 10), 250);
$hivocab$;

REVOKE ALL ON FUNCTION public.get_battle_general_word_pool(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_battle_general_word_pool(integer) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Harden get_effective_tier() against cross-user UUID enumeration
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_effective_tier(p_user_id uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_caller uuid := auth.uid();
  v_prof RECORD;
  v_tier text;
  v_plan text;
  v_status text;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 'free';
  END IF;

  -- Prevent horizontal user tier enumeration across arbitrary UUIDs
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
$hivocab$;

REVOKE ALL ON FUNCTION public.get_effective_tier(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_tier(uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Fix passage/test-level Pro paywall bypass in get_words_in_lesson()
--    and align Pro checks in get_words_in_passage / clone_public_topic / lookup_dictionary_word(_v2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_words_in_lesson(p_topic_id uuid, p_lesson_index integer DEFAULT 0)
RETURNS TABLE(
  id uuid, word text, pos text, phonetic text, meaning text, english_meaning text,
  example_sentence text, image_url text, lesson_order integer, word_order integer,
  passage_id uuid, created_at timestamp with time zone, level integer,
  next_review_at timestamp with time zone, last_reviewed_at timestamp with time zone,
  review_count integer, stability double precision, difficulty double precision,
  fsrs_state smallint, lapses integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_is_pro boolean := COALESCE(public.is_pro(), false);
  v_is_owner boolean := false;
  v_idx integer := GREATEST(COALESCE(p_lesson_index, 0), 0);
  v_has_named boolean := false;
  v_has_exact_lesson boolean := false;
BEGIN
  SELECT (v_uid IS NOT NULL AND t.user_id = v_uid)
    INTO v_is_owner
  FROM public.topics t
  WHERE t.id = p_topic_id
    AND (
      (v_uid IS NOT NULL AND t.user_id = v_uid)
      OR ((t.user_id IS NULL OR t.is_public = true) AND (NOT COALESCE(t.is_pro, false) OR v_is_pro))
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.words w
    WHERE w.topic_id = p_topic_id AND w.lesson_name IS NOT NULL AND w.lesson_order IS NOT NULL
  ) INTO v_has_named;

  IF v_has_named THEN
    SELECT EXISTS (
      SELECT 1 FROM public.words w
      WHERE w.topic_id = p_topic_id AND w.lesson_order = v_idx AND w.lesson_name IS NOT NULL
    ) INTO v_has_exact_lesson;

    IF v_has_exact_lesson THEN
      RETURN QUERY
      SELECT
        w.id, w.word, w.pos, w.phonetic, w.meaning, w.english_meaning,
        w.example_sentence, w.image_url, w.lesson_order, w.word_order, w.passage_id, w.created_at,
        COALESCE(wp.level, 0)::integer AS level,
        wp.next_review_at,
        wp.last_reviewed_at,
        COALESCE(wp.review_count, 0)::integer AS review_count,
        wp.stability,
        wp.difficulty,
        COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
        COALESCE(wp.lapses, 0)::integer AS lapses
      FROM public.words w
      LEFT JOIN public.passages p ON p.id = w.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      LEFT JOIN public.word_progress wp ON wp.word_id = w.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
      WHERE w.topic_id = p_topic_id
        AND w.lesson_order = v_idx
        AND w.lesson_name IS NOT NULL
        AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
      ORDER BY w.word_order ASC NULLS LAST, w.created_at ASC;
    ELSE
      RETURN QUERY
      SELECT
        w.id, w.word, w.pos, w.phonetic, w.meaning, w.english_meaning,
        w.example_sentence, w.image_url, w.lesson_order, w.word_order, w.passage_id, w.created_at,
        COALESCE(wp.level, 0)::integer AS level,
        wp.next_review_at,
        wp.last_reviewed_at,
        COALESCE(wp.review_count, 0)::integer AS review_count,
        wp.stability,
        wp.difficulty,
        COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
        COALESCE(wp.lapses, 0)::integer AS lapses
      FROM public.words w
      LEFT JOIN public.passages p ON p.id = w.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      LEFT JOIN public.word_progress wp ON wp.word_id = w.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
      WHERE w.topic_id = p_topic_id
        AND (w.lesson_name IS NULL OR w.lesson_order IS NULL)
        AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
      ORDER BY w.created_at ASC;
    END IF;
  ELSE
    RETURN QUERY
    SELECT
      w.id, w.word, w.pos, w.phonetic, w.meaning, w.english_meaning,
      w.example_sentence, w.image_url, w.lesson_order, w.word_order, w.passage_id, w.created_at,
      COALESCE(wp.level, 0)::integer AS level,
      wp.next_review_at,
      wp.last_reviewed_at,
      COALESCE(wp.review_count, 0)::integer AS review_count,
      wp.stability,
      wp.difficulty,
      COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
      COALESCE(wp.lapses, 0)::integer AS lapses
    FROM public.words w
    LEFT JOIN public.passages p ON p.id = w.passage_id
    LEFT JOIN public.tests te ON te.id = p.test_id
    LEFT JOIN public.word_progress wp ON wp.word_id = w.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
    WHERE w.topic_id = p_topic_id
      AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
    ORDER BY w.lesson_order ASC NULLS LAST, w.word_order ASC NULLS LAST, w.created_at ASC
    OFFSET (v_idx * 50)
    LIMIT 50;
  END IF;
END;
$hivocab$;

CREATE OR REPLACE FUNCTION public.get_words_in_passage(p_passage_id uuid)
RETURNS TABLE(
  id uuid, word text, pos text, phonetic text, meaning text, english_meaning text,
  example_sentence text, image_url text, passage_id uuid, word_order integer,
  created_at timestamp with time zone, level integer, next_review_at timestamp with time zone,
  last_reviewed_at timestamp with time zone, review_count integer, stability double precision,
  difficulty double precision, fsrs_state smallint, lapses integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_is_pro boolean := COALESCE(public.is_pro(), false);
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.passages p
    JOIN public.topics t ON t.id = p.topic_id
    LEFT JOIN public.tests te ON te.id = p.test_id
    WHERE p.id = p_passage_id
      AND (
        (v_uid IS NOT NULL AND t.user_id = v_uid)
        OR (
          (t.user_id IS NULL OR t.is_public = true)
          AND ((NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)) OR v_is_pro)
        )
      )
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    w.id, w.word, w.pos, w.phonetic, w.meaning, w.english_meaning,
    w.example_sentence, w.image_url, w.passage_id, w.word_order, w.created_at,
    COALESCE(wp.level, 0)::integer AS level,
    wp.next_review_at,
    wp.last_reviewed_at,
    COALESCE(wp.review_count, 0)::integer AS review_count,
    wp.stability,
    wp.difficulty,
    COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
    COALESCE(wp.lapses, 0)::integer AS lapses
  FROM public.words w
  LEFT JOIN public.word_progress wp ON wp.word_id = w.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
  WHERE w.passage_id = p_passage_id
  ORDER BY w.word_order ASC NULLS LAST, w.created_at ASC;
END;
$hivocab$;

CREATE OR REPLACE FUNCTION public.clone_public_topic(target_topic_id uuid, target_user_id uuid DEFAULT NULL::uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_source public.topics%ROWTYPE;
  v_new_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF target_user_id IS NOT NULL AND target_user_id <> v_uid THEN
    RAISE EXCEPTION 'Cannot clone for another user';
  END IF;

  SELECT * INTO v_source
  FROM public.topics
  WHERE id = target_topic_id
    AND (is_public = true OR user_id = v_uid);

  IF NOT FOUND THEN RAISE EXCEPTION 'Source topic not found or not public'; END IF;

  IF COALESCE(v_source.is_pro, false)
     AND v_source.user_id IS DISTINCT FROM v_uid
     AND NOT public.is_pro() THEN
    RAISE EXCEPTION 'Pro subscription required to clone this topic';
  END IF;

  INSERT INTO public.topics (user_id, name, icon, category, description, is_public)
  VALUES (v_uid, v_source.name || ' (Bản sao)', COALESCE(v_source.icon, 'folder'), 'personal', v_source.description, false)
  RETURNING id INTO v_new_id;

  INSERT INTO public.words (topic_id, passage_id, word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, lesson_name, lesson_order, word_order)
  SELECT v_new_id, NULL, w.word, w.pos, w.phonetic, w.meaning, w.english_meaning, w.example_sentence, w.image_url, w.lesson_name, w.lesson_order, w.word_order
  FROM public.words w
  LEFT JOIN public.passages p ON p.id = w.passage_id
  LEFT JOIN public.tests te ON te.id = p.test_id
  WHERE w.topic_id = target_topic_id
    AND (
      public.is_pro()
      OR v_source.user_id = v_uid
      OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
    );

  UPDATE public.topics
  SET clone_count = COALESCE(clone_count, 0) + 1
  WHERE id = target_topic_id;

  RETURN v_new_id;
END;
$hivocab$;

CREATE OR REPLACE FUNCTION public.lookup_dictionary_word(p_word text)
RETURNS TABLE(id uuid, word text, meaning text, pos text, phonetic text, example_sentence text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $hivocab$
DECLARE
  v_clean text := trim(COALESCE(p_word, ''));
  v_uid uuid := auth.uid();
  v_is_pro boolean := COALESCE(public.is_pro(), false);
BEGIN
  IF length(v_clean) < 1 OR length(v_clean) > 80 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT w.id, w.word, w.meaning, w.pos, w.phonetic, w.example_sentence
  FROM public.words w
  JOIN public.topics t ON t.id = w.topic_id
  LEFT JOIN public.passages p ON p.id = w.passage_id
  LEFT JOIN public.tests te ON te.id = p.test_id
  WHERE lower(w.word) = lower(v_clean)
    AND ((v_uid IS NOT NULL AND t.user_id = v_uid) OR t.user_id IS NULL OR t.is_public = true)
    AND (
      v_is_pro
      OR (v_uid IS NOT NULL AND t.user_id = v_uid)
      OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
    )
  ORDER BY (w.phonetic IS NOT NULL AND w.example_sentence IS NOT NULL) DESC, w.created_at ASC
  LIMIT 6;
END;
$hivocab$;

CREATE OR REPLACE FUNCTION public.lookup_dictionary_word_v2(p_word text)
RETURNS TABLE(id uuid, word text, meaning text, english_meaning text, pos text, phonetic text, example_sentence text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $hivocab$
DECLARE
  v_clean text := trim(COALESCE(p_word, ''));
  v_uid uuid := auth.uid();
  v_is_pro boolean := COALESCE(public.is_pro(), false);
BEGIN
  IF length(v_clean) < 1 OR length(v_clean) > 80 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT w.id, w.word, w.meaning, w.english_meaning, w.pos, w.phonetic, w.example_sentence
  FROM public.words w
  JOIN public.topics t ON t.id = w.topic_id
  LEFT JOIN public.passages p ON p.id = w.passage_id
  LEFT JOIN public.tests te ON te.id = p.test_id
  WHERE lower(w.word) = lower(v_clean)
    AND ((v_uid IS NOT NULL AND t.user_id = v_uid) OR t.user_id IS NULL OR t.is_public = true)
    AND (
      v_is_pro
      OR (v_uid IS NOT NULL AND t.user_id = v_uid)
      OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
    )
  ORDER BY (w.english_meaning IS NOT NULL AND w.phonetic IS NOT NULL AND w.example_sentence IS NOT NULL) DESC,
           (w.phonetic IS NOT NULL AND w.example_sentence IS NOT NULL) DESC,
           w.created_at ASC
  LIMIT 6;
END;
$hivocab$;

-- ----------------------------------------------------------------------------
-- 4. Least-Privilege EXECUTE Revocations for Trigger, Admin & Auth-Only RPCs
-- ----------------------------------------------------------------------------
-- Trigger functions should never be directly callable via PostgREST RPC
REVOKE ALL ON FUNCTION public.enforce_community_message_integrity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_topic_word_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_free_word_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_user_youtube_video_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_topic_comment_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_topic_gating_tampering() FROM PUBLIC, anon, authenticated;

-- Authenticated-only & Admin-only RPCs: remove anon & PUBLIC EXECUTE
REVOKE ALL ON FUNCTION public.review_word(uuid, text, date, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_word(uuid, text, date, double precision) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.review_word_to_level(uuid, integer, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_word_to_level(uuid, integer, date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.recalculate_fsrs_schedule(double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recalculate_fsrs_schedule(double precision) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_learned_vocab_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_learned_vocab_stats() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_my_plan_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan_usage() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_vocabulary_page(integer, integer, text, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_vocabulary_page(integer, integer, text, integer, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_vocabulary_page_v2(integer, integer, text, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_vocabulary_page_v2(integer, integer, text, integer, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_vocabulary_page_v3(integer, integer, text, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_vocabulary_page_v3(integer, integer, text, integer, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_premium() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_premium() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.bulk_update_english_meanings(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_update_english_meanings(jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.bulk_update_word_images(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_update_word_images(jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.bulk_update_words(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_update_words(jsonb) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_promote_by_email(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_promote_by_email(text, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_reset_user_progress(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_progress(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_system_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_system_analytics() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_user_learning_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_user_learning_details(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_users_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users_stats() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. Anti-Spam Rate & Payload Size Guards for Public Report Tables
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_report_tables_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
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
$hivocab$;

REVOKE ALL ON FUNCTION public.guard_report_tables_insert() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_guard_answer_reports_insert
  BEFORE INSERT ON public.answer_reports
  FOR EACH ROW EXECUTE FUNCTION public.guard_report_tables_insert();

CREATE OR REPLACE TRIGGER trg_guard_user_bug_reports_insert
  BEFORE INSERT ON public.user_bug_reports
  FOR EACH ROW EXECUTE FUNCTION public.guard_report_tables_insert();

CREATE OR REPLACE TRIGGER trg_guard_system_error_logs_insert
  BEFORE INSERT ON public.system_error_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_report_tables_insert();
