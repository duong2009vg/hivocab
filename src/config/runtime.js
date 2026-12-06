// Runtime configuration for the React client.
// Public values are injected by Vite; secrets must stay in Cloudflare/Supabase
// environment bindings and must never be placed in this file.

const viteEnv = import.meta.env || {};
const nodeEnv = typeof process !== "undefined" ? process.env : {};

export const SUPABASE_URL = String(
  viteEnv.VITE_SUPABASE_URL || nodeEnv.VITE_SUPABASE_URL || "",
).trim();
export const SUPABASE_ANON_KEY = String(
  viteEnv.VITE_SUPABASE_ANON_KEY || nodeEnv.VITE_SUPABASE_ANON_KEY || "",
).trim();
export const TURNSTILE_SITE_KEY = String(
  viteEnv.VITE_TURNSTILE_SITE_KEY ||
    nodeEnv.VITE_TURNSTILE_SITE_KEY ||
    "0x4AAAAAAE9CY0FtESpbO_Cj",
).trim();

// Feature flag: tạm ẩn thanh toán trực tiếp PayOS trên web (chuyển sang chat MXH).
// Đặt VITE_ENABLE_PAYOS_CHECKOUT=true khi đã sẵn sàng bật lại thanh toán PayOS tự động.
export const PAYOS_CHECKOUT_ENABLED =
  String(
    viteEnv.VITE_ENABLE_PAYOS_CHECKOUT ||
      nodeEnv.VITE_ENABLE_PAYOS_CHECKOUT ||
      "false",
  )
    .trim()
    .toLowerCase() === "true";

// Kênh liên hệ nâng cấp gói qua Fanpage Facebook chính thức của HiVocab
export const SUPPORT_FACEBOOK_URL = String(
  viteEnv.VITE_FACEBOOK_PAGE_URL ||
    viteEnv.VITE_MESSENGER_PAGE_URL ||
    nodeEnv.VITE_FACEBOOK_PAGE_URL ||
    nodeEnv.VITE_MESSENGER_PAGE_URL ||
    "https://www.facebook.com/profile.php?id=61597463422564",
).trim();

export const SUPPORT_ZALO_URL = String(
  viteEnv.VITE_ZALO_SUPPORT_URL ||
    nodeEnv.VITE_ZALO_SUPPORT_URL ||
    "https://zalo.me/0846407898",
)
  .trim()
  .replace(/\/+$/, "");

export function assertClientConfiguration() {
  const missing = [];
  if (!SUPABASE_URL) missing.push("VITE_SUPABASE_URL");
  if (!SUPABASE_ANON_KEY) missing.push("VITE_SUPABASE_ANON_KEY");

  if (missing.length > 0) {
    throw new Error(
      `Thiếu cấu hình frontend: ${missing.join(", ")}. Hãy tạo .env.local từ .env.example.`,
    );
  }
}
