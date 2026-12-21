-- ============================================================================
-- Migration: 20261221000400_lexicon_topic_words_atomic_switch.sql
-- Phase 4 (Atomic Switch — Zero Downtime):
--   1. Delta-sync any rows inserted into public.words since backfill
--   2. Move triggers (trg_enforce_free_word_limit, trg_topic_word_count) -> topic_words
--   3. Repoint 3 FKs (word_progress, word_review_logs, topic_comments) -> topic_words(id)
--   4. Rename public.words -> public.words_legacy_backup (admin-only RLS)
--   5. Create compatibility VIEW public.words (security_invoker = true, exact 14 cols)
--      + INSTEAD OF INSERT/UPDATE/DELETE triggers
-- ============================================================================

-- 1. Delta sync any rows added to public.words between backfill and switch
INSERT INTO public.lexicon (word, pos, phonetic, meaning, english_meaning, example_sentence, image_url, created_at, updated_at)
SELECT DISTINCT ON (lower(btrim(w.word)), public.normalize_word_pos(w.pos))
  btrim(w.word),
  public.normalize_word_pos(w.pos),
  NULLIF(btrim(COALESCE(w.phonetic, '')), ''),
  btrim(w.meaning),
  NULLIF(btrim(COALESCE(w.english_meaning, '')), ''),
  NULLIF(btrim(COALESCE(w.example_sentence, '')), ''),
  NULLIF(btrim(COALESCE(w.image_url, '')), ''),
  COALESCE(w.created_at, NOW()),
  NOW()
FROM public.words w
LEFT JOIN public.topic_words tw ON tw.id = w.id
WHERE tw.id IS NULL
  AND btrim(COALESCE(w.word, '')) <> ''
  AND btrim(COALESCE(w.meaning, '')) <> ''
ON CONFLICT (word_lower, pos) DO NOTHING;

INSERT INTO public.topic_words (
  id, topic_id, lexicon_id, passage_id, lesson_name, lesson_order, word_order,
  custom_meaning, custom_example, custom_image_url, created_at
)
SELECT
  w.id,
  w.topic_id,
  l.id,
  w.passage_id,
  w.lesson_name,
  w.lesson_order,
  w.word_order,
  CASE WHEN btrim(COALESCE(w.meaning, '')) <> '' AND btrim(w.meaning) IS DISTINCT FROM btrim(l.meaning) THEN w.meaning ELSE NULL END,
  CASE WHEN t.user_id IS NOT NULL AND NULLIF(btrim(COALESCE(w.example_sentence, '')), '') IS NOT NULL AND btrim(w.example_sentence) IS DISTINCT FROM btrim(COALESCE(l.example_sentence, '')) THEN w.example_sentence ELSE NULL END,
  CASE WHEN NULLIF(btrim(COALESCE(w.image_url, '')), '') IS NOT NULL AND btrim(w.image_url) IS DISTINCT FROM btrim(COALESCE(l.image_url, '')) THEN w.image_url ELSE NULL END,
  COALESCE(w.created_at, NOW())
FROM public.words w
JOIN public.topics t ON t.id = w.topic_id
JOIN public.lexicon l
  ON l.word_lower = lower(btrim(w.word))
 AND l.pos = public.normalize_word_pos(w.pos)
LEFT JOIN public.topic_words tw ON tw.id = w.id
WHERE tw.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- 2. Move triggers from public.words to public.topic_words
DROP TRIGGER IF EXISTS trg_enforce_free_word_limit ON public.words;
DROP TRIGGER IF EXISTS trg_topic_word_count ON public.words;

DROP TRIGGER IF EXISTS trg_enforce_free_word_limit ON public.topic_words;
CREATE TRIGGER trg_enforce_free_word_limit
  BEFORE INSERT ON public.topic_words
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_free_word_limit();

DROP TRIGGER IF EXISTS trg_topic_word_count ON public.topic_words;
CREATE TRIGGER trg_topic_word_count
  AFTER INSERT OR DELETE OR UPDATE OF topic_id ON public.topic_words
  FOR EACH ROW
  EXECUTE FUNCTION public.update_topic_word_count();

-- 3. Repoint the 3 incoming FKs from public.words(id) to public.topic_words(id)
ALTER TABLE public.word_progress
  DROP CONSTRAINT IF EXISTS word_progress_word_id_fkey,
  ADD CONSTRAINT word_progress_word_id_fkey
    FOREIGN KEY (word_id) REFERENCES public.topic_words(id) ON DELETE CASCADE;

