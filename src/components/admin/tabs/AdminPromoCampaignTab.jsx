// src/components/admin/tabs/AdminPromoCampaignTab.jsx
// Admin "Quản lý Pro hàng loạt": Configure Mascot Follow-to-Claim Pro/Premium popup & tasks,
// publish/edit System Notice toast, view promo claim stats, and execute batch Pro/Premium grants.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { useToast } from '../../../context/ToastContext.jsx';
import { resolveEffectiveTier } from '../../../config/plans.js';
import { invalidateSystemSettingsCache } from '../../../services/systemSettingsService.js';
import { SocialPlatformIcon } from '../../common/SocialPlatformIcons.jsx';
import {
  PROMO_CAMPAIGN_SETTINGS_KEY,
  APP_NOTICE_SETTINGS_KEY,
  DEFAULT_PROMO_CAMPAIGN,
  DEFAULT_APP_NOTICE,
  MASCOT_OPTIONS,
  PLATFORM_OPTIONS,
  normalizePromoCampaign,
  normalizeAppNotice,
  inferPlatformFromUrl,
} from '../../../config/promoCampaign.js';
import {
  Sparkles,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Megaphone,
  Gift,
  Users,
  CheckCircle2,
  Send,
} from 'lucide-react';

export function AdminPromoCampaignTab({ profiles = [], onRefresh }) {
  const { showToast } = useToast();

  const [campaign, setCampaign] = useState(() => normalizePromoCampaign(DEFAULT_PROMO_CAMPAIGN));
  const [notice, setNotice] = useState(() => normalizeAppNotice(DEFAULT_APP_NOTICE));
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isSavingCampaign, setIsSavingCampaign] = useState(false);
  const [isSavingNotice, setIsSavingNotice] = useState(false);

  // Claim stats for current campaignId
  const [claimStats, setClaimStats] = useState({ totalForCampaign: 0, recent: [] });

  // Batch direct grant state
  const [bulkTargetMode, setBulkTargetMode] = useState('all_free'); // 'all_free' | 'all_users' | 'emails'
  const [bulkEmailsText, setBulkEmailsText] = useState('');
  const [bulkTier, setBulkTier] = useState('pro');
  const [bulkMonths, setBulkMonths] = useState(2);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoadingSettings(true);
    try {
      const { data: settingsRows } = await supabase
        .from('system_settings')
        .select('key, value')
        .in('key', [PROMO_CAMPAIGN_SETTINGS_KEY, APP_NOTICE_SETTINGS_KEY]);

      let activeCampaign = normalizePromoCampaign(DEFAULT_PROMO_CAMPAIGN);
      let activeNotice = normalizeAppNotice(DEFAULT_APP_NOTICE);

      for (const row of settingsRows || []) {
        if (row.key === PROMO_CAMPAIGN_SETTINGS_KEY) {
          activeCampaign = normalizePromoCampaign(row.value);
        } else if (row.key === APP_NOTICE_SETTINGS_KEY) {
          activeNotice = normalizeAppNotice(row.value);
        }
      }

      setCampaign(activeCampaign);
      setNotice(activeNotice);

      const [{ count }, { data: recentRows }] = await Promise.all([
        supabase
          .from('promo_claims')
          .select('id', { count: 'exact', head: true })
          .eq('campaign_id', activeCampaign.campaignId),
        supabase
          .from('promo_claims')
          .select('id, user_email, tier, months, claimed_at')
          .eq('campaign_id', activeCampaign.campaignId)
          .order('claimed_at', { ascending: false })
          .limit(10),
      ]);

      setClaimStats({
        totalForCampaign: count ?? 0,
        recent: Array.isArray(recentRows) ? recentRows : [],
      });
    } catch (err) {
      console.warn('[AdminPromoCampaignTab] loadData error:', err);
    } finally {
      setIsLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApplySmartCopy = () => {
    const tierLabel = campaign.tier === 'premium' ? 'Premium' : 'Pro';
    const taskCount = campaign.tasks.length;
    setCampaign((prev) => ({
      ...prev,
      title:
        taskCount > 0
          ? `Tặng bạn ${tierLabel} ${prev.months} tháng chỉ với ${taskCount} bước đơn giản đây`
          : `Tặng bạn ${prev.months} tháng HiVocab ${tierLabel} miễn phí`,
      subtitle:
        taskCount > 0
          ? `Hoàn thành ${taskCount} nhiệm vụ bên dưới để mở khóa ngay gói ${tierLabel} miễn phí cho tài khoản học của bạn nhé!`
          : `Mở khóa ngay toàn bộ đề THPT, IELTS Song ngữ, FSRS-6 & AI — không cần làm nhiệm vụ.`,
      claimButtonText:
        taskCount > 0
          ? `Claim ${prev.months} tháng`
          : `Mở khóa ${prev.months} tháng ${tierLabel} ngay`,
    }));
  };

  const handleTaskChange = (idx, field, value) => {
    setCampaign((prev) => {
      const nextTasks = prev.tasks.map((t, i) => {
        if (i !== idx) return t;
        const updated = { ...t, [field]: value };
        if (field === 'url') {
          updated.platform = inferPlatformFromUrl(value, t.platform);
        }
        return updated;
      });
      return { ...prev, tasks: nextTasks };
    });
  };

  const handleAddTask = () => {
    if (campaign.tasks.length >= 10) {
      showToast('Tối đa 10 nhiệm vụ cho mỗi chiến dịch.', 'error');
      return;
    }
    setCampaign((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks,
        {
          id: `task_${Date.now()}`,
          platform: 'link',
          label: 'Nhiệm vụ mới',
          sublabel: 'Thực hiện nhiệm vụ để nhận thưởng',
          url: 'https://hivocab.site',
        },
      ],
    }));
  };

  const handleRemoveTask = (idx) => {
    setCampaign((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((_, i) => i !== idx),
    }));
  };

  const saveCampaign = async ({ asNewCampaign = false } = {}) => {
    if (campaign.tasks.some((t) => !t.label.trim() || !t.url.trim())) {
      showToast('Vui lòng điền đủ tên và link cho tất cả nhiệm vụ.', 'error');
      return;
    }
    if (asNewCampaign && !window.confirm('Tạo đợt phát mới sẽ hiển thị lại pop-up cho tất cả học viên (kể cả những người đã nhận đợt cũ). Tiếp tục?')) {
      return;
    }

    setIsSavingCampaign(true);
    try {
      const payloadObj = normalizePromoCampaign({
        ...campaign,
        campaignId: asNewCampaign ? `promo_${Date.now()}` : campaign.campaignId,
      });

      const { error } = await supabase.from('system_settings').upsert({
        key: PROMO_CAMPAIGN_SETTINGS_KEY,
        value: JSON.stringify(payloadObj),
        description: 'Cấu hình pop-up nhiệm vụ tặng Pro/Premium cho người dùng đăng nhập',
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;

      invalidateSystemSettingsCache({ [PROMO_CAMPAIGN_SETTINGS_KEY]: JSON.stringify(payloadObj) });
      setCampaign(payloadObj);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:promo-config-changed'));
      }
      showToast(
        asNewCampaign
          ? '🚀 Đã phát chiến dịch quà tặng mới tới toàn bộ người dùng!'
          : '✅ Đã lưu cấu hình pop-up tặng quà & nhiệm vụ!',
        'success'
      );
      loadData();
    } catch (err) {
      showToast(`Lỗi lưu cấu hình: ${err?.message || err}`, 'error');
    } finally {
      setIsSavingCampaign(false);
    }
  };

  const saveNotice = async ({ bumpVersion = false } = {}) => {
    setIsSavingNotice(true);
    try {
      const nextVersion = bumpVersion ? `notice_${Date.now()}` : notice.version;
      const payloadObj = normalizeAppNotice({
        ...notice,
        version: nextVersion,
      });

      const { error } = await supabase.from('system_settings').upsert({
        key: APP_NOTICE_SETTINGS_KEY,
        value: JSON.stringify(payloadObj),
        description: 'Cấu hình thông báo nổi hệ thống / khuyến mãi hiển thị cho người dùng',
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;

      invalidateSystemSettingsCache({ [APP_NOTICE_SETTINGS_KEY]: JSON.stringify(payloadObj) });
      setNotice(payloadObj);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hivocab:app-notice-changed'));
      }
      showToast(
        bumpVersion
          ? '📣 Đã phát thông báo nổi mới tới tất cả người dùng!'
          : '✅ Đã cập nhật nội dung thông báo nổi!',
        'success'
      );
    } catch (err) {
      showToast(`Lỗi lưu thông báo: ${err?.message || err}`, 'error');
    } finally {
      setIsSavingNotice(false);
    }
  };

  const estimatedBulkCount = useMemo(() => {
    if (bulkTargetMode === 'emails') {
      return bulkEmailsText
        .split(/[\s,;]+/)
        .map((e) => e.trim())
        .filter((e) => e.includes('@')).length;
    }
    if (bulkTargetMode === 'all_free') {
      return profiles.filter((p) => resolveEffectiveTier(p) === 'free').length;
    }
    return profiles.filter((p) => resolveEffectiveTier(p) !== 'lifetime').length;
  }, [bulkTargetMode, bulkEmailsText, profiles]);

  const handleBulkGrantSubmit = async (e) => {
    e.preventDefault();
    const monthsNum = Number(bulkMonths);
    if (!Number.isInteger(monthsNum) || monthsNum < 1 || monthsNum > 36) {
      showToast('Số tháng phải từ 1 đến 36.', 'error');
      return;
    }
    if (bulkTargetMode === 'emails' && estimatedBulkCount === 0) {
      showToast('Vui lòng nhập ít nhất 1 email hợp lệ.', 'error');
      return;
    }
    const tierName = bulkTier === 'premium' ? 'PREMIUM' : 'PRO';
    const targetDesc =
      bulkTargetMode === 'all_free'
        ? 'TẤT CẢ tài khoản Free'
        : bulkTargetMode === 'all_users'
          ? 'TOÀN BỘ tài khoản (trừ Lifetime)'
          : `${estimatedBulkCount} email chỉ định`;

    if (!window.confirm(`Xác nhận cấp ${tierName} ${monthsNum} tháng cho ${targetDesc}?`)) {
      return;
    }

    setIsBulkSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Thiếu phiên đăng nhập Admin.');

      const res = await fetch('/api/admin/bulk-grant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetMode: bulkTargetMode,
          emailsText: bulkEmailsText,
          tier: bulkTier,
          months: monthsNum,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Không thể cấp gói hàng loạt.');
      }

      showToast(
        `🎉 Đã cấp ${data.planLabel} cho ${data.grantedCount}/${data.totalTargeted} tài khoản!`,
        'success'
      );
      if (bulkTargetMode === 'emails') setBulkEmailsText('');
      onRefresh?.();
    } catch (err) {
      showToast(err?.message || 'Lỗi khi cấp gói hàng loạt.', 'error');
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  if (isLoadingSettings) {
    return (
      <div className="p-8 text-center text-sm font-bold text-[#786F66]">
        Đang tải cấu hình chiến dịch Pro hàng loạt…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* SECTION 1: POPUP QUÀ TẶNG PRO / PREMIUM & NHIỆM VỤ FOLLOW */}
      <section className="bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-5 lg:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-dashed border-[#3D352E]/15 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-[#DE5D53]" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#3D352E]">
                Pop-up Tặng Pro / Premium Kèm Nhiệm Vụ (Mascot Bé Hổ)
              </h2>
              <p className="text-xs font-semibold text-[#786F66]">
                Mã chiến dịch hiện tại: <code className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#3D352E]/20">{campaign.campaignId}</code> · Đã nhận: <b className="text-[#557A46]">{claimStats.totalForCampaign} user</b>
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={campaign.enabled}
              onChange={(e) => setCampaign((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="w-4 h-4 accent-[#557A46] cursor-pointer"
            />
            <span className="text-xs font-black text-[#3D352E]">
              {campaign.enabled ? '🟢 Đang bật Pop-up' : '⚪ Đang tắt Pop-up'}
            </span>
          </label>
        </div>

        {/* Tier, Months, Mascot Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-black uppercase tracking-wider text-[#6E5D53]">
              Hạng gói tặng
            </label>
            <div className="grid grid-cols-2 gap-2">
              {['pro', 'premium'].map((tierVal) => (
                <button
                  key={tierVal}
                  type="button"
                  onClick={() => setCampaign((prev) => ({ ...prev, tier: tierVal }))}
                  className={`py-2.5 px-3 rounded-xl border-2 text-xs font-black cursor-pointer transition-all ${
                    campaign.tier === tierVal
                      ? 'bg-[#FFE8C2] border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-[#3D352E]'
                      : 'bg-[#FAF5EB] border-[#3D352E]/25 text-[#786F66]'
                  }`}
                >
                  {tierVal === 'premium' ? '💎 Premium' : '🎁 Pro'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-black uppercase tracking-wider text-[#6E5D53]">
              Số tháng tặng (1–36)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={36}
                value={campaign.months}
                onChange={(e) => setCampaign((prev) => ({ ...prev, months: Math.max(1, Math.min(36, Number(e.target.value) || 1)) }))}
                className="w-20 px-3 py-2 rounded-xl border-2 border-[#3D352E] bg-[#FAF5EB] text-sm font-black text-center"
              />
              <div className="flex gap-1.5 flex-wrap">
                {[1, 2, 3, 6, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCampaign((prev) => ({ ...prev, months: m }))}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-black cursor-pointer ${
                      campaign.months === m
                        ? 'bg-[#557A46] text-white border-[#3D352E]'
                        : 'bg-[#FAF5EB] text-[#6E5D53] border-[#3D352E]/25'
                    }`}
                  >
                    {m}T
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-black uppercase tracking-wider text-[#6E5D53]">
              Mascot bé hổ
            </label>
            <select
              value={campaign.mascot}
              onChange={(e) => setCampaign((prev) => ({ ...prev, mascot: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border-2 border-[#3D352E] bg-[#FAF5EB] text-xs font-bold text-[#3D352E]"
            >
              {MASCOT_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Texts */}
        <div className="space-y-3 bg-[#FAF5EB]/70 rounded-2xl border-2 border-[#3D352E]/15 p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black uppercase tracking-wider text-[#6E5D53]">
              Nội dung thông báo Pop-up
            </span>
            <button
              type="button"
              onClick={handleApplySmartCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white hover:bg-[#FFE8C2] border-2 border-[#3D352E] text-[11px] font-black cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#DE5D53]" />
              <span>Tự điền theo {campaign.tier.toUpperCase()} {campaign.months} tháng</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#786F66] mb-1">Nhãn Ribbon trên cùng</label>
              <input
                type="text"
                value={campaign.badgeText}
                onChange={(e) => setCampaign((prev) => ({ ...prev, badgeText: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-white text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#786F66] mb-1">Chữ nút nhận quà</label>
              <input
                type="text"
                value={campaign.claimButtonText}
                onChange={(e) => setCampaign((prev) => ({ ...prev, claimButtonText: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-white text-xs font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Tiêu đề chính Pop-up</label>
            <input
              type="text"
              value={campaign.title}
              onChange={(e) => setCampaign((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-white text-sm font-black"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Mô tả chi tiết</label>
            <textarea
              rows={2}
              value={campaign.subtitle}
              onChange={(e) => setCampaign((prev) => ({ ...prev, subtitle: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-white text-xs font-semibold"
            />
          </div>
        </div>

        {/* Tasks editor */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#6E5D53]">
              Danh sách nhiệm vụ ({campaign.tasks.length})
            </h3>
            <button
              type="button"
              onClick={handleAddTask}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF5E4] hover:bg-[#d8ebd0] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] text-xs font-black text-[#2F5225] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm nhiệm vụ</span>
            </button>
          </div>

          <div className="space-y-3">
            {campaign.tasks.map((task, idx) => (
              <div
                key={task.id || idx}
                className="p-3.5 rounded-2xl border-2 border-[#3D352E]/25 bg-[#FFFDF9] flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <SocialPlatformIcon platform={task.platform} size={34} />
                    <span className="text-xs font-black text-[#3D352E]">Nhiệm vụ #{idx + 1}</span>
                    <select
                      value={task.platform}
                      onChange={(e) => handleTaskChange(idx, 'platform', e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-[#3D352E]/40 bg-white text-xs font-bold"
                    >
                      {PLATFORM_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveTask(idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-[#DE5D53] hover:bg-[#FEEFEA] border border-[#DE5D53]/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#786F66] mb-1">Tên nhiệm vụ</label>
                    <input
                      type="text"
                      value={task.label}
                      onChange={(e) => handleTaskChange(idx, 'label', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#786F66] mb-1">Link URL</label>
                    <input
                      type="url"
                      value={task.url}
                      onChange={(e) => handleTaskChange(idx, 'url', e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#786F66] mb-1">Mô tả phụ</label>
                  <input
                    type="text"
                    value={task.sublabel || ''}
                    onChange={(e) => handleTaskChange(idx, 'sublabel', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-[#3D352E]/30 bg-white text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Save Campaign Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-dashed border-[#3D352E]/15">
          <button
            type="button"
            disabled={isSavingCampaign}
            onClick={() => saveCampaign({ asNewCampaign: true })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FFE8C2] hover:bg-[#F5B745] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] text-xs font-black text-[#3D352E] cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Phát chiến dịch mới (hiện lại cho mọi user)</span>
          </button>

          <button
            type="button"
            disabled={isSavingCampaign}
            onClick={() => saveCampaign({ asNewCampaign: false })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#557A46] hover:bg-[#466739] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] text-xs sm:text-sm font-black text-white cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingCampaign ? 'Đang lưu…' : 'Lưu cấu hình chiến dịch'}</span>
          </button>
        </div>

        {/* Recent Claims Mini Log */}
        {claimStats.recent.length > 0 && (
          <div className="pt-2">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-[#786F66] mb-2">
              Học viên mới nhận quà gần nhất ({claimStats.totalForCampaign} tổng cộng)
            </h4>
            <div className="flex flex-wrap gap-2">
              {claimStats.recent.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF5E4] border border-[#557A46]/40 text-[11px] font-bold text-[#2F5225]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#557A46]" />
                  <span>{c.user_email || 'User'}</span>
                  <span className="opacity-70">· {String(c.tier || '').toUpperCase()} {c.months}T</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: TẠO & CHỈNH SỬA THÔNG BÁO NỔI TOÀN APP */}
      <section className="bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-5 lg:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-dashed border-[#3D352E]/15 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FDEEE9] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5 text-[#DE5D53]" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#3D352E]">
                Tạo & Chỉnh sửa Thông báo nổi (App Notice Toast)
              </h2>
              <p className="text-xs font-semibold text-[#786F66]">
                Phiên bản hiện tại: <code className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#3D352E]/20">{notice.version}</code>
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={notice.enabled}
              onChange={(e) => setNotice((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="w-4 h-4 accent-[#557A46] cursor-pointer"
            />
            <span className="text-xs font-black text-[#3D352E]">
              {notice.enabled ? '🟢 Đang hiển thị' : '⚪ Đang tắt'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Kiểu màu sắc</label>
            <select
              value={notice.tone}
              onChange={(e) => setNotice((prev) => ({ ...prev, tone: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-xs font-bold"
            >
              <option value="warning">🟡 Vàng sáp màu (Hệ thống / Bảo trì)</option>
              <option value="promo">🔴 San hô nổi bật (Tặng quà / Sự kiện)</option>
              <option value="info">🟢 Xanh lá dịu (Thông báo chung)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Nhãn góc trên</label>
            <input
              type="text"
              value={notice.badgeText}
              onChange={(e) => setNotice((prev) => ({ ...prev, badgeText: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Dòng trạng thái đáy</label>
            <input
              type="text"
              value={notice.footerText}
              onChange={(e) => setNotice((prev) => ({ ...prev, footerText: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-xs font-bold"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Tiêu đề thông báo</label>
            <input
              type="text"
              value={notice.title}
              onChange={(e) => setNotice((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-sm font-black"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#786F66] mb-1">Nội dung thông báo</label>
            <textarea
              rows={2}
              value={notice.message}
              onChange={(e) => setNotice((prev) => ({ ...prev, message: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-xs font-semibold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSavingNotice}
            onClick={() => saveNotice({ bumpVersion: true })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#FFE8C2] hover:bg-[#F5B745] border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] text-xs font-black text-[#3D352E] cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>Đẩy thông báo mới (hiện lại cho mọi user)</span>
          </button>
          <button
            type="button"
            disabled={isSavingNotice}
            onClick={() => saveNotice({ bumpVersion: false })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3D352E] hover:bg-[#2a241f] border-2 border-[#3D352E] shadow-[0_3px_0px_#86756C] text-xs font-black text-white cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>Lưu thông báo</span>
          </button>
        </div>
      </section>

      {/* SECTION 3: CẤP / GIA HẠN PRO & PREMIUM HÀNG LOẠT TRỰC TIẾP */}
      <section className="bg-white rounded-3xl border-2 border-[#3D352E] shadow-[0_4px_0px_#3D352E] p-5 lg:p-6 space-y-4">
        <div className="flex items-center gap-3 border-b-2 border-dashed border-[#3D352E]/15 pb-4">
          <div className="w-11 h-11 rounded-2xl bg-[#EAF5E4] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#557A46]" />
          </div>
          <div>
            <h2 className="text-lg font-black text-[#3D352E]">
              Cấp / Cộng thêm Pro & Premium Hàng loạt
            </h2>
            <p className="text-xs font-semibold text-[#786F66]">
              Cấp thẳng vào tài khoản học viên qua server (tự cộng dồn ngày nếu học viên đang dùng gói cùng hạng).
            </p>
          </div>
        </div>

        <form onSubmit={handleBulkGrantSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { id: 'all_free', title: 'Tất cả tài khoản Free', desc: 'Chỉ cấp cho học viên chưa có Pro/Premium' },
              { id: 'all_users', title: 'Toàn bộ học viên', desc: 'Cấp Free & cộng dồn thêm ngày cho Pro/Prem' },
              { id: 'emails', title: 'Danh sách Email cụ thể', desc: 'Dán nhiều email cách nhau bằng dấu phẩy hoặc xuống dòng' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBulkTargetMode(opt.id)}
                className={`p-3.5 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                  bulkTargetMode === opt.id
                    ? 'bg-[#EAF5E4] border-[#3D352E] shadow-[0_3px_0px_#3D352E]'
                    : 'bg-[#FAF5EB] border-[#3D352E]/20'
                }`}
              >
                <div className="text-xs font-black text-[#3D352E]">{opt.title}</div>
                <div className="text-[11px] font-semibold text-[#786F66] mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          {bulkTargetMode === 'emails' && (
            <div>
              <label className="block text-xs font-black text-[#6E5D53] mb-1">
                Danh sách Email nhận quà ({estimatedBulkCount} email hợp lệ)
              </label>
              <textarea
                rows={3}
                value={bulkEmailsText}
                onChange={(e) => setBulkEmailsText(e.target.value)}
                placeholder="hocvien1@gmail.com&#10;hocvien2@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-[#3D352E]/30 bg-[#FAF5EB] text-xs font-mono"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-black uppercase tracking-wider text-[#6E5D53]">
                Gói sẽ cấp
              </label>
              <div className="grid grid-cols-2 gap-2">
                {['pro', 'premium'].map((tierVal) => (
                  <button
                    key={tierVal}
                    type="button"
                    onClick={() => setBulkTier(tierVal)}
                    className={`py-2.5 px-3 rounded-xl border-2 text-xs font-black cursor-pointer ${
                      bulkTier === tierVal
                        ? 'bg-[#FFE8C2] border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
                        : 'bg-[#FAF5EB] border-[#3D352E]/25 text-[#786F66]'
                    }`}
                  >
                    {tierVal === 'premium' ? '💎 Premium' : '🎁 Pro'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-black uppercase tracking-wider text-[#6E5D53]">
                Số tháng cấp (1–36)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={bulkMonths}
                  onChange={(e) => setBulkMonths(Math.max(1, Math.min(36, Number(e.target.value) || 1)))}
                  className="w-24 px-3 py-2 rounded-xl border-2 border-[#3D352E] bg-[#FAF5EB] text-sm font-black text-center"
                />
                {[1, 2, 3, 6, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBulkMonths(m)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-black cursor-pointer ${
                      bulkMonths === m
                        ? 'bg-[#557A46] text-white border-[#3D352E]'
                        : 'bg-[#FAF5EB] text-[#6E5D53] border-[#3D352E]/25'
                    }`}
                  >
                    {m}T
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs font-bold text-[#6E5D53]">
              Ước tính đối tượng khớp (trong bảng đã tải): <b>{estimatedBulkCount}</b> tài khoản
            </span>
            <button
              type="submit"
              disabled={isBulkSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#DE5D53] hover:bg-[#c84d43] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] text-xs sm:text-sm font-black cursor-pointer disabled:opacity-60"
            >
              <Gift className="w-4 h-4" />
              <span>
                {isBulkSubmitting
                  ? 'Đang xử lý cấp hàng loạt…'
                  : `Cấp ${bulkTier.toUpperCase()} ${bulkMonths} tháng hàng loạt`}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default AdminPromoCampaignTab;
