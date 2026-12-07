// functions/api/telegram/webhook.js
// Cloudflare Pages Function: POST /api/telegram/webhook
// Telegram Admin Control Bot for HiVocab (strict secret token + admin ID whitelist + 2-step confirmation).
import { checkRateLimit, rateLimitResponse } from '../../_rateLimit.js';
import { timingSafeEqual } from '../../_security.js';
import {
  escapeHtml,
  getTelegramBotToken,
  getTelegramWebhookSecret,
  isTelegramAdmin,
  sendTelegramMessage,
  editTelegramMessage,
  answerCallbackQuery,
} from './_client.js';
import {
  isSupabaseConfigured,
  getAdminStats,
  getRecentPaidOrders,
  findProfile,
  parseGrantPlanInput,
  grantPlanToProfile,
  revokePlanFromProfile,
  getPendingBugReports,
  resolveBugReport,
  getContentGatingMode,
  setContentGatingMode,
  runCleanupLogs,
} from './_supabase.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function formatVnd(amount) {
  return `${(Number(amount) || 0).toLocaleString('vi-VN')} ₫`;
}

function formatDateVn(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function mainMenuMarkup() {
  return {
    inline_keyboard: [
      [
        { text: '📊 Thống kê', callback_data: 'menu:stats' },
        { text: '🧾 Đơn PayOS', callback_data: 'menu:orders' },
      ],
      [
        { text: '🐛 Báo lỗi chờ duyệt', callback_data: 'menu:reports' },
        { text: '🎛️ Chế độ PRO/Free', callback_data: 'menu:gating' },
      ],
      [
        { text: '🧹 Dọn log cũ', callback_data: 'menu:cleanup' },
        { text: '📖 Hướng dẫn lệnh', callback_data: 'menu:help' },
      ],
    ],
  };
}

function buildMenuText() {
  return [
    '🐾 <b>HiVocab Admin Control</b>',
    '',
    'Chọn nhanh chức năng bên dưới hoặc gõ lệnh trực tiếp:',
    '• <code>/stats</code> — Tổng quan user, PRO &amp; doanh thu',
    '• <code>/orders</code> — 8 đơn PayOS gần nhất',
    '• <code>/user email@gmail.com</code> — Tra cứu học viên',
    '• <code>/grant email@gmail.com pro_1m</code> — Cấp gói (xác nhận 2 bước)',
    '• <code>/revoke email@gmail.com</code> — Thu hồi gói (xác nhận 2 bước)',
    '• <code>/reports</code> — Duyệt báo lỗi &amp; góp ý pending',
    '• <code>/gating</code> — Bật/tắt chế độ Free toàn web',
    '• <code>/cleanup</code> — Dọn log cũ (&gt;30 ngày)',
  ].join('\n');
}

async function renderStatsText(env) {
  const s = await getAdminStats(env);
  const modeLabel = s.gatingMode === 'free' ? '🟢 FREE TOÀN WEB' : '🔒 PRO (Thu phí)';
  return [
    '📊 <b>TỔNG QUAN HIVOCAB</b>',
    '',
    `👥 Tổng user: <b>${s.totalUsers.toLocaleString('vi-VN')}</b>`,
    `⭐ PRO đang active: <b>${s.activePro}</b>`,
    `💎 Premium đang active: <b>${s.activePremium}</b>`,
    `👑 Lifetime: <b>${s.lifetimeUsers}</b>`,
    '',
    `💰 Hôm nay (VN): <b>${s.ordersToday}</b> đơn · <b>${formatVnd(s.revenueToday)}</b>`,
    `🏦 Doanh thu PayOS (500 đơn gần nhất): <b>${formatVnd(s.totalPaidRevenue)}</b>`,
    '',
    `🐛 Bug/Góp ý chờ duyệt: <b>${s.pendingBugs}</b>`,
    `📝 Báo sai đáp án: <b>${s.answerReports}</b> | ⚠️ Error logs: <b>${s.errorLogs}</b>`,
    `🎛️ Chế độ học liệu: <b>${modeLabel}</b>`,
    `🎬 Limit YouTube Studio: <b>${escapeHtml(s.ytLimit)}</b> video/user`,
  ].join('\n');
}

async function renderOrdersText(env) {
  const orders = await getRecentPaidOrders(env, 8);
  if (!orders.length) return '🧾 Chưa có đơn hàng <code>PAID</code> nào.';
  const lines = ['🧾 <b>8 ĐƠN ĐÃ THANH TOÁN GẦN NHẤT</b>', ''];
  for (const o of orders) {
    lines.push(
      `• <b>${formatVnd(o.amount)}</b> — <code>${escapeHtml(o.plan_id || o.plan_name || '—')}</code>` +
      `\n  👤 ${escapeHtml(o.user_email || '—')} · #${escapeHtml(o.order_code)} (${escapeHtml(o.payment_method || 'PAYOS')})` +
      `\n  🕒 ${escapeHtml(formatDateVn(o.payment_time || o.created_at))}`
    );
  }
  return lines.join('\n');
}

function renderProfileCard(profile, recentOrders = []) {
  const tier = String(profile.tier || 'free').toUpperCase();
  const status = String(profile.subscription_status || 'inactive');
  const lines = [
    '👤 <b>THÔNG TIN HỌC VIÊN</b>',
    '',
    `• Email: <code>${escapeHtml(profile.email)}</code>`,
    `• Tên: ${escapeHtml(profile.full_name || 'Chưa đặt')}`,
    `• Role: <b>${escapeHtml(profile.role || 'user')}</b> | XP: <b>${Number(profile.total_xp || 0).toLocaleString('vi-VN')}</b> (${escapeHtml(profile.rank_tier || 'seedling')})`,
    `• Gói: <b>${escapeHtml(tier)}</b> (<code>${escapeHtml(profile.subscription_plan || 'free')}</code> · ${escapeHtml(status)})`,
    `• Hết hạn: <b>${escapeHtml(formatDateVn(profile.subscription_expires_at))}</b>`,
    `• ID: <code>${escapeHtml(profile.id)}</code>`,
  ];

  if (recentOrders.length > 0) {
    lines.push('', '<b>Đơn gần nhất:</b>');
    for (const o of recentOrders) {
      lines.push(`  - #${escapeHtml(o.order_code)} · ${escapeHtml(o.plan_id)} · ${formatVnd(o.amount)} (${escapeHtml(o.status)})`);
    }
  }

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '🎁 Nâng cấp Pro', callback_data: `grant_tier:${profile.id}:pro` },
        { text: '💎 Nâng cấp Premium', callback_data: `grant_tier:${profile.id}:premium` },
      ],
      [
        { text: '👑 Cấp Lifetime', callback_data: `grant_ask:${profile.id}:lifetime` },
        { text: '🚫 Thu hồi về Free', callback_data: `revoke_ask:${profile.id}` },
      ],
    ],
  };

  return { text: lines.join('\n'), replyMarkup };
}