ALTER TABLE public.word_review_logs
  DROP CONSTRAINT IF EXISTS word_review_logs_word_id_fkey,
  ADD CONSTRAINT word_review_logs_word_id_fkey
    FOREIGN KEY (word_id) REFERENCES public.topic_words(id) ON DELETE CASCADE;

ALTER TABLE public.topic_comments
  DROP CONSTRAINT IF EXISTS topic_comments_word_id_fkey,
  ADD CONSTRAINT topic_comments_word_id_fkey
    FOREIGN KEY (word_id) REFERENCES public.topic_words(id) ON DELETE SET NULL;

-- 4. Rename legacy table to backup & lock down access to admin/service_role only
ALTER TABLE public.words RENAME TO words_legacy_backup;

DROP POLICY IF EXISTS words_select_policy ON public.words_legacy_backup;
DROP POLICY IF EXISTS words_insert_policy ON public.words_legacy_backup;
DROP POLICY IF EXISTS words_update_policy ON public.words_legacy_backup;
DROP POLICY IF EXISTS words_delete_policy ON public.words_legacy_backup;

REVOKE ALL ON public.words_legacy_backup FROM anon, public;
GRANT SELECT ON public.words_legacy_backup TO authenticated;
GRANT ALL ON public.words_legacy_backup TO service_role;

CREATE POLICY words_legacy_backup_admin_only
  ON public.words_legacy_backup
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 5. Create compatibility VIEW public.words (exact original 14 columns, security_invoker = true)
CREATE VIEW public.words
WITH (security_invoker = true) AS
SELECT
  tw.id,
  tw.topic_id,
  l.word,
  l.phonetic,
  COALESCE(NULLIF(tw.custom_meaning, ''), l.meaning) AS meaning,
  COALESCE(NULLIF(tw.custom_example, ''), l.example_sentence) AS example_sentence,
  tw.created_at,
  tw.lesson_name,
  tw.lesson_order,
  tw.word_order,
  tw.passage_id,
  l.pos,
  COALESCE(NULLIF(tw.custom_image_url, ''), l.image_url) AS image_url,
  l.english_meaning
FROM public.topic_words tw
JOIN public.lexicon l ON l.id = tw.lexicon_id;

GRANT SELECT ON public.words TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.words TO authenticated;
GRANT ALL ON public.words TO service_role;

-- 6. Safe ownership-checked lexicon helper for INSTEAD OF view triggers
CREATE OR REPLACE FUNCTION public.ensure_lexicon_for_topic_word(
  p_topic_id uuid,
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
  v_jwt_role text := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), auth.role(), '');
  v_uid uuid := auth.uid();
  v_is_admin boolean := (v_jwt_role = 'service_role' OR session_user IN ('service_role', 'postgres', 'supabase_admin') OR COALESCE(public.is_admin(), false));
  v_owner uuid;
