-- =============================================================================
-- HiVocab Deep Database Optimization Migration (Pha 0 + Pha 1 + Pha 2)
-- -----------------------------------------------------------------------------
-- Pha 0:
--   - Fix user_reviews RLS (auth_rls_initplan + multiple_permissive_policies)
--   - Add covering FK indexes on user_reviews(user_id) & system_settings(updated_by)
--   - Revoke implicit PUBLIC/anon execute on get_my_plan_usage()
-- Pha 1:
--   - Drop 4 dead/0-scan indexes on public.words (~13.2 MB RAM/disk saved)
--   - Relocate pg_trgm extension from public -> extensions schema
--   - Drop unused/duplicated table public.thpt_exam_questions (~1.71 MB)
--   - Drop superseded RPC get_vocabulary_page_v2
--   - Safely deduplicate same-slot duplicate words while preserving word_progress
--   - Tune autovacuum thresholds on hot/large tables
-- Pha 2:
--   - Denormalize profiles.current_streak + profiles.last_study_date with O(1) trigger
--   - Optimize get_exp_leaderboard() (eliminate full study_sessions scan per load)
--   - Optimize get_dashboard_stats() (fast-path for Pro/Admin + lazy passage check)
--   - Optimize get_vocabulary_page_v3() + add idx_word_progress_user_last_reviewed
--   - Compact redundant "speaker": "Chưa xác định" keys in studio_videos.cues
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PHA 0: RLS, FK INDEXES & SECURITY HARDENING
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS user_reviews_admin_manage ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_public_select ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_public_insert ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_select ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_insert ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_admin_update ON public.user_reviews;
DROP POLICY IF EXISTS user_reviews_admin_delete ON public.user_reviews;

CREATE POLICY user_reviews_select ON public.user_reviews
  FOR SELECT TO anon, authenticated
  USING ((is_published = true) OR (SELECT public.is_admin()));

CREATE POLICY user_reviews_insert ON public.user_reviews
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    (SELECT public.is_admin())
    OR (
      (rating >= 1) AND (rating <= 5)
      AND (char_length(btrim(author_name)) >= 1) AND (char_length(btrim(author_name)) <= 80)
      AND (char_length(btrim(comment)) >= 5) AND (char_length(btrim(comment)) <= 1000)
      AND (is_published = true)
      AND ((user_id IS NULL) OR (user_id = (SELECT auth.uid())))
    )
  );

CREATE POLICY user_reviews_admin_update ON public.user_reviews
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY user_reviews_admin_delete ON public.user_reviews
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

CREATE INDEX IF NOT EXISTS idx_user_reviews_user_id
  ON public.user_reviews (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_system_settings_updated_by
  ON public.system_settings (updated_by)
  WHERE updated_by IS NOT NULL;

REVOKE EXECUTE ON FUNCTION public.get_my_plan_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan_usage() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- PHA 1: DROP UNUSED/REDUNDANT INDEXES, MOVE pg_trgm, DROP DEAD TABLE & DEDUPE
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_words_word_trgm;               -- 9.1 MB GIN, 0 scans in 17d
DROP INDEX IF EXISTS public.idx_words_topic_created;           -- 2.12 MB, covered by idx_words_topic_lesson_word_created
DROP INDEX IF EXISTS public.idx_words_image_url;               -- 1.44 MB, rarely scanned
DROP INDEX IF EXISTS public.idx_words_missing_english_meaning; -- 576 KB, 0 scans in 17d

-- Move pg_trgm out of public into extensions schema (clears extension_in_public WARN)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'pg_trgm' AND n.nspname = 'public'
  ) THEN
    ALTER EXTENSION pg_trgm SET SCHEMA extensions;
  END IF;
END $$;

-- Drop dead/duplicated normalized THPT table (0 callers in src/ & functions/)
DROP TABLE IF EXISTS public.thpt_exam_questions;

-- Drop superseded legacy RPC
DROP FUNCTION IF EXISTS public.get_vocabulary_page_v2(integer, integer, text, integer, uuid);

-- Safe deduplication of exact same-slot duplicate words while preserving all user progress/logs
DO $$
DECLARE
  v_deleted int := 0;