async function handleReportsView(env, chatId) {
  const reports = await getPendingBugReports(env, 5);
  if (!reports.length) {
    await sendTelegramMessage(env, chatId, '✅ Không còn báo lỗi / góp ý nào đang chờ duyệt (`pending`).');
    return;
  }
  await sendTelegramMessage(env, chatId, `🐛 <b>Tìm thấy ${reports.length} báo lỗi/góp ý pending gần nhất:</b>`);
  for (const r of reports) {
    const text = [
      `<b>[${escapeHtml(r.report_type || 'bug')}]</b> ${escapeHtml(r.feature_context || 'Chung')}`,
      `👤 ${escapeHtml(r.user_email || 'Khách')} · 🕒 ${escapeHtml(formatDateVn(r.created_at))}`,
      '',
      escapeHtml(String(r.description || '').slice(0, 600)),
    ].join('\n');
    await sendTelegramMessage(env, chatId, text, {
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Đã xử lý', callback_data: `rep_ok:${r.id}` },
          { text: '🗑 Xóa bản ghi', callback_data: `rep_del:${r.id}` },
        ]],
      },
    });
  }
}

async function handleGatingView(env) {
  const mode = await getContentGatingMode(env);
  const nextMode = mode === 'free' ? 'pro' : 'free';
  const text = [
    '🎛️ <b>CHẾ ĐỘ HỌC LIỆU TOÀN HỆ THỐNG</b>',
    '',
    `Trạng thái hiện tại: <b>${mode === 'free' ? '🟢 FREE (Mở khóa 100%)' : '🔒 PRO (Thu phí)'}</b>`,
    '',
    `Bấm nút bên dưới để chuyển sang <b>${nextMode === 'free' ? 'FREE' : 'PRO'}</b>:`,
  ].join('\n');
  const replyMarkup = {
    inline_keyboard: [[
      {
        text: nextMode === 'free' ? '🟢 Chuyển sang FREE toàn web' : '🔒 Bật lại khóa PRO',
        callback_data: `gate_ask:${nextMode}`,
      },
    ]],
  };
  return { text, replyMarkup };
}

