-- ============================================================================
-- Migration: 20261221000300_lexicon_topic_words_update_rpcs.sql
-- Phase 3a: Update all 27 RPCs & trigger functions to read/write
-- `public.topic_words` + `public.lexicon` directly (preserving exact
-- signatures, JSON keys, and EXECUTE privileges).
-- ============================================================================

-- 1. admin_get_learner_detail
CREATE OR REPLACE FUNCTION public.admin_get_learner_detail(p_user_id uuid)
 RETURNS jsonb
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
  v_profile jsonb;
  v_stats jsonb;
  v_levels jsonb;
  v_topics jsonb;
  v_sessions jsonb;
  v_exams jsonb;
  v_xp_sources jsonb;
  v_words jsonb;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin required';
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT jsonb_build_object(
    'id', p.id,
    'email', p.email,
    'fullName', p.full_name,
    'role', p.role,
    'tier', p.tier,
    'subscriptionPlan', p.subscription_plan,
    'subscriptionStatus', p.subscription_status,
    'subscriptionStartedAt', p.subscription_started_at,
    'subscriptionExpiresAt', p.subscription_expires_at,
    'fsrsDesiredRetention', p.fsrs_desired_retention,
    'totalXp', COALESCE(p.total_xp, 0),
    'rankTier', lower(trim(COALESCE(NULLIF(p.rank_tier, ''), 'seedling'))),
    'createdAt', p.created_at
  )
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = p_user_id
  LIMIT 1;

  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  WITH wp AS (
    SELECT * FROM public.word_progress WHERE user_id = p_user_id
  ),
  ss AS (
    SELECT
      COUNT(DISTINCT session_date)::int AS study_days,
      COALESCE(SUM(COALESCE(words_reviewed, 0)), 0)::bigint AS sessions_reviews_total
    FROM public.study_sessions
    WHERE user_id = p_user_id
  ),
  ex AS (
    SELECT COUNT(*)::int AS exam_attempts_count
    FROM public.user_exam_attempts
    WHERE user_id = p_user_id
  ),
  rl AS (
    SELECT COUNT(*) FILTER (WHERE reviewed_at >= NOW() - INTERVAL '7 days')::int AS recent_7d_reviews
    FROM public.word_review_logs
    WHERE user_id = p_user_id
  )
  SELECT jsonb_build_object(
    'wordsStudied', (SELECT COUNT(*)::int FROM wp),
    'masteredWords', (SELECT COUNT(*)::int FROM wp WHERE COALESCE(level, 0) >= 4),
    'learningWords', (SELECT COUNT(*)::int FROM wp WHERE COALESCE(level, 0) < 4),
    'dueNowWords', (SELECT COUNT(*)::int FROM wp WHERE next_review_at IS NOT NULL AND next_review_at <= NOW()),
    'totalReviews', (SELECT COALESCE(SUM(COALESCE(review_count, 0)), 0)::bigint FROM wp),
    'avgStability', (SELECT ROUND(COALESCE(AVG(stability), 0)::numeric, 1) FROM wp),
    'avgDifficulty', (SELECT ROUND(COALESCE(AVG(difficulty), 0)::numeric, 2) FROM wp),
    'totalLapses', (SELECT COALESCE(SUM(COALESCE(lapses, 0)), 0)::int FROM wp),
    'lastStudiedAt', (SELECT MAX(COALESCE(last_reviewed_at, created_at)) FROM wp),
    'studyDays', ss.study_days,
    'sessionsReviewsTotal', ss.sessions_reviews_total,
    'examAttemptsCount', ex.exam_attempts_count,
    'recent7dReviews', rl.recent_7d_reviews
  )
  INTO v_stats
  FROM ss, ex, rl;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.level ASC), '[]'::jsonb)
  INTO v_levels
  FROM (
    SELECT
      COALESCE(level, 0)::int AS level,
      COUNT(*)::int AS count
    FROM public.word_progress
    WHERE user_id = p_user_id
    GROUP BY COALESCE(level, 0)
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_topics
  FROM (
    SELECT
      tp.id AS "topicId",
      tp.name AS name,
      tp.icon AS icon,
      tp.category AS category,
      COUNT(wp.id)::int AS "wordsStudied",
      COUNT(wp.id) FILTER (WHERE COALESCE(wp.level, 0) >= 4)::int AS "masteredWords",
      COALESCE(SUM(COALESCE(wp.review_count, 0)), 0)::bigint AS "totalReviews",
      MAX(COALESCE(wp.last_reviewed_at, wp.created_at)) AS "lastReviewedAt"
    FROM public.word_progress wp
    INNER JOIN public.topic_words tw ON tw.id = wp.word_id
    INNER JOIN public.topics tp ON tp.id = tw.topic_id
    WHERE wp.user_id = p_user_id
    GROUP BY tp.id, tp.name, tp.icon, tp.category
    ORDER BY COUNT(wp.id) DESC, COALESCE(SUM(COALESCE(wp.review_count, 0)), 0) DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_sessions
  FROM (
    SELECT
      session_date AS "sessionDate",
      COALESCE(words_reviewed, 0)::int AS "wordsReviewed"
    FROM public.study_sessions
    WHERE user_id = p_user_id
    ORDER BY session_date DESC
    LIMIT 14
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_exams
  FROM (
    SELECT
      id,
      exam_title AS "examTitle",
      COALESCE(is_exercise, false) AS "isExercise",
      score,
      correct_count AS "correctCount",
      total_questions AS "totalQuestions",
      percentage,
      submitted_at AS "submittedAt"
    FROM public.user_exam_attempts
    WHERE user_id = p_user_id
    ORDER BY submitted_at DESC
    LIMIT 10
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t."totalAmount" DESC), '[]'::jsonb)
  INTO v_xp_sources
  FROM (
    SELECT
      source,
      COALESCE(SUM(COALESCE(amount, 0)), 0)::int AS "totalAmount",
      COUNT(*)::int AS "eventsCount"
    FROM public.xp_events
    WHERE user_id = p_user_id
    GROUP BY source
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_words
  FROM (
    SELECT
      wp.word_id AS "wordId",
      l.word AS word,
      l.phonetic AS phonetic,
      COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
      tp.name AS "topicName",
      COALESCE(wp.level, 0)::int AS level,
      COALESCE(wp.fsrs_state, 0)::int AS "fsrsState",
      COALESCE(wp.review_count, 0)::int AS "reviewCount",
      ROUND(COALESCE(wp.stability, 0)::numeric, 1) AS stability,
      COALESCE(wp.lapses, 0)::int AS lapses,
      COALESCE(wp.last_reviewed_at, wp.created_at) AS "lastReviewedAt",
      wp.next_review_at AS "nextReviewAt"
    FROM public.word_progress wp
    INNER JOIN public.topic_words tw ON tw.id = wp.word_id
    INNER JOIN public.lexicon l ON l.id = tw.lexicon_id
    LEFT JOIN public.topics tp ON tp.id = tw.topic_id
    WHERE wp.user_id = p_user_id
    ORDER BY COALESCE(wp.last_reviewed_at, wp.created_at) DESC NULLS LAST
    LIMIT 150
  ) t;

  RETURN jsonb_build_object(
    'found', true,
    'profile', v_profile,
    'stats', v_stats,
    'levelBreakdown', v_levels,
    'topTopics', v_topics,
    'recentSessions', v_sessions,
    'examAttempts', v_exams,
    'xpBySource', v_xp_sources,
    'words', v_words
  );
END;
$function$;

-- 2. admin_get_learner_overview
CREATE OR REPLACE FUNCTION public.admin_get_learner_overview()
 RETURNS jsonb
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
  v_summary jsonb;
  v_word_levels jsonb;
  v_fsrs_states jsonb;
  v_rank_tiers jsonb;
  v_top_topics jsonb;
  v_learners jsonb;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin required';
  END IF;

  WITH wp_stats AS (
    SELECT
      COUNT(*)::int AS total_words_studied,
      COUNT(DISTINCT word_id)::int AS unique_words_studied,
      COUNT(DISTINCT user_id)::int AS wp_active_learners,
      COUNT(DISTINCT user_id) FILTER (WHERE COALESCE(last_reviewed_at, created_at) >= NOW() - INTERVAL '7 days')::int AS active_7d_wp,
      COUNT(*) FILTER (WHERE COALESCE(level, 0) >= 4)::int AS mastered_words,
      COALESCE(SUM(COALESCE(review_count, 0)), 0)::bigint AS total_reviews
    FROM public.word_progress
  ),
  rev_stats AS (
    SELECT COUNT(*)::bigint AS review_log_count FROM public.word_review_logs
  ),
  prof_stats AS (
    SELECT
      COUNT(*)::int AS total_learners,
      COALESCE(SUM(COALESCE(total_xp, 0)), 0)::bigint AS total_xp_earned
    FROM public.profiles
  ),
  sess_stats AS (
    SELECT
      COUNT(DISTINCT user_id)::int AS sess_learners,
      COALESCE(SUM(COALESCE(words_reviewed, 0)), 0)::bigint AS total_session_reviews
    FROM public.study_sessions
  )
  SELECT jsonb_build_object(
    'totalLearners', prof_stats.total_learners,
    'activeLearners', wp_stats.wp_active_learners,
    'activeLast7d', wp_stats.active_7d_wp,
    'totalWordsStudied', wp_stats.total_words_studied,
    'uniqueWordsStudied', wp_stats.unique_words_studied,
    'masteredWords', wp_stats.mastered_words,
    'totalReviews', wp_stats.total_reviews,
    'reviewLogCount', rev_stats.review_log_count,
    'totalSessionReviews', sess_stats.total_session_reviews,
    'totalXpEarned', prof_stats.total_xp_earned,
    'avgWordsPerActiveLearner',
      CASE WHEN wp_stats.wp_active_learners > 0
        THEN ROUND((wp_stats.total_words_studied::numeric / wp_stats.wp_active_learners::numeric), 1)
        ELSE 0
      END
  )
  INTO v_summary
  FROM wp_stats, rev_stats, prof_stats, sess_stats;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.level ASC), '[]'::jsonb)
  INTO v_word_levels
  FROM (
    SELECT
      COALESCE(level, 0)::int AS level,
      COUNT(*)::int AS count
    FROM public.word_progress
    GROUP BY COALESCE(level, 0)
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.state ASC), '[]'::jsonb)
  INTO v_fsrs_states
  FROM (
    SELECT
      COALESCE(fsrs_state, 0)::int AS state,
      COUNT(*)::int AS count
    FROM public.word_progress
    GROUP BY COALESCE(fsrs_state, 0)
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.count DESC), '[]'::jsonb)
  INTO v_rank_tiers
  FROM (
    SELECT
      lower(trim(COALESCE(NULLIF(rank_tier, ''), 'seedling'))) AS "rankTier",
      COUNT(*)::int AS count
    FROM public.profiles
    GROUP BY lower(trim(COALESCE(NULLIF(rank_tier, ''), 'seedling')))
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_topics
  FROM (
    SELECT
      tp.id AS "topicId",
      tp.name AS name,
      tp.icon AS icon,
      tp.category AS category,
      COALESCE(tp.is_public, false) AS "isPublic",
      COALESCE(tp.word_count, 0)::int AS "wordCount",
      COALESCE(tp.clone_count, 0)::int AS "cloneCount",
      COALESCE(tp.like_count, 0)::int AS "likeCount",
      COUNT(DISTINCT wp.user_id)::int AS "learnerCount",
      COUNT(wp.id)::int AS "studiedWordsCount",
      COUNT(wp.id) FILTER (WHERE COALESCE(wp.level, 0) >= 4)::int AS "masteredCount",
      COALESCE(SUM(COALESCE(wp.review_count, 0)), 0)::bigint AS "totalReviews",
      MAX(COALESCE(wp.last_reviewed_at, wp.created_at)) AS "lastStudiedAt"
    FROM public.word_progress wp
    INNER JOIN public.topic_words tw ON tw.id = wp.word_id
    INNER JOIN public.topics tp ON tp.id = tw.topic_id
    GROUP BY tp.id, tp.name, tp.icon, tp.category, tp.is_public, tp.word_count, tp.clone_count, tp.like_count
    ORDER BY COUNT(DISTINCT wp.user_id) DESC, COALESCE(SUM(COALESCE(wp.review_count, 0)), 0) DESC, COUNT(wp.id) DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_learners
  FROM (
    WITH per_user_wp AS (
      SELECT
        wp.user_id,
        COUNT(*)::int AS words_studied,
        COUNT(*) FILTER (WHERE COALESCE(wp.level, 0) >= 4)::int AS mastered_words,
        COALESCE(SUM(COALESCE(wp.review_count, 0)), 0)::bigint AS total_reviews,
        COUNT(DISTINCT tw.topic_id)::int AS topics_count,
        MAX(COALESCE(wp.last_reviewed_at, wp.created_at)) AS last_wp_at
      FROM public.word_progress wp
      LEFT JOIN public.topic_words tw ON tw.id = wp.word_id
      GROUP BY wp.user_id
    ),
    per_user_sess AS (
      SELECT
        user_id,
        COUNT(DISTINCT session_date)::int AS study_days,
        MAX(session_date) AS last_session_date
      FROM public.study_sessions
      GROUP BY user_id
    ),
    per_user_exams AS (
      SELECT
        user_id,
        COUNT(*)::int AS exam_attempts
      FROM public.user_exam_attempts
      GROUP BY user_id
    )
    SELECT
      p.id,
      p.email,
      p.full_name AS "fullName",
      p.role,
      p.tier,
      p.subscription_plan AS "subscriptionPlan",
      p.subscription_status AS "subscriptionStatus",
      p.subscription_expires_at AS "subscriptionExpiresAt",
      COALESCE(p.total_xp, 0)::int AS "totalXp",
      lower(trim(COALESCE(NULLIF(p.rank_tier, ''), 'seedling'))) AS "rankTier",
      p.created_at AS "createdAt",
      COALESCE(wp.words_studied, 0)::int AS "wordsStudied",
      COALESCE(wp.mastered_words, 0)::int AS "masteredWords",
      COALESCE(wp.total_reviews, 0)::bigint AS "totalReviews",
      COALESCE(wp.topics_count, 0)::int AS "topicsCount",
      COALESCE(ss.study_days, 0)::int AS "studyDays",
      COALESCE(ex.exam_attempts, 0)::int AS "examAttempts",
      GREATEST(wp.last_wp_at, ss.last_session_date::timestamptz) AS "lastStudiedAt"
    FROM public.profiles p
    LEFT JOIN per_user_wp wp ON wp.user_id = p.id
    LEFT JOIN per_user_sess ss ON ss.user_id = p.id
    LEFT JOIN per_user_exams ex ON ex.user_id = p.id
    ORDER BY COALESCE(wp.words_studied, 0) DESC, COALESCE(p.total_xp, 0) DESC, p.created_at DESC
  ) t;

  RETURN jsonb_build_object(
    'summary', v_summary,
    'wordLevels', v_word_levels,
    'fsrsStates', v_fsrs_states,
    'rankTiers', v_rank_tiers,
    'topTopics', v_top_topics,
    'learners', v_learners
  );
END;
$function$;

-- 3. bulk_insert_words (service_role only — delegates to bulk_upsert_topic_words)
CREATE OR REPLACE FUNCTION public.bulk_insert_words(words_json jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN public.bulk_upsert_topic_words(words_json);
END;
$function$;

-- 4. bulk_update_english_meanings (updates shared lexicon entry across all books!)
CREATE OR REPLACE FUNCTION public.bulk_update_english_meanings(p_updates jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_updated int;
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied. Service role or administrator required.';
  END IF;

  WITH data AS (
    SELECT DISTINCT ON (tw.lexicon_id)
      tw.lexicon_id,
      NULLIF(BTRIM(COALESCE(x->>'english_meaning', '')), '') AS english_meaning
    FROM jsonb_array_elements(p_updates) AS x
    JOIN public.topic_words tw ON tw.id = (x->>'id')::uuid
    WHERE NULLIF(BTRIM(COALESCE(x->>'english_meaning', '')), '') IS NOT NULL
  ),
  up AS (
    UPDATE public.lexicon l
    SET english_meaning = d.english_meaning,
        updated_at = NOW()
    FROM data d
    WHERE l.id = d.lexicon_id
    RETURNING 1
  )
  SELECT count(*)::int INTO v_updated FROM up;
  RETURN v_updated;
END;
$function$;

-- 5. bulk_update_word_images (updates shared lexicon entry across all books!)
CREATE OR REPLACE FUNCTION public.bulk_update_word_images(updates jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_updated int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied. Administrator privileges required.';
  END IF;

  WITH data AS (
    SELECT DISTINCT ON (tw.lexicon_id)
      tw.lexicon_id,
      NULLIF(BTRIM(COALESCE(x->>'image_url', '')), '') AS image_url
    FROM jsonb_array_elements(updates) AS x
    JOIN public.topic_words tw ON tw.id = (x->>'id')::uuid
  ),
  up AS (
    UPDATE public.lexicon l
    SET image_url = d.image_url,
        updated_at = NOW()
    FROM data d
    WHERE l.id = d.lexicon_id
    RETURNING 1
  )
  SELECT count(*)::int INTO v_updated FROM up;
  RETURN v_updated;
END;
$function$;

-- 6. bulk_update_words (updates shared lexicon metadata; re-links if pos changes)
CREATE OR REPLACE FUNCTION public.bulk_update_words(p_words jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_updated int := 0;
  r record;
  v_tw public.topic_words;
  v_lex public.lexicon;
  v_norm_pos text;
  v_new_lex public.lexicon;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied. Administrator privileges required.';
  END IF;

  FOR r IN
    SELECT
      (x->>'id')::uuid AS id,
      NULLIF(BTRIM(COALESCE(x->>'example_sentence', '')), '') AS example_sentence,
      x->>'pos' AS pos,
      NULLIF(BTRIM(COALESCE(x->>'phonetic', '')), '') AS phonetic,
      (x ? 'english_meaning') AS has_en_meaning,
      NULLIF(BTRIM(COALESCE(x->>'english_meaning', '')), '') AS english_meaning
    FROM jsonb_array_elements(p_words) AS x
  LOOP
    SELECT * INTO v_tw FROM public.topic_words WHERE id = r.id;
    IF NOT FOUND THEN CONTINUE; END IF;

    SELECT * INTO v_lex FROM public.lexicon WHERE id = v_tw.lexicon_id;
    v_norm_pos := CASE WHEN r.pos IS NOT NULL THEN public.normalize_word_pos(r.pos) ELSE v_lex.pos END;

    IF v_norm_pos <> v_lex.pos THEN
      v_new_lex := public.upsert_lexicon_entry(
        v_lex.word,
        v_norm_pos,
        COALESCE(r.phonetic, v_lex.phonetic),
        COALESCE(NULLIF(v_tw.custom_meaning, ''), v_lex.meaning),
        CASE WHEN r.has_en_meaning THEN r.english_meaning ELSE v_lex.english_meaning END,
        COALESCE(r.example_sentence, v_lex.example_sentence),
        COALESCE(NULLIF(v_tw.custom_image_url, ''), v_lex.image_url),
        true
      );
      UPDATE public.topic_words SET lexicon_id = v_new_lex.id WHERE id = r.id;
    ELSE
      UPDATE public.lexicon
      SET
        example_sentence = COALESCE(r.example_sentence, example_sentence),
        phonetic = COALESCE(r.phonetic, phonetic),
        english_meaning = CASE WHEN r.has_en_meaning THEN r.english_meaning ELSE english_meaning END,
        updated_at = NOW()
      WHERE id = v_lex.id;
    END IF;
    v_updated := v_updated + 1;
  END LOOP;

  RETURN v_updated;
END;
$function$;

-- 7. clone_public_topic (clones topic_words references only — 5x lighter, zero lexicon bloat!)
CREATE OR REPLACE FUNCTION public.clone_public_topic(target_topic_id uuid, target_user_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  INSERT INTO public.topic_words (
    topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order,
    custom_meaning, custom_example, custom_image_url
  )
  SELECT
    v_new_id, tw.lexicon_id, NULL, tw.lesson_name, tw.lesson_order, tw.word_order,
    tw.custom_meaning, tw.custom_example, tw.custom_image_url
  FROM public.topic_words tw
  LEFT JOIN public.passages p ON p.id = tw.passage_id
  LEFT JOIN public.tests te ON te.id = p.test_id
  WHERE tw.topic_id = target_topic_id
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
$function$;

-- 8. custom_upsert_words (service_role only)
CREATE OR REPLACE FUNCTION public.custom_upsert_words(words_json jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  upserted_count int;
BEGIN
  WITH parsed AS (
    SELECT
      (w->>'id')::uuid AS id,
      (w->>'topic_id')::uuid AS topic_id,
      NULLIF(btrim(COALESCE(w->>'passage_id', '')), '')::uuid AS passage_id,
      btrim(COALESCE(w->>'word', '')) AS clean_word,
      lower(btrim(COALESCE(w->>'word', ''))) AS word_lower,
      public.normalize_word_pos(w->>'pos') AS norm_pos,
      NULLIF(btrim(COALESCE(w->>'phonetic', '')), '') AS phonetic,
      btrim(COALESCE(w->>'meaning', '')) AS meaning,
      NULLIF(btrim(COALESCE(w->>'english_meaning', '')), '') AS english_meaning,
      NULLIF(btrim(COALESCE(w->>'example_sentence', '')), '') AS example_sentence,
      w->>'lesson_name' AS lesson_name,
      (w->>'lesson_order')::int AS lesson_order,
      (w->>'word_order')::int AS word_order
    FROM jsonb_array_elements(words_json) AS w
    WHERE btrim(COALESCE(w->>'word', '')) <> ''
  ),
  dedup_lex AS (
    SELECT DISTINCT ON (word_lower, norm_pos)
      clean_word, norm_pos, phonetic, meaning, english_meaning, example_sentence
    FROM parsed
    ORDER BY word_lower, norm_pos,
      (english_meaning IS NOT NULL) DESC,
      (phonetic IS NOT NULL) DESC,
      (example_sentence IS NOT NULL) DESC
  ),
  lex_up AS (
    INSERT INTO public.lexicon (word, pos, phonetic, meaning, english_meaning, example_sentence, created_at, updated_at)
    SELECT clean_word, norm_pos, phonetic, meaning, english_meaning, example_sentence, NOW(), NOW()
    FROM dedup_lex
    ON CONFLICT (word_lower, pos) DO UPDATE SET
      phonetic = COALESCE(EXCLUDED.phonetic, public.lexicon.phonetic),
      english_meaning = COALESCE(EXCLUDED.english_meaning, public.lexicon.english_meaning),
      example_sentence = COALESCE(EXCLUDED.example_sentence, public.lexicon.example_sentence),
      updated_at = NOW()
    RETURNING id, word_lower, pos, meaning, example_sentence
  ),
  all_lex AS (
    SELECT l.id, l.word_lower, l.pos, l.meaning, l.example_sentence
    FROM public.lexicon l
    JOIN (SELECT DISTINCT word_lower, norm_pos FROM parsed) k
      ON k.word_lower = l.word_lower AND k.norm_pos = l.pos
  ),
  ins AS (
    INSERT INTO public.topic_words (
      id, topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order, custom_meaning
    )
    SELECT
      COALESCE(p.id, gen_random_uuid()),
      p.topic_id,
      l.id,
      p.passage_id,
      p.lesson_name,
      p.lesson_order,
      p.word_order,
      CASE WHEN p.meaning <> '' AND p.meaning IS DISTINCT FROM btrim(l.meaning) THEN p.meaning ELSE NULL END
    FROM parsed p
    JOIN all_lex l ON l.word_lower = p.word_lower AND l.pos = p.norm_pos
    ON CONFLICT (id) DO UPDATE SET
      lexicon_id = EXCLUDED.lexicon_id,
      custom_meaning = EXCLUDED.custom_meaning,
      lesson_name = EXCLUDED.lesson_name,
      lesson_order = EXCLUDED.lesson_order,
      word_order = EXCLUDED.word_order
    RETURNING 1
  )
  SELECT count(*)::int INTO upserted_count FROM ins;
  RETURN upserted_count;
END;
$function$;

-- 9. enforce_free_word_limit (trigger function -> counts on topic_words)
CREATE OR REPLACE FUNCTION public.enforce_free_word_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_uid uuid := auth.uid();
  v_topic_owner uuid;
  v_tier text;
  v_word_count integer;
BEGIN
  IF v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT user_id INTO v_topic_owner
  FROM public.topics
  WHERE id = NEW.topic_id
  LIMIT 1;

  IF v_topic_owner IS DISTINCT FROM v_uid THEN
    RETURN NEW;
  END IF;

  v_tier := public.get_effective_tier(v_uid);
  IF v_tier IN ('pro', 'premium', 'lifetime') THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('user_words_limit:' || v_uid::text));

  SELECT count(*)::int INTO v_word_count
  FROM public.topic_words tw
  INNER JOIN public.topics t ON t.id = tw.topic_id
  WHERE t.user_id = v_uid;

  IF v_word_count >= 1000 THEN
    RAISE EXCEPTION 'FREE_WORD_LIMIT_REACHED: Tài khoản Miễn phí giới hạn tối đa 1.000 từ vựng cá nhân (hiện có %/1.000). Nâng cấp HiVocab Pro để lưu từ không giới hạn!', v_word_count
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

-- 10. get_admin_system_analytics
CREATE OR REPLACE FUNCTION public.get_admin_system_analytics()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_total_users bigint;
    v_active_users_24h bigint;
    v_active_users_7d bigint;
    v_total_words bigint;
    v_total_topics bigint;
    v_total_tests bigint;
    v_total_passages bigint;
    v_total_reviews bigint;
    v_level_distribution json;
    v_top_challenging json;
    v_recent_activity json;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access denied. Administrator privileges required.';
    END IF;

    SELECT COUNT(*) INTO v_total_users FROM public.profiles;

    SELECT COUNT(DISTINCT user_id) INTO v_active_users_24h
    FROM public.word_progress
    WHERE last_reviewed_at >= NOW() - INTERVAL '24 hours';

    SELECT COUNT(DISTINCT user_id) INTO v_active_users_7d
    FROM public.word_progress
    WHERE last_reviewed_at >= NOW() - INTERVAL '7 days';

    SELECT COUNT(*) INTO v_total_words FROM public.topic_words;
    SELECT COUNT(*) INTO v_total_topics FROM public.topics;
    SELECT COUNT(*) INTO v_total_tests FROM public.tests;
    SELECT COUNT(*) INTO v_total_passages FROM public.passages;

    SELECT COALESCE(SUM(review_count), 0) INTO v_total_reviews FROM public.word_progress;

    SELECT json_agg(t) INTO v_level_distribution
    FROM (
        SELECT level, COUNT(*) AS count
        FROM public.word_progress
        GROUP BY level
        ORDER BY level
    ) t;

    SELECT json_agg(ch) INTO v_top_challenging
    FROM (
        SELECT
            l.word,
            l.pos,
            COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
            t.name AS topic_name,
            COUNT(wp.id) AS user_count,
            SUM(wp.review_count) AS total_reviews,
            ROUND(AVG(wp.level), 1) AS avg_level
        FROM public.word_progress wp
        JOIN public.topic_words tw ON tw.id = wp.word_id
        JOIN public.lexicon l ON l.id = tw.lexicon_id
        LEFT JOIN public.topics t ON t.id = tw.topic_id
        GROUP BY tw.id, l.word, l.pos, tw.custom_meaning, l.meaning, t.name
        ORDER BY total_reviews DESC, user_count DESC
        LIMIT 10
    ) ch;

    SELECT json_agg(act) INTO v_recent_activity
    FROM (
        SELECT
            p.email,
            l.word,
            COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
            wp.level,
            wp.last_reviewed_at
        FROM public.word_progress wp
        JOIN public.profiles p ON p.id = wp.user_id
        JOIN public.topic_words tw ON tw.id = wp.word_id
        JOIN public.lexicon l ON l.id = tw.lexicon_id
        WHERE wp.last_reviewed_at IS NOT NULL
        ORDER BY wp.last_reviewed_at DESC
        LIMIT 10
    ) act;

    RETURN json_build_object(
        'total_users', COALESCE(v_total_users, 0),
        'active_users_24h', COALESCE(v_active_users_24h, 0),
        'active_users_7d', COALESCE(v_active_users_7d, 0),
        'total_words', COALESCE(v_total_words, 0),
        'total_topics', COALESCE(v_total_topics, 0),
        'total_tests', COALESCE(v_total_tests, 0),
        'total_passages', COALESCE(v_total_passages, 0),
        'total_reviews', COALESCE(v_total_reviews, 0),
        'level_distribution', COALESCE(v_level_distribution, '[]'::json),
        'top_challenging', COALESCE(v_top_challenging, '[]'::json),
        'recent_activity', COALESCE(v_recent_activity, '[]'::json)
    );
END;
$function$;

-- 11. get_admin_user_learning_details
CREATE OR REPLACE FUNCTION public.get_admin_user_learning_details(target_user_id uuid)
 RETURNS TABLE(word_id uuid, word text, pos text, phonetic text, meaning text, example_sentence text, topic_name text, level integer, review_count integer, next_review_at timestamp with time zone, last_reviewed_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access denied. Administrator privileges required.';
    END IF;

    RETURN QUERY
    SELECT
        wp.word_id,
        l.word,
        l.pos,
        l.phonetic,
        COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
        COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
        COALESCE(t.name, 'Chưa xác định') AS topic_name,
        wp.level,
        wp.review_count,
        wp.next_review_at,
        wp.last_reviewed_at
    FROM public.word_progress wp
    JOIN public.topic_words tw ON tw.id = wp.word_id
    JOIN public.lexicon l ON l.id = tw.lexicon_id
    LEFT JOIN public.topics t ON t.id = tw.topic_id
    WHERE wp.user_id = target_user_id
    ORDER BY wp.last_reviewed_at DESC NULLS LAST, wp.level ASC;
END;
$function$;

-- 12. get_battle_general_word_pool (deduped by lexicon!)
CREATE OR REPLACE FUNCTION public.get_battle_general_word_pool(p_limit integer DEFAULT 200)
 RETURNS TABLE(id uuid, word text, phonetic text, meaning text, example_sentence text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    l.id,
    l.word,
    l.phonetic,
    l.meaning,
    l.example_sentence
  FROM public.lexicon l
  WHERE l.word IS NOT NULL
    AND l.meaning IS NOT NULL
    AND l.phonetic IS NOT NULL
    AND l.example_sentence IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.topic_words tw
      INNER JOIN public.topics t ON t.id = tw.topic_id
      LEFT JOIN public.passages p ON p.id = tw.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      WHERE tw.lexicon_id = l.id
        AND t.user_id IS NULL
        AND NOT COALESCE(t.is_pro, false)
        AND NOT COALESCE(p.is_pro, false)
        AND NOT COALESCE(te.is_pro, false)
    )
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 10), 250);
$function$;

-- 13. get_cam_hierarchy (scans narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_cam_hierarchy(p_topic_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := COALESCE(public.is_admin(), false);
  v_cached_words int := 0;
  v_result jsonb;
BEGIN
  SELECT COALESCE(t.word_count, 0)::int INTO v_cached_words
  FROM public.topics t
  WHERE t.id = p_topic_id
    AND (t.user_id IS NULL OR t.is_public = true OR t.user_id = v_uid OR v_is_admin);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.tests WHERE topic_id = p_topic_id) THEN
    RETURN NULL;
  END IF;

  WITH user_learned AS (
    SELECT wp.word_id
    FROM public.word_progress wp
    WHERE v_uid IS NOT NULL
      AND wp.user_id = v_uid
      AND COALESCE(wp.level, 0) > 0
  ),
  passage_word_counts AS (
    SELECT
      tw.passage_id,
      COUNT(*)::int AS total_words,
      COUNT(ul.word_id)::int AS learned_words
    FROM public.topic_words tw
    LEFT JOIN user_learned ul ON ul.word_id = tw.id
    WHERE tw.topic_id = p_topic_id
      AND tw.passage_id IS NOT NULL
    GROUP BY tw.passage_id
  ),
  passage_stats AS (
    SELECT
      p.id,
      p.test_id,
      p.passage_number,
      p.title,
      p.title_vi,
      p.topic_label,
      (p.content_en IS NOT NULL OR p.content_vi IS NOT NULL) AS has_content,
      (COALESCE(p.is_pro, false) OR COALESCE(t.is_pro, false) OR COALESCE(top.is_pro, false)) AS is_pro,
      COALESCE(pwc.total_words, 0)::int AS total_words,
      COALESCE(pwc.learned_words, 0)::int AS learned_words
    FROM public.passages p
    JOIN public.tests t ON t.id = p.test_id
    JOIN public.topics top ON top.id = p.topic_id
    LEFT JOIN passage_word_counts pwc ON pwc.passage_id = p.id
    WHERE p.topic_id = p_topic_id
  ),
  test_rows AS (
    SELECT
      t.id,
      t.name,
      t.test_order,
      COALESCE(t.is_pro, false) AS is_pro,
      COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'id', ps.id,
            'testId', ps.test_id,
            'passageNumber', ps.passage_number,
            'title', COALESCE(ps.title, 'Passage ' || ps.passage_number),
            'titleVi', ps.title_vi,
            'topicLabel', ps.topic_label,
            'contentEn', NULL,
            'contentVi', NULL,
            'hasContent', ps.has_content,
            'isPro', ps.is_pro,
            'totalWords', ps.total_words,
            'learnedWords', ps.learned_words,
            'progress', CASE WHEN ps.total_words > 0 THEN ROUND(ps.learned_words * 100.0 / ps.total_words)::int ELSE 0 END
          ) ORDER BY ps.passage_number NULLS LAST
        ) FILTER (WHERE ps.id IS NOT NULL),
        '[]'::jsonb
      ) AS passages
    FROM public.tests t
    LEFT JOIN passage_stats ps ON ps.test_id = t.id
    WHERE t.topic_id = p_topic_id
    GROUP BY t.id
  ),
  topic_stats AS (
    SELECT
      CASE
        WHEN v_cached_words > 0 THEN v_cached_words
        ELSE COALESCE((SELECT SUM(pwc.total_words)::int FROM passage_word_counts pwc), 0)
      END AS total_words,
      CASE
        WHEN v_uid IS NULL THEN 0
        ELSE (
          SELECT COUNT(*)::int
          FROM public.topic_words tw
          JOIN user_learned ul ON ul.word_id = tw.id
          WHERE tw.topic_id = p_topic_id
        )
      END AS learned_words
  )
  SELECT jsonb_build_object(
    'tests', COALESCE(
      (SELECT jsonb_agg(
        jsonb_build_object(
          'id', tr.id,
          'name', tr.name,
          'testOrder', tr.test_order,
          'isPro', tr.is_pro,
          'passages', tr.passages
        ) ORDER BY tr.test_order NULLS LAST
      ) FROM test_rows tr),
      '[]'::jsonb
    ),
    'unlinkedWords', '[]'::jsonb,
    'totalWords', ts.total_words,
    'learnedWords', ts.learned_words,
    'progress', CASE
      WHEN ts.total_words > 0 THEN ROUND(ts.learned_words * 100.0 / ts.total_words)::int
      ELSE 0
    END
  ) INTO v_result
  FROM topic_stats ts;

  RETURN v_result;
END;
$function$;

-- 14. get_cam_passage_stats (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_cam_passage_stats(p_topic_id uuid)
 RETURNS TABLE(passage_id uuid, total_words integer, progress integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
    SELECT
        p.id AS passage_id,
        COUNT(tw.id)::integer AS total_words,
        COALESCE(
            ROUND(
                SUM(CASE WHEN wp.user_id = (SELECT auth.uid()) THEN wp.level ELSE 0 END)::numeric
                / NULLIF(COUNT(tw.id) * 5, 0)
                * 100
            ),
            0
        )::integer AS progress
    FROM public.passages p
    LEFT JOIN public.topic_words tw ON tw.passage_id = p.id
    LEFT JOIN public.word_progress wp ON wp.word_id = tw.id AND wp.user_id = (SELECT auth.uid())
    WHERE p.topic_id = p_topic_id
    GROUP BY p.id;
$function$;

-- 15. get_dashboard_stats (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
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
    CROSS JOIN uid_ctx u
    WHERE u.uid IS NOT NULL
      AND wp.user_id = u.uid
      AND (u.admin_flag OR u.pro_flag)
    UNION ALL
    SELECT wp.level, wp.next_review_at
    FROM public.word_progress wp
    JOIN public.topic_words tw ON tw.id = wp.word_id
    JOIN public.topics t ON t.id = tw.topic_id
    LEFT JOIN public.passages ps ON tw.passage_id IS NOT NULL AND ps.id = tw.passage_id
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

-- 16. get_learned_vocab_stats (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_learned_vocab_stats()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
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
    JOIN public.topic_words tw ON tw.id = wp.word_id
    JOIN public.topics t ON t.id = tw.topic_id
    LEFT JOIN public.passages ps ON ps.id = tw.passage_id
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

-- 17. get_lessons_in_topic (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_lessons_in_topic(p_topic_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := COALESCE(public.is_admin(), false);
  v_has_named boolean := false;
  v_result jsonb := '[]'::jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.topics t
    WHERE t.id = p_topic_id
      AND (t.user_id IS NULL OR t.is_public = true OR t.user_id = v_uid OR v_is_admin)
  ) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.topic_words tw
    WHERE tw.topic_id = p_topic_id
      AND tw.lesson_name IS NOT NULL
      AND tw.lesson_order IS NOT NULL
  ) INTO v_has_named;

  IF v_has_named THEN
    WITH user_prog AS (
      SELECT wp.word_id, COALESCE(wp.level, 0)::int AS level
      FROM public.word_progress wp
      WHERE v_uid IS NOT NULL AND wp.user_id = v_uid
    ),
    named_groups AS (
      SELECT
        tw.lesson_order::int AS idx,
        MIN(tw.lesson_name) AS name,
        COUNT(*)::int AS total_words,
        COUNT(*) FILTER (WHERE COALESCE(up.level, 0) > 0)::int AS learned_words,
        COUNT(*) FILTER (WHERE COALESCE(up.level, 0) >= 4)::int AS mastered_count,
        COALESCE(SUM(COALESCE(up.level, 0)), 0)::numeric AS level_sum
      FROM public.topic_words tw
      LEFT JOIN user_prog up ON up.word_id = tw.id
      WHERE tw.topic_id = p_topic_id
        AND tw.lesson_name IS NOT NULL
        AND tw.lesson_order IS NOT NULL
      GROUP BY tw.lesson_order
    ),
    max_ord AS (
      SELECT COALESCE(MAX(idx), -1) + 1 AS next_idx FROM named_groups
    ),
    unassigned_group AS (
      SELECT
        (SELECT next_idx FROM max_ord) AS idx,
        'Từ vựng tự thêm / Bổ sung'::text AS name,
        COUNT(*)::int AS total_words,
        COUNT(*) FILTER (WHERE COALESCE(up.level, 0) > 0)::int AS learned_words,
        COUNT(*) FILTER (WHERE COALESCE(up.level, 0) >= 4)::int AS mastered_count,
        COALESCE(SUM(COALESCE(up.level, 0)), 0)::numeric AS level_sum
      FROM public.topic_words tw
      LEFT JOIN user_prog up ON up.word_id = tw.id
      WHERE tw.topic_id = p_topic_id
        AND (tw.lesson_name IS NULL OR tw.lesson_order IS NULL)
      HAVING COUNT(*) > 0
    ),
    combined AS (
      SELECT * FROM named_groups
      UNION ALL
      SELECT * FROM unassigned_group
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', 'lesson-' || p_topic_id::text || '-' || c.idx::text,
          'topicId', p_topic_id,
          'index', c.idx,
          'name', c.name,
          'totalWords', c.total_words,
          'learnedWords', c.learned_words,
          'masteredCount', c.mastered_count,
          'progress', ROUND(c.level_sum * 100.0 / NULLIF(c.total_words * 5, 0))::int
        ) ORDER BY c.idx ASC
      ),
      '[]'::jsonb
    ) INTO v_result
    FROM combined c;
  ELSE
    WITH user_prog AS (
      SELECT wp.word_id, COALESCE(wp.level, 0)::int AS level
      FROM public.word_progress wp
      WHERE v_uid IS NOT NULL AND wp.user_id = v_uid
    ),
    numbered AS (
      SELECT
        tw.id,
        ((ROW_NUMBER() OVER (
          ORDER BY tw.lesson_order ASC NULLS LAST, tw.word_order ASC NULLS LAST, tw.created_at ASC
        ) - 1) / 50)::int AS idx,
        COALESCE(up.level, 0) AS level
      FROM public.topic_words tw
      LEFT JOIN user_prog up ON up.word_id = tw.id
      WHERE tw.topic_id = p_topic_id
    ),
    grouped AS (
      SELECT
        idx,
        COUNT(*)::int AS total_words,
        COUNT(*) FILTER (WHERE level > 0)::int AS learned_words,
        COUNT(*) FILTER (WHERE level >= 4)::int AS mastered_count,
        COALESCE(SUM(level), 0)::numeric AS level_sum
      FROM numbered
      GROUP BY idx
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', 'lesson-' || p_topic_id::text || '-' || g.idx::text,
          'topicId', p_topic_id,
          'index', g.idx,
          'name', 'Lesson ' || (g.idx + 1)::text,
          'totalWords', g.total_words,
          'learnedWords', g.learned_words,
          'masteredCount', g.mastered_count,
          'progress', ROUND(g.level_sum * 100.0 / NULLIF(g.total_words * 5, 0))::int
        ) ORDER BY g.idx ASC
      ),
      '[]'::jsonb
    ) INTO v_result
    FROM grouped g;
  END IF;

  RETURN v_result;
END;
$function$;

-- 18. get_my_plan_usage (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_my_plan_usage()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_tier text := 'free';
  v_saved_words integer := 0;
  v_max_words integer := 1000;
  v_yt_count integer := 0;
  v_max_yt integer := 5;
  v_ai_used integer := 0;
  v_ai_limit integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'tier', 'free',
      'saved_words_count', 0,
      'max_saved_words', 1000,
      'youtube_videos_count', 0,
      'max_youtube_videos', 5,
      'ai_shadowing_used_today', 0,
      'ai_shadowing_daily_limit', 0,
      'ai_shadowing_remaining_today', 0,
      'usage_date', v_today
    );
  END IF;

  v_tier := public.get_effective_tier(v_uid);

  SELECT count(*)::int INTO v_saved_words
  FROM public.topic_words tw
  INNER JOIN public.topics t ON t.id = tw.topic_id
  WHERE t.user_id = v_uid;

  SELECT count(*)::int INTO v_yt_count
  FROM public.user_youtube_videos
  WHERE user_id = v_uid;

  SELECT COALESCE(ai_shadowing_count, 0) INTO v_ai_used
  FROM public.user_daily_usage
  WHERE user_id = v_uid AND usage_date = v_today;

  v_ai_used := COALESCE(v_ai_used, 0);

  IF v_tier IN ('premium', 'lifetime') THEN
    v_max_words := NULL;
    v_max_yt := NULL;
    v_ai_limit := NULL;
  ELSIF v_tier = 'pro' THEN
    v_max_words := NULL;
    v_max_yt := public.get_user_youtube_video_limit();
    v_ai_limit := 1000;
  ELSE
    v_max_words := 1000;
    v_max_yt := public.get_user_youtube_video_limit();
    v_ai_limit := 0;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'tier', v_tier,
    'saved_words_count', v_saved_words,
    'max_saved_words', v_max_words,
    'youtube_videos_count', v_yt_count,
    'max_youtube_videos', v_max_yt,
    'ai_shadowing_used_today', v_ai_used,
    'ai_shadowing_daily_limit', v_ai_limit,
    'ai_shadowing_remaining_today', CASE WHEN v_ai_limit IS NULL THEN NULL ELSE GREATEST(0, v_ai_limit - v_ai_used) END,
    'usage_date', v_today
  );
END;
$function$;

-- 19. get_topic_summaries (narrow topic_words only!)
CREATE OR REPLACE FUNCTION public.get_topic_summaries()
 RETURNS TABLE(id uuid, name text, icon text, category text, is_pro boolean, created_at timestamp with time zone, total_words bigint, progress integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH user_prog AS (
    SELECT
      tw.topic_id,
      COUNT(DISTINCT wp.word_id)::numeric AS learned_count
    FROM public.word_progress wp
    JOIN public.topic_words tw ON tw.id = wp.word_id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND wp.user_id = (SELECT auth.uid())
      AND COALESCE(wp.level, 0) > 0
    GROUP BY tw.topic_id
  )
  SELECT
    t.id,
    t.name,
    t.icon,
    t.category,
    COALESCE(t.is_pro, false) AS is_pro,
    t.created_at,
    COALESCE(t.word_count, 0)::bigint AS total_words,
    LEAST(
      100,
      GREATEST(
        0,
        COALESCE(
          ROUND(
            COALESCE(up.learned_count, 0)
            / NULLIF(COALESCE(t.word_count, 0), 0)
            * 100
          ),
          0
        )
      )
    )::integer AS progress
  FROM public.topics t
  LEFT JOIN user_prog up ON up.topic_id = t.id
  WHERE t.user_id = (SELECT auth.uid()) OR t.user_id IS NULL
  ORDER BY t.created_at ASC;
$function$;

-- 20. get_vocabulary_page_v3
CREATE OR REPLACE FUNCTION public.get_vocabulary_page_v3(p_page integer DEFAULT 1, p_page_size integer DEFAULT 50, p_search text DEFAULT ''::text, p_level_filter integer DEFAULT NULL::integer, p_topic_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, topic_id uuid, word text, pos text, phonetic text, meaning text, english_meaning text, example_sentence text, topic_name text, level integer, next_review_at timestamp with time zone, last_reviewed_at timestamp with time zone, review_count integer, total_count bigint, stability double precision, difficulty double precision, fsrs_state smallint, lapses integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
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
    SELECT tw.id
    FROM public.topics t
    JOIN public.topic_words tw ON tw.topic_id = t.id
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
    tw.id,
    tw.topic_id,
    l.word,
    l.pos,
    l.phonetic,
    COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
    l.english_meaning,
    COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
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
  JOIN public.topic_words tw ON tw.id = c.id
  JOIN public.lexicon l ON l.id = tw.lexicon_id
  JOIN public.topics t ON t.id = tw.topic_id
  CROSS JOIN params pa
  LEFT JOIN public.word_progress wp
    ON wp.word_id = tw.id
   AND wp.user_id = pa.uid
  WHERE (p_topic_id IS NULL OR tw.topic_id = p_topic_id)
    AND (
      pa.clean_search = ''
      OR l.word ILIKE '%' || pa.clean_search || '%'
      OR COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) ILIKE '%' || pa.clean_search || '%'
      OR l.english_meaning ILIKE '%' || pa.clean_search || '%'
    )
    AND (
      p_level_filter IS NULL
      OR (p_level_filter = -1 AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW()))
      OR (p_level_filter >= 0 AND COALESCE(wp.level, 0) = p_level_filter)
    )
  ORDER BY COALESCE(wp.last_reviewed_at, tw.created_at) DESC
  LIMIT (SELECT lim FROM params)
  OFFSET (SELECT off_rows FROM params);
$function$;

-- 21. get_words_due_for_review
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
          'id', tw.id,
          'topic_id', tw.topic_id,
          'word', l.word,
          'pos', l.pos,
          'phonetic', l.phonetic,
          'meaning', COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning),
          'english_meaning', l.english_meaning,
          'example_sentence', COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence),
          'image_url', COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url),
          'topics', CASE
            WHEN t.id IS NOT NULL THEN jsonb_build_object('id', t.id, 'name', t.name, 'icon', t.icon)
            ELSE NULL
          END
        )
      ) AS row_obj
    FROM public.word_progress wp
    JOIN public.topic_words tw ON tw.id = wp.word_id
    JOIN public.lexicon l ON l.id = tw.lexicon_id
    LEFT JOIN public.topics t ON t.id = tw.topic_id
    WHERE wp.user_id = (SELECT auth.uid())
      AND (wp.next_review_at IS NULL OR wp.next_review_at <= NOW())
    ORDER BY COALESCE(wp.next_review_at, to_timestamp(0)) ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 500)
  ) sub;
