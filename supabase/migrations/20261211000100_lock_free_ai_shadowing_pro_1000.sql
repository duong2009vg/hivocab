-- Lock Deep AI Shadowing (Chấm sâu AI) for Free tier (0/day -> Free browser scoring only)
-- and update Pro tier daily quota to 1,000/day (Premium/Lifetime remain unlimited).

CREATE OR REPLACE FUNCTION public.get_my_plan_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_tier text := 'free';
  v_saved_words integer := 0;
  v_max_words integer := 1000;
  v_yt_count integer := 0;
  v_max_yt integer := 5;
  v_ai_used integer := 0;
  v_ai_limit integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'tier', 'free',
      'saved_words_count', 0,
      'max_saved_words', 1000,
      'youtube_videos_count', 0,
      'max_youtube_videos', 5,
      'ai_shadowing_used_today', 0,
      'ai_shadowing_daily_limit', 0,
      'ai_shadowing_remaining_today', 0,
      'usage_date', v_today
    );
  END IF;

  v_tier := public.get_effective_tier(v_uid);

  SELECT count(*)::int INTO v_saved_words
  FROM public.words w
  INNER JOIN public.topics t ON t.id = w.topic_id
  WHERE t.user_id = v_uid;

  SELECT count(*)::int INTO v_yt_count
  FROM public.user_youtube_videos
  WHERE user_id = v_uid;

  SELECT COALESCE(ai_shadowing_count, 0) INTO v_ai_used
  FROM public.user_daily_usage
  WHERE user_id = v_uid AND usage_date = v_today;

  v_ai_used := COALESCE(v_ai_used, 0);

  IF v_tier IN ('premium', 'lifetime') THEN
    v_max_words := NULL;
    v_max_yt := NULL;
    v_ai_limit := NULL;
  ELSIF v_tier = 'pro' THEN
    v_max_words := NULL;
    v_max_yt := public.get_user_youtube_video_limit();
    v_ai_limit := 1000;
  ELSE
    v_max_words := 1000;
    v_max_yt := public.get_user_youtube_video_limit();
    v_ai_limit := 0;
  END IF;

  RETURN jsonb_build_object(
    'authenticated', true,
    'tier', v_tier,
    'saved_words_count', v_saved_words,
    'max_saved_words', v_max_words,
    'youtube_videos_count', v_yt_count,
    'max_youtube_videos', v_max_yt,
    'ai_shadowing_used_today', v_ai_used,
    'ai_shadowing_daily_limit', v_ai_limit,
    'ai_shadowing_remaining_today', CASE WHEN v_ai_limit IS NULL THEN NULL ELSE GREATEST(0, v_ai_limit - v_ai_used) END,
    'usage_date', v_today
  );
END;
$hivocab$;

REVOKE ALL ON FUNCTION public.get_my_plan_usage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_plan_usage() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_ai_shadowing_quota()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $hivocab$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_tier text := 'free';
  v_limit integer := 0;
  v_used integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'code', 'AI_SHADOWING_PRO_REQUIRED',
      'tier', 'free',
      'used', 0,
      'limit', 0,
      'remaining', 0,
      'usage_date', v_today,
      'message', 'Chấm sâu AI chỉ dành cho tài khoản HiVocab Pro (1.000 lượt/ngày) và Premium (không giới hạn).'
    );
  END IF;

  v_tier := public.get_effective_tier(v_uid);

  IF v_tier IN ('premium', 'lifetime') THEN
    v_limit := NULL;
  ELSIF v_tier = 'pro' THEN
    v_limit := 1000;
  ELSE
    RETURN jsonb_build_object(
      'allowed', false,
      'code', 'AI_SHADOWING_PRO_REQUIRED',
      'tier', v_tier,
      'used', 0,
      'limit', 0,
      'remaining', 0,
      'usage_date', v_today,
      'message', 'Chấm sâu AI chỉ dành cho tài khoản HiVocab Pro (1.000 lượt/ngày) và Premium (không giới hạn). Tài khoản Free vẫn dùng Chấm miễn phí bình thường!'
    );
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('ai_shadowing_quota:' || v_uid::text || ':' || v_today::text));

  INSERT INTO public.user_daily_usage (user_id, usage_date, ai_shadowing_count, updated_at)
  VALUES (v_uid, v_today, 0, NOW())
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT ai_shadowing_count INTO v_used
  FROM public.user_daily_usage
  WHERE user_id = v_uid AND usage_date = v_today
  FOR UPDATE;

  IF v_limit IS NOT NULL AND v_used >= v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'code', 'AI_SHADOWING_QUOTA_EXCEEDED',
      'tier', v_tier,
      'used', v_used,
      'limit', v_limit,
      'remaining', 0,
      'usage_date', v_today,
      'message', 'Bạn đã dùng hết 1.000 lượt chấm sâu AI hôm nay (gói Pro). Nâng cấp HiVocab Premium để chấm không giới hạn!'
    );
  END IF;

  UPDATE public.user_daily_usage
  SET ai_shadowing_count = ai_shadowing_count + 1,
      updated_at = NOW()
  WHERE user_id = v_uid AND usage_date = v_today
  RETURNING ai_shadowing_count INTO v_used;

  RETURN jsonb_build_object(
    'allowed', true,
    'tier', v_tier,
    'used', v_used,
    'limit', v_limit,
    'remaining', CASE WHEN v_limit IS NULL THEN NULL ELSE GREATEST(0, v_limit - v_used) END,
    'usage_date', v_today
  );
END;
$hivocab$;

REVOKE ALL ON FUNCTION public.consume_ai_shadowing_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_ai_shadowing_quota() TO authenticated, service_role;