async function processTextCommand(env, chatId, rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return;

  const parts = trimmed.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();
  const arg1 = parts[1] || '';
  const arg2 = parts[2] || '';

  if (cmd === '/start' || cmd === '/menu' || cmd === '/help') {
    await sendTelegramMessage(env, chatId, buildMenuText(), { reply_markup: mainMenuMarkup() });
    return;
  }

  if (cmd === '/stats') {
    const text = await renderStatsText(env);
    await sendTelegramMessage(env, chatId, text, {
      reply_markup: { inline_keyboard: [[{ text: '🔄 Làm mới', callback_data: 'menu:stats' }, { text: '🏠 Menu', callback_data: 'menu:home' }]] },
    });
    return;
  }

  if (cmd === '/orders') {
    const text = await renderOrdersText(env);
    await sendTelegramMessage(env, chatId, text, {
      reply_markup: { inline_keyboard: [[{ text: '🔄 Làm mới', callback_data: 'menu:orders' }, { text: '🏠 Menu', callback_data: 'menu:home' }]] },
    });
    return;
  }

  if (cmd === '/user') {
    if (!arg1) {
      await sendTelegramMessage(env, chatId, '⚠️ Dùng đúng cú pháp: <code>/user email@gmail.com</code>');
      return;
    }
    const found = await findProfile(env, arg1);
    if (!found) {
      await sendTelegramMessage(env, chatId, `❌ Không tìm thấy user nào khớp với <code>${escapeHtml(arg1)}</code>.`);
      return;
    }
    const card = renderProfileCard(found.profile, found.recentOrders);
    await sendTelegramMessage(env, chatId, card.text, { reply_markup: card.replyMarkup });
    return;
  }

  if (cmd === '/grant') {
    if (!arg1 || !arg2) {
      await sendTelegramMessage(
        env,
        chatId,
        '⚠️ Cú pháp: <code>/grant email@gmail.com &lt;plan&gt;</code>\nPlan hợp lệ: <code>pro_1m</code>, <code>pro_3m</code>, <code>pro_6m</code>, <code>pro_1y</code>, <code>premium_1m</code>, <code>premium_1y</code>, <code>lifetime</code>, hoặc <code>pro_30d</code>.'
      );
      return;
    }
    const planSpec = parseGrantPlanInput(arg2);
    if (!planSpec) {
      await sendTelegramMessage(env, chatId, `❌ Mã gói <code>${escapeHtml(arg2)}</code> không hợp lệ.`);
      return;
    }
    const found = await findProfile(env, arg1);
    if (!found) {
      await sendTelegramMessage(env, chatId, `❌ Không tìm thấy user <code>${escapeHtml(arg1)}</code>.`);
      return;
    }
    const p = found.profile;
    await sendTelegramMessage(
      env,
      chatId,
      `⚠️ <b>Xác nhận cấp gói</b>\n\n• User: <code>${escapeHtml(p.email)}</code>\n• Gói sẽ cấp: <b>${escapeHtml(planSpec.label)}</b> (<code>${escapeHtml(planSpec.planCode)}</code>)\n• Gói hiện tại: ${escapeHtml(p.tier || 'free')} (hạn: ${escapeHtml(formatDateVn(p.subscription_expires_at))})`,
      {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Xác nhận cấp', callback_data: `grant_ok:${p.id}:${planSpec.planCode}` },
            { text: '❌ Hủy', callback_data: 'cancel' },
          ]],
        },
      }
    );
    return;
  }

  if (cmd === '/revoke') {
    if (!arg1) {
      await sendTelegramMessage(env, chatId, '⚠️ Cú pháp: <code>/revoke email@gmail.com</code>');
      return;
    }
    const found = await findProfile(env, arg1);
    if (!found) {
      await sendTelegramMessage(env, chatId, `❌ Không tìm thấy user <code>${escapeHtml(arg1)}</code>.`);
      return;
    }
    const p = found.profile;
    await sendTelegramMessage(
      env,
      chatId,
      `⚠️ <b>Xác nhận thu hồi gói về FREE</b>\n\n• User: <code>${escapeHtml(p.email)}</code>\n• Hiện tại: <b>${escapeHtml(p.tier || 'free')}</b> (${escapeHtml(p.subscription_plan || 'free')})`,
      {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Xác nhận thu hồi', callback_data: `revoke_ok:${p.id}` },
            { text: '❌ Hủy', callback_data: 'cancel' },
          ]],
        },
      }
    );
    return;
  }

  if (cmd === '/reports') {
    await handleReportsView(env, chatId);
    return;
  }

  if (cmd === '/gating') {
    const view = await handleGatingView(env);
    await sendTelegramMessage(env, chatId, view.text, { reply_markup: view.replyMarkup });
    return;
  }

  if (cmd === '/cleanup') {
    await sendTelegramMessage(
      env,
      chatId,
      '🧹 <b>Xác nhận dọn dẹp log cũ?</b>\nSẽ xóa <code>system_error_logs</code> cũ hơn 30 ngày và <code>word_review_logs</code> cũ hơn 180 ngày.',
      {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Chạy Cleanup', callback_data: 'clean_ok' },
            { text: '❌ Hủy', callback_data: 'cancel' },
          ]],
        },
      }
    );
    return;
  }

  await sendTelegramMessage(env, chatId, '❓ Lệnh chưa hỗ trợ. Bấm /menu để xem danh sách lệnh.');
}

