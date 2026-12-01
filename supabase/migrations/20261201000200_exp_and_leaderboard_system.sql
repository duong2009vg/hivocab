-- Migration: App-wide EXP Ledger, 7-Tier Ranking System & Dashboard Leaderboard
-- Covers all learning activities (excluding Battle Arena / games).

-- 1. Extend profiles with cached total_xp & rank_tier
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS total_xp integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rank_tier text NOT NULL DEFAULT 'seedling';

CREATE INDEX IF NOT EXISTS idx_profiles_total_xp
  ON public.profiles (total_xp DESC, created_at ASC);

-- 2. Immutable EXP Ledger Table (server-authoritative via award_xp RPC)
CREATE TABLE IF NOT EXISTS public.xp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0 AND amount <= 500),
  source_ref text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_idempotent
  ON public.xp_events (user_id, source, source_ref)
  WHERE source_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_xp_events_period_user
  ON public.xp_events (created_at DESC, user_id);

CREATE INDEX IF NOT EXISTS idx_xp_events_user_source_created
  ON public.xp_events (user_id, source, created_at DESC);

ALTER TABLE public.xp_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS xp_events_owner_read ON public.xp_events;
CREATE POLICY xp_events_owner_read
  ON public.xp_events
  FOR SELECT
  USING (user_id = (SELECT auth.uid()));

