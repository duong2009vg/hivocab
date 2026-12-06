-- Self-growing dictionary cache for DeepSeek AI fallback lookups.
-- Publicly readable (anon + authenticated) so any word looked up once via DeepSeek
-- is served directly from the web database in <20ms for all future users at $0 AI cost.
-- Writes are restricted strictly to server-side service_role (Pages Functions).

CREATE TABLE IF NOT EXISTS public.dictionary_ai_cache (
  word_lower text PRIMARY KEY,
  word text NOT NULL,
  phonetic text NOT NULL DEFAULT '',
  pos text NOT NULL DEFAULT 'từ vựng',
  cefr text NOT NULL DEFAULT '',
  meaning text NOT NULL,
  english_meaning text NOT NULL DEFAULT '',
  example text NOT NULL DEFAULT '',
  example_vi text NOT NULL DEFAULT '',
  entries jsonb NOT NULL DEFAULT '[]'::jsonb,
  senses jsonb NOT NULL DEFAULT '[]'::jsonb,
  provider text NOT NULL DEFAULT 'deepseek_ai',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dictionary_ai_cache_prefix
  ON public.dictionary_ai_cache (word_lower text_pattern_ops);

ALTER TABLE public.dictionary_ai_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dictionary_ai_cache_public_read ON public.dictionary_ai_cache;
CREATE POLICY dictionary_ai_cache_public_read
  ON public.dictionary_ai_cache
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.dictionary_ai_cache FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.dictionary_ai_cache TO anon, authenticated;
GRANT ALL ON TABLE public.dictionary_ai_cache TO service_role;
