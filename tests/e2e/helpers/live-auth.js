// tests/e2e/helpers/live-auth.js
// Loads a human-verified Supabase JWT from env/scratch for live-DB + live-Wrangler Playwright E2E.
// Never embeds credentials in source control.
import fs from 'node:fs';
import path from 'node:path';

export const AUTH_STORAGE_KEY = 'sb-swehdtrqjyklmsefkjdf-auth-token';

function parseEnvLocal() {
  const out = {};
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) out[m[1].trim()] = m[2].trim();
  }
  return out;
}

export function getSupabaseEnv() {
  const envLocal = parseEnvLocal();
  const url = (process.env.VITE_SUPABASE_URL || envLocal.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || envLocal.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) {
    throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env.local or env.');
  }
  return { url, anonKey };
}

export function loadLiveTestJwt() {
  if (process.env.HIVOCAB_TEST_JWT) {
    return process.env.HIVOCAB_TEST_JWT.trim();
  }
  const file = process.env.HIVOCAB_TEST_JWT_FILE;
  if (file && fs.existsSync(file)) {
    return fs.readFileSync(file, 'utf8').trim();
  }
  throw new Error('Missing HIVOCAB_TEST_JWT or HIVOCAB_TEST_JWT_FILE.');
}

export function decodeJwtPayload(jwt) {
  const parts = String(jwt || '').split('.');
  if (parts.length < 2) throw new Error('Invalid JWT format');
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  return JSON.parse(Buffer.from(b64 + pad, 'base64').toString('utf8'));
}

export function buildSupabaseSessionFromJwt(jwt) {
  const claims = decodeJwtPayload(jwt);
  return {
    access_token: jwt,
    refresh_token: 'playwright-live-session',
    token_type: 'bearer',
    expires_in: Math.max(60, Number(claims.exp || 0) - Math.floor(Date.now() / 1000)),
    expires_at: claims.exp || Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: claims.sub,
      aud: claims.aud || 'authenticated',
      role: claims.role || 'authenticated',
      email: claims.email,
      user_metadata: claims.user_metadata || {},
      app_metadata: claims.app_metadata || {},
    },
  };
}

export async function injectLiveAuthSession(page, jwt = loadLiveTestJwt()) {
  const session = buildSupabaseSessionFromJwt(jwt);
  await page.addInitScript(
    ({ key, sess }) => {
      localStorage.setItem(key, JSON.stringify(sess));
      sessionStorage.setItem('hivocab_guest_entered', '1');
      window._currentUser = sess.user;
    },
    { key: AUTH_STORAGE_KEY, sess: session }
  );
  return session;
}

export async function supabaseUserFetch(restPath, { method = 'GET', body = null, jwt = loadLiveTestJwt(), prefer = '' } = {}) {
  const { url, anonKey } = getSupabaseEnv();
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${jwt}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${url}${restPath}`, {
    method,
    headers,
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {}
  return { status: res.status, ok: res.ok, data: json, text };
}

export async function createTempTopic(name = `[QA_TEMP_${Date.now()}]`) {
  const jwt = loadLiveTestJwt();
  const claims = decodeJwtPayload(jwt);
  const res = await supabaseUserFetch('/rest/v1/topics', {
    method: 'POST',
    jwt,
    prefer: 'return=representation',
    body: {
      user_id: claims.sub,
      name,
      icon: 'folder',
      category: 'QA_TEMP',
      is_public: false,
    },
  });
  if (!res.ok || !Array.isArray(res.data) || !res.data[0]?.id) {
    throw new Error(`Failed creating temp topic: ${res.status} ${res.text}`);
  }
  return res.data[0];
}

export async function deleteTempTopic(topicId) {
  if (!topicId) return;
  const rpcRes = await supabaseUserFetch('/rest/v1/rpc/delete_topic_cascade', {
    method: 'POST',
    body: { p_topic_id: topicId },
  }).catch(() => ({ ok: false }));
  if (rpcRes?.ok) return;

  const wordsRes = await supabaseUserFetch(`/rest/v1/words?topic_id=eq.${topicId}&select=id`).catch(() => null);
  const wordIds = Array.isArray(wordsRes?.data) ? wordsRes.data.map((w) => w.id).filter(Boolean) : [];
  if (wordIds.length > 0) {
    await supabaseUserFetch(`/rest/v1/word_progress?word_id=in.(${wordIds.join(',')})`, { method: 'DELETE' }).catch(() => {});
  }
  await supabaseUserFetch(`/rest/v1/words?topic_id=eq.${topicId}`, { method: 'DELETE' }).catch(() => {});
  await supabaseUserFetch(`/rest/v1/topics?id=eq.${topicId}`, { method: 'DELETE' }).catch(() => {});
}
