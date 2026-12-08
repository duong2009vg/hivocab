-- Admin Learner Analytics RPCs: overview metrics + single-learner deep inspection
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
    INNER JOIN public.words w ON w.id = wp.word_id
    INNER JOIN public.topics tp ON tp.id = w.topic_id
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
        COUNT(DISTINCT w.topic_id)::int AS topics_count,
        MAX(COALESCE(wp.last_reviewed_at, wp.created_at)) AS last_wp_at
      FROM public.word_progress wp
      LEFT JOIN public.words w ON w.id = wp.word_id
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
    INNER JOIN public.words w ON w.id = wp.word_id
    INNER JOIN public.topics tp ON tp.id = w.topic_id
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
      w.word AS word,
      w.phonetic AS phonetic,
      w.meaning AS meaning,
      tp.name AS "topicName",
      COALESCE(wp.level, 0)::int AS level,
      COALESCE(wp.fsrs_state, 0)::int AS "fsrsState",
      COALESCE(wp.review_count, 0)::int AS "reviewCount",
      ROUND(COALESCE(wp.stability, 0)::numeric, 1) AS stability,
      COALESCE(wp.lapses, 0)::int AS lapses,
      COALESCE(wp.last_reviewed_at, wp.created_at) AS "lastReviewedAt",
      wp.next_review_at AS "nextReviewAt"
    FROM public.word_progress wp
    INNER JOIN public.words w ON w.id = wp.word_id
    LEFT JOIN public.topics tp ON tp.id = w.topic_id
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

REVOKE EXECUTE ON FUNCTION public.admin_get_learner_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_learner_overview() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.admin_get_learner_detail(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_learner_detail(uuid) TO authenticated, service_role;