async function processCallbackQuery(env, cq) {
  const chatId = cq.message?.chat?.id;
  const messageId = cq.message?.message_id;
  const data = String(cq.data || '').trim();
  if (!chatId || !data) {
    await answerCallbackQuery(env, cq.id);
    return;
  }

  if (data === 'cancel') {
    await answerCallbackQuery(env, cq.id, 'Đã hủy thao tác.');
    if (messageId) await editTelegramMessage(env, chatId, messageId, '❎ Đã hủy thao tác.');
    return;
  }

  if (data.startsWith('menu:')) {
    const target = data.slice(5);
    await answerCallbackQuery(env, cq.id);
    if (target === 'home' || target === 'help') {
      await editTelegramMessage(env, chatId, messageId, buildMenuText(), { reply_markup: mainMenuMarkup() });
    } else if (target === 'stats') {
      const text = await renderStatsText(env);
      await editTelegramMessage(env, chatId, messageId, text, {
        reply_markup: { inline_keyboard: [[{ text: '🔄 Làm mới', callback_data: 'menu:stats' }, { text: '🏠 Menu', callback_data: 'menu:home' }]] },
      });
    } else if (target === 'orders') {
      const text = await renderOrdersText(env);
      await editTelegramMessage(env, chatId, messageId, text, {
        reply_markup: { inline_keyboard: [[{ text: '🔄 Làm mới', callback_data: 'menu:orders' }, { text: '🏠 Menu', callback_data: 'menu:home' }]] },
      });
    } else if (target === 'reports') {
      await handleReportsView(env, chatId);
    } else if (target === 'gating') {
      const view = await handleGatingView(env);
      await editTelegramMessage(env, chatId, messageId, view.text, { reply_markup: view.replyMarkup });
    } else if (target === 'cleanup') {
      await editTelegramMessage(
        env,
        chatId,
        messageId,
        '🧹 <b>Xác nhận dọn dẹp log cũ?</b>\nSẽ xóa <code>system_error_logs</code> cũ hơn 30 ngày và <code>word_review_logs</code> cũ hơn 180 ngày.',
        {
          reply_markup: {
            inline_keyboard: [[
              { text: '✅ Chạy Cleanup', callback_data: 'clean_ok' },
              { text: '❌ Hủy', callback_data: 'cancel' },
            ]],
          },
        }
      );
    }
    return;
  }

  if (data.startsWith('user_view:')) {
    const userId = data.slice('user_view:'.length);
    const found = await findProfile(env, userId);
    if (!found) {
      await answerCallbackQuery(env, cq.id, 'Không tìm thấy user.', true);
      return;
    }
    await answerCallbackQuery(env, cq.id);
    const card = renderProfileCard(found.profile, found.recentOrders);
    await editTelegramMessage(env, chatId, messageId, card.text, { reply_markup: card.replyMarkup });
    return;
  }

  if (data.startsWith('grant_tier:')) {
    const [, userId, tierRaw] = data.split(':');
    const tier = tierRaw === 'premium' ? 'premium' : tierRaw === 'pro' ? 'pro' : '';
    const found = await findProfile(env, userId);
    if (!found || !tier) {
      await answerCallbackQuery(env, cq.id, 'Không tìm thấy user hoặc hạng gói.', true);
      return;
    }
    const tierLabel = tier === 'premium' ? '💎 PREMIUM' : '🎁 PRO';
    const curTier = String(found.profile.tier || 'free').toUpperCase();
    await answerCallbackQuery(env, cq.id);
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `🗓 <b>Chọn số tháng nâng cấp ${tierLabel}</b>\n\n• User: <code>${escapeHtml(found.profile.email)}</code>\n• Gói hiện tại: <b>${escapeHtml(curTier)}</b> (hạn: ${escapeHtml(formatDateVn(found.profile.subscription_expires_at))})`,
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '1 tháng', callback_data: `grant_ask:${userId}:${tier}_1m` },
              { text: '2 tháng', callback_data: `grant_ask:${userId}:${tier}_2m` },
              { text: '3 tháng', callback_data: `grant_ask:${userId}:${tier}_3m` },
            ],
            [
              { text: '6 tháng', callback_data: `grant_ask:${userId}:${tier}_6m` },
              { text: '9 tháng', callback_data: `grant_ask:${userId}:${tier}_9m` },
              { text: '12 tháng (1 năm)', callback_data: `grant_ask:${userId}:${tier}_1y` },
            ],
            [
              { text: '⬅️ Quay lại', callback_data: `user_view:${userId}` },
              { text: '❌ Hủy', callback_data: 'cancel' },
            ],
          ],
        },
      }
    );
    return;
  }

  if (data.startsWith('grant_ask:')) {
    const [, userId, planCode] = data.split(':');
    const planSpec = parseGrantPlanInput(planCode);
    const found = await findProfile(env, userId);
    if (!found || !planSpec) {
      await answerCallbackQuery(env, cq.id, 'Không tìm thấy user hoặc gói.', true);
      return;
    }
    const durationText = planSpec.tier === 'lifetime' ? 'Trọn đời' : `${planSpec.days} ngày`;
    const curTier = String(found.profile.tier || 'free').toUpperCase();
    const backRow = planSpec.tier === 'lifetime'
      ? [{ text: '⬅️ Quay lại', callback_data: `user_view:${userId}` }]
      : [
          { text: '⬅️ Chọn lại tháng', callback_data: `grant_tier:${userId}:${planSpec.tier}` },
          { text: '👤 Hồ sơ', callback_data: `user_view:${userId}` },
        ];
    await answerCallbackQuery(env, cq.id);
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `⚠️ <b>Xác nhận chốt nâng cấp gói</b>\n\n• User: <code>${escapeHtml(found.profile.email)}</code>\n• Gói mới: <b>${escapeHtml(planSpec.label)}</b> (${escapeHtml(durationText)})\n• Hiện tại: <b>${escapeHtml(curTier)}</b> (hạn: ${escapeHtml(formatDateVn(found.profile.subscription_expires_at))})`,
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Chốt cấp gói', callback_data: `grant_ok:${userId}:${planSpec.planCode}` },
              { text: '❌ Hủy', callback_data: 'cancel' },
            ],
            backRow,
          ],
        },
      }
    );
    return;
  }

  if (data.startsWith('grant_ok:')) {
    const [, userId, planCode] = data.split(':');
    const planSpec = parseGrantPlanInput(planCode);
    const found = await findProfile(env, userId);
    if (!found || !planSpec) {
      await answerCallbackQuery(env, cq.id, 'Dữ liệu không hợp lệ.', true);
      return;
    }
    const { newExpiresAt } = await grantPlanToProfile(env, found.profile, planSpec);
    await answerCallbackQuery(env, cq.id, 'Đã cấp gói thành công!');
    const expText = planSpec.tier === 'lifetime' ? 'Trọn đời' : formatDateVn(newExpiresAt);
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `✅ <b>Đã cấp gói thành công!</b>\n\n• User: <code>${escapeHtml(found.profile.email)}</code>\n• Gói: <b>${escapeHtml(planSpec.label)}</b>\n• Hạn mới: <b>${escapeHtml(expText)}</b>`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: '👤 Xem lại hồ sơ', callback_data: `user_view:${userId}` }]],
        },
      }
    );
    return;
  }

  if (data.startsWith('revoke_ask:')) {
    const userId = data.slice('revoke_ask:'.length);
    const found = await findProfile(env, userId);
    if (!found) {
      await answerCallbackQuery(env, cq.id, 'Không tìm thấy user.', true);
      return;
    }
    await answerCallbackQuery(env, cq.id);
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `⚠️ <b>Xác nhận thu hồi gói về FREE</b>\n\n• User: <code>${escapeHtml(found.profile.email)}</code>\n• Hiện tại: <b>${escapeHtml(found.profile.tier || 'free')}</b>`,
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Xác nhận thu hồi', callback_data: `revoke_ok:${userId}` },
              { text: '❌ Hủy', callback_data: 'cancel' },
            ],
            [{ text: '⬅️ Quay lại', callback_data: `user_view:${userId}` }],
          ],
        },
      }
    );
    return;
  }

  if (data.startsWith('revoke_ok:')) {
    const userId = data.slice('revoke_ok:'.length);
    const found = await findProfile(env, userId);
    if (!found) {
      await answerCallbackQuery(env, cq.id, 'Không tìm thấy user.', true);
      return;
    }
    await revokePlanFromProfile(env, found.profile);
    await answerCallbackQuery(env, cq.id, 'Đã thu hồi gói.');
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `✅ Đã thu hồi gói của <code>${escapeHtml(found.profile.email)}</code> về <b>FREE</b>.`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: '👤 Xem lại hồ sơ', callback_data: `user_view:${userId}` }]],
        },
      }
    );
    return;
  }

  if (data.startsWith('rep_ok:') || data.startsWith('rep_del:')) {
    const isDelete = data.startsWith('rep_del:');
    const reportId = data.slice(isDelete ? 'rep_del:'.length : 'rep_ok:'.length);
    const ok = await resolveBugReport(env, reportId, isDelete ? 'delete' : 'resolve');
    await answerCallbackQuery(env, cq.id, ok ? 'Đã cập nhật.' : 'Thao tác thất bại.', !ok);
    if (ok && messageId) {
      await editTelegramMessage(
        env,
        chatId,
        messageId,
        isDelete ? `🗑 Đã xóa báo cáo <code>${escapeHtml(reportId)}</code>.` : `✅ Đã đánh dấu xử lý báo cáo <code>${escapeHtml(reportId)}</code>.`
      );
    }
    return;
  }

  if (data.startsWith('gate_ask:')) {
    const nextMode = data.slice('gate_ask:'.length) === 'free' ? 'free' : 'pro';
    await answerCallbackQuery(env, cq.id);
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `⚠️ <b>Xác nhận chuyển toàn web sang chế độ ${nextMode === 'free' ? '🟢 FREE (Mở khóa 100%)' : '🔒 PRO (Thu phí)'}?</b>`,
      {
        reply_markup: {
          inline_keyboard: [[
            { text: '✅ Xác nhận đổi', callback_data: `gate_ok:${nextMode}` },
            { text: '❌ Hủy', callback_data: 'cancel' },
          ]],
        },
      }
    );
    return;
  }

  if (data.startsWith('gate_ok:')) {
    const nextMode = data.slice('gate_ok:'.length) === 'free' ? 'free' : 'pro';
    await setContentGatingMode(env, nextMode);
    await answerCallbackQuery(env, cq.id, 'Đã cập nhật chế độ!');
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `✅ Đã chuyển chế độ học liệu toàn web sang <b>${nextMode === 'free' ? '🟢 FREE' : '🔒 PRO'}</b>.`
    );
    return;
  }

  if (data === 'clean_ok') {
    const res = await runCleanupLogs(env);
    await answerCallbackQuery(env, cq.id, 'Cleanup hoàn tất!');
    await editTelegramMessage(
      env,
      chatId,
      messageId,
      `✅ <b>Đã dọn log cũ thành công!</b>\n• Error logs đã xóa: <b>${Number(res?.errorLogsDeleted || 0)}</b>\n• Review logs đã xóa: <b>${Number(res?.reviewLogsDeleted || 0)}</b>`
    );
    return;
  }

  await answerCallbackQuery(env, cq.id);
}

