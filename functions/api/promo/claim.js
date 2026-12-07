// functions/api/promo/claim.js
// Cloudflare Pages Function: POST /api/promo/claim
// Validates authenticated user, verifies campaign config & completed tasks,
// atomically records 1-time promo claim in promo_claims, and grants Pro/Premium duration via service_role.
import { checkRateLimit, getRateLimitSubject, rateLimitResponse } from '../../_rateLimit.js';
import { getCorsHeaders, requireSupabaseUser } from '../../_security.js';
import {
  findProfile,
  grantPlanToProfile,
  isSupabaseConfigured,
  parseGrantPlanInput,
  sbRequest,
} from '../telegram/_supabase.js';

const DEFAULT_TASK_IDS = ['follow_facebook', 'follow_tiktok'];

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

function normalizeServerCampaign(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      parsed = null;
    }
  }
  const src = parsed && typeof parsed === 'object' ? parsed : {};
  const tier = src.tier === 'premium' ? 'premium' : 'pro';
  const rawMonths = Number(src.months);
  const months = Number.isFinite(rawMonths) ? Math.min(36, Math.max(1, Math.round(rawMonths))) : 2;
  const tasks = Array.isArray(src.tasks)
    ? src.tasks.filter((t) => t && typeof t === 'object' && String(t.id || '').trim() && String(t.url || '').trim())
    : DEFAULT_TASK_IDS.map((id) => ({ id }));
  return {
    campaignId: String(src.campaignId || 'social_launch_2026_12').trim() || 'social_launch_2026_12',
    enabled: src.enabled !== false,
    tier,
    months,
    tasks,
  };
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
    return jsonResponse({ ok: false, error: 'Máy chủ chưa cấu hình kết nối cơ sở dữ liệu.' }, 500, corsHeaders);
  }

  const auth = await requireSupabaseUser(request, env, corsHeaders);
  if (!auth.ok) return auth.response;
  const user = auth.user;

  const userLimit = await checkRateLimit({
    request,
    env,
    ruleName: 'promo',
    subject: getRateLimitSubject(request, user.id, env),
  });
  if (!userLimit.allowed) return rateLimitResponse(userLimit, corsHeaders);

  let body = null;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }, 400, corsHeaders);
  }

  // Load live campaign config from system_settings
  const cfgRes = await sbRequest(
    env,
    '/rest/v1/system_settings?key=eq.promo_campaign_config&select=value&limit=1'
  );
  const cfgRows = cfgRes.ok ? await cfgRes.json().catch(() => []) : [];
  const campaign = normalizeServerCampaign(cfgRows?.[0]?.value || null);

  if (!campaign.enabled) {
    return jsonResponse({ ok: false, error: 'Chương trình tặng quà hiện đã tạm dừng.' }, 400, corsHeaders);
  }

  const clientCampaignId = String(body?.campaignId || '').trim();
  if (clientCampaignId && clientCampaignId !== campaign.campaignId) {
    return jsonResponse(
      { ok: false, error: 'Chiến dịch ưu đãi vừa được cập nhật, vui lòng tải lại trang để nhận bản mới nhất.' },
      409,
      corsHeaders
    );
  }

  const completedTaskIds = Array.isArray(body?.completedTaskIds)
    ? [...new Set(body.completedTaskIds.map((id) => String(id || '').trim()).filter(Boolean))]
    : [];

  const requiredTaskIds = campaign.tasks.map((t) => String(t.id).trim()).filter(Boolean);
  const missingTasks = requiredTaskIds.filter((id) => !completedTaskIds.includes(id));
  if (missingTasks.length > 0) {
    return jsonResponse(
      { ok: false, error: `Bạn cần hoàn thành đủ ${requiredTaskIds.length} nhiệm vụ trước khi nhận quà.` },
      400,
      corsHeaders
    );
  }

  const found = await findProfile(env, user.id);
  if (!found?.profile) {
    return jsonResponse({ ok: false, error: 'Không tìm thấy hồ sơ học viên.' }, 404, corsHeaders);
  }

  const planSpec = parseGrantPlanInput(`${campaign.tier}_${campaign.months}m`);
  if (!planSpec || !planSpec.days) {
    return jsonResponse({ ok: false, error: 'Cấu hình thời hạn gói tặng không hợp lệ.' }, 500, corsHeaders);
  }

  // Atomically claim the 1-per-campaign slot first so parallel clicks cannot double-grant
  const claimInsertRes = await sbRequest(env, '/rest/v1/promo_claims', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: {
      campaign_id: campaign.campaignId,
      user_id: user.id,
      user_email: found.profile.email || user.email || null,
      tier: campaign.tier,
      months: campaign.months,
      days_granted: planSpec.days,
      completed_task_ids: completedTaskIds,
    },
  });

  if (!claimInsertRes.ok) {
    const errText = await claimInsertRes.text().catch(() => '');
    if (claimInsertRes.status === 409 || errText.includes('23505') || errText.toLowerCase().includes('duplicate')) {
      return jsonResponse(
        { ok: false, alreadyClaimed: true, error: 'Tài khoản của bạn đã nhận phần quà này trước đó rồi!' },
        409,
        corsHeaders
      );
    }
    console.error('[PromoClaim] Insert promo_claims failed:', claimInsertRes.status, errText);
    return jsonResponse({ ok: false, error: 'Không thể ghi nhận lượt nhận quà lúc này.' }, 502, corsHeaders);
  }

  const insertedRows = await claimInsertRes.json().catch(() => []);
  const claimRow = Array.isArray(insertedRows) ? insertedRows[0] : null;

  try {
    const { newExpiresAt } = await grantPlanToProfile(env, found.profile, planSpec, {
      paymentMethod: 'PROMO_SOCIAL_CLAIM',
    });

    if (claimRow?.id && newExpiresAt) {
      await sbRequest(env, `/rest/v1/promo_claims?id=eq.${encodeURIComponent(claimRow.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: { new_expires_at: newExpiresAt },
      }).catch(() => {});
    }

    return jsonResponse(
      {
        ok: true,
        alreadyClaimed: true,
        campaignId: campaign.campaignId,
        tier: campaign.tier,
        months: campaign.months,
        daysGranted: planSpec.days,
        planLabel: planSpec.label,
        newExpiresAt,
      },
      200,
      corsHeaders
    );
  } catch (err) {
    // Rollback claim row if profile update fails so user can retry cleanly
    if (claimRow?.id) {
      await sbRequest(env, `/rest/v1/promo_claims?id=eq.${encodeURIComponent(claimRow.id)}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      }).catch(() => {});
    }
    console.error('[PromoClaim] grantPlanToProfile failed:', err?.message || err);
    return jsonResponse({ ok: false, error: 'Không thể kích hoạt gói quà tặng, vui lòng thử lại sau.' }, 502, corsHeaders);
  }
}

export async function onRequest(context) {
  const method = context.request.method.toUpperCase();
  if (method === 'OPTIONS') return onRequestOptions(context);
  if (method === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, getCorsHeaders(context.request, 'POST, OPTIONS'));
}