$function$;

-- 22. get_words_in_lesson
CREATE OR REPLACE FUNCTION public.get_words_in_lesson(p_topic_id uuid, p_lesson_index integer DEFAULT 0)
 RETURNS TABLE(id uuid, word text, pos text, phonetic text, meaning text, english_meaning text, example_sentence text, image_url text, lesson_order integer, word_order integer, passage_id uuid, created_at timestamp with time zone, level integer, next_review_at timestamp with time zone, last_reviewed_at timestamp with time zone, review_count integer, stability double precision, difficulty double precision, fsrs_state smallint, lapses integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    SELECT 1 FROM public.topic_words tw
    WHERE tw.topic_id = p_topic_id AND tw.lesson_name IS NOT NULL AND tw.lesson_order IS NOT NULL
  ) INTO v_has_named;

  IF v_has_named THEN
    SELECT EXISTS (
      SELECT 1 FROM public.topic_words tw
      WHERE tw.topic_id = p_topic_id AND tw.lesson_order = v_idx AND tw.lesson_name IS NOT NULL
    ) INTO v_has_exact_lesson;

    IF v_has_exact_lesson THEN
      RETURN QUERY
      SELECT
        tw.id,
        l.word,
        l.pos,
        l.phonetic,
        COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
        l.english_meaning,
        COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
        COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url) AS image_url,
        tw.lesson_order,
        tw.word_order,
        tw.passage_id,
        tw.created_at,
        COALESCE(wp.level, 0)::integer AS level,
        wp.next_review_at,
        wp.last_reviewed_at,
        COALESCE(wp.review_count, 0)::integer AS review_count,
        wp.stability,
        wp.difficulty,
        COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
        COALESCE(wp.lapses, 0)::integer AS lapses
      FROM public.topic_words tw
      JOIN public.lexicon l ON l.id = tw.lexicon_id
      LEFT JOIN public.passages p ON p.id = tw.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      LEFT JOIN public.word_progress wp ON wp.word_id = tw.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
      WHERE tw.topic_id = p_topic_id
        AND tw.lesson_order = v_idx
        AND tw.lesson_name IS NOT NULL
        AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
      ORDER BY tw.word_order ASC NULLS LAST, tw.created_at ASC;
    ELSE
      RETURN QUERY
      SELECT
        tw.id,
        l.word,
        l.pos,
        l.phonetic,
        COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
        l.english_meaning,
        COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
        COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url) AS image_url,
        tw.lesson_order,
        tw.word_order,
        tw.passage_id,
        tw.created_at,
        COALESCE(wp.level, 0)::integer AS level,
        wp.next_review_at,
        wp.last_reviewed_at,
        COALESCE(wp.review_count, 0)::integer AS review_count,
        wp.stability,
        wp.difficulty,
        COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
        COALESCE(wp.lapses, 0)::integer AS lapses
      FROM public.topic_words tw
      JOIN public.lexicon l ON l.id = tw.lexicon_id
      LEFT JOIN public.passages p ON p.id = tw.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      LEFT JOIN public.word_progress wp ON wp.word_id = tw.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
      WHERE tw.topic_id = p_topic_id
        AND (tw.lesson_name IS NULL OR tw.lesson_order IS NULL)
        AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
      ORDER BY tw.created_at ASC;
    END IF;
  ELSE
    RETURN QUERY
    SELECT
      tw.id,
      l.word,
      l.pos,
      l.phonetic,
      COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
      l.english_meaning,
      COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
      COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url) AS image_url,
      tw.lesson_order,
      tw.word_order,
      tw.passage_id,
      tw.created_at,
      COALESCE(wp.level, 0)::integer AS level,
      wp.next_review_at,
      wp.last_reviewed_at,
      COALESCE(wp.review_count, 0)::integer AS review_count,
      wp.stability,
      wp.difficulty,
      COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
      COALESCE(wp.lapses, 0)::integer AS lapses
    FROM public.topic_words tw
    JOIN public.lexicon l ON l.id = tw.lexicon_id
    LEFT JOIN public.passages p ON p.id = tw.passage_id
    LEFT JOIN public.tests te ON te.id = p.test_id
    LEFT JOIN public.word_progress wp ON wp.word_id = tw.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
    WHERE tw.topic_id = p_topic_id
      AND (v_is_owner OR v_is_pro OR (NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false)))
    ORDER BY tw.lesson_order ASC NULLS LAST, tw.word_order ASC NULLS LAST, tw.created_at ASC
    OFFSET (v_idx * 50)
    LIMIT 50;
  END IF;
