-- Migration: Fix FSRS-6 Hard-mode stability explosion, same-day review trap,
-- multi-rep Hard recalculation, profile retention fallback, and server-clock due sync.

-- 1. Fix review_word: profile retention fallback, accurate same-day check, Hard-mode growth cap
CREATE OR REPLACE FUNCTION public.review_word(
  p_word_id uuid,
  p_rating text,
  p_session_date date DEFAULT CURRENT_DATE,
  p_desired_retention double precision DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  w constant double precision[] := ARRAY[
    0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666,
    0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542
  ];
  w_hard_s0 constant double precision[] := ARRAY[0.0095, 0.0580, 0.1035, 0.3723];
  v_grade smallint;
  v_rating_key text;
  v_profile_retention double precision := NULL;
  v_retention double precision := 0.9;
  v_is_hard_mode boolean := false;
  v_min_floor double precision := 0.01;
  v_factor double precision;

  v_current_level integer := 0;
  v_review_count integer := 0;
  v_s_before double precision := 0;
  v_d_before double precision := 0;
  v_state_before smallint := 0;
  v_lapses integer := 0;
  v_last_reviewed_at timestamptz := NULL;

  v_is_first_review boolean := true;
  v_elapsed_days double precision := 0;
  v_retrievability double precision := 1.0;
  v_expected_prev_interval double precision := 1.0;
  v_is_same_day_early boolean := false;
  v_s_after double precision;
  v_d_after double precision;
  v_state_after smallint;
  v_d0_easy double precision;
  v_delta_d double precision;
  v_d_prime double precision;
  v_s_inc double precision;
  v_hard_mult double precision;
  v_easy_mult double precision;
  v_hard_cap double precision;

  v_scheduled_days double precision;
  v_interval_seconds double precision;
  v_next timestamptz;
  v_new_level integer;
  v_interval_label text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.words wrd
    JOIN public.topics t ON t.id = wrd.topic_id
    WHERE wrd.id = p_word_id
      AND (t.user_id IS NULL OR t.is_public = true OR t.user_id = v_uid OR public.is_admin())
  ) THEN
    RAISE EXCEPTION 'Word not found or not accessible';
  END IF;

  IF p_desired_retention IS NOT NULL THEN
    v_retention := LEAST(GREATEST(p_desired_retention, 0.70), 0.97);
  ELSE
    SELECT fsrs_desired_retention INTO v_profile_retention
    FROM public.profiles
    WHERE id = v_uid;
    v_retention := LEAST(GREATEST(COALESCE(v_profile_retention, 0.9), 0.70), 0.97);
  END IF;

  v_is_hard_mode := (v_retention >= 0.945);
  v_min_floor := CASE WHEN v_is_hard_mode THEN 0.004 ELSE 0.01 END;

  v_rating_key := LOWER(BTRIM(COALESCE(p_rating, '')));
  IF v_rating_key IN ('again', 'lapse', 'fail', 'forgot', '1') THEN
    v_grade := 1;
    v_rating_key := 'again';
  ELSIF v_rating_key IN ('hard', '2') THEN
    v_grade := 2;
    v_rating_key := 'hard';
  ELSIF v_rating_key IN ('good', 'normal', '3') THEN
    v_grade := 3;
    v_rating_key := 'good';
  ELSIF v_rating_key IN ('easy', '4') THEN
    v_grade := 4;
    v_rating_key := 'easy';
  ELSE
    RAISE EXCEPTION 'Invalid review rating: %', p_rating;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_word_id::text, 0));

  SELECT
    COALESCE(level, 0),
    COALESCE(review_count, 0),
    COALESCE(stability, 0),
    COALESCE(difficulty, 0),
    COALESCE(fsrs_state, 0),
    COALESCE(lapses, 0),
    last_reviewed_at
  INTO
    v_current_level,
    v_review_count,
    v_s_before,
    v_d_before,
    v_state_before,
    v_lapses,
    v_last_reviewed_at
  FROM public.word_progress
  WHERE user_id = v_uid AND word_id = p_word_id
  FOR UPDATE;

  IF NOT FOUND THEN
    v_current_level := 0;
    v_review_count := 0;
    v_s_before := 0;
    v_d_before := 0;
    v_state_before := 0;
    v_lapses := 0;
    v_last_reviewed_at := NULL;
    v_is_first_review := true;
  ELSIF v_current_level > 0 THEN
    v_is_first_review := false;
    IF v_s_before <= 0 OR v_d_before <= 0 THEN
      v_s_before := CASE v_current_level
        WHEN 1 THEN 1.0
        WHEN 2 THEN 3.5
        WHEN 3 THEN 8.0
        WHEN 4 THEN 18.0
        ELSE 35.0
      END;
      v_d_before := CASE v_current_level
        WHEN 1 THEN 6.4
        WHEN 2 THEN 5.8
        WHEN 3 THEN 5.2
        WHEN 4 THEN 4.7
        ELSE 4.2
      END;
      v_state_before := CASE WHEN v_current_level <= 1 THEN 1 ELSE 2 END;
    END IF;
  END IF;

  v_factor := POWER(0.9, -1.0 / w[21]) - 1.0;

  IF v_is_first_review THEN
    v_elapsed_days := 0;
    v_retrievability := 1.0;
    IF v_is_hard_mode THEN
      v_s_after := GREATEST(v_min_floor, w_hard_s0[v_grade]);
    ELSE
      v_s_after := GREATEST(v_min_floor, w[v_grade]);
    END IF;
    v_d_after := LEAST(GREATEST(w[5] - EXP(w[6] * (v_grade - 1)) + 1.0, 1.0), 10.0);

    IF v_grade = 1 THEN
      v_state_after := 1;
      v_lapses := COALESCE(v_lapses, 0) + 1;
    ELSIF v_grade = 2 THEN
      v_state_after := 1;
    ELSE
      v_state_after := 2;
    END IF;
  ELSE
    IF v_last_reviewed_at IS NOT NULL THEN
      v_elapsed_days := GREATEST(0.0, EXTRACT(EPOCH FROM (NOW() - v_last_reviewed_at)) / 86400.0);
    ELSE
      v_elapsed_days := GREATEST(1.0, v_s_before);
    END IF;

    IF v_elapsed_days <= 0 THEN
      v_retrievability := 1.0;
    ELSE
      v_retrievability := LEAST(
        GREATEST(POWER(1.0 + (v_factor * v_elapsed_days) / GREATEST(v_s_before, v_min_floor), -w[21]), 0.0001),
        1.0
      );
    END IF;

    v_d0_easy := LEAST(GREATEST(w[5] - EXP(w[6] * 3.0) + 1.0, 1.0), 10.0);
    v_delta_d := -w[7] * (v_grade - 3.0);
    v_d_prime := v_d_before + v_delta_d * ((10.0 - v_d_before) / 9.0);
    v_d_after := LEAST(GREATEST(w[8] * v_d0_easy + (1.0 - w[8]) * v_d_prime, 1.0), 10.0);

    IF v_grade = 1 THEN
      v_s_after := LEAST(
        v_s_before,
        GREATEST(
          v_min_floor,
          w[12]
          * POWER(v_d_before, -w[13])
          * (POWER(v_s_before + 1.0, w[14]) - 1.0)
          * EXP(w[15] * (1.0 - v_retrievability))
        )
      );
      IF v_is_hard_mode THEN
        v_s_after := LEAST(v_s_after, w_hard_s0[1] * 3.0);
      END IF;
      v_state_after := 3;
      v_lapses := COALESCE(v_lapses, 0) + 1;
    ELSE
      v_expected_prev_interval := LEAST(
        GREATEST((GREATEST(v_s_before, v_min_floor) / v_factor) * (POWER(v_retention, -1.0 / w[21]) - 1.0), v_min_floor),
        365.0
      );
      -- Treat as same-day early ONLY when reviewed before half the expected interval
      -- (removes the old S >= 1.0 bug that froze Hard-mode cards due at ~14h).
      v_is_same_day_early := (
        v_elapsed_days < GREATEST(
          CASE WHEN v_is_hard_mode THEN 5.0 / 1440.0 ELSE 15.0 / 1440.0 END,
          v_expected_prev_interval * 0.5
        )
        AND (v_is_hard_mode OR v_elapsed_days < 1.0)
      );

      IF v_is_same_day_early THEN
        v_s_inc := EXP(w[18] * (v_grade - 3.0 + w[19])) * POWER(GREATEST(v_s_before, v_min_floor), -w[20]);
        IF v_grade >= 3 THEN
          v_s_inc := GREATEST(1.0, v_s_inc);
        END IF;
        v_s_after := LEAST(GREATEST(v_s_before * v_s_inc, v_min_floor), 36500.0);
      ELSE
        v_hard_mult := CASE WHEN v_grade = 2 THEN w[16] ELSE 1.0 END;
        v_easy_mult := CASE WHEN v_grade = 4 THEN w[17] ELSE 1.0 END;
        v_s_inc := 1.0 +
          EXP(w[9])
          * (11.0 - v_d_before)
          * POWER(GREATEST(v_s_before, v_min_floor), -w[10])
          * (EXP(w[11] * (1.0 - v_retrievability)) - 1.0)
          * v_hard_mult
          * v_easy_mult;

        -- Prevent 15x-20x stability explosion in Hard mode when reviewing short-S cards overnight
        -- while keeping smooth milestones (1h -> 4h -> 16h -> 2d -> 5d) and Hard < Good < Easy.
        IF v_is_hard_mode THEN
          IF v_s_before < 0.5 THEN
            v_hard_cap := CASE WHEN v_grade = 2 THEN 2.0 WHEN v_grade = 3 THEN 4.0 ELSE 5.5 END;
          ELSIF v_s_before < 2.5 THEN
            v_hard_cap := CASE WHEN v_grade = 2 THEN 1.8 WHEN v_grade = 3 THEN 3.0 ELSE 4.0 END;
          ELSE
            v_hard_cap := CASE WHEN v_grade = 2 THEN 1.6 WHEN v_grade = 3 THEN 2.5 ELSE 3.2 END;
          END IF;
          v_s_inc := LEAST(v_s_inc, v_hard_cap);
        END IF;

        v_s_after := LEAST(GREATEST(v_s_before * GREATEST(1.0, v_s_inc), v_min_floor), 36500.0);
      END IF;
      v_state_after := 2;
    END IF;
  END IF;

  v_scheduled_days := LEAST(
    GREATEST((v_s_after / v_factor) * (POWER(v_retention, -1.0 / w[21]) - 1.0), v_min_floor),
    365.0
  );

  IF v_grade = 1 THEN
    IF v_is_hard_mode THEN
      v_scheduled_days := LEAST(GREATEST(v_scheduled_days, 5.0 / 1440.0), 0.125);
    ELSE
      v_scheduled_days := LEAST(GREATEST(v_s_after, 15.0 / 1440.0), 0.5);
    END IF;
  ELSIF v_is_first_review AND v_grade = 2 AND NOT v_is_hard_mode AND v_retention >= 0.88 THEN
    v_scheduled_days := LEAST(GREATEST(v_scheduled_days, 0.25), 1.5);
  END IF;

  v_interval_seconds := GREATEST(CASE WHEN v_is_hard_mode THEN 300.0 ELSE 900.0 END, ROUND(v_scheduled_days * 86400.0));
  v_next := NOW() + make_interval(secs => v_interval_seconds);

  IF v_state_after = 3 OR v_s_after < 2.5 THEN
    v_new_level := 1;
  ELSIF v_s_after < 6.0 THEN
    v_new_level := 2;
  ELSIF v_s_after < 15.0 THEN
    v_new_level := 3;
  ELSIF v_s_after < 30.0 THEN
    v_new_level := 4;
  ELSE
    v_new_level := 5;
  END IF;

  IF ROUND(v_scheduled_days * 1440.0) < 60 THEN
    v_interval_label := GREATEST(1, ROUND(v_scheduled_days * 1440.0)::int)::text || ' phút';
  ELSIF ROUND(v_scheduled_days * 24.0) < 24 THEN
    v_interval_label := ROUND(v_scheduled_days * 24.0)::int::text || ' giờ';
  ELSIF ROUND(v_scheduled_days) < 30 THEN
    v_interval_label := ROUND(v_scheduled_days)::int::text || ' ngày';
  ELSE
    v_interval_label := ROUND((v_scheduled_days / 30.0)::numeric, 1)::text || ' tháng';
  END IF;

  INSERT INTO public.word_progress (
    user_id, word_id, level, next_review_at, last_reviewed_at, review_count,
    stability, difficulty, fsrs_state, lapses, elapsed_days, scheduled_days
  )
  VALUES (
    v_uid,
    p_word_id,
    v_new_level,
    v_next,
    NOW(),
    COALESCE(v_review_count, 0) + 1,
    ROUND(v_s_after::numeric, 4)::double precision,
    ROUND(v_d_after::numeric, 4)::double precision,
    v_state_after,
    COALESCE(v_lapses, 0),
    ROUND(v_elapsed_days::numeric, 4)::double precision,
    ROUND(v_scheduled_days::numeric, 4)::double precision
  )
  ON CONFLICT (user_id, word_id) DO UPDATE SET
    level = EXCLUDED.level,
    next_review_at = EXCLUDED.next_review_at,
    last_reviewed_at = EXCLUDED.last_reviewed_at,
    review_count = EXCLUDED.review_count,
    stability = EXCLUDED.stability,
    difficulty = EXCLUDED.difficulty,
    fsrs_state = EXCLUDED.fsrs_state,
    lapses = EXCLUDED.lapses,
    elapsed_days = EXCLUDED.elapsed_days,
    scheduled_days = EXCLUDED.scheduled_days;

  INSERT INTO public.word_review_logs (
    user_id, word_id, rating, state_before, state_after,
    stability_before, difficulty_before, stability_after, difficulty_after,
    retrievability, elapsed_days, scheduled_days, reviewed_at
  )
  VALUES (
    v_uid,
    p_word_id,
    v_grade,
    COALESCE(v_state_before, 0),
    v_state_after,
    ROUND(COALESCE(v_s_before, 0)::numeric, 4)::double precision,
    ROUND(COALESCE(v_d_before, 0)::numeric, 4)::double precision,
    ROUND(v_s_after::numeric, 4)::double precision,
    ROUND(v_d_after::numeric, 4)::double precision,
    ROUND(v_retrievability::numeric, 4)::double precision,
    ROUND(v_elapsed_days::numeric, 4)::double precision,
    ROUND(v_scheduled_days::numeric, 4)::double precision,
    NOW()
  );

  INSERT INTO public.study_sessions (user_id, session_date, words_reviewed)
  VALUES (v_uid, COALESCE(p_session_date, CURRENT_DATE), 1)
  ON CONFLICT (user_id, session_date)
  DO UPDATE SET words_reviewed = public.study_sessions.words_reviewed + 1;

  RETURN jsonb_build_object(
    'newLevel', v_new_level,
    'nextReviewAt', v_next,
    'reviewCount', COALESCE(v_review_count, 0) + 1,
    'stability', ROUND(v_s_after::numeric, 4),
    'difficulty', ROUND(v_d_after::numeric, 4),
    'retrievability', ROUND(v_retrievability::numeric, 4),
    'state', v_state_after,
    'lapses', COALESCE(v_lapses, 0),
    'elapsedDays', ROUND(v_elapsed_days::numeric, 4),
    'scheduledDays', ROUND(v_scheduled_days::numeric, 4),
    'grade', v_grade,
    'rating', v_rating_key,
    'intervalLabel', v_interval_label
  );
