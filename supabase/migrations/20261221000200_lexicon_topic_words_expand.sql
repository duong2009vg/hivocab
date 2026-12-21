-- ============================================================================
-- Migration: 20261221000200_lexicon_topic_words_expand.sql
-- Phase 1 (Expand — Zero Downtime):
--   1. Create POS normalization helper `public.normalize_word_pos(text)`
--   2. Create `public.lexicon` and `public.topic_words` with optimized indexes & RLS
--   3. Backfill `lexicon` (best canonical row per (word_lower, normalized pos),
--      coalescing missing phonetic/english_meaning/example_sentence/image_url
--      from sibling copies) and `topic_words` (100% exact UUID preservation,
--      Mode B: unified example_sentence in lexicon for system topics,
--      preserving custom_meaning & custom_image_url & user-authored custom_example)
--   4. Create helper & write RPCs:
--      - public.upsert_lexicon_entry(...)
--      - public.upsert_topic_word(...)
--      - public.bulk_upsert_topic_words(jsonb)
--      - public.admin_update_word(...)
-- ============================================================================

-- 1. POS normalization helper
CREATE OR REPLACE FUNCTION public.normalize_word_pos(p_pos text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_pos IS NULL THEN
    RETURN 'từ vựng';
  END IF;

  v_clean := lower(btrim(p_pos));
  v_clean := regexp_replace(v_clean, '\s+', ' ', 'g');
  v_clean := regexp_replace(v_clean, '[\s.,;:/]+$', '', 'g');
  v_clean := regexp_replace(v_clean, '^[\s.,;:/]+', '', 'g');

  IF v_clean = '' THEN
    RETURN 'từ vựng';
  END IF;

  CASE v_clean
    WHEN 'n', 'noun', 'danh từ' THEN RETURN 'noun';
    WHEN 'v', 'verb', 'động từ' THEN RETURN 'verb';
    WHEN 'adj', 'adjective', 'adi', 'tính từ' THEN RETURN 'adjective';
    WHEN 'adv', 'adverb', 'trạng từ' THEN RETURN 'adverb';
    WHEN 'phr v', 'phr. v', 'phrasal verb', 'phrasal v', 'pv' THEN RETURN 'phrasal verb';
    WHEN 'phr', 'phrase', 'n phr', 'cụm từ' THEN RETURN 'phrase';
    WHEN 'idiom', 'idm', 'thành ngữ' THEN RETURN 'idiom';
    WHEN 'collocation', 'colloc' THEN RETURN 'collocation';
    WHEN 'prep', 'preposition', 'giới từ' THEN RETURN 'preposition';
    WHEN 'conj', 'conjunction', 'liên từ' THEN RETURN 'conjunction';
    WHEN 'pron', 'pronoun', 'đại từ' THEN RETURN 'pronoun';
    WHEN 'det', 'determiner' THEN RETURN 'determiner';
    WHEN 'exclam', 'exclamation', 'interj', 'interjection', 'thán từ' THEN RETURN 'exclamation';
    WHEN 'modal', 'modal verb' THEN RETURN 'modal';
    WHEN 'num', 'number' THEN RETURN 'number';
    WHEN 'từ vựng' THEN RETURN 'từ vựng';
    ELSE
      v_clean := regexp_replace(v_clean, '\s*[.,/]+\s*', '/', 'g');
      IF v_clean IN ('v/n', 'n/v') THEN RETURN 'n/v'; END IF;
      IF v_clean IN ('n/adj', 'adj/n') THEN RETURN 'n/adj'; END IF;
      IF v_clean IN ('v/adj', 'adj/v') THEN RETURN 'v/adj'; END IF;
      IF v_clean IN ('adj/adv', 'adv/adj') THEN RETURN 'adj/adv'; END IF;
      IF v_clean IN ('det/pron', 'pron/det') THEN RETURN 'det/pron'; END IF;
      RETURN left(v_clean, 40);
  END CASE;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.normalize_word_pos(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.normalize_word_pos(text) TO anon, authenticated, service_role;

-- 2. Create public.lexicon
CREATE TABLE IF NOT EXISTS public.lexicon (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  word text NOT NULL,
  word_lower text GENERATED ALWAYS AS (lower(btrim(word))) STORED,
  pos text NOT NULL DEFAULT 'từ vựng',
  phonetic text,
  meaning text NOT NULL,
  english_meaning text,
  example_sentence text,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_lexicon_word_pos UNIQUE (word_lower, pos)
);

CREATE INDEX IF NOT EXISTS idx_lexicon_lower_pattern
  ON public.lexicon (word_lower text_pattern_ops);

-- 3. Create public.topic_words
CREATE TABLE IF NOT EXISTS public.topic_words (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  lexicon_id uuid NOT NULL REFERENCES public.lexicon(id) ON DELETE RESTRICT,
  passage_id uuid REFERENCES public.passages(id) ON DELETE SET NULL,
  lesson_name text,
  lesson_order integer,
  word_order integer,
  custom_meaning text,
  custom_example text,
  custom_image_url text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_topic_words_topic_lesson_order
  ON public.topic_words (topic_id, lesson_order, word_order, created_at);

CREATE INDEX IF NOT EXISTS idx_topic_words_passage
  ON public.topic_words (passage_id)
  WHERE passage_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_topic_words_lexicon
  ON public.topic_words (lexicon_id);

-- 4. Enable RLS & Grants on public.lexicon and public.topic_words
ALTER TABLE public.lexicon ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_words ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.lexicon TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.lexicon TO authenticated;
GRANT ALL ON public.lexicon TO service_role;

GRANT SELECT ON public.topic_words TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.topic_words TO authenticated;
GRANT ALL ON public.topic_words TO service_role;

DROP POLICY IF EXISTS lexicon_select_policy ON public.lexicon;
CREATE POLICY lexicon_select_policy
  ON public.lexicon
  FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS lexicon_insert_policy ON public.lexicon;
CREATE POLICY lexicon_insert_policy
  ON public.lexicon
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS lexicon_update_policy ON public.lexicon;
CREATE POLICY lexicon_update_policy
  ON public.lexicon
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS lexicon_delete_policy ON public.lexicon;
CREATE POLICY lexicon_delete_policy
  ON public.lexicon
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS topic_words_select_policy ON public.topic_words;
CREATE POLICY topic_words_select_policy
  ON public.topic_words
  FOR SELECT
  TO public
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.topics t
      LEFT JOIN public.passages p ON p.id = topic_words.passage_id
      LEFT JOIN public.tests te ON te.id = p.test_id
      WHERE t.id = topic_words.topic_id
        AND (
          t.user_id = (SELECT auth.uid())
          OR (
            (t.user_id IS NULL OR t.is_public = true)
            AND (
              (NOT COALESCE(t.is_pro, false) AND NOT COALESCE(p.is_pro, false) AND NOT COALESCE(te.is_pro, false))
              OR (SELECT public.is_pro())
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS topic_words_insert_policy ON public.topic_words;
CREATE POLICY topic_words_insert_policy
  ON public.topic_words
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.topics t
      WHERE t.id = topic_words.topic_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS topic_words_update_policy ON public.topic_words;
CREATE POLICY topic_words_update_policy
  ON public.topic_words
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.topics t
      WHERE t.id = topic_words.topic_id
        AND t.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.topics t
      WHERE t.id = topic_words.topic_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS topic_words_delete_policy ON public.topic_words;
CREATE POLICY topic_words_delete_policy
  ON public.topic_words
  FOR DELETE
  TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.topics t
      WHERE t.id = topic_words.topic_id
        AND t.user_id = (SELECT auth.uid())
    )
  );

-- 5. Backfill public.lexicon from public.words (idempotent)
-- Coalesces the richest non-null phonetic, english_meaning, example_sentence, image_url
-- across sibling copies so deduplication never loses curated metadata.
WITH normalized AS (
  SELECT
    w.id,
    btrim(w.word) AS clean_word,
    lower(btrim(w.word)) AS word_lower,
    public.normalize_word_pos(w.pos) AS norm_pos,
    NULLIF(btrim(COALESCE(w.phonetic, '')), '') AS phonetic,
    btrim(w.meaning) AS meaning,
    NULLIF(btrim(COALESCE(w.english_meaning, '')), '') AS english_meaning,
    NULLIF(btrim(COALESCE(w.example_sentence, '')), '') AS example_sentence,
    NULLIF(btrim(COALESCE(w.image_url, '')), '') AS image_url,
    COALESCE(w.created_at, NOW()) AS created_at,
    (t.user_id IS NULL) AS is_system,
    (
      CASE WHEN t.user_id IS NULL THEN 20 ELSE 0 END
      + CASE WHEN NULLIF(btrim(COALESCE(w.english_meaning, '')), '') IS NOT NULL THEN 8 ELSE 0 END
      + CASE WHEN NULLIF(btrim(COALESCE(w.phonetic, '')), '') IS NOT NULL THEN 5 ELSE 0 END
      + CASE WHEN NULLIF(btrim(COALESCE(w.example_sentence, '')), '') IS NOT NULL THEN 4 ELSE 0 END
      + CASE WHEN NULLIF(btrim(COALESCE(w.image_url, '')), '') IS NOT NULL THEN 3 ELSE 0 END
    ) AS quality_score
  FROM public.words w
  JOIN public.topics t ON t.id = w.topic_id
),
best_base AS (
  SELECT DISTINCT ON (word_lower, norm_pos)
    word_lower,
    norm_pos,
    clean_word,
    meaning,
    created_at
  FROM normalized
  ORDER BY word_lower, norm_pos, quality_score DESC, created_at ASC, id ASC
),
best_phonetic AS (
  SELECT DISTINCT ON (word_lower, norm_pos) word_lower, norm_pos, phonetic
  FROM normalized
  WHERE phonetic IS NOT NULL
  ORDER BY word_lower, norm_pos, is_system DESC, quality_score DESC, created_at ASC, id ASC
),
best_en AS (
  SELECT DISTINCT ON (word_lower, norm_pos) word_lower, norm_pos, english_meaning
  FROM normalized
  WHERE english_meaning IS NOT NULL
  ORDER BY word_lower, norm_pos, is_system DESC, quality_score DESC, created_at ASC, id ASC
),
best_ex AS (
  SELECT DISTINCT ON (word_lower, norm_pos) word_lower, norm_pos, example_sentence
  FROM normalized
  WHERE example_sentence IS NOT NULL
  ORDER BY word_lower, norm_pos, is_system DESC, quality_score DESC, created_at ASC, id ASC
),
best_img AS (
  SELECT DISTINCT ON (word_lower, norm_pos) word_lower, norm_pos, image_url
  FROM normalized
  WHERE image_url IS NOT NULL
  ORDER BY word_lower, norm_pos, is_system DESC, quality_score DESC, created_at ASC, id ASC
)
INSERT INTO public.lexicon (
  word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at, updated_at
)
SELECT
  b.clean_word,
  b.norm_pos,
  bp.phonetic,
  b.meaning,
  ben.english_meaning,
  bex.example_sentence,
  bimg.image_url,
  b.created_at,
  NOW()
FROM best_base b
LEFT JOIN best_phonetic bp ON bp.word_lower = b.word_lower AND bp.norm_pos = b.norm_pos
LEFT JOIN best_en ben ON ben.word_lower = b.word_lower AND ben.norm_pos = b.norm_pos
LEFT JOIN best_ex bex ON bex.word_lower = b.word_lower AND bex.norm_pos = b.norm_pos
LEFT JOIN best_img bimg ON bimg.word_lower = b.word_lower AND bimg.norm_pos = b.norm_pos
ON CONFLICT (word_lower, pos) DO NOTHING;

-- 6. Backfill public.topic_words preserving 100% of original words.id UUIDs (Mode B)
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
SELECT
  w.id,
  w.topic_id,
  l.id AS lexicon_id,
  w.passage_id,
  w.lesson_name,
  w.lesson_order,
  w.word_order,
  CASE
    WHEN btrim(COALESCE(w.meaning, '')) <> ''
     AND btrim(w.meaning) IS DISTINCT FROM btrim(l.meaning)
    THEN w.meaning
    ELSE NULL
  END AS custom_meaning,
  -- Mode B: unify system topic examples in lexicon; keep user-authored custom_example on personal topics
  CASE
    WHEN t.user_id IS NOT NULL
     AND NULLIF(btrim(COALESCE(w.example_sentence, '')), '') IS NOT NULL
     AND btrim(w.example_sentence) IS DISTINCT FROM btrim(COALESCE(l.example_sentence, ''))
    THEN w.example_sentence
    ELSE NULL
  END AS custom_example,
  CASE
    WHEN NULLIF(btrim(COALESCE(w.image_url, '')), '') IS NOT NULL
     AND btrim(w.image_url) IS DISTINCT FROM btrim(COALESCE(l.image_url, ''))
    THEN w.image_url
    ELSE NULL
  END AS custom_image_url,
  COALESCE(w.created_at, NOW())
FROM public.words w
JOIN public.topics t ON t.id = w.topic_id
JOIN public.lexicon l
  ON l.word_lower = lower(btrim(w.word))
 AND l.pos = public.normalize_word_pos(w.pos)
ON CONFLICT (id) DO NOTHING;

-- 7. Internal lexicon upsert helper (SECURITY DEFINER; not callable directly by anon/authenticated)
CREATE OR REPLACE FUNCTION public.upsert_lexicon_entry(
  p_word text,
  p_pos text,
  p_phonetic text,
  p_meaning text,
  p_english_meaning text,
  p_example_sentence text,
  p_image_url text DEFAULT NULL,
  p_force_overwrite boolean DEFAULT false
)
RETURNS public.lexicon
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_word text := btrim(COALESCE(p_word, ''));
  v_pos text := public.normalize_word_pos(p_pos);
  v_phonetic text := NULLIF(btrim(COALESCE(p_phonetic, '')), '');
  v_meaning text := btrim(COALESCE(p_meaning, ''));
  v_en text := NULLIF(btrim(COALESCE(p_english_meaning, '')), '');
  v_ex text := NULLIF(btrim(COALESCE(p_example_sentence, '')), '');
  v_img text := NULLIF(btrim(COALESCE(p_image_url, '')), '');
  v_row public.lexicon;
BEGIN
  IF v_word = '' THEN
    RAISE EXCEPTION 'word cannot be empty';
  END IF;
  IF v_meaning = '' THEN
    v_meaning := v_word;
  END IF;

  INSERT INTO public.lexicon (
    word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at, updated_at
  )
  VALUES (
    v_word, v_pos, v_phonetic, v_meaning, v_en, v_ex, v_img, NOW(), NOW()
  )
  ON CONFLICT (word_lower, pos) DO UPDATE SET
    phonetic = CASE
      WHEN p_force_overwrite AND EXCLUDED.phonetic IS NOT NULL THEN EXCLUDED.phonetic
      ELSE COALESCE(NULLIF(btrim(public.lexicon.phonetic), ''), EXCLUDED.phonetic)
    END,
    meaning = CASE
      WHEN p_force_overwrite AND EXCLUDED.meaning <> '' THEN EXCLUDED.meaning
      ELSE public.lexicon.meaning
    END,
    english_meaning = CASE
      WHEN p_force_overwrite AND EXCLUDED.english_meaning IS NOT NULL THEN EXCLUDED.english_meaning
      ELSE COALESCE(NULLIF(btrim(public.lexicon.english_meaning), ''), EXCLUDED.english_meaning)
    END,
    example_sentence = CASE
      WHEN p_force_overwrite AND EXCLUDED.example_sentence IS NOT NULL THEN EXCLUDED.example_sentence
      ELSE COALESCE(NULLIF(btrim(public.lexicon.example_sentence), ''), EXCLUDED.example_sentence)
    END,
    image_url = CASE
      WHEN p_force_overwrite AND EXCLUDED.image_url IS NOT NULL THEN EXCLUDED.image_url
      ELSE COALESCE(NULLIF(btrim(public.lexicon.image_url), ''), EXCLUDED.image_url)
    END,
    updated_at = NOW()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_lexicon_entry(text, text, text, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_lexicon_entry(text, text, text, text, text, text, text, boolean) TO service_role;

-- 8. Write RPC: single word insert into topic_words + lexicon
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
    CASE WHEN v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
    CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE NULL END
  )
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

REVOKE EXECUTE ON FUNCTION public.upsert_topic_word(uuid, text, text, text, text, text, text, text, uuid, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_topic_word(uuid, text, text, text, text, text, text, text, uuid, text, integer, integer) TO authenticated, service_role;

-- 9. Write RPC: batch insert into lexicon + topic_words (set-based, respects ownership & free quota)
CREATE OR REPLACE FUNCTION public.bulk_upsert_topic_words(p_words jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), auth.role(), '');
  v_uid uuid := auth.uid();
  v_is_admin boolean := (v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') OR COALESCE(public.is_admin(), false));
  v_unauthorized int := 0;
  v_inserted int := 0;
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

  -- Step A: Upsert distinct lexicon rows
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

  -- Step B: Insert all topic_words rows (Mode B: keep custom_example only on personal topics)
  WITH ins AS (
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
    SELECT
      (w->>'topic_id')::uuid,
      l.id,
      NULLIF(btrim(COALESCE(w->>'passage_id', '')), '')::uuid,
      NULLIF(w->>'lesson_name', ''),
      CASE WHEN NULLIF(w->>'lesson_order', '') IS NOT NULL THEN (w->>'lesson_order')::int ELSE NULL END,
      CASE WHEN NULLIF(w->>'word_order', '') IS NOT NULL THEN (w->>'word_order')::int ELSE NULL END,
      CASE
        WHEN btrim(COALESCE(w->>'meaning', '')) <> ''
         AND btrim(w->>'meaning') IS DISTINCT FROM btrim(l.meaning)
        THEN btrim(w->>'meaning')
        ELSE NULL
      END,
      CASE
        WHEN t.user_id IS NOT NULL
         AND NULLIF(btrim(COALESCE(w->>'example_sentence', '')), '') IS NOT NULL
         AND btrim(w->>'example_sentence') IS DISTINCT FROM btrim(COALESCE(l.example_sentence, ''))
        THEN btrim(w->>'example_sentence')
        ELSE NULL
      END,
      CASE
        WHEN NULLIF(btrim(COALESCE(w->>'image_url', '')), '') IS NOT NULL
         AND btrim(w->>'image_url') IS DISTINCT FROM btrim(COALESCE(l.image_url, ''))
        THEN btrim(w->>'image_url')
        ELSE NULL
      END
    FROM jsonb_array_elements(p_words) AS w
    JOIN public.topics t ON t.id = (w->>'topic_id')::uuid
    JOIN public.lexicon l
      ON l.word_lower = lower(btrim(COALESCE(w->>'word', '')))
     AND l.pos = public.normalize_word_pos(w->>'pos')
    WHERE btrim(COALESCE(w->>'word', '')) <> ''
      AND btrim(COALESCE(w->>'meaning', '')) <> ''
    RETURNING 1
  )
  SELECT COUNT(*)::int INTO v_inserted FROM ins;

  RETURN v_inserted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.bulk_upsert_topic_words(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_upsert_topic_words(jsonb) TO authenticated, service_role;

-- 10. Admin scoped word update RPC (scope: 'topic' vs 'global')
CREATE OR REPLACE FUNCTION public.admin_update_word(
  p_word_id uuid,
  p_word text,
  p_pos text,
  p_phonetic text,
  p_meaning text,
  p_english_meaning text,
  p_example_sentence text,
  p_image_url text DEFAULT NULL,
  p_scope text DEFAULT 'topic'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), auth.role(), '');
  v_is_admin boolean := (v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') OR COALESCE(public.is_admin(), false));
  v_tw public.topic_words;
  v_lex public.lexicon;
  v_clean_word text := btrim(COALESCE(p_word, ''));
  v_norm_pos text := public.normalize_word_pos(p_pos);
  v_clean_meaning text := btrim(COALESCE(p_meaning, ''));
  v_clean_phonetic text := NULLIF(btrim(COALESCE(p_phonetic, '')), '');
  v_clean_en text := NULLIF(btrim(COALESCE(p_english_meaning, '')), '');
  v_clean_ex text := NULLIF(btrim(COALESCE(p_example_sentence, '')), '');
  v_clean_img text := NULLIF(btrim(COALESCE(p_image_url, '')), '');
  v_target_lex_id uuid;
BEGIN
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Access denied. Administrator privileges required.';
  END IF;

  SELECT * INTO v_tw FROM public.topic_words WHERE id = p_word_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Word not found';
  END IF;

  SELECT * INTO v_lex FROM public.lexicon WHERE id = v_tw.lexicon_id;

  IF lower(COALESCE(p_scope, 'topic')) = 'global' THEN
    -- Update shared lexicon entry (or merge/re-point if (word_lower, pos) changed)
    IF lower(v_clean_word) = v_lex.word_lower AND v_norm_pos = v_lex.pos THEN
      UPDATE public.lexicon
      SET
        word = v_clean_word,
        phonetic = v_clean_phonetic,
        meaning = v_clean_meaning,
        english_meaning = v_clean_en,
        example_sentence = v_clean_ex,
        image_url = COALESCE(v_clean_img, image_url),
        updated_at = NOW()
      WHERE id = v_lex.id
      RETURNING * INTO v_lex;
    ELSE
      v_lex := public.upsert_lexicon_entry(
        v_clean_word, v_norm_pos, v_clean_phonetic, v_clean_meaning, v_clean_en, v_clean_ex, COALESCE(v_clean_img, v_lex.image_url), true
      );
      UPDATE public.topic_words SET lexicon_id = v_lex.id WHERE id = p_word_id;
    END IF;

    -- Clear topic override if it now matches lexicon
    UPDATE public.topic_words
    SET
      custom_meaning = NULL,
      custom_example = NULL,
      custom_image_url = CASE WHEN v_clean_img IS NOT NULL THEN NULL ELSE custom_image_url END
    WHERE id = p_word_id;
  ELSE
    -- Topic-scoped edit: re-point lexicon if word/pos changed, else fill blank lexicon fields & store overrides on topic_words
    IF lower(v_clean_word) <> v_lex.word_lower OR v_norm_pos <> v_lex.pos THEN
      v_lex := public.upsert_lexicon_entry(
        v_clean_word, v_norm_pos, v_clean_phonetic, v_clean_meaning, v_clean_en, v_clean_ex, v_clean_img, false
      );
      v_target_lex_id := v_lex.id;
    ELSE
      v_target_lex_id := v_lex.id;
      -- Allow updating shared metadata (phonetic / english_meaning) if modified
      UPDATE public.lexicon
      SET
        phonetic = COALESCE(v_clean_phonetic, phonetic),
        english_meaning = COALESCE(v_clean_en, english_meaning),
        updated_at = NOW()
      WHERE id = v_lex.id
      RETURNING * INTO v_lex;
    END IF;

    UPDATE public.topic_words
    SET
      lexicon_id = v_target_lex_id,
      custom_meaning = CASE WHEN v_clean_meaning <> '' AND v_clean_meaning IS DISTINCT FROM btrim(v_lex.meaning) THEN v_clean_meaning ELSE NULL END,
      custom_example = CASE WHEN v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
      custom_image_url = CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE custom_image_url END
    WHERE id = p_word_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'id', p_word_id,
    'lexicon_id', v_lex.id,
    'scope', lower(COALESCE(p_scope, 'topic'))
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_update_word(uuid, text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_word(uuid, text, text, text, text, text, text, text, text) TO authenticated, service_role;

ANALYZE public.lexicon, public.topic_words;