END;
$function$;

-- 23. get_words_in_passage
CREATE OR REPLACE FUNCTION public.get_words_in_passage(p_passage_id uuid)
 RETURNS TABLE(id uuid, word text, pos text, phonetic text, meaning text, english_meaning text, example_sentence text, image_url text, passage_id uuid, word_order integer, created_at timestamp with time zone, level integer, next_review_at timestamp with time zone, last_reviewed_at timestamp with time zone, review_count integer, stability double precision, difficulty double precision, fsrs_state smallint, lapses integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    tw.id,
    l.word,
    l.pos,
    l.phonetic,
    COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
    l.english_meaning,
    COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
    COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url) AS image_url,
    tw.passage_id,
    tw.word_order,
    tw.created_at,
    COALESCE(wp.level, 0)::integer AS level,
    wp.next_review_at,
    wp.last_reviewed_at,
    COALESCE(wp.review_count, 0)::integer AS review_count,
    wp.stability,
    wp.difficulty,
    COALESCE(wp.fsrs_state, 0)::smallint AS fsrs_state,
    COALESCE(wp.lapses, 0)::integer AS lapses
  FROM public.topic_words tw
  JOIN public.lexicon l ON l.id = tw.lexicon_id
  LEFT JOIN public.word_progress wp ON wp.word_id = tw.id AND v_uid IS NOT NULL AND wp.user_id = v_uid
  WHERE tw.passage_id = p_passage_id
  ORDER BY tw.word_order ASC NULLS LAST, tw.created_at ASC;