-- 3. Deterministic 7-tier Rank Computation
CREATE OR REPLACE FUNCTION public.compute_rank_tier(p_total_xp integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN COALESCE(p_total_xp, 0) >= 25000 THEN 'grandmaster'
    WHEN COALESCE(p_total_xp, 0) >= 12000 THEN 'diamond'
    WHEN COALESCE(p_total_xp, 0) >= 6000  THEN 'platinum'
    WHEN COALESCE(p_total_xp, 0) >= 2500  THEN 'gold'
    WHEN COALESCE(p_total_xp, 0) >= 1000  THEN 'silver'
    WHEN COALESCE(p_total_xp, 0) >= 300   THEN 'bronze'
    ELSE 'seedling'
  END;
$function$;

-- 4. Server-authoritative award_xp RPC (idempotent, daily-capped, games disallowed)
CREATE OR REPLACE FUNCTION public.award_xp(
  p_source text,
  p_amount integer,
  p_source_ref text DEFAULT NULL,
  p_meta jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_source text := LOWER(BTRIM(COALESCE(p_source, '')));
  v_req_amount integer := GREATEST(0, LEAST(COALESCE(p_amount, 0), 500));
  v_ref text := NULLIF(BTRIM(COALESCE(p_source_ref, '')), '');
  v_daily_cap integer;
  v_day_start timestamptz := date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_week_start timestamptz := date_trunc('week', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_earned_today integer := 0;
  v_remaining integer := 0;
  v_grant integer := 0;
  v_inserted integer := 0;
  v_prev_xp integer := 0;
  v_prev_tier text := 'seedling';
  v_new_xp integer := 0;
  v_new_tier text := 'seedling';
  v_weekly_xp integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Whitelist ONLY non-game learning activities (Battle Arena / games explicitly excluded)
  v_daily_cap := CASE v_source
    WHEN 'vocab_session'     THEN 800
    WHEN 'bilingual_reading' THEN 300
    WHEN 'bilingual_gapfill' THEN 250
    WHEN 'studio_shadowing'  THEN 500
    WHEN 'studio_dictation'  THEN 500
    WHEN 'studio_ipa'        THEN 120
    WHEN 'thpt_exam'         THEN 500
    WHEN 'thpt_exercise'     THEN 400
    WHEN 'vocab_save'        THEN 60
    WHEN 'daily_quest'       THEN 80
    ELSE NULL
  END;

  IF v_daily_cap IS NULL THEN
    RAISE EXCEPTION 'Invalid or disallowed XP source: %', p_source;
  END IF;

  IF v_req_amount <= 0 THEN
    RETURN jsonb_build_object(
      'awarded', 0,
      'dailyCapped', false,
      'duplicate', false
    );
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('xp:' || v_uid::text, 0));

  SELECT COALESCE(total_xp, 0), COALESCE(rank_tier, 'seedling')
  INTO v_prev_xp, v_prev_tier
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    v_prev_xp := 0;
    v_prev_tier := 'seedling';
  END IF;

  SELECT COALESCE(SUM(amount), 0)::int
  INTO v_earned_today
  FROM public.xp_events
  WHERE user_id = v_uid
    AND source = v_source
    AND created_at >= v_day_start;

  v_remaining := GREATEST(0, v_daily_cap - v_earned_today);
  v_grant := LEAST(v_req_amount, v_remaining);

  IF v_grant <= 0 THEN
    SELECT COALESCE(SUM(amount), 0)::int
    INTO v_weekly_xp
    FROM public.xp_events
    WHERE user_id = v_uid AND created_at >= v_week_start;

    RETURN jsonb_build_object(
      'awarded', 0,
      'totalXp', v_prev_xp,
      'weeklyXp', v_weekly_xp,
      'rankTier', v_prev_tier,
      'previousTier', v_prev_tier,
      'leveledUp', false,
      'dailyRemaining', 0,
      'dailyCapped', true,
      'duplicate', false
    );
  END IF;

  INSERT INTO public.xp_events (user_id, source, amount, source_ref, meta)
  VALUES (v_uid, v_source, v_grant, v_ref, COALESCE(p_meta, '{}'::jsonb))
  ON CONFLICT (user_id, source, source_ref) WHERE source_ref IS NOT NULL
  DO NOTHING
  RETURNING amount INTO v_inserted;

  IF v_inserted IS NULL THEN
    v_inserted := 0;
  END IF;

  IF v_inserted > 0 THEN
    v_new_xp := v_prev_xp + v_inserted;
    v_new_tier := public.compute_rank_tier(v_new_xp);

    UPDATE public.profiles
    SET total_xp = v_new_xp,
        rank_tier = v_new_tier
    WHERE id = v_uid;
  ELSE
    v_new_xp := v_prev_xp;
    v_new_tier := v_prev_tier;
  END IF;

  SELECT COALESCE(SUM(amount), 0)::int
  INTO v_weekly_xp
  FROM public.xp_events
  WHERE user_id = v_uid AND created_at >= v_week_start;

  RETURN jsonb_build_object(
    'awarded', v_inserted,
    'totalXp', v_new_xp,
    'weeklyXp', v_weekly_xp,
    'rankTier', v_new_tier,
    'previousTier', v_prev_tier,
    'leveledUp', (v_inserted > 0 AND v_new_tier <> v_prev_tier),
    'dailyRemaining', GREATEST(0, v_remaining - v_inserted),
    'dailyCapped', (v_inserted > 0 AND v_inserted < v_req_amount),
    'duplicate', (v_inserted = 0 AND v_ref IS NOT NULL)
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.award_xp(text, integer, text, jsonb) TO authenticated;

-- 5. Safe display name masker for public leaderboard (never leaks full email)
CREATE OR REPLACE FUNCTION public.format_leaderboard_name(p_full_name text, p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN NULLIF(BTRIM(COALESCE(p_full_name, '')), '') IS NOT NULL
      THEN LEFT(BTRIM(p_full_name), 32)
    WHEN NULLIF(BTRIM(COALESCE(p_email, '')), '') IS NOT NULL THEN
      CASE
        WHEN LENGTH(SPLIT_PART(BTRIM(p_email), '@', 1)) <= 3
          THEN LEFT(SPLIT_PART(BTRIM(p_email), '@', 1), 1) || '***'
        ELSE
          LEFT(SPLIT_PART(BTRIM(p_email), '@', 1), LEAST(5, LENGTH(SPLIT_PART(BTRIM(p_email), '@', 1)) - 2)) || '***'
      END
    ELSE 'Học viên HiVocab'
  END;
$function$;

-- 6. Leaderboard RPC supporting weekly / monthly / all_time + myRank + next-rank delta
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
  recent_days AS (
    SELECT
      ss.user_id,
      COUNT(DISTINCT ss.session_date)::int AS active_days_14d
    FROM public.study_sessions ss
    WHERE ss.session_date >= (CURRENT_DATE - INTERVAL '14 days')::date
    GROUP BY ss.user_id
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
      COALESCE(rd.active_days_14d, 0) AS active_days,
      p.created_at
    FROM public.profiles p
    CROSS JOIN params pa
    LEFT JOIN period_sums ps ON ps.user_id = p.id
    LEFT JOIN recent_days rd ON rd.user_id = p.id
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
      s.active_days,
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
          'activeDays', r.active_days,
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

GRANT EXECUTE ON FUNCTION public.get_exp_leaderboard(text, integer) TO authenticated, anon;

-- 7. One-time historical backfill for All-Time total_xp (idempotent: only users with total_xp = 0)
WITH hist AS (
  SELECT
    p.id AS user_id,
    LEAST(
      20000,
      COALESCE(wp.vocab_cnt, 0) * 5 + COALESCE(ea.exam_cnt, 0) * 50
    )::int AS backfill_xp
  FROM public.profiles p
  LEFT JOIN (
    SELECT user_id, COUNT(*)::int AS vocab_cnt
    FROM public.word_progress
    WHERE COALESCE(level, 0) > 0
    GROUP BY user_id
  ) wp ON wp.user_id = p.id
  LEFT JOIN (
    SELECT user_id, COUNT(*)::int AS exam_cnt
    FROM public.user_exam_attempts
    GROUP BY user_id
  ) ea ON ea.user_id = p.id
  WHERE COALESCE(p.total_xp, 0) = 0
    AND (COALESCE(wp.vocab_cnt, 0) > 0 OR COALESCE(ea.exam_cnt, 0) > 0)
)
UPDATE public.profiles p
SET
  total_xp = h.backfill_xp,
  rank_tier = public.compute_rank_tier(h.backfill_xp)
FROM hist h
WHERE p.id = h.user_id
  AND h.backfill_xp > 0;
