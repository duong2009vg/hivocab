-- Promo social campaign claims table & default campaign/notice settings
CREATE TABLE IF NOT EXISTS public.promo_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email text,
  tier text NOT NULL CHECK (tier IN ('pro', 'premium')),
  months integer NOT NULL CHECK (months >= 1 AND months <= 36),
  days_granted integer NOT NULL CHECK (days_granted >= 1),
  completed_task_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  new_expires_at timestamptz,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promo_claims_campaign_user_key UNIQUE (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_claims_user_id ON public.promo_claims (user_id);
CREATE INDEX IF NOT EXISTS idx_promo_claims_campaign_id ON public.promo_claims (campaign_id);

ALTER TABLE public.promo_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "promo_claims_own_select" ON public.promo_claims;
CREATE POLICY "promo_claims_own_select"
  ON public.promo_claims
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

INSERT INTO public.system_settings (key, value, description, updated_at)
VALUES (
  'promo_campaign_config',
  $${
    "campaignId": "social_launch_2026_12",
    "enabled": true,
    "tier": "pro",
    "months": 2,
    "mascot": "mascot_waving.png",
    "badgeText": "QUÀ TẶNG ĐẶC BIỆT",
    "title": "Tặng bạn Pro 2 tháng chỉ với 2 bước đơn giản đây",
    "subtitle": "Hoàn thành 2 nhiệm vụ bên dưới để mở khóa ngay gói Pro miễn phí cho tài khoản học của bạn nhé!",
    "claimButtonText": "Claim 2 tháng",
    "skipButtonText": "Để sau (thu gọn vào Hồ sơ)",
    "tasks": [
      {
        "id": "follow_facebook",
        "platform": "facebook",
        "label": "Follow Page Facebook HiVocab",
        "sublabel": "Theo dõi fanpage chính thức để cập nhật mẹo học & ưu đãi",
        "url": "https://www.facebook.com/profile.php?id=61597463422564"
      },
      {
        "id": "follow_tiktok",
        "platform": "tiktok",
        "label": "Follow kênh TikTok @hivocabapp",
        "sublabel": "Xem video từ vựng & luyện nghe mỗi ngày cùng bé hổ",
        "url": "https://www.tiktok.com/@hivocabapp?is_from_webapp=1&sender_device=pc"
      }
    ]
  }$$,
  'Cấu hình pop-up nhiệm vụ tặng Pro/Premium cho người dùng đăng nhập',
  NOW()
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.system_settings (key, value, description, updated_at)
VALUES (
  'app_notice_config',
  $${
    "enabled": true,
    "version": "2026-12-06-v1",
    "tone": "warning",
    "badgeText": "Thông báo hệ thống",
    "title": "App đang nâng cấp",
    "message": "Một số tính năng có thể gặp lỗi trong quá trình cập nhật. Mong các bạn thông cảm!",
    "footerText": "Đội ngũ đang tối ưu hệ thống"
  }$$,
  'Cấu hình thông báo nổi hệ thống / khuyến mãi hiển thị cho người dùng',
  NOW()
)
ON CONFLICT (key) DO NOTHING;
