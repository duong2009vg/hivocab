-- Reset legacy word image URLs and create deduplicated word_image_cache table
-- for Pixabay -> Cloudflare R2 (hivocab-images) flashcard illustrations.

-- 1. Clear all legacy image_url values so fresh filtered Pixabay/R2 images replace them cleanly
UPDATE public.words
SET image_url = NULL
WHERE image_url IS NOT NULL;

-- 2. Shared deduplicated cache keyed by normalized English word (covers all 87k+ rows via ~36k distinct keys)
CREATE TABLE IF NOT EXISTS public.word_image_cache (
  word_key text PRIMARY KEY,
  image_url text,
  source text NOT NULL DEFAULT 'pixabay',
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'abstract_skip', 'no_match')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_word_image_cache_status
  ON public.word_image_cache (status);

ALTER TABLE public.word_image_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS word_image_cache_select_public ON public.word_image_cache;
CREATE POLICY word_image_cache_select_public
  ON public.word_image_cache
  FOR SELECT
  TO public
  USING (true);
