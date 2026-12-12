// Supabase password/token pool bootstrap executed once in k6 setup().
import http from 'k6/http';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SKIP_AUTH } from './config.js';

function parseTokensEnv() {
  const raw = (__ENV.AUTH_TOKENS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((token, idx) => ({
      email: `token-user-${idx + 1}`,
      accessToken: token.trim(),
      userId: '',
    }))
    .filter((entry) => entry.accessToken.length > 20);
}

function parseUsersEnv() {
  const raw = (__ENV.TEST_USERS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((pair) => {
      const sepIdx = pair.indexOf(':');
      if (sepIdx <= 0) return null;
      return {
        email: pair.slice(0, sepIdx).trim(),
        password: pair.slice(sepIdx + 1).trim(),
      };
    })
    .filter((u) => u && u.email && u.password);
}

export function bootstrapAuthPool() {
  if (SKIP_AUTH) {
    return { enabled: false, users: [], reason: 'SKIP_AUTH=1' };
  }

  const preloaded = parseTokensEnv();
  if (preloaded.length > 0) {
    return { enabled: true, users: preloaded };
  }

  const credentials = parseUsersEnv();
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || credentials.length === 0) {
    return {
      enabled: false,
      users: [],
      reason: 'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or TEST_USERS/AUTH_TOKENS',
    };
  }

  const loggedIn = [];
  for (const cred of credentials) {
    const res = http.post(
      `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
      JSON.stringify({ email: cred.email, password: cred.password }),
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
        responseType: 'text',
        tags: { tier: 'auth_setup' },
      }
    );

    if (res.status === 200) {
      const body = res.json();
      if (body && body.access_token) {
        loggedIn.push({
          email: cred.email,
          accessToken: body.access_token,
          userId: body.user?.id || '',
        });
      }
    } else {
      console.warn(`[k6 setup] Supabase login failed for ${cred.email}: HTTP ${res.status}`);
    }
  }

  return {
    enabled: loggedIn.length > 0,
    users: loggedIn,
    reason: loggedIn.length > 0 ? '' : 'No test users authenticated successfully',
  };
}

export function pickUserForVu(authData, vuNumber) {
  if (!authData || !authData.enabled || !Array.isArray(authData.users) || authData.users.length === 0) {
    return null;
  }
  const idx = Math.max(0, (vuNumber - 1) % authData.users.length);
  return authData.users[idx];
}
