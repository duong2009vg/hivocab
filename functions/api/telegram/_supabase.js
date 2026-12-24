// functions/api/telegram/_supabase.js
// Server-side Supabase REST/RPC helpers (service_role) for Telegram Admin Bot.
import { buildSupabaseHeaders } from '../../_security.js';
import { getServerPlan } from '../payment/_plans.js';

function getSupabaseConfig(env) {
  const url = String(env?.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(env?.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, key };
}

export function isSupabaseConfigured(env) {
  const { url, key } = getSupabaseConfig(env);
  return Boolean(url && key);
}

export async function sbRequest(env, path, { method = 'GET', body, headers = {}, timeoutMs = 8000 } = {}) {
  const { url, key } = getSupabaseConfig(env);
  if (!url || !key) {
    throw new Error('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: buildSupabaseHeaders(key, '', {
        'Cache-Control': 'no-store',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      }),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function sbCount(env, tableWithFilter) {
  const res = await sbRequest(env, `/rest/v1/${tableWithFilter}`, {
    method: 'HEAD',
    headers: { Prefer: 'count=exact' },
  });
  if (!res.ok) return null;
  const contentRange = res.headers.get('content-range') || '';
  const match = contentRange.match(/\/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

export async function getAdminStats(env) {
  // Keep expired memberships in sync before counting
  await sbRequest(env, '/rest/v1/rpc/sync_expired_subscriptions', { method: 'POST', body: {} }).catch(() => {});

  const now = new Date();
  const vnNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const vnTodayStr = vnNow.toISOString().slice(0, 10);
  const vnTodayStartIso = new Date(`${vnTodayStr}T00:00:00+07:00`).toISOString();

  const [
    totalUsers,
    activePro,
    activePremium,
    lifetimeUsers,
    pendingBugs,
    answerReports,
    errorLogs,
    paidOrdersRes,
    settingsRes,
  ] = await Promise.all([
    sbCount(env, 'profiles?select=id'),
    sbCount(env, 'profiles?select=id&tier=eq.pro&subscription_status=eq.active'),
    sbCount(env, 'profiles?select=id&tier=eq.premium&subscription_status=eq.active'),
    sbCount(env, 'profiles?select=id&or=(tier.eq.lifetime,subscription_plan.eq.pro_lifetime)'),
    sbCount(env, 'user_bug_reports?select=id&status=eq.pending'),
    sbCount(env, 'answer_reports?select=id'),
    sbCount(env, 'system_error_logs?select=id'),
    sbRequest(
      env,
      '/rest/v1/orders?status=eq.PAID&amount=gt.0&select=amount,payment_time,created_at&order=created_at.desc&limit=500'
    ).then((r) => (r.ok ? r.json().catch(() => []) : [])),
    sbRequest(
      env,
      '/rest/v1/system_settings?key=in.(content_gating_mode,user_youtube_video_limit)&select=key,value'
    ).then((r) => (r.ok ? r.json().catch(() => []) : [])),
  ]);

  let revenueToday = 0;
  let ordersToday = 0;
  let totalPaidRevenue = 0;
  for (const ord of Array.isArray(paidOrdersRes) ? paidOrdersRes : []) {
    const amt = Number(ord.amount) || 0;
    totalPaidRevenue += amt;
    const ts = ord.payment_time || ord.created_at;
    if (ts && ts >= vnTodayStartIso) {
      revenueToday += amt;
      ordersToday += 1;
    }
  }

  const settingsMap = {};
  for (const row of Array.isArray(settingsRes) ? settingsRes : []) {
    settingsMap[row.key] = row.value;
  }

  return {
    totalUsers: totalUsers ?? 0,
    activePro: activePro ?? 0,
    activePremium: activePremium ?? 0,
    lifetimeUsers: lifetimeUsers ?? 0,
    pendingBugs: pendingBugs ?? 0,
    answerReports: answerReports ?? 0,
    errorLogs: errorLogs ?? 0,
    ordersToday,
    revenueToday,
    totalPaidRevenue,
    gatingMode: settingsMap.content_gating_mode === 'free' ? 'free' : 'pro',
    ytLimit: settingsMap.user_youtube_video_limit || '5',
  };
}

export async function getRecentPaidOrders(env, limit = 8) {
  const res = await sbRequest(
    env,
    `/rest/v1/orders?status=eq.PAID&select=order_code,user_email,plan_id,plan_name,amount,payment_method,payment_time,created_at&order=created_at.desc&limit=${limit}`
  );
  if (!res.ok) return [];
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

export async function findProfile(env, query) {
  const q = String(query || '').trim();
  if (!q) return null;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q);
  const filter = isUuid
    ? `id=eq.${encodeURIComponent(q)}`
    : `email=ilike.${encodeURIComponent(q)}`;

  const res = await sbRequest(
    env,
    `/rest/v1/profiles?${filter}&select=id,email,full_name,role,tier,subscription_plan,subscription_status,subscription_started_at,subscription_expires_at,total_xp,rank_tier,created_at&limit=1`
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  const profile = Array.isArray(rows) ? rows[0] : null;
  if (!profile) return null;

  const ordersRes = await sbRequest(
    env,
    `/rest/v1/orders?user_id=eq.${encodeURIComponent(profile.id)}&select=order_code,plan_id,amount,status,payment_method,created_at&order=created_at.desc&limit=3`
  );
  const recentOrders = ordersRes.ok ? await ordersRes.json().catch(() => []) : [];
  return { profile, recentOrders: Array.isArray(recentOrders) ? recentOrders : [] };
}

export function parseGrantPlanInput(rawPlan) {
  const p = String(rawPlan || '').trim().toLowerCase();
  if (!p) return null;

  if (p === 'lifetime' || p === 'pro_lifetime') {
    return { tier: 'lifetime', planCode: 'pro_lifetime', days: 0, label: 'PRO Trọn Đời' };
  }

  const serverPlan = getServerPlan(p);
  if (serverPlan) {
    return {
      tier: serverPlan.tier,
      planCode: serverPlan.id,
      days: serverPlan.days,
      label: serverPlan.name,
    };
  }

  // Shorthands: pro_2m, premium_9m, pro_30d, premium_90d, pro, premium
  if (p === 'pro') {
    return { tier: 'pro', planCode: 'pro_1m', days: 30, label: 'HiVocab Pro 1 Tháng' };
  }
  if (p === 'premium') {
    return { tier: 'premium', planCode: 'premium_1m', days: 30, label: 'HiVocab Premium 1 Tháng' };
  }
  const monthMatch = p.match(/^(pro|premium)_(\d{1,2})m$/);
  if (monthMatch) {
    const tier = monthMatch[1];
    const months = Number(monthMatch[2]);
    if (months < 1 || months > 36) return null;
    if (months === 12) {
      const yearly = getServerPlan(`${tier}_1y`);
      if (yearly) {
        return { tier: yearly.tier, planCode: yearly.id, days: yearly.days, label: yearly.name };
      }
    }
    const existing = getServerPlan(`${tier}_${months}m`);
    if (existing) {
      return { tier: existing.tier, planCode: existing.id, days: existing.days, label: existing.name };
    }
    return {
      tier,
      planCode: `${tier}_${months}m`,
      days: months * 30,
      label: `HiVocab ${tier === 'premium' ? 'Premium' : 'Pro'} ${months} Tháng`,
    };
  }
  const match = p.match(/^(pro|premium)_(\d{1,4})d$/);
  if (match) {
    const days = Math.min(3650, Math.max(1, Number(match[2])));
    const tier = match[1];
    return {
      tier,
      planCode: `${tier}_${days}d`,
      days,
      label: `HiVocab ${tier === 'premium' ? 'Premium' : 'Pro'} ${days} ngày`,
    };
  }
  return null;
}

export async function grantPlanToProfile(env, profile, planSpec, options = {}) {
  const paymentMethod = String(options?.paymentMethod || 'TELEGRAM_ADMIN_GIFT').trim() || 'TELEGRAM_ADMIN_GIFT';
  const now = new Date();
  const isLifetime = planSpec.tier === 'lifetime';
  let newExpiresAt = null;

  if (!isLifetime) {
    const currentExp = profile.subscription_expires_at ? new Date(profile.subscription_expires_at) : null;
    const isActiveCurrent = Boolean(
      currentExp &&
      currentExp > now &&
      String(profile.subscription_status || '').toLowerCase() === 'active'
    );
    const currentTier = String(profile.tier || 'free').toLowerCase();
    if (isActiveCurrent && currentTier === planSpec.tier) {
      newExpiresAt = new Date(currentExp.getTime() + planSpec.days * 86400000).toISOString();
    } else if (isActiveCurrent && currentTier === 'pro' && planSpec.tier === 'premium') {
      const remDays = Math.ceil((currentExp.getTime() - now.getTime()) / 86400000);
      const bonusDays = Math.ceil(remDays * (25 / 69));
      newExpiresAt = new Date(now.getTime() + (planSpec.days + bonusDays) * 86400000).toISOString();
    } else {
      newExpiresAt = new Date(now.getTime() + planSpec.days * 86400000).toISOString();
    }
  }

  const patchRes = await sbRequest(env, `/rest/v1/profiles?id=eq.${encodeURIComponent(profile.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      tier: isLifetime ? 'lifetime' : planSpec.tier,
      subscription_plan: planSpec.planCode,
      subscription_status: 'active',
      subscription_started_at: now.toISOString(),
      subscription_expires_at: newExpiresAt,
      updated_at: now.toISOString(),
    },
  });

  if (!patchRes.ok) {
    const msg = await patchRes.text().catch(() => '');
    throw new Error(`Không thể cập nhật gói (${patchRes.status}): ${msg.slice(0, 120)}`);
  }

  // Record audit gift order (best effort)
  await sbRequest(env, '/rest/v1/orders', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: {
      order_code: Math.floor(100000000 + Math.random() * 900000000),
      user_id: profile.id,
      user_email: profile.email || '',
      amount: 0,
      plan_id: planSpec.planCode,
      plan_name: planSpec.label,
      status: 'PAID',
      payment_method: paymentMethod,
      payment_time: now.toISOString(),
      entitlement_granted_at: now.toISOString(),
    },
  }).catch(() => {});

  return { newExpiresAt };
}

export async function revokePlanFromProfile(env, profile) {
  const nowIso = new Date().toISOString();
  const patchRes = await sbRequest(env, `/rest/v1/profiles?id=eq.${encodeURIComponent(profile.id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: {
      tier: 'free',
      subscription_plan: 'free',
      subscription_status: 'inactive',
      subscription_expires_at: null,
      updated_at: nowIso,
    },
  });
  if (!patchRes.ok) {
    const msg = await patchRes.text().catch(() => '');
    throw new Error(`Không thể thu hồi gói (${patchRes.status}): ${msg.slice(0, 120)}`);
  }
}

export async function getPendingBugReports(env, limit = 5) {
  const res = await sbRequest(env, `/rest/v1/user_bug_reports?status=eq.pending&select=id,user_email,report_type,feature_context,description,created_at&order=created_at.desc&limit=${limit}`);
  if (!res.ok) return [];
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

export async function createBugReport(env, reportRow) {
  const res = await sbRequest(env, '/rest/v1/user_bug_reports', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: reportRow,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Không thể lưu báo cáo (${res.status}): ${msg.slice(0, 120)}`);
  }
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? (rows[0] || null) : null;
}

export async function resolveBugReport(env, reportId, action = 'resolve') {
  if (action === 'delete') {
    const res = await sbRequest(env, `/rest/v1/user_bug_reports?id=eq.${encodeURIComponent(reportId)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    });
    return res.ok;
  }
  const res = await sbRequest(env, `/rest/v1/user_bug_reports?id=eq.${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: { status: 'resolved', admin_note: 'Resolved via Telegram Admin Bot' },
  });
  return res.ok;
}

export async function getContentGatingMode(env) {
  const res = await sbRequest(env, '/rest/v1/system_settings?key=eq.content_gating_mode&select=value&limit=1');
  if (!res.ok) return 'pro';
  const rows = await res.json().catch(() => []);
  return rows?.[0]?.value === 'free' ? 'free' : 'pro';
}

export async function setContentGatingMode(env, mode) {
  const cleanMode = mode === 'free' ? 'free' : 'pro';
  const res = await sbRequest(env, '/rest/v1/system_settings?on_conflict=key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: {
      key: 'content_gating_mode',
      value: cleanMode,
      updated_at: new Date().toISOString(),
    },
  });
  if (!res.ok) {
    throw new Error(`Không thể cập nhật system_settings (${res.status})`);
  }
  return cleanMode;
}

export async function runCleanupLogs(env) {
  const res = await sbRequest(env, '/rest/v1/rpc/cleanup_old_database_logs', {
    method: 'POST',
    body: { p_error_log_days: 30, p_review_log_days: 180 },
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Cleanup RPC failed (${res.status}): ${msg.slice(0, 120)}`);
  }
  return res.json().catch(() => ({}));
}
