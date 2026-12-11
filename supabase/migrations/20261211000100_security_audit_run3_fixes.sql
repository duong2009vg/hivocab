-- Security Audit Run-3 Remediation Migration (2026-12-11)
-- Fixes:
--   1. [HIGH] Backfill entitlement_granted_at on PAID gift/promo/bulk-grant orders to block check-status replay.
--   2. [MEDIUM] Remove current_user check in SECURITY DEFINER admin_get_database_metrics() (admin bypass fix).
--   3. [MEDIUM] Replace current_user with session_user in SECURITY DEFINER enforce_free_word_limit() (free-tier cap fix).
--   4. [MEDIUM] Enforce Pro paywall on public.studio_videos RLS SELECT policy.

-- 1. Backfill entitlement_granted_at on already-PAID orders where it is NULL
UPDATE public.orders
SET entitlement_granted_at = COALESCE(payment_time, created_at, NOW())
WHERE status = 'PAID'
  AND entitlement_granted_at IS NULL;

-- 2. Fix admin_get_database_metrics() SECURITY DEFINER guard (remove current_user which is always 'postgres')
CREATE OR REPLACE FUNCTION public.admin_get_database_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role text := COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    auth.role(),
    ''
  );
  v_db_bytes bigint;
  v_max_conns int;
  v_database jsonb;
  v_connections jsonb;
  v_performance jsonb;
  v_storage jsonb;
  v_schemas jsonb;
  v_tables jsonb;
  v_maintenance jsonb;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin required';
  END IF;

  v_db_bytes := pg_database_size(current_database());
  v_max_conns := COALESCE(NULLIF(current_setting('max_connections', true), '')::int, 60);

  WITH pub_tables AS (
    SELECT
      st.relid,
      st.relname AS table_name,
      COALESCE(st.n_live_tup, 0)::bigint AS live_rows,
      COALESCE(st.n_dead_tup, 0)::bigint AS dead_rows,
      COALESCE(st.seq_scan, 0)::bigint AS seq_scan,
      COALESCE(st.idx_scan, 0)::bigint AS idx_scan,
      pg_total_relation_size(st.relid)::bigint AS total_bytes,
      pg_relation_size(st.relid)::bigint AS data_bytes,
      pg_indexes_size(st.relid)::bigint AS index_bytes,
      GREATEST(
        0,
        pg_total_relation_size(st.relid) - pg_relation_size(st.relid) - pg_indexes_size(st.relid)
      )::bigint AS toast_bytes,
      GREATEST(st.last_vacuum, st.last_autovacuum) AS last_vacuum_at,
      GREATEST(st.last_analyze, st.last_autoanalyze) AS last_analyze_at
    FROM pg_stat_user_tables st
    WHERE st.schemaname = 'public'
  )
  SELECT
    jsonb_build_object(
      'name', current_database(),
      'pg_version', current_setting('server_version'),
      'size_bytes', v_db_bytes,
      'size_pretty', pg_size_pretty(v_db_bytes),
      'public_total_bytes', COALESCE(SUM(total_bytes), 0),
      'public_data_bytes', COALESCE(SUM(data_bytes), 0),
      'public_index_bytes', COALESCE(SUM(index_bytes), 0),
      'public_toast_bytes', COALESCE(SUM(toast_bytes), 0),
      'table_count', COUNT(*)::int,
      'total_live_rows', COALESCE(SUM(live_rows), 0),
      'total_dead_rows', COALESCE(SUM(dead_rows), 0)
    ),
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'table_name', table_name,
          'live_rows', live_rows,
          'dead_rows', dead_rows,
          'bloat_pct', CASE
            WHEN (live_rows + dead_rows) > 0
              THEN ROUND((dead_rows::numeric * 100.0) / (live_rows + dead_rows), 1)
            ELSE 0
          END,
          'total_bytes', total_bytes,
          'data_bytes', data_bytes,
          'index_bytes', index_bytes,
          'toast_bytes', toast_bytes,
          'seq_scan', seq_scan,
          'idx_scan', idx_scan,
          'idx_usage_pct', CASE
            WHEN (seq_scan + idx_scan) > 0
              THEN ROUND((idx_scan::numeric * 100.0) / (seq_scan + idx_scan), 1)
            ELSE NULL
          END,
          'last_vacuum_at', last_vacuum_at,
          'last_analyze_at', last_analyze_at
        )
        ORDER BY total_bytes DESC, table_name ASC
      ),
      '[]'::jsonb
    )
  INTO v_database, v_tables
  FROM pub_tables;

  SELECT jsonb_build_object(
    'total', COUNT(*)::int,
    'active', COUNT(*) FILTER (WHERE state = 'active')::int,
    'idle', COUNT(*) FILTER (WHERE state = 'idle')::int,
    'idle_in_transaction', COUNT(*) FILTER (WHERE state LIKE 'idle in transaction%')::int,
    'max', v_max_conns,
    'usage_pct', ROUND((COUNT(*)::numeric * 100.0) / GREATEST(v_max_conns, 1), 1)
  )
  INTO v_connections
  FROM pg_stat_activity
  WHERE datname = current_database();

  WITH idx_io AS (
    SELECT
      COALESCE(SUM(idx_blks_hit), 0)::bigint AS idx_hit,
      COALESCE(SUM(idx_blks_read), 0)::bigint AS idx_read
    FROM pg_statio_user_indexes
    WHERE schemaname = 'public'
  )
  SELECT jsonb_build_object(
    'cache_hit_pct', COALESCE(
      ROUND((d.blks_hit::numeric * 100.0) / NULLIF(d.blks_hit + d.blks_read, 0), 2),
      100.0
    ),
    'index_hit_pct', COALESCE(
      ROUND((i.idx_hit::numeric * 100.0) / NULLIF(i.idx_hit + i.idx_read, 0), 2),
      100.0
    ),
    'xact_commit', COALESCE(d.xact_commit, 0),
    'xact_rollback', COALESCE(d.xact_rollback, 0),
    'deadlocks', COALESCE(d.deadlocks, 0),
    'temp_bytes', COALESCE(d.temp_bytes, 0),
    'stats_reset', d.stats_reset
  )
  INTO v_performance
  FROM pg_stat_database d
  CROSS JOIN idx_io i
  WHERE d.datname = current_database();

  WITH bucket_stats AS (
    SELECT
      COALESCE(bucket_id, 'default') AS bucket_id,
      COUNT(*)::int AS file_count,
      COALESCE(SUM(
        CASE
          WHEN (metadata->>'size') ~ '^[0-9]+$' THEN (metadata->>'size')::bigint
          ELSE 0
        END
      ), 0)::bigint AS size_bytes
    FROM storage.objects
    GROUP BY COALESCE(bucket_id, 'default')
  )
  SELECT jsonb_build_object(
    'total_bytes', COALESCE(SUM(size_bytes), 0),
    'file_count', COALESCE(SUM(file_count), 0)::int,
    'buckets', COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'bucket_id', bucket_id,
          'file_count', file_count,
          'size_bytes', size_bytes
        )
        ORDER BY size_bytes DESC, bucket_id ASC
      ),
      '[]'::jsonb
    )
  )
  INTO v_storage
  FROM bucket_stats;

  WITH schema_sizes AS (
    SELECT
      n.nspname AS schema_name,
      COUNT(*) FILTER (WHERE c.relkind IN ('r', 'p', 'm'))::int AS table_count,
      COALESCE(SUM(pg_total_relation_size(c.oid)), 0)::bigint AS total_bytes
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p', 'm')
      AND n.nspname NOT LIKE 'pg_toast%'
    GROUP BY n.nspname
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'schema_name', schema_name,
        'table_count', table_count,
        'total_bytes', total_bytes
      )
      ORDER BY total_bytes DESC
    ),
    '[]'::jsonb
  )
  INTO v_schemas
  FROM schema_sizes
  WHERE total_bytes > 0;

  SELECT jsonb_build_object(
    'system_error_logs_count', COALESCE((SELECT COUNT(*)::int FROM public.system_error_logs), 0),
    'word_review_logs_count', COALESCE((SELECT COUNT(*)::int FROM public.word_review_logs), 0),
    'dictionary_ai_cache_count', COALESCE((SELECT COUNT(*)::int FROM public.dictionary_ai_cache), 0),
    'user_bug_reports_count', COALESCE((SELECT COUNT(*)::int FROM public.user_bug_reports), 0)
  )
  INTO v_maintenance;

  RETURN jsonb_build_object(
    'measured_at', NOW(),
    'database', v_database,
    'connections', v_connections,
    'performance', v_performance,
    'storage', v_storage,
    'schemas', v_schemas,
    'tables', v_tables,
    'maintenance', v_maintenance
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_database_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_database_metrics() TO authenticated, service_role;

-- 3. Fix enforce_free_word_limit() SECURITY DEFINER trigger (use session_user, not current_user)
CREATE OR REPLACE FUNCTION public.enforce_free_word_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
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
  FROM public.words w
  INNER JOIN public.topics t ON t.id = w.topic_id
  WHERE t.user_id = v_uid;

  IF v_word_count >= 1000 THEN
    RAISE EXCEPTION 'FREE_WORD_LIMIT_REACHED: Tài khoản Miễn phí giới hạn tối đa 1.000 từ vựng cá nhân (hiện có %/1.000). Nâng cấp HiVocab Pro để lưu từ không giới hạn!', v_word_count
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$hivocab$;

-- 4. Tighten studio_videos SELECT policy so is_pro = true rows require is_pro() or is_admin()
DROP POLICY IF EXISTS studio_videos_select_published_or_admin ON public.studio_videos;
CREATE POLICY studio_videos_select_published_or_admin ON public.studio_videos
  FOR SELECT TO public
  USING (
    (is_published = true AND (COALESCE(is_pro, false) = false OR (SELECT public.is_pro())))
    OR (SELECT public.is_admin())
  );