END;
$function$;

-- 24. lookup_dictionary_word_v2 (queries lexicon directly -> unique POS, 2x faster!)
CREATE OR REPLACE FUNCTION public.lookup_dictionary_word_v2(p_word text)
 RETURNS TABLE(id uuid, word text, meaning text, english_meaning text, pos text, phonetic text, example_sentence text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_clean text := trim(COALESCE(p_word, ''));
  v_uid uuid := auth.uid();
  v_is_pro boolean := COALESCE(public.is_pro(), false);
BEGIN
  IF length(v_clean) < 1 OR length(v_clean) > 80 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.word,
    l.meaning,
    l.english_meaning,
    l.pos,
    l.phonetic,
    l.example_sentence
  FROM public.lexicon l
  WHERE l.word_lower = lower(v_clean)
    AND EXISTS (
      SELECT 1
      FROM public.topic_words tw
      JOIN public.topics t ON t.id = tw.topic_id
      LEFT JOIN public.passages p ON p.id = tw.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      WHERE tw.lexicon_id = l.id
        AND ((v_uid IS NOT NULL AND t.user_id = v_uid) OR t.user_id IS NULL OR t.is_public = true)
        AND (
          v_is_pro
          OR (v_uid IS NOT NULL AND t.user_id = v_uid)
          OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
        )
    )
  ORDER BY (l.english_meaning IS NOT NULL AND l.phonetic IS NOT NULL AND l.example_sentence IS NOT NULL) DESC,
           (l.phonetic IS NOT NULL AND l.example_sentence IS NOT NULL) DESC,
           l.created_at ASC
  LIMIT 6;
END;
$function$;

-- 25. review_word (checks topic_words directly — no lexicon join!)
CREATE OR REPLACE FUNCTION public.review_word(p_word_id uuid, p_rating text, p_session_date date DEFAULT CURRENT_DATE, p_desired_retention double precision DEFAULT NULL::double precision)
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
    FROM public.topic_words tw
    JOIN public.topics t ON t.id = tw.topic_id
    WHERE tw.id = p_word_id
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

-- 26. review_word_to_level (checks topic_words directly — no lexicon join!)
CREATE OR REPLACE FUNCTION public.review_word_to_level(p_word_id uuid, p_target_level integer, p_session_date date DEFAULT CURRENT_DATE)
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
    FROM public.topic_words tw
    JOIN public.topics t ON t.id = tw.topic_id
    WHERE tw.id = p_word_id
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

-- 27. search_dictionary_suggestions (uses idx_lexicon_lower_pattern on 41k rows!)
CREATE OR REPLACE FUNCTION public.search_dictionary_suggestions(p_prefix text)
 RETURNS TABLE(word text, meaning text, pos text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_clean text := trim(COALESCE(p_prefix, ''));
  v_pat text;
  v_uid uuid := auth.uid();
  v_is_admin boolean := COALESCE(public.is_admin(), false);
  v_is_pro boolean := COALESCE(public.is_pro(), false);
BEGIN
  IF length(v_clean) < 2 OR length(v_clean) > 64 THEN
    RETURN;
  END IF;

  v_pat := lower(regexp_replace(v_clean, '([%_\\])', '\\\1', 'g')) || '%';

  RETURN QUERY
  SELECT l.word, l.meaning, l.pos
  FROM public.lexicon l
  WHERE l.word_lower LIKE v_pat ESCAPE '\'
    AND EXISTS (
      SELECT 1
      FROM public.topic_words tw
      JOIN public.topics t ON t.id = tw.topic_id
      LEFT JOIN public.passages p ON p.id = tw.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      WHERE tw.lexicon_id = l.id
        AND (v_is_admin OR t.user_id = v_uid OR t.user_id IS NULL OR t.is_public = true)
        AND (
          v_is_admin
          OR v_is_pro
          OR t.user_id = v_uid
          OR (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
        )
    )
  ORDER BY l.word_lower ASC, l.pos ASC
  LIMIT 8;
END;
$function$;
