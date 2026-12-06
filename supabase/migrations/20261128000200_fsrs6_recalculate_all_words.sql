-- Persist user's preferred FSRS-6 retention intensity on public.profiles
-- and immediately recalculate ALL existing words in public.word_progress when switching modes.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS fsrs_desired_retention double precision NOT NULL DEFAULT 0.9;

CREATE OR REPLACE FUNCTION public.recalculate_fsrs_schedule(
  p_desired_retention double precision DEFAULT 0.9
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_retention double precision := LEAST(GREATEST(COALESCE(p_desired_retention, 0.9), 0.70), 0.97);
  v_is_hard boolean := (v_retention >= 0.945);
  v_min_floor double precision := CASE WHEN v_is_hard THEN 0.004 ELSE 0.01 END;
  v_hard_ratio constant double precision := 0.10349 / 2.3065;
  v_w20 constant double precision := 0.1542;
  v_factor double precision := POWER(0.9, -1.0 / v_w20) - 1.0;
  v_min_secs double precision := CASE WHEN v_is_hard THEN 300.0 ELSE 900.0 END;
  v_updated_count integer := 0;
  v_due_now_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Save preference to profile for cross-device sync
  UPDATE public.profiles
  SET fsrs_desired_retention = v_retention
  WHERE id = v_uid;

  WITH base AS (
    SELECT
      wp.id,
      COALESCE(wp.level, 0) AS old_level,
      COALESCE(wp.review_count, 0) AS reps,
      COALESCE(wp.fsrs_state, CASE WHEN COALESCE(wp.level, 0) <= 1 THEN 1 ELSE 2 END) AS state_val,
      COALESCE(wp.last_reviewed_at, wp.created_at, NOW()) AS anchor_at,
      CASE
        WHEN wp.stability IS NOT NULL AND wp.stability > 0 THEN wp.stability
        WHEN COALESCE(wp.level, 0) = 1 THEN 1.0
        WHEN COALESCE(wp.level, 0) = 2 THEN 3.5
        WHEN COALESCE(wp.level, 0) = 3 THEN 8.0
        WHEN COALESCE(wp.level, 0) = 4 THEN 18.0
        WHEN COALESCE(wp.level, 0) >= 5 THEN 35.0
        ELSE 0.0
      END AS s_base
    FROM public.word_progress wp
    WHERE wp.user_id = v_uid
      AND (wp.last_reviewed_at IS NOT NULL OR COALESCE(wp.level, 0) > 0 OR COALESCE(wp.stability, 0) > 0)
  ),
  scaled AS (
    SELECT
      b.id,
      b.old_level,
      b.reps,
      b.state_val,
      b.anchor_at,
      CASE
        WHEN b.s_base <= 0 THEN 0.0
        WHEN v_is_hard AND b.reps <= 1 AND b.s_base > 0.4 THEN GREATEST(v_min_floor, b.s_base * v_hard_ratio)
        WHEN NOT v_is_hard AND b.reps <= 1 AND b.s_base < 0.4 AND b.state_val IN (1, 2) THEN LEAST(GREATEST(b.s_base / v_hard_ratio, v_min_floor), 12.0)
        ELSE b.s_base
      END AS s_new
    FROM base b
  ),
  computed AS (
    SELECT
      sc.id,
      sc.old_level,
      sc.state_val,
      sc.anchor_at,
      sc.s_new,
      CASE
        WHEN sc.s_new <= 0 THEN 0.0
        WHEN sc.state_val = 3 THEN
          CASE
            WHEN v_is_hard THEN LEAST(GREATEST((sc.s_new / v_factor) * (POWER(v_retention, -1.0 / v_w20) - 1.0), 5.0 / 1440.0), 0.125)
            ELSE LEAST(GREATEST(sc.s_new, 15.0 / 1440.0), 0.5)
          END
        WHEN sc.reps <= 1 AND sc.state_val = 1 AND NOT v_is_hard AND v_retention >= 0.88 THEN
          LEAST(GREATEST((sc.s_new / v_factor) * (POWER(v_retention, -1.0 / v_w20) - 1.0), 0.25), 1.5)
        ELSE
          LEAST(GREATEST((sc.s_new / v_factor) * (POWER(v_retention, -1.0 / v_w20) - 1.0), v_min_floor), 365.0)
      END AS sched_days
    FROM scaled sc
  ),
  updated_rows AS (
    UPDATE public.word_progress wp
    SET
      stability = ROUND(c.s_new::numeric, 4)::double precision,
      scheduled_days = ROUND(c.sched_days::numeric, 4)::double precision,
      level = CASE
        WHEN c.s_new <= 0 THEN c.old_level
        WHEN c.state_val = 3 OR c.s_new < 2.5 THEN 1
        WHEN c.s_new < 6.0 THEN 2
        WHEN c.s_new < 15.0 THEN 3
        WHEN c.s_new < 30.0 THEN 4
        ELSE 5
      END,
      next_review_at = c.anchor_at + make_interval(secs => GREATEST(v_min_secs, ROUND(c.sched_days * 86400.0)))
    FROM computed c
    WHERE wp.id = c.id
      AND c.s_new > 0
    RETURNING wp.next_review_at
  )
  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE next_review_at <= NOW())::int
  INTO v_updated_count, v_due_now_count
  FROM updated_rows;

  RETURN jsonb_build_object(
    'ok', true,
    'desiredRetention', v_retention,
    'updatedCount', COALESCE(v_updated_count, 0),
    'dueNowCount', COALESCE(v_due_now_count, 0)
  );
END;
$hivocab$;

REVOKE ALL ON FUNCTION public.recalculate_fsrs_schedule(double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recalculate_fsrs_schedule(double precision) TO authenticated;
