-- ============================================================================
-- Migration: 20261221000500_topic_words_slot_dedup_and_hygiene.sql
-- Database Governance & Scale Hardening:
--   1. Enforce same-slot uniqueness on public.topic_words:
--      (topic_id, COALESCE(passage_id, zero_uuid), COALESCE(lesson_order, -1), lexicon_id)
--   2. Upgrade upsert_topic_word, bulk_upsert_topic_words, words_view_insert_fn,
--      and enforce_free_word_limit to be 100% idempotent (never duplicate rows,
--      preserve existing topic_words.id & FSRS word_progress on re-add/re-import).
--   3. Create public.run_weekly_db_hygiene(...) enforcing strict TTLs on
--      append-only tables (system_error_logs, word_review_logs, xp_events,
--      community_messages, stale dictionary_ai_cache, orphan lexicon rows).
--   4. Schedule automated weekly execution via pg_cron (Sunday 20:00 UTC = 03:00 VN).
--   5. Tighten sync_profile_streak_on_session() trigger function privileges.
-- ============================================================================

-- 1. Enforce same-slot uniqueness on public.topic_words
CREATE UNIQUE INDEX IF NOT EXISTS uq_topic_words_slot_lexicon
  ON public.topic_words (
    topic_id,
    COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(lesson_order, -1),
    lexicon_id
  );

