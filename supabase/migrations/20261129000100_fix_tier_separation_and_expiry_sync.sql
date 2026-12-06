-- ============================================================================
-- HiVocab Migration: Separate Admin Role from Paid Tiers & Strict Expiry Sync
-- Migration: 20261129000100_fix_tier_separation_and_expiry_sync.sql
-- ============================================================================
-- Fixes:
-- 1. Decouple role='admin' from Free/Pro/Premium subscription tier resolution so
--    admin accounts also respect their actual tier & expiration when learning.
--    (Admin CRUD privileges remain controlled by public.is_admin()).
-- 2. Enforce subscription_status ('expired', 'inactive', 'cancelled', 'revoked')
--    and require a valid future subscription_expires_at for non-lifetime tiers.
-- 3. Prevent stale subscription_plan values when profiles.tier = 'free'.
-- 4. Update get_topic_detail_bundle, enforce_user_youtube_video_limit, and
--    enforce_free_word_limit to use effective paid tier strictly.
-- 5. Clean up existing expired/mismatched profiles in public.profiles.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Strict Effective Tier Resolver (Single Source of Truth in Postgres)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_effective_tier(p_user_id uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_prof RECORD;
  v_tier text;
  v_plan text;
  v_status text;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN 'free';
  END IF;

  SELECT tier, subscription_plan, subscription_status, subscription_expires_at
    INTO v_prof
  FROM public.profiles
  WHERE id = p_user_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN 'free';
  END IF;

  v_tier := lower(trim(COALESCE(v_prof.tier, 'free')));
  v_plan := lower(trim(COALESCE(v_prof.subscription_plan, '')));
  v_status := lower(trim(COALESCE(v_prof.subscription_status, '')));

  -- Explicit free or revoked/expired/inactive status always resolves to 'free'
  IF v_status IN ('expired', 'inactive', 'cancelled', 'canceled', 'revoked') THEN
    RETURN 'free';
  END IF;

  IF v_tier = 'free' THEN
    RETURN 'free';
  END IF;

  -- Lifetime ONLY when explicitly marked lifetime
  IF v_tier = 'lifetime' OR v_plan IN ('lifetime', 'pro_lifetime') THEN
    RETURN 'lifetime';
  END IF;

  -- Timed tiers (pro / premium) MUST have a valid future expiration timestamp
  IF v_prof.subscription_expires_at IS NULL OR v_prof.subscription_expires_at <= NOW() THEN
    RETURN 'free';
  END IF;

  IF v_tier = 'premium' OR v_plan LIKE 'premium%' THEN
    RETURN 'premium';
  END IF;

  IF v_tier = 'pro' OR v_plan LIKE 'pro%' THEN
    RETURN 'pro';
  END IF;

  RETURN 'free';
END;
$hivocab$;

REVOKE ALL ON FUNCTION public.get_effective_tier(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_effective_tier(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_pro()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
  SELECT public.get_effective_tier((SELECT auth.uid())) IN ('pro', 'premium', 'lifetime');
$hivocab$;

REVOKE ALL ON FUNCTION public.is_pro() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_pro() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_premium()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
  SELECT public.get_effective_tier((SELECT auth.uid())) IN ('premium', 'lifetime');
$hivocab$;

REVOKE ALL ON FUNCTION public.is_premium() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_premium() TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Sync expired / inconsistent profiles cleanly
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_expired_subscriptions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_expired_count integer := 0;
  v_stale_free_count integer := 0;
BEGIN
  IF v_jwt_role <> 'service_role'
     AND session_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: admin or service_role required';
  END IF;

  -- Authorize internal profile cleanup for the duration of these two updates only
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  -- Downgrade expired or dateless non-lifetime paid accounts to Free
  UPDATE public.profiles
  SET
    tier = 'free',
    subscription_plan = 'free',
    subscription_status = 'expired',
    updated_at = NOW()
  WHERE lower(trim(COALESCE(tier, 'free'))) IN ('pro', 'premium')
    AND lower(trim(COALESCE(subscription_plan, ''))) NOT IN ('lifetime', 'pro_lifetime')
    AND (
      subscription_expires_at IS NULL
      OR subscription_expires_at <= NOW()
      OR lower(trim(COALESCE(subscription_status, ''))) IN ('expired', 'inactive', 'cancelled', 'canceled', 'revoked')
    );
  GET DIAGNOSTICS v_expired_count = ROW_COUNT;

  -- Clean up 'free' accounts that still carry stale active/paid plan metadata
  UPDATE public.profiles
  SET
    subscription_plan = CASE
      WHEN lower(trim(COALESCE(subscription_plan, ''))) IN ('', 'free') THEN subscription_plan
      ELSE 'free'
    END,
    subscription_status = CASE
      WHEN lower(trim(COALESCE(subscription_status, ''))) IN ('expired', 'inactive') THEN subscription_status
      WHEN subscription_expires_at IS NOT NULL THEN 'expired'
      ELSE 'inactive'
    END,
    updated_at = NOW()
  WHERE lower(trim(COALESCE(tier, 'free'))) = 'free'
    AND (
      lower(trim(COALESCE(subscription_plan, ''))) NOT IN ('', 'free')
      OR lower(trim(COALESCE(subscription_status, ''))) NOT IN ('expired', 'inactive')
    );
  GET DIAGNOSTICS v_stale_free_count = ROW_COUNT;

  PERFORM set_config('request.jwt.claim.role', v_jwt_role, true);

  RETURN COALESCE(v_expired_count, 0) + COALESCE(v_stale_free_count, 0);
END;
$hivocab$;

REVOKE ALL ON FUNCTION public.sync_expired_subscriptions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_expired_subscriptions() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Ensure get_topic_detail_bundle returns strictly paid isProUser (no admin bypass)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_topic_detail_bundle(p_topic_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := COALESCE(public.is_admin(), false);
  v_is_pro boolean := COALESCE(public.is_pro(), false);
  v_topic RECORD;
  v_is_cam boolean := false;
  v_cam jsonb := NULL;
  v_lessons jsonb := '[]'::jsonb;
BEGIN
  SELECT t.id, t.name, t.category, COALESCE(t.is_pro, false) AS is_pro, COALESCE(t.word_count, 0)::int AS word_count
    INTO v_topic
  FROM public.topics t
  WHERE t.id = p_topic_id
    AND (t.user_id IS NULL OR t.is_public = true OR t.user_id = v_uid OR v_is_admin);

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.tests WHERE topic_id = p_topic_id) INTO v_is_cam;

  IF v_is_cam THEN
    v_cam := public.get_cam_hierarchy(p_topic_id);
  ELSE
    v_lessons := public.get_lessons_in_topic(p_topic_id);
  END IF;

  RETURN jsonb_build_object(
    'topic', jsonb_build_object(
      'id', v_topic.id,
      'name', v_topic.name,
      'category', COALESCE(v_topic.category, 'general'),
      'is_pro', v_topic.is_pro,
      'word_count', v_topic.word_count
    ),
    'isProUser', v_is_pro,
    'isCambridge', v_is_cam,
    'camHierarchy', v_cam,
    'lessons', COALESCE(v_lessons, '[]'::jsonb)
  );
END;
$hivocab$;

-- ----------------------------------------------------------------------------
-- 4. Update YouTube video & personal word triggers: strictly follow get_effective_tier
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_user_youtube_video_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
  v_limit integer;
  v_tier text;
BEGIN
  IF v_uid IS NULL OR NEW.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Vui lòng đăng nhập để thêm video YouTube cá nhân.' USING ERRCODE = 'P0001';
  END IF;

  v_tier := public.get_effective_tier(v_uid);

  IF v_tier IN ('premium', 'lifetime') THEN
    NEW.created_at := COALESCE(NEW.created_at, now());
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  v_limit := public.get_user_youtube_video_limit();

  PERFORM pg_advisory_xact_lock(hashtext('user_youtube_videos:' || v_uid::text));

  SELECT count(*)::int INTO v_count
  FROM public.user_youtube_videos
  WHERE user_id = v_uid;

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'VIDEO_QUOTA_EXCEEDED: Gói % chỉ được lưu tối đa % video YouTube cá nhân. Nâng cấp HiVocab Premium để tải lên không giới hạn!',
      CASE WHEN v_tier = 'pro' THEN 'Pro' ELSE 'Miễn phí' END,
      v_limit
      USING ERRCODE = 'P0001';
  END IF;

  NEW.created_at := COALESCE(NEW.created_at, now());
  NEW.updated_at := now();
  RETURN NEW;
END;
$hivocab$;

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
  IF v_jwt_role = 'service_role' OR current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT user_id INTO v_topic_owner
  FROM public.topics
  WHERE id = NEW.topic_id
  LIMIT 1;

  -- Only enforce cap on personal user-owned decks (system topics have user_id IS NULL)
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

-- Run initial cleanup immediately during migration
SELECT public.sync_expired_subscriptions();
