// src/services/reviewsService.js
// Fetch and submit real learner reviews / satisfaction surveys via /api/reviews with Supabase fallback.
import { supabase } from '../lib/supabaseClient.js';

export async function fetchPublishedReviews() {
  try {
    const res = await fetch('/api/reviews', { headers: { Accept: 'application/json' } });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (data?.ok && Array.isArray(data.reviews)) {
        return {
          reviews: data.reviews,
          summary: data.summary || { total: data.reviews.length, average: 0 },
        };
      }
    }
  } catch {
    // Fallback to direct Supabase query in local Vite dev
  }

  const { data, error } = await supabase
    .from('user_reviews')
    .select('id, author_name, role_or_goal, favorite_feature, rating, comment, created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw error;
  }

  const list = Array.isArray(data) ? data : [];
  const total = list.length;
  const sum = list.reduce((acc, item) => acc + (Number(item.rating) || 0), 0);
  const average = total > 0 ? Number((sum / total).toFixed(1)) : 0;
  return { reviews: list, summary: { total, average } };
}

export async function submitUserReview(payload) {
  let accessToken = '';
  try {
    const { data } = await supabase.auth.getSession();
    accessToken = data?.session?.access_token || '';
  } catch {
    accessToken = '';
  }

  let shouldFallbackToSupabase = false;
  try {
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        return { ok: true, review: data.review || null };
      }
      if (res.status !== 404 && res.status !== 405 && res.status < 500) {
        throw new Error(data?.error || `Gửi khảo sát thất bại (${res.status}).`);
      }
      shouldFallbackToSupabase = true;
    } else {
      shouldFallbackToSupabase = true;
    }
  } catch (err) {
    if (!shouldFallbackToSupabase && err instanceof Error && err.name !== 'TypeError') {
      throw err;
    }
    shouldFallbackToSupabase = true;
  }

  if (shouldFallbackToSupabase) {
    const { data, error } = await supabase
      .from('user_reviews')
      .insert({
        user_id: payload.user_id || null,
        author_name: payload.author_name,
        role_or_goal: payload.role_or_goal || '',
        favorite_feature: payload.favorite_feature || '',
        rating: payload.rating,
        comment: payload.comment,
        is_published: true,
      })
      .select('id, author_name, role_or_goal, favorite_feature, rating, comment, created_at')
      .single();

    if (error) throw error;
    return { ok: true, review: data || null };
  }

  return { ok: false, review: null };
}