BEGIN
  CREATE TEMP TABLE _dup_word_map ON COMMIT DROP AS
  WITH ranked AS (
    SELECT
      w.id,
      w.topic_id,
      COALESCE(w.passage_id::text, '') AS pid,
      COALESCE(w.lesson_order, -1) AS lo,
      lower(trim(w.word)) AS lw,
      ROW_NUMBER() OVER (
        PARTITION BY w.topic_id, COALESCE(w.passage_id::text, ''), COALESCE(w.lesson_order, -1), lower(trim(w.word))
        ORDER BY
          (EXISTS (SELECT 1 FROM public.word_progress wp WHERE wp.word_id = w.id)) DESC,
          (w.english_meaning IS NOT NULL AND trim(w.english_meaning) <> '') DESC,
          (w.phonetic IS NOT NULL AND trim(w.phonetic) <> '') DESC,
          (w.example_sentence IS NOT NULL AND trim(w.example_sentence) <> '') DESC,
          w.created_at ASC,
          w.id ASC
      ) AS rn,
      FIRST_VALUE(w.id) OVER (
        PARTITION BY w.topic_id, COALESCE(w.passage_id::text, ''), COALESCE(w.lesson_order, -1), lower(trim(w.word))
        ORDER BY
          (EXISTS (SELECT 1 FROM public.word_progress wp WHERE wp.word_id = w.id)) DESC,
          (w.english_meaning IS NOT NULL AND trim(w.english_meaning) <> '') DESC,
          (w.phonetic IS NOT NULL AND trim(w.phonetic) <> '') DESC,
          (w.example_sentence IS NOT NULL AND trim(w.example_sentence) <> '') DESC,
          w.created_at ASC,
          w.id ASC
      ) AS keep_id
    FROM public.words w
  )
  SELECT id AS drop_id, keep_id, topic_id
  FROM ranked
  WHERE rn > 1;

  IF EXISTS (SELECT 1 FROM _dup_word_map) THEN
    -- 1. Migrate non-conflicting word_progress to keep_id
    UPDATE public.word_progress wp
    SET word_id = m.keep_id
    FROM _dup_word_map m
    WHERE wp.word_id = m.drop_id
      AND NOT EXISTS (
        SELECT 1 FROM public.word_progress wp2
        WHERE wp2.user_id = wp.user_id AND wp2.word_id = m.keep_id
      );

    -- 2. For users who reviewed both drop_id and keep_id, preserve max review stats on keep_id
    UPDATE public.word_progress keep_wp
    SET
      level = GREATEST(COALESCE(keep_wp.level, 0), COALESCE(drop_wp.level, 0)),
      review_count = COALESCE(keep_wp.review_count, 0) + COALESCE(drop_wp.review_count, 0),
      last_reviewed_at = GREATEST(keep_wp.last_reviewed_at, drop_wp.last_reviewed_at)
    FROM _dup_word_map m
    JOIN public.word_progress drop_wp ON drop_wp.word_id = m.drop_id
    WHERE keep_wp.word_id = m.keep_id
      AND keep_wp.user_id = drop_wp.user_id;

    -- 3. Repoint review logs & topic comments before deleting duplicate words
    UPDATE public.word_review_logs rl
    SET word_id = m.keep_id
    FROM _dup_word_map m
    WHERE rl.word_id = m.drop_id;

    UPDATE public.topic_comments tc
    SET word_id = m.keep_id
    FROM _dup_word_map m
    WHERE tc.word_id = m.drop_id;

    -- 4. Delete duplicate words (cascades any remaining already-merged duplicate word_progress)
    DELETE FROM public.words w
    USING _dup_word_map m
    WHERE w.id = m.drop_id;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    -- 5. Sync cached word_count on affected topics
    UPDATE public.topics t
    SET word_count = (SELECT COUNT(*)::int FROM public.words w WHERE w.topic_id = t.id)
    WHERE t.id IN (SELECT DISTINCT topic_id FROM _dup_word_map);
  END IF;

  RAISE NOTICE 'Deduplicated % same-slot duplicate word rows', v_deleted;
END $$;