BEGIN
  IF p_topic_id IS NULL THEN
    RAISE EXCEPTION 'topic_id is required';
  END IF;

  SELECT user_id INTO v_owner FROM public.topics WHERE id = p_topic_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Topic not found';
  END IF;

  IF NOT v_is_admin AND (v_uid IS NULL OR v_owner IS DISTINCT FROM v_uid) THEN
    RAISE EXCEPTION 'new row violates row-level security policy for table "topic_words"'
      USING ERRCODE = '42501';
  END IF;

  RETURN public.upsert_lexicon_entry(
    p_word,
    p_pos,
    p_phonetic,
    p_meaning,
    p_english_meaning,
    p_example_sentence,
    p_image_url,
    (p_force_overwrite AND v_is_admin)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_lexicon_for_topic_word(uuid, text, text, text, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_lexicon_for_topic_word(uuid, text, text, text, text, text, text, text, boolean) TO authenticated, service_role;

-- 7. INSTEAD OF triggers on VIEW public.words (SECURITY INVOKER so topic_words RLS applies!)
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
BEGIN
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
    CASE WHEN v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
    CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE NULL END,
    COALESCE(NEW.created_at, NOW())
  )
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

CREATE OR REPLACE FUNCTION public.words_view_update_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tw public.topic_words;
  v_lex public.lexicon;
  v_content_changed boolean;
  v_clean_meaning text := btrim(COALESCE(NEW.meaning, ''));
  v_clean_ex text := NULLIF(btrim(COALESCE(NEW.example_sentence, '')), '');
  v_clean_img text := NULLIF(btrim(COALESCE(NEW.image_url, '')), '');
BEGIN
  v_content_changed := (
    NEW.word IS DISTINCT FROM OLD.word
    OR NEW.pos IS DISTINCT FROM OLD.pos
    OR NEW.phonetic IS DISTINCT FROM OLD.phonetic
    OR NEW.meaning IS DISTINCT FROM OLD.meaning
    OR NEW.english_meaning IS DISTINCT FROM OLD.english_meaning
    OR NEW.example_sentence IS DISTINCT FROM OLD.example_sentence
    OR NEW.image_url IS DISTINCT FROM OLD.image_url
  );

  IF NOT v_content_changed THEN
    -- Fast path for layout-only updates (lesson_name, lesson_order, word_order, passage_id, topic_id)
    UPDATE public.topic_words
    SET
      topic_id = NEW.topic_id,
      passage_id = NEW.passage_id,
      lesson_name = NEW.lesson_name,
      lesson_order = NEW.lesson_order,
      word_order = NEW.word_order
    WHERE id = OLD.id;
    RETURN NEW;
  END IF;

  SELECT * INTO v_tw FROM public.topic_words WHERE id = OLD.id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_lex FROM public.lexicon WHERE id = v_tw.lexicon_id;

  IF lower(btrim(COALESCE(NEW.word, ''))) IS DISTINCT FROM v_lex.word_lower
     OR public.normalize_word_pos(NEW.pos) IS DISTINCT FROM v_lex.pos
     OR NEW.phonetic IS DISTINCT FROM OLD.phonetic
     OR NEW.english_meaning IS DISTINCT FROM OLD.english_meaning THEN
    v_lex := public.ensure_lexicon_for_topic_word(
      COALESCE(NEW.topic_id, OLD.topic_id),
      NEW.word,
      NEW.pos,
      NEW.phonetic,
      v_clean_meaning,
      NEW.english_meaning,
      v_clean_ex,
      v_clean_img,
      false
    );
  END IF;

  UPDATE public.topic_words
  SET
    topic_id = COALESCE(NEW.topic_id, OLD.topic_id),
    lexicon_id = v_lex.id,
    passage_id = NEW.passage_id,
    lesson_name = NEW.lesson_name,
    lesson_order = NEW.lesson_order,
    word_order = NEW.word_order,
    custom_meaning = CASE WHEN v_clean_meaning <> '' AND v_clean_meaning IS DISTINCT FROM btrim(v_lex.meaning) THEN v_clean_meaning ELSE NULL END,
    custom_example = CASE WHEN v_clean_ex IS NOT NULL AND v_clean_ex IS DISTINCT FROM btrim(COALESCE(v_lex.example_sentence, '')) THEN v_clean_ex ELSE NULL END,
    custom_image_url = CASE WHEN v_clean_img IS NOT NULL AND v_clean_img IS DISTINCT FROM btrim(COALESCE(v_lex.image_url, '')) THEN v_clean_img ELSE NULL END
  WHERE id = OLD.id
  RETURNING * INTO v_tw;

  NEW.word := v_lex.word;
  NEW.pos := v_lex.pos;
  NEW.phonetic := v_lex.phonetic;
  NEW.meaning := COALESCE(NULLIF(v_tw.custom_meaning, ''), v_lex.meaning);
  NEW.example_sentence := COALESCE(NULLIF(v_tw.custom_example, ''), v_lex.example_sentence);
  NEW.image_url := COALESCE(NULLIF(v_tw.custom_image_url, ''), v_lex.image_url);
  NEW.english_meaning := v_lex.english_meaning;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.words_view_delete_fn()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.topic_words WHERE id = OLD.id;
  RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.words_view_insert_fn() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.words_view_insert_fn() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.words_view_update_fn() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.words_view_update_fn() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.words_view_delete_fn() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.words_view_delete_fn() TO authenticated, service_role;

CREATE TRIGGER trg_words_view_insert
  INSTEAD OF INSERT ON public.words
  FOR EACH ROW
  EXECUTE FUNCTION public.words_view_insert_fn();

CREATE TRIGGER trg_words_view_update
  INSTEAD OF UPDATE ON public.words
  FOR EACH ROW
  EXECUTE FUNCTION public.words_view_update_fn();

CREATE TRIGGER trg_words_view_delete
  INSTEAD OF DELETE ON public.words
  FOR EACH ROW
  EXECUTE FUNCTION public.words_view_delete_fn();

ANALYZE public.lexicon, public.topic_words;
