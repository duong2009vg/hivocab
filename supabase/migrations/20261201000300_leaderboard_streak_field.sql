-- Add consecutive study streak (`streak`) to get_exp_leaderboard entries & myRank
-- Streak counts consecutive Vietnam-timezone days (Asia/Ho_Chi_Minh) ending today or yesterday,
-- matching calculateStreakFromSessions in src/services/db.js.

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
  distinct_sessions AS (
    SELECT DISTINCT
      ss.user_id,
      ss.session_date::date AS session_date
    FROM public.study_sessions ss
    CROSS JOIN params pa
    WHERE ss.session_date::date <= pa.vn_today
  ),
  session_runs AS (
    SELECT
      ds.user_id,
      ds.session_date,
      MAX(ds.session_date) OVER (PARTITION BY ds.user_id) AS latest_date,
      ROW_NUMBER() OVER (PARTITION BY ds.user_id ORDER BY ds.session_date DESC)::int AS rn
    FROM distinct_sessions ds
  ),
  user_streaks AS (
    SELECT
      sr.user_id,
      COUNT(*) FILTER (
        WHERE sr.latest_date >= (pa.vn_today - 1)
          AND (sr.session_date + (sr.rn - 1)) = sr.latest_date
      )::int AS streak,
      COUNT(*) FILTER (
        WHERE sr.session_date >= (pa.vn_today - 14)
      )::int AS active_days_14d
    FROM session_runs sr
    CROSS JOIN params pa
    GROUP BY sr.user_id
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
      COALESCE(us.streak, 0) AS streak,
      COALESCE(us.active_days_14d, 0) AS active_days,
      p.created_at
    FROM public.profiles p
    CROSS JOIN params pa
    LEFT JOIN period_sums ps ON ps.user_id = p.id
    LEFT JOIN user_streaks us ON us.user_id = p.id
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
          'streak', r.streak,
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
          'streak', r.streak,
          'activeDays', r.active_days,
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
            'streak', COALESCE(us.streak, 0),
            'activeDays', COALESCE(us.active_days_14d, 0),
            'xpToOvertake', COALESCE((SELECT MIN(period_xp) FROM ranked WHERE rank_pos <= pa.lim), 10),
            'aboveName', NULL
          )
          FROM public.profiles p
          LEFT JOIN user_streaks us ON us.user_id = p.id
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