async function handleUpdate(env, update) {
  const message = update?.message;
  const callbackQuery = update?.callback_query;

  if (message) {
    const userId = message.from?.id;
    const chatId = message.chat?.id;
    if (!isTelegramAdmin(env, userId) || !chatId) return;
    if (!isSupabaseConfigured(env)) {
      await sendTelegramMessage(env, chatId, '⚠️ Server chưa cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.');
      return;
    }
    try {
      await processTextCommand(env, chatId, message.text || '');
    } catch (err) {
      console.error('[TelegramWebhook] Command error:', err?.message || err);
      await sendTelegramMessage(env, chatId, `⚠️ Lỗi xử lý lệnh: <code>${escapeHtml(err?.message || 'Unknown error')}</code>`);
    }
    return;
  }

  if (callbackQuery) {
    const userId = callbackQuery.from?.id;
    if (!isTelegramAdmin(env, userId)) {
      await answerCallbackQuery(env, callbackQuery.id, 'Không có quyền Admin.', true);
      return;
    }
    if (!isSupabaseConfigured(env)) {
      await answerCallbackQuery(env, callbackQuery.id, 'Thiếu cấu hình Supabase.', true);
      return;
    }
    try {
      await processCallbackQuery(env, callbackQuery);
    } catch (err) {
      console.error('[TelegramWebhook] Callback error:', err?.message || err);
      const errDetail = String(err?.message || 'Lỗi xử lý thao tác.').slice(0, 180);
      await answerCallbackQuery(env, callbackQuery.id, errDetail, true);
    }
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const rateLimit = await checkRateLimit({ request, env, ruleName: 'webhook' });
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit);

  const botToken = getTelegramBotToken(env);
  const expectedSecret = getTelegramWebhookSecret(env);
  if (!botToken || !expectedSecret) {
    return jsonResponse({ ok: false, error: 'Telegram bot secrets not configured' }, 500);
  }

  const providedSecret = String(request.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (!providedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  let update = null;
  try {
    update = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const task = handleUpdate(env, update);
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(task);
  } else {
    await task;
  }

  return jsonResponse({ ok: true }, 200);
}

export async function onRequest(context) {
  if (context.request.method.toUpperCase() === 'POST') return onRequestPost(context);
  return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
}
