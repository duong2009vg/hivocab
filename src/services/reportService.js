// src/services/reportService.js
// Submit user bug reports & feedback through /api/reports/submit (saves to Supabase + alerts Telegram Admins),
// plus compressed screenshot upload & admin cleanup on Supabase Storage bucket `bug-report-attachments`.
import { supabase } from '../lib/supabaseClient.js';
import { compressReportImage } from '../utils/browserLogger.js';

export const REPORT_ATTACHMENT_BUCKET = 'bug-report-attachments';

export async function uploadBugReportAttachment(fileOrPrepared) {
  const prepared = fileOrPrepared?.blob
    ? fileOrPrepared
    : await compressReportImage(fileOrPrepared);

  let accessToken = '';
  try {
    const { data } = await supabase.auth.getSession();
    accessToken = data?.session?.access_token || '';
  } catch {
    accessToken = '';
  }

  const res = await fetch('/api/reports/upload', {
    method: 'POST',
    headers: {
      'Content-Type': prepared.mime || 'image/webp',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(prepared.width ? { 'X-Image-Width': String(prepared.width) } : {}),
      ...(prepared.height ? { 'X-Image-Height': String(prepared.height) } : {}),
    },
    body: prepared.blob,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.attachment?.url) {
    throw new Error(data?.error || `Không thể tải ảnh đính kèm (HTTP ${res.status}).`);
  }

  return data.attachment;
}

export function extractReportAttachmentPath(pathOrUrl) {
  const raw = String(pathOrUrl || '').trim();
  if (!raw) return null;
  if (raw.startsWith('reports/')) return raw;
  const marker = `/object/public/${REPORT_ATTACHMENT_BUCKET}/`;
  const idx = raw.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(raw.slice(idx + marker.length).split('?')[0]);
  }
  return null;
}

export async function deleteBugReportAttachment(pathOrUrl) {
  const path = extractReportAttachmentPath(pathOrUrl);
  if (!path) return false;
  try {
    const { error } = await supabase.storage
      .from(REPORT_ATTACHMENT_BUCKET)
      .remove([path]);
    return !error;
  } catch {
    return false;
  }
}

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
