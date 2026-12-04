-- =============================================================================
-- HiVocab Supabase Database Comprehensive Optimization Migration
-- 1. Drop duplicate & strictly redundant indexes (~19 MB index bloat reclaimed)
-- 2. Consolidate all 35 multiple_permissive_policies & wrap InitPlan (SELECT ...)
-- 3. Optimize get_words_due_for_review, drop dead legacy functions, tighten anon grants
-- 4. Provision missing public.dictionary_ai_cache used by /api/dictionary & client
-- 5. Add housekeeping RPC cleanup_old_database_logs() for long-term 500MB budget
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. DROP DUPLICATE & REDUNDANT INDEXES
-- -----------------------------------------------------------------------------
-- public.words (reclaims ~18.6 MB of redundant indexes out of 47 MB)
DROP INDEX IF EXISTS public.idx_words_topic_id;               -- exact duplicate of idx_words_topic
DROP INDEX IF EXISTS public.idx_words_topic_lesson_order;     -- strict left-prefix of idx_words_topic_lesson_word_created (3.9 MB)
DROP INDEX IF EXISTS public.idx_words_passage_word_order;     -- 0 scans (2.6 MB), covered by idx_words_passage_id
DROP INDEX IF EXISTS public.idx_words_meaning_trgm;           -- 11 MB GIN index with 7 scans ever; no full-table meaning ILIKE in app

-- Hot write tables & FK duplicate indexes
DROP INDEX IF EXISTS public.idx_word_progress_user_word;      -- exact duplicate of UNIQUE word_progress_user_id_word_id_key
DROP INDEX IF EXISTS public.idx_orders_order_code;            -- exact duplicate of UNIQUE orders_order_code_key
DROP INDEX IF EXISTS public.idx_thpt_exam_questions_num;      -- exact duplicate of UNIQUE uq_exam_question_number
DROP INDEX IF EXISTS public.idx_thpt_exam_questions_exam_id;  -- strict left-prefix of uq_exam_question_number
DROP INDEX IF EXISTS public.idx_exercise_questions_exercise_id; -- duplicate of idx_exercise_questions_exercise_order
DROP INDEX IF EXISTS public.idx_ex_questions_ex_id;           -- strict left-prefix of idx_exercise_questions_exercise_order
DROP INDEX IF EXISTS public.idx_study_sessions_user_date;     -- redundant with UNIQUE study_sessions_user_id_session_date_key (reverse scan)
DROP INDEX IF EXISTS public.idx_topics_user;                  -- strict left-prefix of idx_topics_user_created
DROP INDEX IF EXISTS public.idx_tests_topic_id;               -- strict left-prefix of idx_tests_topic_order
DROP INDEX IF EXISTS public.idx_passages_topic_test_num;      -- 0 scans, covered by idx_passages_topic_id + idx_passages_test_id

-- Small/unused indexes flagged by Performance Advisor
DROP INDEX IF EXISTS public.idx_exercises_user_group;
DROP INDEX IF EXISTS public.idx_exercises_category_id;
DROP INDEX IF EXISTS public.idx_profiles_tier;
DROP INDEX IF EXISTS public.idx_user_daily_usage_date;
DROP INDEX IF EXISTS public.idx_system_settings_updated_by;

-- -----------------------------------------------------------------------------
-- 2. CONSOLIDATE MULTIPLE PERMISSIVE RLS POLICIES + INITPLAN (SELECT ...)
-- -----------------------------------------------------------------------------

-- 2.1 public.answer_reports
DROP POLICY IF EXISTS "Admin manage answer reports" ON public.answer_reports;
DROP POLICY IF EXISTS "Allow insert reports" ON public.answer_reports;
DROP POLICY IF EXISTS answer_reports_admin_select ON public.answer_reports;
DROP POLICY IF EXISTS answer_reports_admin_update ON public.answer_reports;
DROP POLICY IF EXISTS answer_reports_admin_delete ON public.answer_reports;
DROP POLICY IF EXISTS answer_reports_insert ON public.answer_reports;