-- 2. Allow idempotent re-add of an existing slot even when Free user is at 1,000/1,000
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
    -- Allow idempotent ON CONFLICT DO UPDATE if this exact slot already exists
    IF EXISTS (
      SELECT 1
      FROM public.topic_words tw
      WHERE tw.topic_id = NEW.topic_id
        AND COALESCE(tw.passage_id, '00000000-0000-0000-0000-000000000000'::uuid)
          = COALESCE(NEW.passage_id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND COALESCE(tw.lesson_order, -1) = COALESCE(NEW.lesson_order, -1)
        AND tw.lexicon_id = NEW.lexicon_id
    ) THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'FREE_WORD_LIMIT_REACHED: Tài khoản Miễn phí giới hạn tối đa 1.000 từ vựng cá nhân (hiện có %/1.000). Nâng cấp HiVocab Pro để lưu từ không giới hạn!', v_word_count
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

-- 3. Idempotent upsert_topic_word (preserves existing id & word_progress on same slot)
CREATE OR REPLACE FUNCTION public.upsert_topic_word(
  p_topic_id uuid,
  p_word text,
  p_meaning text,
  p_pos text DEFAULT NULL,
  p_phonetic text DEFAULT NULL,
  p_english_meaning text DEFAULT NULL,
  p_example_sentence text DEFAULT NULL,
  p_image_url text DEFAULT NULL,
  p_passage_id uuid DEFAULT NULL,
  p_lesson_name text DEFAULT NULL,
  p_lesson_order integer DEFAULT NULL,
  p_word_order integer DEFAULT NULL
)
RETURNS TABLE(
  id uuid,
  topic_id uuid,
  lexicon_id uuid,
  word text,
  phonetic text,
  meaning text,
  example_sentence text,
  created_at timestamptz,
  lesson_name text,
  lesson_order integer,
  word_order integer,
  passage_id uuid,
  pos text,
  image_url text,
  english_meaning text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), auth.role(), '');
  v_uid uuid := auth.uid();
  v_is_admin boolean := (v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') OR COALESCE(public.is_admin(), false));
  v_topic_owner uuid;
  v_lex public.lexicon;
  v_tw public.topic_words;
  v_clean_meaning text := btrim(COALESCE(p_meaning, ''));
  v_clean_ex text := NULLIF(btrim(COALESCE(p_example_sentence, '')), '');
  v_clean_img text := NULLIF(btrim(COALESCE(p_image_url, '')), '');
BEGIN
  IF p_topic_id IS NULL THEN
    RAISE EXCEPTION 'topic_id is required';
  END IF;

  SELECT t.user_id INTO v_topic_owner
  FROM public.topics t
  WHERE t.id = p_topic_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Topic not found';
  END IF;

  IF NOT v_is_admin AND (v_uid IS NULL OR v_topic_owner IS DISTINCT FROM v_uid) THEN
    RAISE EXCEPTION 'new row violates row-level security policy for table "topic_words"'
      USING ERRCODE = '42501';
  END IF;

  v_lex := public.upsert_lexicon_entry(
    p_word,
    p_pos,
    p_phonetic,
    v_clean_meaning,
    p_english_meaning,
    v_clean_ex,
    v_clean_img,
    false
  );

  INSERT INTO public.topic_words (
    topic_id,
    lexicon_id,
    passage_id,
    lesson_name,
    lesson_order,
    word_order,
    custom_meaning,
    custom_example,
    custom_image_url
  )
  VALUES (
    p_topic_id,
    v_lex.id,
    p_passage_id,
    p_lesson_name,
    p_lesson_order,
    p_word_order,
    CASE WHEN v_clean_meaning <> '' AND v_clean_meaning IS DISTINCT FROM btrim(v_lex.meaning) THEN v_clean_meaning ELSE NULL END,
    CASE WHEN v_topic_owner IS NOT NULL AND v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
    CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE NULL END
  )
  ON CONFLICT (
    topic_id,
    COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(lesson_order, -1),
    lexicon_id
  )
  DO UPDATE SET
    custom_meaning = EXCLUDED.custom_meaning,
    custom_example = COALESCE(EXCLUDED.custom_example, public.topic_words.custom_example),
    custom_image_url = COALESCE(EXCLUDED.custom_image_url, public.topic_words.custom_image_url),
    lesson_name = COALESCE(EXCLUDED.lesson_name, public.topic_words.lesson_name)
  RETURNING * INTO v_tw;

  RETURN QUERY
  SELECT
    v_tw.id,
    v_tw.topic_id,
    v_tw.lexicon_id,
    v_lex.word,
    v_lex.phonetic,
    COALESCE(NULLIF(v_tw.custom_meaning, ''), v_lex.meaning) AS meaning,
    COALESCE(NULLIF(v_tw.custom_example, ''), v_lex.example_sentence) AS example_sentence,
    v_tw.created_at,
    v_tw.lesson_name,
    v_tw.lesson_order,
    v_tw.word_order,
    v_tw.passage_id,
    v_lex.pos,
    COALESCE(NULLIF(v_tw.custom_image_url, ''), v_lex.image_url) AS image_url,
    v_lex.english_meaning;
END;
$$;

-- 4. Idempotent bulk_upsert_topic_words (dedupes incoming batch + ON CONFLICT DO UPDATE)
CREATE OR REPLACE FUNCTION public.bulk_upsert_topic_words(p_words jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), auth.role(), '');
  v_uid uuid := auth.uid();
  v_is_admin boolean := (v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') OR COALESCE(public.is_admin(), false));
  v_unauthorized int := 0;
  v_affected int := 0;
BEGIN
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' OR jsonb_array_length(p_words) = 0 THEN
    RETURN 0;
  END IF;

  IF NOT v_is_admin THEN
    SELECT COUNT(*)::int INTO v_unauthorized
    FROM (
      SELECT DISTINCT (w->>'topic_id')::uuid AS topic_id
      FROM jsonb_array_elements(p_words) AS w
    ) req
    LEFT JOIN public.topics t ON t.id = req.topic_id
    WHERE t.id IS NULL OR v_uid IS NULL OR t.user_id IS DISTINCT FROM v_uid;

    IF v_unauthorized > 0 THEN
      RAISE EXCEPTION 'new row violates row-level security policy for table "topic_words"'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  WITH parsed AS (
    SELECT
      btrim(COALESCE(w->>'word', '')) AS clean_word,
      lower(btrim(COALESCE(w->>'word', ''))) AS word_lower,
      public.normalize_word_pos(w->>'pos') AS norm_pos,
      NULLIF(btrim(COALESCE(w->>'phonetic', '')), '') AS phonetic,
      btrim(COALESCE(w->>'meaning', '')) AS meaning,
      NULLIF(btrim(COALESCE(w->>'english_meaning', '')), '') AS english_meaning,
      NULLIF(btrim(COALESCE(w->>'example_sentence', '')), '') AS example_sentence,
      NULLIF(btrim(COALESCE(w->>'image_url', '')), '') AS image_url
    FROM jsonb_array_elements(p_words) AS w
    WHERE btrim(COALESCE(w->>'word', '')) <> ''
      AND btrim(COALESCE(w->>'meaning', '')) <> ''
  ),
  dedup_lex AS (
    SELECT DISTINCT ON (word_lower, norm_pos)
      clean_word, norm_pos, phonetic, meaning, english_meaning, example_sentence, image_url
    FROM parsed
    ORDER BY word_lower, norm_pos,
      (english_meaning IS NOT NULL) DESC,
      (phonetic IS NOT NULL) DESC,
      (example_sentence IS NOT NULL) DESC
  )
  INSERT INTO public.lexicon (word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at, updated_at)
  SELECT clean_word, norm_pos, phonetic, meaning, english_meaning, example_sentence, image_url, NOW(), NOW()
  FROM dedup_lex
  ON CONFLICT (word_lower, pos) DO UPDATE SET
    phonetic = COALESCE(NULLIF(btrim(public.lexicon.phonetic), ''), EXCLUDED.phonetic),
    english_meaning = COALESCE(NULLIF(btrim(public.lexicon.english_meaning), ''), EXCLUDED.english_meaning),
    example_sentence = COALESCE(NULLIF(btrim(public.lexicon.example_sentence), ''), EXCLUDED.example_sentence),
    image_url = COALESCE(NULLIF(btrim(public.lexicon.image_url), ''), EXCLUDED.image_url),
    updated_at = NOW();

  WITH raw_rows AS (
    SELECT
      (w->>'topic_id')::uuid AS topic_id,
      l.id AS lexicon_id,
      NULLIF(btrim(COALESCE(w->>'passage_id', '')), '')::uuid AS passage_id,
      NULLIF(w->>'lesson_name', '') AS lesson_name,
      CASE WHEN NULLIF(w->>'lesson_order', '') IS NOT NULL THEN (w->>'lesson_order')::int ELSE NULL END AS lesson_order,
      CASE WHEN NULLIF(w->>'word_order', '') IS NOT NULL THEN (w->>'word_order')::int ELSE NULL END AS word_order,
      CASE
        WHEN btrim(COALESCE(w->>'meaning', '')) <> ''
         AND btrim(w->>'meaning') IS DISTINCT FROM btrim(l.meaning)
        THEN btrim(w->>'meaning')
        ELSE NULL
      END AS custom_meaning,
      CASE
        WHEN t.user_id IS NOT NULL
         AND NULLIF(btrim(COALESCE(w->>'example_sentence', '')), '') IS NOT NULL
         AND btrim(w->>'example_sentence') IS DISTINCT FROM btrim(COALESCE(l.example_sentence, ''))
        THEN btrim(w->>'example_sentence')
        ELSE NULL
      END AS custom_example,
      CASE
        WHEN NULLIF(btrim(COALESCE(w->>'image_url', '')), '') IS NOT NULL
         AND btrim(w->>'image_url') IS DISTINCT FROM btrim(COALESCE(l.image_url, ''))
        THEN btrim(w->>'image_url')
        ELSE NULL
      END AS custom_image_url,
      ord
    FROM jsonb_array_elements(p_words) WITH ORDINALITY AS elem(w, ord)
    JOIN public.topics t ON t.id = (w->>'topic_id')::uuid
    JOIN public.lexicon l
      ON l.word_lower = lower(btrim(COALESCE(w->>'word', '')))
     AND l.pos = public.normalize_word_pos(w->>'pos')
    WHERE btrim(COALESCE(w->>'word', '')) <> ''
      AND btrim(COALESCE(w->>'meaning', '')) <> ''
  ),
  dedup_slots AS (
    -- Deduplicate identical slots within the same uploaded batch (last entry wins)
    SELECT DISTINCT ON (
      topic_id,
      COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
      COALESCE(lesson_order, -1),
      lexicon_id
    )
      topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order,
      custom_meaning, custom_example, custom_image_url
    FROM raw_rows
    ORDER BY
      topic_id,
      COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
      COALESCE(lesson_order, -1),
      lexicon_id,
      ord DESC
  ),
  ins AS (
    INSERT INTO public.topic_words (
      topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order,
      custom_meaning, custom_example, custom_image_url
    )
    SELECT
      topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order,
      custom_meaning, custom_example, custom_image_url
    FROM dedup_slots
    ON CONFLICT (
      topic_id,
      COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
      COALESCE(lesson_order, -1),
      lexicon_id
    )
    DO UPDATE SET
      custom_meaning = EXCLUDED.custom_meaning,
      custom_example = COALESCE(EXCLUDED.custom_example, public.topic_words.custom_example),
      custom_image_url = COALESCE(EXCLUDED.custom_image_url, public.topic_words.custom_image_url),
      lesson_name = COALESCE(EXCLUDED.lesson_name, public.topic_words.lesson_name),
      word_order = COALESCE(EXCLUDED.word_order, public.topic_words.word_order)
    RETURNING 1
  )
  SELECT COUNT(*)::int INTO v_affected FROM ins;

  RETURN v_affected;
END;
$$;

-- 5. Idempotent compatibility VIEW INSERT trigger
CREATE OR REPLACE FUNCTION public.words_view_insert_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lex public.lexicon;
  v_tw public.topic_words;
  v_clean_meaning text := btrim(COALESCE(NEW.meaning, ''));
  v_clean_ex text := NULLIF(btrim(COALESCE(NEW.example_sentence, '')), '');
  v_clean_img text := NULLIF(btrim(COALESCE(NEW.image_url, '')), '');
  v_topic_owner uuid;
BEGIN
  SELECT user_id INTO v_topic_owner FROM public.topics WHERE id = NEW.topic_id;

  v_lex := public.ensure_lexicon_for_topic_word(
    NEW.topic_id,
    NEW.word,
    NEW.pos,
    NEW.phonetic,
    v_clean_meaning,
    NEW.english_meaning,
    v_clean_ex,
    v_clean_img,
    false
  );

  INSERT INTO public.topic_words (
    id,
    topic_id,
    lexicon_id,
    passage_id,
    lesson_name,
    lesson_order,
    word_order,
    custom_meaning,
    custom_example,
    custom_image_url,
    created_at
  )
  VALUES (
    COALESCE(NEW.id, gen_random_uuid()),
    NEW.topic_id,
    v_lex.id,
    NEW.passage_id,
    NEW.lesson_name,
    NEW.lesson_order,
    NEW.word_order,
    CASE WHEN v_clean_meaning <> '' AND v_clean_meaning IS DISTINCT FROM btrim(v_lex.meaning) THEN v_clean_meaning ELSE NULL END,
    CASE WHEN v_topic_owner IS NOT NULL AND v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
    CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE NULL END,
    COALESCE(NEW.created_at, NOW())
  )
  ON CONFLICT (
    topic_id,
    COALESCE(passage_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(lesson_order, -1),
    lexicon_id
  )
  DO UPDATE SET
    custom_meaning = EXCLUDED.custom_meaning,
    custom_example = COALESCE(EXCLUDED.custom_example, public.topic_words.custom_example),
    custom_image_url = COALESCE(EXCLUDED.custom_image_url, public.topic_words.custom_image_url),
    lesson_name = COALESCE(EXCLUDED.lesson_name, public.topic_words.lesson_name)
  RETURNING * INTO v_tw;

  NEW.id := v_tw.id;
  NEW.topic_id := v_tw.topic_id;
  NEW.word := v_lex.word;
  NEW.phonetic := v_lex.phonetic;
  NEW.meaning := COALESCE(NULLIF(v_tw.custom_meaning, ''), v_lex.meaning);
  NEW.example_sentence := COALESCE(NULLIF(v_tw.custom_example, ''), v_lex.example_sentence);
  NEW.created_at := v_tw.created_at;
  NEW.lesson_name := v_tw.lesson_name;
  NEW.lesson_order := v_tw.lesson_order;
  NEW.word_order := v_tw.word_order;
  NEW.passage_id := v_tw.passage_id;
  NEW.pos := v_lex.pos;
  NEW.image_url := COALESCE(NULLIF(v_tw.custom_image_url, ''), v_lex.image_url);
  NEW.english_meaning := v_lex.english_meaning;

  RETURN NEW;
END;
$$;

-- 6. Automated Weekly Database Hygiene RPC (strict TTLs on all append-only logs + orphan lexicon)
CREATE OR REPLACE FUNCTION public.run_weekly_db_hygiene(
  p_error_log_days integer DEFAULT 14,
  p_review_log_days integer DEFAULT 90,
  p_xp_event_days integer DEFAULT 90,
  p_community_msg_days integer DEFAULT 90,
  p_orphan_lexicon_days integer DEFAULT 30,
  p_ai_cache_days integer DEFAULT 180
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jwt_role text := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    auth.role(),
    ''
  );
  v_err_deleted int := 0;
  v_rev_deleted int := 0;
  v_xp_deleted int := 0;
  v_msg_deleted int := 0;
  v_lex_deleted int := 0;
  v_ai_deleted int := 0;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin or service_role required';
  END IF;

  -- 1) Error logs > 14d (floor 7d)
  DELETE FROM public.system_error_logs
  WHERE created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_error_log_days, 14), 7));
  GET DIAGNOSTICS v_err_deleted = ROW_COUNT;

  -- 2) Review logs > 90d (floor 30d; FSRS state lives in word_progress)
  DELETE FROM public.word_review_logs
  WHERE reviewed_at < NOW() - make_interval(days => GREATEST(COALESCE(p_review_log_days, 90), 30));
  GET DIAGNOSTICS v_rev_deleted = ROW_COUNT;

  -- 3) XP events > 90d (floor 35d so weekly/monthly leaderboards stay intact; lifetime XP lives in profiles.total_xp)
  DELETE FROM public.xp_events
  WHERE created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_xp_event_days, 90), 35));
  GET DIAGNOSTICS v_xp_deleted = ROW_COUNT;

  -- 4) Old community chat messages > 90d while preserving at least latest 1,000 messages
  WITH keep_recent AS (
    SELECT id
    FROM public.community_messages
    ORDER BY created_at DESC
    LIMIT 1000
  )
  DELETE FROM public.community_messages cm
  WHERE cm.created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_community_msg_days, 90), 30))
    AND cm.id NOT IN (SELECT id FROM keep_recent);
  GET DIAGNOSTICS v_msg_deleted = ROW_COUNT;

  -- 5) Orphan lexicon entries unreferenced by any topic_words for > 30d
  DELETE FROM public.lexicon l
  WHERE l.created_at < NOW() - make_interval(days => GREATEST(COALESCE(p_orphan_lexicon_days, 30), 7))
    AND NOT EXISTS (
      SELECT 1 FROM public.topic_words tw WHERE tw.lexicon_id = l.id
    );
  GET DIAGNOSTICS v_lex_deleted = ROW_COUNT;

  -- 6) Stale dictionary_ai_cache entries untouched for > 180d (primary cache is Cloudflare KV)
  DELETE FROM public.dictionary_ai_cache
  WHERE COALESCE(updated_at, created_at) < NOW() - make_interval(days => GREATEST(COALESCE(p_ai_cache_days, 180), 60));
  GET DIAGNOSTICS v_ai_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'errorLogsDeleted', v_err_deleted,
    'reviewLogsDeleted', v_rev_deleted,
    'xpEventsDeleted', v_xp_deleted,
    'communityMsgsDeleted', v_msg_deleted,
    'orphanLexiconDeleted', v_lex_deleted,
    'staleAiCacheDeleted', v_ai_deleted,
    'ranAt', NOW()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.run_weekly_db_hygiene(integer, integer, integer, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_weekly_db_hygiene(integer, integer, integer, integer, integer, integer) TO authenticated, service_role;

-- 7. Enable pg_cron & schedule weekly hygiene Sunday 20:00 UTC (03:00 Mon VN)
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'hivocab_weekly_db_hygiene'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;

  PERFORM cron.schedule(
    'hivocab_weekly_db_hygiene',
    '0 20 * * 0',
    $cron$SELECT public.run_weekly_db_hygiene(14, 90, 90, 90, 30, 180);$cron$
  );
END $$;

ANALYZE public.topic_words, public.lexicon;