-- Tune autovacuum scale factors so large/hot tables stay lean automatically
ALTER TABLE public.words SET (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.01);
ALTER TABLE public.topics SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE public.thpt_exams SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE public.word_progress SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);
ALTER TABLE public.word_review_logs SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);
ALTER TABLE public.exercises SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE public.studio_videos SET (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);

-- -----------------------------------------------------------------------------
-- PHA 2: HOT RPC OPTIMIZATIONS, PROFILE STREAK CACHE & CUES COMPACTION
-- -----------------------------------------------------------------------------

-- 2.1 Materialized streak columns on public.profiles + once-per-day AFTER INSERT trigger
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS current_streak integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_study_date date;

-- Backfill current_streak & last_study_date accurately from public.study_sessions
WITH vn_ctx AS (
  SELECT (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS vn_today
),
distinct_sessions AS (
  SELECT DISTINCT
    ss.user_id,
    ss.session_date::date AS session_date
  FROM public.study_sessions ss
  CROSS JOIN vn_ctx vc
  WHERE ss.session_date::date <= vc.vn_today
),
session_runs AS (
  SELECT
    ds.user_id,
    ds.session_date,
    MAX(ds.session_date) OVER (PARTITION BY ds.user_id) AS latest_date,
    ROW_NUMBER() OVER (PARTITION BY ds.user_id ORDER BY ds.session_date DESC)::int AS rn
  FROM distinct_sessions ds
),
computed AS (
  SELECT
    sr.user_id,
    MAX(sr.latest_date) AS last_study_date,
    COUNT(*) FILTER (
      WHERE sr.latest_date >= (vc.vn_today - 1)
        AND (sr.session_date + (sr.rn - 1)) = sr.latest_date
    )::int AS streak
  FROM session_runs sr
  CROSS JOIN vn_ctx vc
  GROUP BY sr.user_id
)
UPDATE public.profiles p
SET
  current_streak = COALESCE(c.streak, 0),
  last_study_date = c.last_study_date
FROM computed c
WHERE p.id = c.user_id;

CREATE OR REPLACE FUNCTION public.sync_profile_streak_on_session()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_session_date date := NEW.session_date::date;
BEGIN
  UPDATE public.profiles
  SET
    current_streak = CASE
      WHEN last_study_date = v_session_date THEN GREATEST(COALESCE(current_streak, 1), 1)
      WHEN last_study_date = (v_session_date - 1) THEN COALESCE(current_streak, 0) + 1
      WHEN last_study_date IS NULL OR last_study_date < (v_session_date - 1) THEN 1
      ELSE current_streak
    END,
    last_study_date = GREATEST(COALESCE(last_study_date, v_session_date), v_session_date)
  WHERE id = NEW.user_id;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_profile_streak ON public.study_sessions;
CREATE TRIGGER trg_sync_profile_streak
  AFTER INSERT ON public.study_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_streak_on_session();

-- 2.2 Fast get_exp_leaderboard() — reads streak O(1) from profiles instead of scanning all study_sessions
CREATE OR REPLACE FUNCTION public.get_exp_leaderboard(
  p_period text DEFAULT 'weekly',
  p_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH params AS (
    SELECT
      auth.uid() AS uid,
      CASE LOWER(BTRIM(COALESCE(p_period, 'weekly')))
        WHEN 'monthly'  THEN 'monthly'
        WHEN 'all_time' THEN 'all_time'
        ELSE 'weekly'
      END AS period,
      LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50) AS lim,
      (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS vn_today,
      (date_trunc('week', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS week_start,
      ((date_trunc('week', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '7 days') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS week_reset,
      (date_trunc('month', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS month_start,
      ((date_trunc('month', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '1 month') AT TIME ZONE 'Asia/Ho_Chi_Minh') AS month_reset
  ),
  period_sums AS (
    SELECT
      xe.user_id,
      SUM(xe.amount)::int AS period_xp
    FROM public.xp_events xe
    CROSS JOIN params pa
    WHERE (pa.period = 'weekly' AND xe.created_at >= pa.week_start)
       OR (pa.period = 'monthly' AND xe.created_at >= pa.month_start)
    GROUP BY xe.user_id
  ),
  scored AS (
    SELECT
      p.id AS user_id,
      public.format_leaderboard_name(p.full_name, p.email) AS display_name,
      COALESCE(p.total_xp, 0) AS total_xp,
      public.compute_rank_tier(COALESCE(p.total_xp, 0)) AS rank_tier,
      CASE
        WHEN pa.period = 'all_time' THEN COALESCE(p.total_xp, 0)
        ELSE COALESCE(ps.period_xp, 0)
      END AS period_xp,
      CASE
        WHEN p.last_study_date IS NOT NULL AND p.last_study_date >= (pa.vn_today - 1)
          THEN COALESCE(p.current_streak, 0)
        ELSE 0
      END AS streak,
      p.created_at
    FROM public.profiles p
    CROSS JOIN params pa
    LEFT JOIN period_sums ps ON ps.user_id = p.id
    WHERE (
      (pa.period = 'all_time' AND COALESCE(p.total_xp, 0) > 0)
      OR (pa.period <> 'all_time' AND COALESCE(ps.period_xp, 0) > 0)
    )
  ),
  ranked AS (
    SELECT
      ROW_NUMBER() OVER (ORDER BY s.period_xp DESC, s.total_xp DESC, s.created_at ASC)::int AS rank_pos,
      s.user_id,
      s.display_name,
      s.total_xp,
      s.rank_tier,
      s.period_xp,
      s.streak,
      LAG(s.period_xp) OVER (ORDER BY s.period_xp DESC, s.total_xp DESC, s.created_at ASC) AS above_xp,
      LAG(s.display_name) OVER (ORDER BY s.period_xp DESC, s.total_xp DESC, s.created_at ASC) AS above_name
    FROM scored s
  ),
  top_entries AS (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'rank', r.rank_pos,
          'userId', r.user_id,
          'displayName', r.display_name,
          'totalXp', r.total_xp,
          'periodXp', r.period_xp,
          'rankTier', r.rank_tier,
          'streak', r.streak,
          'activeDays', r.streak,
          'isMe', (pa.uid IS NOT NULL AND r.user_id = pa.uid)
        )
        ORDER BY r.rank_pos ASC
      ),
      '[]'::jsonb
    ) AS entries
    FROM ranked r
    CROSS JOIN params pa
    WHERE r.rank_pos <= pa.lim
  ),
  me_row AS (
    SELECT
      CASE
        WHEN pa.uid IS NULL THEN NULL
        WHEN r.user_id IS NOT NULL THEN jsonb_build_object(
          'rank', r.rank_pos,
          'totalXp', r.total_xp,
          'periodXp', r.period_xp,
          'rankTier', r.rank_tier,
          'displayName', r.display_name,
          'streak', r.streak,
          'activeDays', r.streak,
          'xpToOvertake', CASE WHEN r.above_xp IS NOT NULL THEN GREATEST(1, (r.above_xp - r.period_xp) + 1) ELSE 0 END,
          'aboveName', r.above_name
        )
        ELSE (
          SELECT jsonb_build_object(
            'rank', NULL,
            'totalXp', COALESCE(p.total_xp, 0),
            'periodXp', 0,
            'rankTier', public.compute_rank_tier(COALESCE(p.total_xp, 0)),
            'displayName', public.format_leaderboard_name(p.full_name, p.email),
            'streak', CASE
              WHEN p.last_study_date IS NOT NULL AND p.last_study_date >= (pa.vn_today - 1)
                THEN COALESCE(p.current_streak, 0)
              ELSE 0
            END,
            'activeDays', CASE
              WHEN p.last_study_date IS NOT NULL AND p.last_study_date >= (pa.vn_today - 1)
                THEN COALESCE(p.current_streak, 0)
              ELSE 0
            END,
            'xpToOvertake', COALESCE((SELECT MIN(period_xp) FROM ranked WHERE rank_pos <= pa.lim), 10),
            'aboveName', NULL
          )
          FROM public.profiles p
          WHERE p.id = pa.uid
        )
      END AS my_rank
    FROM params pa
    LEFT JOIN ranked r ON r.user_id = pa.uid
  )
  SELECT jsonb_build_object(
    'period', pa.period,
    'totalParticipants', (SELECT COUNT(*)::int FROM ranked),
    'periodResetAt', CASE
      WHEN pa.period = 'weekly'  THEN pa.week_reset
      WHEN pa.period = 'monthly' THEN pa.month_reset
      ELSE NULL
    END,
    'entries', te.entries,
    'myRank', mr.my_rank
  )
  FROM params pa, top_entries te, me_row mr;
$function$;

-- 2.3 Fast get_dashboard_stats() — fast-path avoids 4-table join for Pro/Admin & avoids passage/test join when passage_id IS NULL
CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH uid_ctx AS (
    SELECT
      auth.uid() AS uid,
      public.is_admin() AS admin_flag,
      public.is_pro() AS pro_flag
  ),
  visible_prog AS (
    -- Fast path for Pro/Admin: all user word_progress entries on accessible words are visible
    SELECT wp.level, wp.next_review_at
    FROM public.word_progress wp
    CROSS JOIN uid_ctx u
    WHERE u.uid IS NOT NULL
      AND wp.user_id = u.uid
      AND (u.admin_flag OR u.pro_flag)
    UNION ALL
    -- Free user path: filter out locked Pro topics/passages/tests
    SELECT wp.level, wp.next_review_at
    FROM public.word_progress wp
    JOIN public.words w ON w.id = wp.word_id
    JOIN public.topics t ON t.id = w.topic_id
    LEFT JOIN public.passages ps ON w.passage_id IS NOT NULL AND ps.id = w.passage_id
    LEFT JOIN public.tests te ON ps.test_id IS NOT NULL AND te.id = ps.test_id
    CROSS JOIN uid_ctx u
    WHERE u.uid IS NOT NULL
      AND wp.user_id = u.uid
      AND NOT (u.admin_flag OR u.pro_flag)
      AND (
        t.user_id = u.uid
        OR (
          (t.user_id IS NULL OR t.is_public = true)
          AND NOT COALESCE(t.is_pro, false)
          AND NOT COALESCE(ps.is_pro, false)
          AND NOT COALESCE(te.is_pro, false)
        )
      )
  ),
  prog AS (
    SELECT
      COUNT(*) FILTER (WHERE vp.next_review_at IS NULL OR vp.next_review_at <= NOW())::int AS due_count,
      COUNT(*) FILTER (WHERE COALESCE(vp.level, 0) = 0)::int AS lv0,
      COUNT(*) FILTER (WHERE vp.level = 1)::int AS lv1,
      COUNT(*) FILTER (WHERE vp.level = 2)::int AS lv2,
      COUNT(*) FILTER (WHERE vp.level = 3)::int AS lv3,
      COUNT(*) FILTER (WHERE vp.level = 4)::int AS lv4,
      COUNT(*) FILTER (WHERE vp.level >= 5)::int AS lv5,
      MIN(vp.next_review_at) FILTER (WHERE vp.next_review_at > NOW()) AS next_review_at
    FROM visible_prog vp
  ),
  sess AS (
    SELECT COALESCE(
      jsonb_agg(s.session_date ORDER BY s.session_date DESC),
      '[]'::jsonb
    ) AS dates
    FROM (
      SELECT ss.session_date
      FROM public.study_sessions ss, uid_ctx u
      WHERE u.uid IS NOT NULL AND ss.user_id = u.uid
      ORDER BY ss.session_date DESC
      LIMIT 365
    ) s
  )
  SELECT jsonb_build_object(
    'wordsDueCount', COALESCE(p.due_count, 0),
    'memoryLevels', jsonb_build_object(
      'lv0', COALESCE(p.lv0, 0),
      'lv1', COALESCE(p.lv1, 0),
      'lv2', COALESCE(p.lv2, 0),
      'lv3', COALESCE(p.lv3, 0),
      'lv4', COALESCE(p.lv4, 0),
      'lv5', COALESCE(p.lv5, 0)
    ),
    'nextReviewAt', p.next_review_at,
    'serverNow', NOW(),
    'sessionDates', s.dates
  )
  FROM prog p, sess s;
$function$;

-- 2.4 Covering index for get_vocabulary_page_v3 sorting + early-filter optimization
CREATE INDEX IF NOT EXISTS idx_word_progress_user_last_reviewed
  ON public.word_progress (user_id, last_reviewed_at DESC NULLS LAST);

CREATE OR REPLACE FUNCTION public.get_vocabulary_page_v3(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 50,
  p_search text DEFAULT ''::text,
  p_level_filter integer DEFAULT NULL::integer,
  p_topic_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(
  id uuid,
  topic_id uuid,
  word text,
  pos text,
  phonetic text,
  meaning text,
  english_meaning text,
  example_sentence text,
  topic_name text,
  level integer,
  next_review_at timestamp with time zone,
  last_reviewed_at timestamp with time zone,
  review_count integer,
  total_count bigint,
  stability double precision,
  difficulty double precision,
  fsrs_state smallint,
  lapses integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH params AS (
    SELECT
      auth.uid() AS uid,
      BTRIM(COALESCE(p_search, '')) AS clean_search,
      LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 100) AS lim,
      (GREATEST(COALESCE(p_page, 1), 1) - 1) * LEAST(GREATEST(COALESCE(p_page_size, 50), 1), 100) AS off_rows
  ),
  prog_candidates AS (
    SELECT wp.word_id AS id
    FROM public.word_progress wp
    CROSS JOIN params pa
    WHERE pa.uid IS NOT NULL
      AND wp.user_id = pa.uid
      AND (
        p_level_filter IS NULL
        OR (p_level_filter = -1 AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW()))
        OR (p_level_filter >= 0 AND COALESCE(wp.level, 0) = p_level_filter)
      )
  ),
  notebook_candidates AS (
    SELECT w.id
    FROM public.topics t
    JOIN public.words w ON w.topic_id = t.id
    CROSS JOIN params pa
    WHERE pa.uid IS NOT NULL
      AND t.user_id = pa.uid
      AND t.name ILIKE '%Sổ tay từ vựng%'
      AND (p_topic_id IS NULL OR t.id = p_topic_id)
      AND (p_level_filter IS NULL OR p_level_filter = 0)
  ),
  candidate_ids AS (
    SELECT id FROM prog_candidates
    UNION
    SELECT id FROM notebook_candidates
  )
  SELECT
    w.id,
    w.topic_id,
    w.word,
    w.pos,
    w.phonetic,
    w.meaning,
    w.english_meaning,
    w.example_sentence,
    t.name AS topic_name,
    COALESCE(wp.level, 0)::integer AS level,
    wp.next_review_at,
    wp.last_reviewed_at,
    COALESCE(wp.review_count, 0)::integer AS review_count,
    COUNT(*) OVER()::bigint AS total_count,
    wp.stability,
    wp.difficulty,
    COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
    COALESCE(wp.lapses, 0)::integer AS lapses
  FROM candidate_ids c
  JOIN public.words w ON w.id = c.id
  JOIN public.topics t ON t.id = w.topic_id
  CROSS JOIN params pa
  LEFT JOIN public.word_progress wp
    ON wp.word_id = w.id
   AND wp.user_id = pa.uid
  WHERE (p_topic_id IS NULL OR w.topic_id = p_topic_id)
    AND (
      pa.clean_search = ''
      OR w.word ILIKE '%' || pa.clean_search || '%'
      OR w.meaning ILIKE '%' || pa.clean_search || '%'
      OR w.english_meaning ILIKE '%' || pa.clean_search || '%'
    )
    AND (
      p_level_filter IS NULL
      OR (p_level_filter = -1 AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW()))
      OR (p_level_filter >= 0 AND COALESCE(wp.level, 0) = p_level_filter)
    )
  ORDER BY COALESCE(wp.last_reviewed_at, w.created_at) DESC
  LIMIT (SELECT lim FROM params)
  OFFSET (SELECT off_rows FROM params);
$function$;

-- 2.5 Compact redundant "speaker": "Chưa xác định" from studio_videos.cues JSONB
UPDATE public.studio_videos sv
SET cues = (
  SELECT jsonb_agg(
    CASE
      WHEN elem ->> 'speaker' IN ('Chưa xác định', '') THEN elem - 'speaker'
      ELSE elem
    END
    ORDER BY ord
  )
  FROM jsonb_array_elements(sv.cues) WITH ORDINALITY AS t(elem, ord)
)
WHERE sv.cues IS NOT NULL
  AND jsonb_typeof(sv.cues) = 'array'
  AND sv.cues::text LIKE '%Chưa xác định%';
