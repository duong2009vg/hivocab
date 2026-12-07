// src/services/reportService.js
// Submit user bug reports & feedback through /api/reports/submit (saves to Supabase + alerts Telegram Admins),
// with a safe direct-Supabase fallback when /api/* is unavailable in plain Vite local dev.
import { supabase } from '../lib/supabaseClient.js';

export async function submitUserReport(payload) {
  let accessToken = '';
  try {
    const { data } = await supabase.auth.getSession();
    accessToken = data?.session?.access_token || '';
  } catch {
    accessToken = '';
  }

  let shouldFallbackToSupabase = false;
  try {
    const res = await fetch('/api/reports/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        return { ok: true, id: data.id || null, channel: 'api' };
      }
      if (res.status !== 404 && res.status !== 405 && res.status < 500) {
        throw new Error(data?.error || `Gửi báo cáo thất bại (${res.status}).`);
      }
      shouldFallbackToSupabase = true;
    } else {
      shouldFallbackToSupabase = true;
    }
  } catch (err) {
    // Only fall back on transport failures or missing /api route; rethrow explicit API validation/rate-limit errors.
    if (!shouldFallbackToSupabase && err instanceof Error && err.name !== 'TypeError') {
      throw err;
    }
    shouldFallbackToSupabase = true;
  }

  if (shouldFallbackToSupabase) {
    const { error } = await supabase.from('user_bug_reports').insert(payload);
    if (error) throw error;
    return { ok: true, id: null, channel: 'supabase' };
  }

  return { ok: false, id: null, channel: 'none' };
}
