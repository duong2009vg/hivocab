-- User experience survey & real community reviews (replaces hardcoded sample testimonials)
CREATE TABLE IF NOT EXISTS public.user_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 80),
  role_or_goal text NOT NULL DEFAULT '' CHECK (char_length(role_or_goal) <= 100),
  favorite_feature text NOT NULL DEFAULT '' CHECK (char_length(favorite_feature) <= 80),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 5 AND 1000),
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_reviews_published_created
  ON public.user_reviews (is_published, created_at DESC);

ALTER TABLE public.user_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_reviews_public_select ON public.user_reviews;
CREATE POLICY user_reviews_public_select
  ON public.user_reviews
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true);

DROP POLICY IF EXISTS user_reviews_public_insert ON public.user_reviews;
CREATE POLICY user_reviews_public_insert
  ON public.user_reviews
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    rating BETWEEN 1 AND 5
    AND char_length(btrim(author_name)) BETWEEN 1 AND 80
    AND char_length(btrim(comment)) BETWEEN 5 AND 1000
    AND is_published = true
    AND (user_id IS NULL OR user_id = auth.uid())
  );

DROP POLICY IF EXISTS user_reviews_admin_manage ON public.user_reviews;
CREATE POLICY user_reviews_admin_manage
  ON public.user_reviews
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

GRANT SELECT, INSERT ON public.user_reviews TO anon, authenticated;
