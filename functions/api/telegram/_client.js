// functions/api/telegram/_client.js
// Lightweight Telegram Bot API client for Cloudflare Pages Functions (zero dependencies).

const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getTelegramBotToken(env) {
  return String(env?.TELEGRAM_BOT_TOKEN || '').trim();
}

export function getTelegramWebhookSecret(env) {
  return String(env?.TELEGRAM_WEBHOOK_SECRET || '').trim();
}

export function parseTelegramAdminIds(env) {
  const raw = String(env?.TELEGRAM_ADMIN_IDS || '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[\s,;]+/)
      .map((item) => item.trim())
      .filter((item) => /^-?\d+$/.test(item))
  );
}

export function isTelegramAdmin(env, userId) {
  const cleanId = String(userId ?? '').trim();
  if (!cleanId || !/^-?\d+$/.test(cleanId)) return false;
  return parseTelegramAdminIds(env).has(cleanId);
}

export async function telegramCall(env, method, payload = {}, timeoutMs = 8000) {
  const token = getTelegramBotToken(env);
  if (!token) {
    return { ok: false, description: 'TELEGRAM_BOT_TOKEN is not configured' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      console.warn(`[Telegram:${method}] HTTP ${res.status}`, data?.description || '');
      return { ok: false, status: res.status, description: data?.description || `HTTP ${res.status}` };
    }
    return data;
  } catch (err) {
    console.warn(`[Telegram:${method}] Error:`, err?.message || err);
    return { ok: false, description: err?.message || 'Telegram request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendTelegramMessage(env, chatId, text, extra = {}) {
  return telegramCall(env, 'sendMessage', {
    chat_id: chatId,
    text: String(text || '').slice(0, 4096),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function editTelegramMessage(env, chatId, messageId, text, extra = {}) {
  return telegramCall(env, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: String(text || '').slice(0, 4096),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

export async function answerCallbackQuery(env, callbackQueryId, text = '', showAlert = false) {
  if (!callbackQueryId) return { ok: false };
  return telegramCall(env, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    ...(text ? { text: String(text).slice(0, 200) } : {}),
    ...(showAlert ? { show_alert: true } : {}),
  });
}

export async function notifyTelegramAdmins(env, text, extra = {}) {
  const token = getTelegramBotToken(env);
  const adminIds = [...parseTelegramAdminIds(env)];
  if (!token || adminIds.length === 0) return [];

  return Promise.allSettled(
    adminIds.map((chatId) => sendTelegramMessage(env, chatId, text, extra))
  );
}