END;
$function$;

-- 2. Fix review_word_to_level: respect user's fsrs_desired_retention
CREATE OR REPLACE FUNCTION public.review_word_to_level(
  p_word_id uuid,
  p_target_level integer,
  p_session_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_level integer := LEAST(GREATEST(COALESCE(p_target_level, 1), 1), 5);
  v_count integer := 0;
  v_profile_retention double precision := NULL;
  v_retention double precision := 0.9;
  v_is_hard boolean := false;
  v_min_floor double precision := 0.01;
  v_w20 constant double precision := 0.1542;
  v_factor double precision := POWER(0.9, -1.0 / v_w20) - 1.0;
  v_stability double precision;
  v_difficulty double precision;
  v_state smallint;
  v_scheduled_days double precision;
  v_interval_seconds double precision;
  v_next timestamptz;
  v_interval_label text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.words w
    JOIN public.topics t ON t.id = w.topic_id
    WHERE w.id = p_word_id
      AND (t.user_id IS NULL OR t.is_public = true OR t.user_id = v_uid OR public.is_admin())
  ) THEN RAISE EXCEPTION 'Word not found or not accessible'; END IF;

  SELECT fsrs_desired_retention INTO v_profile_retention
  FROM public.profiles
  WHERE id = v_uid;
  v_retention := LEAST(GREATEST(COALESCE(v_profile_retention, 0.9), 0.70), 0.97);
  v_is_hard := (v_retention >= 0.945);
  v_min_floor := CASE WHEN v_is_hard THEN 0.004 ELSE 0.01 END;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_word_id::text, 0));

  SELECT COALESCE(review_count, 0) INTO v_count
  FROM public.word_progress
  WHERE user_id = v_uid AND word_id = p_word_id
  FOR UPDATE;

  IF NOT FOUND OR v_count IS NULL THEN
    v_count := 0;
  END IF;

  v_stability := CASE v_level
    WHEN 1 THEN CASE WHEN v_is_hard THEN 0.1035 ELSE 1.0 END
    WHEN 2 THEN 3.5
    WHEN 3 THEN 8.0
    WHEN 4 THEN 18.0
    ELSE 35.0
  END;

  v_difficulty := CASE v_level
    WHEN 1 THEN 6.4
    WHEN 2 THEN 5.8
    WHEN 3 THEN 5.2
    WHEN 4 THEN 4.7
    ELSE 4.2
  END;

  v_state := CASE WHEN v_level <= 1 THEN 1 ELSE 2 END;
  v_scheduled_days := LEAST(
    GREATEST((v_stability / v_factor) * (POWER(v_retention, -1.0 / v_w20) - 1.0), v_min_floor),
    365.0
  );
  v_interval_seconds := GREATEST(CASE WHEN v_is_hard THEN 300.0 ELSE 900.0 END, ROUND(v_scheduled_days * 86400.0));
  v_next := NOW() + make_interval(secs => v_interval_seconds);

  IF ROUND(v_scheduled_days * 1440.0) < 60 THEN
    v_interval_label := GREATEST(1, ROUND(v_scheduled_days * 1440.0)::int)::text || ' phút';
  ELSIF ROUND(v_scheduled_days * 24.0) < 24 THEN
    v_interval_label := ROUND(v_scheduled_days * 24.0)::int::text || ' giờ';
  ELSIF ROUND(v_scheduled_days) < 30 THEN
    v_interval_label := ROUND(v_scheduled_days)::int::text || ' ngày';
  ELSE
    v_interval_label := ROUND((v_scheduled_days / 30.0)::numeric, 1)::text || ' tháng';
  END IF;

  INSERT INTO public.word_progress (
    user_id, word_id, level, next_review_at, last_reviewed_at, review_count,
    stability, difficulty, fsrs_state, scheduled_days
  )
  VALUES (
    v_uid, p_word_id, v_level, v_next, NOW(), COALESCE(v_count, 0) + 1,
    v_stability, v_difficulty, v_state, ROUND(v_scheduled_days::numeric, 4)::double precision
  )
  ON CONFLICT (user_id, word_id) DO UPDATE SET
    level = EXCLUDED.level,
    next_review_at = EXCLUDED.next_review_at,
    last_reviewed_at = EXCLUDED.last_reviewed_at,
    review_count = EXCLUDED.review_count,
    stability = EXCLUDED.stability,
    difficulty = EXCLUDED.difficulty,
    fsrs_state = EXCLUDED.fsrs_state,
    scheduled_days = EXCLUDED.scheduled_days;

  INSERT INTO public.study_sessions (user_id, session_date, words_reviewed)
  VALUES (v_uid, COALESCE(p_session_date, CURRENT_DATE), 1)
  ON CONFLICT (user_id, session_date)
  DO UPDATE SET words_reviewed = public.study_sessions.words_reviewed + 1;

  RETURN jsonb_build_object(
    'newLevel', v_level,
    'nextReviewAt', v_next,
    'reviewCount', COALESCE(v_count, 0) + 1,
    'stability', v_stability,
    'difficulty', v_difficulty,
    'state', v_state,
    'scheduledDays', ROUND(v_scheduled_days::numeric, 4),
    'intervalLabel', v_interval_label
  );