CREATE POLICY answer_reports_admin_select ON public.answer_reports
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE POLICY answer_reports_insert ON public.answer_reports
  FOR INSERT TO public
  WITH CHECK (((exam_id IS NOT NULL) AND (question_number IS NOT NULL)) OR (SELECT public.is_admin()));

CREATE POLICY answer_reports_admin_update ON public.answer_reports
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY answer_reports_admin_delete ON public.answer_reports
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.2 public.community_messages
DROP POLICY IF EXISTS community_messages_select_public ON public.community_messages;
DROP POLICY IF EXISTS community_messages_select_own_or_admin ON public.community_messages;
DROP POLICY IF EXISTS community_messages_select ON public.community_messages;

CREATE POLICY community_messages_select ON public.community_messages
  FOR SELECT TO public
  USING ((is_deleted = false) OR (user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

-- 2.3 public.exercises & public.exercise_questions (drop redundant public_read duplicates)
DROP POLICY IF EXISTS exercises_public_read ON public.exercises;
DROP POLICY IF EXISTS ex_questions_public_read ON public.exercise_questions;

-- 2.4 public.orders (wrap unwrapped is_admin() in InitPlan)
DROP POLICY IF EXISTS orders_insert_policy ON public.orders;
DROP POLICY IF EXISTS orders_update_policy ON public.orders;

CREATE POLICY orders_insert_policy ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY orders_update_policy ON public.orders
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 2.5 public.passages (split admin FOR ALL into write-only policies so SELECT doesn't double-eval)
DROP POLICY IF EXISTS passages_admin_write ON public.passages;
DROP POLICY IF EXISTS passages_admin_insert ON public.passages;
DROP POLICY IF EXISTS passages_admin_update ON public.passages;
DROP POLICY IF EXISTS passages_admin_delete ON public.passages;

CREATE POLICY passages_admin_insert ON public.passages
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY passages_admin_update ON public.passages
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY passages_admin_delete ON public.passages
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.6 public.tests (split admin FOR ALL into write-only policies)
DROP POLICY IF EXISTS tests_admin_write ON public.tests;
DROP POLICY IF EXISTS tests_admin_insert ON public.tests;
DROP POLICY IF EXISTS tests_admin_update ON public.tests;
DROP POLICY IF EXISTS tests_admin_delete ON public.tests;

CREATE POLICY tests_admin_insert ON public.tests
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY tests_admin_update ON public.tests
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY tests_admin_delete ON public.tests
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.7 public.studio_videos (wrap unwrapped is_admin() in InitPlan)
DROP POLICY IF EXISTS studio_videos_select_published_or_admin ON public.studio_videos;
DROP POLICY IF EXISTS studio_videos_insert_admin ON public.studio_videos;
DROP POLICY IF EXISTS studio_videos_update_admin ON public.studio_videos;
DROP POLICY IF EXISTS studio_videos_delete_admin ON public.studio_videos;

CREATE POLICY studio_videos_select_published_or_admin ON public.studio_videos
  FOR SELECT TO public
  USING ((is_published = true) OR (SELECT public.is_admin()));

CREATE POLICY studio_videos_insert_admin ON public.studio_videos
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY studio_videos_update_admin ON public.studio_videos
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY studio_videos_delete_admin ON public.studio_videos
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.8 public.study_sessions (merge owner + admin SELECT; split write policies)
DROP POLICY IF EXISTS study_sessions_owner ON public.study_sessions;
DROP POLICY IF EXISTS study_sessions_admin_read ON public.study_sessions;
DROP POLICY IF EXISTS study_sessions_select ON public.study_sessions;
DROP POLICY IF EXISTS study_sessions_insert ON public.study_sessions;
DROP POLICY IF EXISTS study_sessions_update ON public.study_sessions;
DROP POLICY IF EXISTS study_sessions_delete ON public.study_sessions;

CREATE POLICY study_sessions_select ON public.study_sessions
  FOR SELECT TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY study_sessions_insert ON public.study_sessions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY study_sessions_update ON public.study_sessions
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY study_sessions_delete ON public.study_sessions
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 2.9 public.word_progress (merge owner + admin SELECT; split write policies)
DROP POLICY IF EXISTS word_progress_owner ON public.word_progress;
DROP POLICY IF EXISTS word_progress_admin_read ON public.word_progress;
DROP POLICY IF EXISTS word_progress_select ON public.word_progress;
DROP POLICY IF EXISTS word_progress_insert ON public.word_progress;
DROP POLICY IF EXISTS word_progress_update ON public.word_progress;
DROP POLICY IF EXISTS word_progress_delete ON public.word_progress;

CREATE POLICY word_progress_select ON public.word_progress
  FOR SELECT TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY word_progress_insert ON public.word_progress
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY word_progress_update ON public.word_progress
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY word_progress_delete ON public.word_progress
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 2.10 public.system_error_logs
DROP POLICY IF EXISTS "Admin read error logs" ON public.system_error_logs;
DROP POLICY IF EXISTS "Public insert error logs" ON public.system_error_logs;
DROP POLICY IF EXISTS system_error_logs_admin_select ON public.system_error_logs;
DROP POLICY IF EXISTS system_error_logs_insert ON public.system_error_logs;
DROP POLICY IF EXISTS system_error_logs_admin_update ON public.system_error_logs;
DROP POLICY IF EXISTS system_error_logs_admin_delete ON public.system_error_logs;

CREATE POLICY system_error_logs_admin_select ON public.system_error_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE POLICY system_error_logs_insert ON public.system_error_logs
  FOR INSERT TO public
  WITH CHECK ((user_id IS NULL) OR (user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY system_error_logs_admin_update ON public.system_error_logs
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY system_error_logs_admin_delete ON public.system_error_logs
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.11 public.user_bug_reports
DROP POLICY IF EXISTS "Admin manage bug reports" ON public.user_bug_reports;
DROP POLICY IF EXISTS "Public insert bug reports" ON public.user_bug_reports;
DROP POLICY IF EXISTS user_bug_reports_admin_select ON public.user_bug_reports;
DROP POLICY IF EXISTS user_bug_reports_insert ON public.user_bug_reports;
DROP POLICY IF EXISTS user_bug_reports_admin_update ON public.user_bug_reports;
DROP POLICY IF EXISTS user_bug_reports_admin_delete ON public.user_bug_reports;

CREATE POLICY user_bug_reports_admin_select ON public.user_bug_reports
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE POLICY user_bug_reports_insert ON public.user_bug_reports
  FOR INSERT TO public
  WITH CHECK ((user_id IS NULL) OR (user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY user_bug_reports_admin_update ON public.user_bug_reports
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY user_bug_reports_admin_delete ON public.user_bug_reports
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.12 public.system_settings
DROP POLICY IF EXISTS "Admin manage system settings" ON public.system_settings;
DROP POLICY IF EXISTS system_settings_admin_insert ON public.system_settings;
DROP POLICY IF EXISTS system_settings_admin_update ON public.system_settings;
DROP POLICY IF EXISTS system_settings_admin_delete ON public.system_settings;

CREATE POLICY system_settings_admin_insert ON public.system_settings
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY system_settings_admin_update ON public.system_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY system_settings_admin_delete ON public.system_settings
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.13 public.thpt_exams
DROP POLICY IF EXISTS thpt_exams_admin_all ON public.thpt_exams;
DROP POLICY IF EXISTS thpt_exams_select_policy ON public.thpt_exams;
DROP POLICY IF EXISTS thpt_exams_admin_insert ON public.thpt_exams;
DROP POLICY IF EXISTS thpt_exams_admin_update ON public.thpt_exams;
DROP POLICY IF EXISTS thpt_exams_admin_delete ON public.thpt_exams;

CREATE POLICY thpt_exams_select_policy ON public.thpt_exams
  FOR SELECT TO anon, authenticated
  USING ((SELECT public.is_admin()) OR (SELECT public.is_pro()) OR (NOT COALESCE(is_pro, false)));

CREATE POLICY thpt_exams_admin_insert ON public.thpt_exams
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY thpt_exams_admin_update ON public.thpt_exams
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY thpt_exams_admin_delete ON public.thpt_exams
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.14 public.thpt_exam_questions
DROP POLICY IF EXISTS thpt_exam_questions_admin_write ON public.thpt_exam_questions;
DROP POLICY IF EXISTS thpt_exam_questions_select_visible ON public.thpt_exam_questions;
DROP POLICY IF EXISTS thpt_exam_questions_admin_insert ON public.thpt_exam_questions;
DROP POLICY IF EXISTS thpt_exam_questions_admin_update ON public.thpt_exam_questions;
DROP POLICY IF EXISTS thpt_exam_questions_admin_delete ON public.thpt_exam_questions;

CREATE POLICY thpt_exam_questions_select_visible ON public.thpt_exam_questions
  FOR SELECT TO anon, authenticated
  USING (
    (SELECT public.is_admin())
    OR (SELECT public.is_pro())
    OR NOT EXISTS (
      SELECT 1 FROM public.thpt_exams e
      WHERE e.id = thpt_exam_questions.exam_id AND COALESCE(e.is_pro, false)
    )
  );

CREATE POLICY thpt_exam_questions_admin_insert ON public.thpt_exam_questions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY thpt_exam_questions_admin_update ON public.thpt_exam_questions
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY thpt_exam_questions_admin_delete ON public.thpt_exam_questions
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- 2.15 public.topic_comments & public.topic_likes
DROP POLICY IF EXISTS "Comment access" ON public.topic_comments;
DROP POLICY IF EXISTS topic_comments_insert ON public.topic_comments;
DROP POLICY IF EXISTS topic_comments_update ON public.topic_comments;
DROP POLICY IF EXISTS topic_comments_delete ON public.topic_comments;

CREATE POLICY topic_comments_insert ON public.topic_comments
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY topic_comments_update ON public.topic_comments
  FOR UPDATE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY topic_comments_delete ON public.topic_comments
  FOR DELETE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Like access" ON public.topic_likes;
DROP POLICY IF EXISTS topic_likes_insert ON public.topic_likes;
DROP POLICY IF EXISTS topic_likes_update ON public.topic_likes;
DROP POLICY IF EXISTS topic_likes_delete ON public.topic_likes;

CREATE POLICY topic_likes_insert ON public.topic_likes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY topic_likes_update ON public.topic_likes
  FOR UPDATE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY topic_likes_delete ON public.topic_likes
  FOR DELETE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

-- 2.16 public.topics (consolidate 3 overlapping SELECT + admin FOR ALL into 4 single-action policies)
DROP POLICY IF EXISTS topics_admin_all ON public.topics;
DROP POLICY IF EXISTS "Public can view public topics" ON public.topics;
DROP POLICY IF EXISTS topics_select_policy ON public.topics;
DROP POLICY IF EXISTS topics_insert_policy ON public.topics;
DROP POLICY IF EXISTS topics_update_policy ON public.topics;
DROP POLICY IF EXISTS topics_delete_policy ON public.topics;

CREATE POLICY topics_select_policy ON public.topics
  FOR SELECT TO public
  USING (
    (user_id IS NULL)
    OR (is_public = true)
    OR (user_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin())
  );

CREATE POLICY topics_insert_policy ON public.topics
  FOR INSERT TO authenticated
  WITH CHECK ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY topics_update_policy ON public.topics
  FOR UPDATE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()))
  WITH CHECK ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

CREATE POLICY topics_delete_policy ON public.topics
  FOR DELETE TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_admin()));

-- 2.17 public.words (drop overlapping words_admin_all FOR ALL; merge admin into explicit write policies)
DROP POLICY IF EXISTS words_admin_all ON public.words;
DROP POLICY IF EXISTS words_modify_policy ON public.words;
DROP POLICY IF EXISTS words_insert_policy ON public.words;
DROP POLICY IF EXISTS words_update_policy ON public.words;
DROP POLICY IF EXISTS words_delete_policy ON public.words;

CREATE POLICY words_insert_policy ON public.words
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.topics
      WHERE topics.id = words.topic_id AND topics.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY words_update_policy ON public.words
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.topics
      WHERE topics.id = words.topic_id AND topics.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.topics
      WHERE topics.id = words.topic_id AND topics.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY words_delete_policy ON public.words
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.topics
      WHERE topics.id = words.topic_id AND topics.user_id = (SELECT auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 3. OPTIMIZE HOT RPC, REMOVE DEAD LEGACY FUNCTIONS & TIGHTEN ANON GRANTS
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_words_due_for_review(p_limit integer DEFAULT 50)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    jsonb_agg(row_obj ORDER BY row_due_at ASC),
    '[]'::jsonb
  )
  FROM (
    SELECT
      COALESCE(wp.next_review_at, to_timestamp(0)) AS row_due_at,
      jsonb_build_object(
        'level', wp.level,
        'next_review_at', wp.next_review_at,
        'last_reviewed_at', wp.last_reviewed_at,
        'review_count', wp.review_count,
        'stability', wp.stability,
        'difficulty', wp.difficulty,
        'fsrs_state', wp.fsrs_state,
        'lapses', wp.lapses,
        'words', jsonb_build_object(
          'id', w.id,
          'topic_id', w.topic_id,
          'word', w.word,
          'pos', w.pos,
          'phonetic', w.phonetic,
          'meaning', w.meaning,
          'english_meaning', w.english_meaning,
          'example_sentence', w.example_sentence,
          'image_url', w.image_url,
          'topics', CASE
            WHEN t.id IS NOT NULL THEN jsonb_build_object('id', t.id, 'name', t.name, 'icon', t.icon)
            ELSE NULL
          END
        )
      ) AS row_obj
    FROM public.word_progress wp
    JOIN public.words w ON w.id = wp.word_id
    LEFT JOIN public.topics t ON t.id = w.topic_id
    WHERE wp.user_id = (SELECT auth.uid())
      AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW())
    ORDER BY COALESCE(wp.next_review_at, to_timestamp(0)) ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
  ) sub;
$function$;

REVOKE EXECUTE ON FUNCTION public.award_xp(text, integer, text, jsonb) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_user_youtube_video_limit() FROM anon;

DROP FUNCTION IF EXISTS public.test_fn();
DROP FUNCTION IF EXISTS public.get_vocabulary_page(integer, integer, text, integer, uuid);
DROP FUNCTION IF EXISTS public.lookup_dictionary_word(text);

-- -----------------------------------------------------------------------------
-- 4. PROVISION MISSING public.dictionary_ai_cache (ACTIVE IN /api/dictionary)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dictionary_ai_cache (
  word_lower text PRIMARY KEY,
  word text NOT NULL,
  phonetic text DEFAULT '',
  pos text DEFAULT 'từ vựng',
  cefr text DEFAULT '',
  meaning text NOT NULL,
  english_meaning text DEFAULT '',
  example text DEFAULT '',
  example_vi text DEFAULT '',
  entries jsonb DEFAULT '[]'::jsonb,
  senses jsonb DEFAULT '[]'::jsonb,
  provider text DEFAULT 'deepseek_ai',
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

ALTER TABLE public.dictionary_ai_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dictionary_ai_cache_select_public ON public.dictionary_ai_cache;
CREATE POLICY dictionary_ai_cache_select_public ON public.dictionary_ai_cache
  FOR SELECT TO public
  USING (true);

GRANT SELECT ON TABLE public.dictionary_ai_cache TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. HOUSEKEEPING RPC FOR LONG-TERM STORAGE BUDGET (< 500 MB)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_old_database_logs(
  p_error_log_days integer DEFAULT 30,
  p_review_log_days integer DEFAULT 180
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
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

REVOKE ALL ON FUNCTION public.cleanup_old_database_logs(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cleanup_old_database_logs(integer, integer) TO authenticated, service_role;
