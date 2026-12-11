// functions/api/admin/bulk-grant.js
// Admin-only Cloudflare Pages Function: POST /api/admin/bulk-grant
// Grants or extends Pro / Premium plans in bulk for Free users, all users, or an email list.
import { checkRateLimit, getRateLimitSubject, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, requireSupabaseUser } from '../../_security.js';
import { resolveEffectiveTier } from '../_tier.js';
import {
  findProfile,
  grantPlanToProfile,
  isSupabaseConfigured,
  parseGrantPlanInput,
  sbRequest,
} from '../telegram/_supabase.js';

function jsonResponse(payload, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function runInBatches(items, batchSize, worker) {
  let succeeded = 0;
  let failed = 0;
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const results = await Promise.allSettled(chunk.map(worker));
    for (const r of results) {
      if (r.status === 'fulfilled') succeeded++;
      else failed++;
    }
  }
  return { succeeded, failed };
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(context.request, 'POST, OPTIONS'),
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const corsHeaders = getCorsHeaders(request, 'POST, OPTIONS');

  const preLimit = await checkRateLimit({ request, env, ruleName: 'promo' });
  if (!preLimit.allowed) return rateLimitResponse(preLimit, corsHeaders);

  if (!isSupabaseConfigured(env)) {
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình Supabase.' }, 500, corsHeaders);
  }

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;

  const adminCheck = await findProfile(env, auth.user.id);
  if (adminCheck?.profile?.role !== 'admin') {
    return jsonResponse({ ok: false, error: 'Chỉ tài khoản Admin mới được phép cấp gói hàng loạt.' }, 403, corsHeaders);
  }

  const userLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'promo',
    subject: getRateLimitSubject(request, auth.user.id, env),
  });
  if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

  let body = null;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' }, 400, corsHeaders);
  }

  const tier = body?.tier === 'premium' ? 'premium' : body?.tier === 'pro' ? 'pro' : '';
  const months = Number(body?.months);
  if (!tier || !Number.isInteger(months) || months < 1 || months > 36) {
    return jsonResponse({ ok: false, error: 'Gói tặng (Pro/Premium) hoặc số tháng (1-36) không hợp lệ.' }, 400, corsHeaders);
  }

  const planSpec = parseGrantPlanInput(`${tier}_${months}m`);
  if (!planSpec) {
    return jsonResponse({ ok: false, error: 'Không tạo được thông số gói nâng cấp.' }, 400, corsHeaders);
  }

  const targetMode = String(body?.targetMode || '').trim();
  let targetProfiles = [];

  if (targetMode === 'emails') {
    const rawEmails = Array.isArray(body?.emails)
      ? body.emails
      : String(body?.emailsText || '')
          .split(/[\s,;]+/)
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);
    const uniqueEmails = [...new Set(rawEmails)].slice(0, 500);
    if (uniqueEmails.length === 0) {
      return jsonResponse({ ok: false, error: 'Danh sách email trống.' }, 400, corsHeaders);
    }

    // Fetch matching profiles in chunks so URL stays well within PostgREST limits
    for (let i = 0; i < uniqueEmails.length; i += 50) {
      const slice = uniqueEmails.slice(i, i + 50);
      const inList = slice.map((e) => `"${encodeURIComponent(e.replace(/[",()]/g, ''))}"`).join(',');
      const res = await sbRequest(
        env,
        `/rest/v1/profiles?email=in.(${inList})&select=id,email,full_name,tier,subscription_plan,subscription_status,subscription_expires_at`
      );
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows)) targetProfiles.push(...rows);
      }
    }
  } else if (targetMode === 'all_free' || targetMode === 'all_users') {
    // Paginate up to 2,000 profiles cleanly
    const allRows = [];
    const pageSize = 500;
    for (let offset = 0; offset < 2000; offset += pageSize) {
      const res = await sbRequest(
        env,
        `/rest/v1/profiles?select=id,email,full_name,tier,subscription_plan,subscription_status,subscription_expires_at&order=created_at.desc&limit=${pageSize}&offset=${offset}`
      );
      if (!res.ok) break;
      const pageRows = await res.json().catch(() => []);
      if (!Array.isArray(pageRows) || pageRows.length === 0) break;
      allRows.push(...pageRows);
      if (pageRows.length < pageSize) break;
    }

    const TIER_RANK = { free: 0, pro: 1, premium: 2, lifetime: 3 };
    const requestedRank = TIER_RANK[planSpec.tier] ?? 1;
    targetProfiles = targetMode === 'all_free'
      ? allRows.filter((p) => resolveEffectiveTier(p) === 'free')
      : allRows.filter((p) => (TIER_RANK[resolveEffectiveTier(p)] ?? 0) <= requestedRank && resolveEffectiveTier(p) !== 'lifetime');
  } else {
    return jsonResponse({ ok: false, error: 'Chế độ chọn học viên không hợp lệ.' }, 400, corsHeaders);
  }

  if (targetProfiles.length === 0) {
    return jsonResponse({ ok: false, error: 'Không có tài khoản nào phù hợp để cấp gói.' }, 404, corsHeaders);
  }

  const { succeeded, failed } = await runInBatches(targetProfiles, 10, async (prof) => {
    await grantPlanToProfile(env, prof, planSpec, { paymentMethod: 'ADMIN_BULK_GRANT' });
  });

  return jsonResponse(
    {
      ok: true,
      targetMode,
      totalTargeted: targetProfiles.length,
      grantedCount: succeeded,
      failedCount: failed,
      planLabel: planSpec.label,
    },
    200,
    corsHeaders
  );
}

export async function onRequest(context) {
  const method = context.request.method.toUpperCase();
  if (method === 'OPTIONS') return onRequestOptions(context);
  if (method === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, getCorsHeaders(context.request, 'POST, OPTIONS'));
}