END;
$function$;

-- 3. Fix recalculate_fsrs_schedule: compress over-inflated rep 2-3 words when switching to Hard
CREATE OR REPLACE FUNCTION public.recalculate_fsrs_schedule(
  p_desired_retention double precision DEFAULT 0.9
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
        WHEN v_is_hard AND b.reps = 2 AND b.s_base > 2.5 THEN 2.5
        WHEN v_is_hard AND b.reps = 3 AND b.s_base > 6.0 THEN 6.0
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
$function$;

-- 4. Synchronize get_dashboard_stats with visible words + serverNow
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
    SELECT wp.level, wp.next_review_at
    FROM public.word_progress wp
    JOIN public.words w ON w.id = wp.word_id
    JOIN public.topics t ON t.id = w.topic_id
    LEFT JOIN public.passages ps ON ps.id = w.passage_id
    LEFT JOIN public.tests te ON te.id = ps.test_id
    CROSS JOIN uid_ctx u
    WHERE u.uid IS NOT NULL
      AND wp.user_id = u.uid
      AND (
        u.admin_flag
        OR t.user_id = u.uid
        OR (
          (t.user_id IS NULL OR t.is_public = true)
          AND (
            u.pro_flag
            OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(ps.is_pro, false) AND NOT COALESCE(te.is_pro, false))
          )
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

-- 5. Synchronize get_learned_vocab_stats with visible words
CREATE OR REPLACE FUNCTION public.get_learned_vocab_stats()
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
    SELECT wp.level, wp.next_review_at, wp.stability, wp.difficulty, wp.lapses
    FROM public.word_progress wp
    JOIN public.words w ON w.id = wp.word_id
    JOIN public.topics t ON t.id = w.topic_id
    LEFT JOIN public.passages ps ON ps.id = w.passage_id
    LEFT JOIN public.tests te ON te.id = ps.test_id
    CROSS JOIN uid_ctx u
    WHERE u.uid IS NOT NULL
      AND wp.user_id = u.uid
      AND (
        u.admin_flag
        OR t.user_id = u.uid
        OR (
          (t.user_id IS NULL OR t.is_public = true)
          AND (
            u.pro_flag
            OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(ps.is_pro, false) AND NOT COALESCE(te.is_pro, false))
          )
        )
      )
  )
  SELECT jsonb_build_object(
    'total', COUNT(*)::int,
    'due', COUNT(*) FILTER (WHERE next_review_at IS NULL OR next_review_at <= NOW())::int,
    'learning', COUNT(*) FILTER (WHERE COALESCE(level, 0) < 4)::int,
    'mastered', COUNT(*) FILTER (WHERE COALESCE(level, 0) >= 4)::int,
    'avgStability', COALESCE(ROUND(AVG(stability)::numeric, 2), 0),
    'avgDifficulty', COALESCE(ROUND(AVG(difficulty)::numeric, 2), 0),
    'totalLapses', COALESCE(SUM(lapses), 0)::int,
    'memoryLevels', jsonb_build_object(
      'lv0', COUNT(*) FILTER (WHERE COALESCE(level, 0) = 0)::int,
      'lv1', COUNT(*) FILTER (WHERE level = 1)::int,
      'lv2', COUNT(*) FILTER (WHERE level = 2)::int,
      'lv3', COUNT(*) FILTER (WHERE level = 3)::int,
      'lv4', COUNT(*) FILTER (WHERE level = 4)::int,
      'lv5', COUNT(*) FILTER (WHERE level >= 5)::int
    )
  )
  FROM visible_prog;
$function$;

-- 6. Server-clock due words fetcher matching get_dashboard_stats 1:1 (eliminates client clock skew)
CREATE OR REPLACE FUNCTION public.get_words_due_for_review(p_limit integer DEFAULT 50)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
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
    WHERE wp.user_id = auth.uid()
      AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW())
    ORDER BY COALESCE(wp.next_review_at, to_timestamp(0)) ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
  ) sub;
$function$;

GRANT EXECUTE ON FUNCTION public.get_words_due_for_review(integer) TO authenticated;
