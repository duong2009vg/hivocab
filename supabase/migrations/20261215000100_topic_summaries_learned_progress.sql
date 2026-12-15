-- Align get_topic_summaries() progress with topic detail page:
-- ratio of distinct words with word_progress.level > 0 over total_words (0..100%).

CREATE OR REPLACE FUNCTION public.get_topic_summaries()
RETURNS TABLE(
  id uuid,
  name text,
  icon text,
  category text,
  is_pro boolean,
  created_at timestamp with time zone,
  total_words bigint,
  progress integer
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH user_prog AS (
    SELECT
      w.topic_id,
      COUNT(DISTINCT wp.word_id)::numeric AS learned_count
    FROM public.word_progress wp
    JOIN public.words w ON w.id = wp.word_id
    WHERE (SELECT auth.uid()) IS NOT NULL
      AND wp.user_id = (SELECT auth.uid())
      AND COALESCE(wp.level, 0) > 0
    GROUP BY w.topic_id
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
