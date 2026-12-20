// src/components/admin/tabs/AdminGameTab.jsx
// HiVocab Studio Admin — Battle Arena Game Management Tab:
// 1. 6-Rank Bot Difficulty Tuner + Presets + Live Balance Simulator
// 2. PvP Leaderboard & Rank XP Moderation
// 3. Live Matchmaker Queue Monitor & Flush
// 4. Matchmaking Rules & Arena Maintenance Mode
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Trophy,
  Activity,
  Sliders,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient.js';

const RANK_META = [
  { id: 'bronze', name: 'Đồng', sub: 'Đồng 4 → Đồng 1', color: '#B45309', bg: '#FEF3C7' },
  { id: 'silver', name: 'Bạc', sub: 'Bạc 4 → Bạc 1', color: '#475569', bg: '#F1F5F9' },
  { id: 'gold', name: 'Vàng', sub: 'Vàng 4 → Vàng 1', color: '#CA8A04', bg: '#FEF9C3' },
  { id: 'diamond', name: 'Kim Cương', sub: 'Kim Cương 5 → 1', color: '#0284C7', bg: '#E0F2FE' },
  { id: 'elite', name: 'Tinh Anh', sub: 'Tinh Anh 5 → 1', color: '#7C3AED', bg: '#EDE9FE' },
  { id: 'master', name: 'Cao Thủ', sub: '5000+ EXP', color: '#DC2626', bg: '#FEE2E2' },
];

const DEFAULT_BOT_PROFILES = {
  bronze: { accuracy: 0.56, minDelayMs: 4800, maxDelayMs: 7400, wordDuelMinMs: 9500, wordDuelMaxMs: 13500, flashMatchMinMs: 18500, flashMatchMaxMs: 25000, ultiChance: 0.4, powerupChance: 0.15 },
  silver: { accuracy: 0.64, minDelayMs: 4200, maxDelayMs: 6500, wordDuelMinMs: 8500, wordDuelMaxMs: 12000, flashMatchMinMs: 16500, flashMatchMaxMs: 22500, ultiChance: 0.58, powerupChance: 0.3 },
  gold: { accuracy: 0.72, minDelayMs: 3600, maxDelayMs: 5600, wordDuelMinMs: 7400, wordDuelMaxMs: 10600, flashMatchMinMs: 14500, flashMatchMaxMs: 19800, ultiChance: 0.72, powerupChance: 0.48 },
  diamond: { accuracy: 0.79, minDelayMs: 3100, maxDelayMs: 4800, wordDuelMinMs: 6500, wordDuelMaxMs: 9400, flashMatchMinMs: 12800, flashMatchMaxMs: 17400, ultiChance: 0.82, powerupChance: 0.65 },
  elite: { accuracy: 0.85, minDelayMs: 2600, maxDelayMs: 4100, wordDuelMinMs: 5700, wordDuelMaxMs: 8200, flashMatchMinMs: 11200, flashMatchMaxMs: 15200, ultiChance: 0.88, powerupChance: 0.78 },
  master: { accuracy: 0.9, minDelayMs: 2200, maxDelayMs: 3500, wordDuelMinMs: 5000, wordDuelMaxMs: 7200, flashMatchMinMs: 9800, flashMatchMaxMs: 13400, ultiChance: 0.94, powerupChance: 0.88 },
};

const DEFAULT_SETTINGS = {
  respectReadingFloor: true,
  crossLevelRelaxMs: 6000,
  botWaitMs: 12000,
  maintenanceMode: false,
  maintenanceMessage: 'Đấu trường đang bảo trì để nâng cấp. Vui lòng quay lại sau ít phút!',
};

async function callAdminGameApi(path, { method = 'GET', body = null } = {}) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');

  const res = await fetch(`/api/admin/game${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `Lỗi API Admin Game (${res.status})`);
  }
  return data;
}

function scaleProfiles(base, accDelta, speedFactor) {
  const out = {};
  for (const r of RANK_META) {
    const src = base[r.id] || DEFAULT_BOT_PROFILES[r.id];
    const acc = Math.max(0.35, Math.min(0.95, Number((src.accuracy + accDelta).toFixed(2))));
    const minDelayMs = Math.max(1800, Math.min(9000, Math.round((src.minDelayMs * speedFactor) / 100) * 100));
    const maxDelayMs = Math.max(minDelayMs + 600, Math.min(10000, Math.round((src.maxDelayMs * speedFactor) / 100) * 100));
    const wordDuelMinMs = Math.max(4000, Math.min(16000, Math.round((src.wordDuelMinMs * speedFactor) / 100) * 100));
    const wordDuelMaxMs = Math.max(wordDuelMinMs + 800, Math.min(17500, Math.round((src.wordDuelMaxMs * speedFactor) / 100) * 100));
    const flashMatchMinMs = Math.max(8500, Math.min(30000, Math.round((src.flashMatchMinMs * speedFactor) / 100) * 100));
    const flashMatchMaxMs = Math.max(flashMatchMinMs + 1200, Math.min(32000, Math.round((src.flashMatchMaxMs * speedFactor) / 100) * 100));
    const baseUlti = src.ultiChance ?? DEFAULT_BOT_PROFILES[r.id].ultiChance;
    const basePu = src.powerupChance ?? DEFAULT_BOT_PROFILES[r.id].powerupChance;
    out[r.id] = {
      ...src,
      accuracy: acc,
      minDelayMs,
      maxDelayMs,
      wordDuelMinMs,
      wordDuelMaxMs,
      flashMatchMinMs,
      flashMatchMaxMs,
      ultiChance: Math.max(0, Math.min(1, Number((baseUlti + accDelta * 1.2).toFixed(2)))),
      powerupChance: Math.max(0, Math.min(1, Number((basePu + accDelta * 1.2).toFixed(2)))),
    };
  }
  return out;
}

function estimateBotMetrics(profile, respectReadingFloor) {
  const avgQuizSec = ((profile.minDelayMs + profile.maxDelayMs) / 2 + (respectReadingFloor ? 280 : 0)) / 1000;
  const roundsPerMin = 60 / Math.max(2.6, avgQuizSec + 1.15);
  const hitsPerMin = roundsPerMin * profile.accuracy;
  const estDmgPerMin = Math.round(hitsPerMin * 26);
  // Rough win chance for an average player (~74% acc, ~3.9s response)
  const powerScore = profile.accuracy * 65 + Math.max(0, 6 - avgQuizSec) * 9;
  const estHumanWinPct = Math.max(15, Math.min(90, Math.round(108 - powerScore)));
  return {
    avgQuizSec: avgQuizSec.toFixed(1),
    estDmgPerMin,
    estHumanWinPct,
  };
}

function formatSec(ms) {
  return (Number(ms || 0) / 1000).toFixed(1);
}

export default function AdminGameTab() {
  const [subTab, setSubTab] = useState('bot'); // 'bot' | 'leaderboard' | 'queue' | 'settings'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null); // { type: 'ok'|'err', text }

  const [botProfiles, setBotProfiles] = useState(DEFAULT_BOT_PROFILES);
  const [defaultProfiles, setDefaultProfiles] = useState(DEFAULT_BOT_PROFILES);
  const [gameSettings, setGameSettings] = useState(DEFAULT_SETTINGS);
  const [meta, setMeta] = useState({});
  const [stats, setStats] = useState({ totalPlayers: 0, totalMatches: 0, masterCount: 0 });
  const [players, setPlayers] = useState([]);
  const [queueInfo, setQueueInfo] = useState({ waitingCount: 0, activeRoomCodes: 0, byMode: {}, byLevel: {}, queue: [] });

  const [playerQuery, setPlayerQuery] = useState('');
  const [editingPlayer, setEditingPlayer] = useState(null); // { userId, displayName, xp, wins, losses, winStreak }

  const flashNotice = useCallback((type, text) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadOverview = useCallback(async (query = '') => {
    setLoading(true);
    try {
      const qs = query ? `?q=${encodeURIComponent(query)}` : '';
      const data = await callAdminGameApi(`/overview${qs}`);
      if (data.botProfiles) setBotProfiles(data.botProfiles);
      if (data.defaultBotProfiles) setDefaultProfiles(data.defaultBotProfiles);
      if (data.gameSettings) setGameSettings(data.gameSettings);
      if (data.meta) setMeta(data.meta);
      if (data.stats) setStats(data.stats);
      if (Array.isArray(data.players)) setPlayers(data.players);
      if (data.queue) setQueueInfo(data.queue);
    } catch (err) {
      flashNotice('err', err.message || 'Không tải được dữ liệu Đấu trường.');
    } finally {
      setLoading(false);
    }
  }, [flashNotice]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Detect monotonicity warnings (e.g., higher rank weaker/slower than lower rank)
  const monotonicityWarnings = useMemo(() => {
    const warnings = {};
    for (let i = 1; i < RANK_META.length; i++) {
      const prevId = RANK_META[i - 1].id;
      const currId = RANK_META[i].id;
      const prev = botProfiles[prevId];
      const curr = botProfiles[currId];
      if (!prev || !curr) continue;
      const msgs = [];
      if (curr.accuracy < prev.accuracy) {
        msgs.push(`Chính xác (${Math.round(curr.accuracy * 100)}%) thấp hơn ${RANK_META[i - 1].name}`);
      }
      if (curr.minDelayMs > prev.minDelayMs) {
        msgs.push(`Phản xạ min (${formatSec(curr.minDelayMs)}s) chậm hơn ${RANK_META[i - 1].name}`);
      }
      if (msgs.length) warnings[currId] = msgs.join(' · ');
    }
    return warnings;
  }, [botProfiles]);

  const updateTierField = (tierId, field, rawVal) => {
    const val = Number(rawVal);
    if (!Number.isFinite(val)) return;
    setBotProfiles((prev) => {
      const curr = { ...(prev[tierId] || DEFAULT_BOT_PROFILES[tierId]) };
      curr[field] = val;
      if (field === 'minDelayMs' && curr.maxDelayMs < val + 600) curr.maxDelayMs = val + 600;
      if (field === 'maxDelayMs' && curr.minDelayMs > val - 600) curr.minDelayMs = Math.max(1800, val - 600);
      if (field === 'wordDuelMinMs' && curr.wordDuelMaxMs < val + 800) curr.wordDuelMaxMs = val + 800;
      if (field === 'flashMatchMinMs' && curr.flashMatchMaxMs < val + 1200) curr.flashMatchMaxMs = val + 1200;
      return { ...prev, [tierId]: curr };
    });
  };

  const handleSaveBotProfiles = async () => {
    setSaving(true);
    try {
      const [botRes, setRes] = await Promise.all([
        callAdminGameApi('/bot-profiles', { method: 'PUT', body: { botProfiles } }),
        callAdminGameApi('/settings', { method: 'PUT', body: { gameSettings } }),
      ]);
      if (botRes.botProfiles) setBotProfiles(botRes.botProfiles);
      if (setRes.gameSettings) setGameSettings(setRes.gameSettings);
      setMeta((prev) => ({
        ...prev,
        botProfilesUpdatedAt: botRes.updatedAt || Date.now(),
        botProfilesUpdatedBy: botRes.updatedBy || prev.botProfilesUpdatedBy,
      }));
      flashNotice('ok', 'Đã lưu cấu hình độ khó Bot! Áp dụng ngay cho các trận đấu tiếp theo.');
    } catch (err) {
      flashNotice('err', err.message || 'Không lưu được cấu hình Bot.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetBotDefaults = async () => {
    setSaving(true);
    try {
      const res = await callAdminGameApi('/bot-profiles/reset', { method: 'POST', body: {} });
      if (res.botProfiles) setBotProfiles(res.botProfiles);
      flashNotice('ok', 'Đã khôi phục thông số 6 Rank Bot về chuẩn mặc định HiVocab.');
    } catch (err) {
      flashNotice('err', err.message || 'Không khôi phục được mặc định.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGameSettings = async () => {
    setSaving(true);
    try {
      const res = await callAdminGameApi('/settings', { method: 'PUT', body: { gameSettings } });
      if (res.gameSettings) setGameSettings(res.gameSettings);
      flashNotice('ok', 'Đã lưu cài đặt Đấu trường & Chế độ bảo trì!');
    } catch (err) {
      flashNotice('err', err.message || 'Không lưu được cài đặt Game.');
    } finally {
      setSaving(false);
    }
  };

  const handleSearchPlayers = async (e) => {
    e?.preventDefault();
    try {
      const data = await callAdminGameApi(`/players?q=${encodeURIComponent(playerQuery.trim())}&limit=80`);
      if (Array.isArray(data.players)) setPlayers(data.players);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      flashNotice('err', err.message || 'Lỗi tìm người chơi.');
    }
  };

  const handleSavePlayerEdit = async () => {
    if (!editingPlayer?.userId) return;
    setSaving(true);
    try {
      await callAdminGameApi('/player', {
        method: 'PUT',
        body: {
          userId: editingPlayer.userId,
          xp: Number(editingPlayer.xp) || 0,
          wins: Number(editingPlayer.wins) || 0,
          losses: Number(editingPlayer.losses) || 0,
          winStreak: Number(editingPlayer.winStreak) || 0,
        },
      });
      setEditingPlayer(null);
      await handleSearchPlayers();
      flashNotice('ok', `Đã cập nhật điểm Rank cho ${editingPlayer.displayName}.`);
    } catch (err) {
      flashNotice('err', err.message || 'Không cập nhật được người chơi.');
    } finally {
      setSaving(false);
    }
  };

  const handleFlushQueue = async () => {
    setSaving(true);
    try {
      const res = await callAdminGameApi('/queue/flush', { method: 'POST', body: {} });
      await loadOverview(playerQuery);
      flashNotice('ok', `Đã dọn sạch ${res.flushed || 0} phòng đang chờ trong hàng đợi.`);
    } catch (err) {
      flashNotice('err', err.message || 'Không thể dọn hàng chờ.');
    } finally {
      setSaving(false);
    }
  };

  const cardCls = 'bg-[#FFFDF9] border-2 border-[#3D352E] rounded-2xl shadow-[3px_3px_0px_#3D352E]';
  const btnPrimaryCls =
    'px-4 py-2 rounded-xl bg-[#557A46] hover:bg-[#466739] text-white font-extrabold text-xs border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50';
  const btnGhostCls =
    'px-3 py-2 rounded-xl bg-white hover:bg-[#FDF4DC] text-[#3D352E] font-extrabold text-xs border-2 border-[#3D352E] shadow-[2px_2px_0px_#3D352E] active:translate-y-0.5 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50';

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#6E6259]">Người chơi có Rank</div>
          <div className="text-2xl font-black text-[#3D352E] mt-1">{stats.totalPlayers.toLocaleString('vi-VN')}</div>
          <div className="text-[11px] font-bold text-[#557A46] mt-0.5">{stats.masterCount} Cao Thủ (5000+ EXP)</div>
        </div>
        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#6E6259]">Tổng lượt đấu</div>
          <div className="text-2xl font-black text-[#3D352E] mt-1">{stats.totalMatches.toLocaleString('vi-VN')}</div>
          <div className="text-[11px] font-bold text-[#6E6259] mt-0.5">PvP + Đấu Bot</div>
        </div>
        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#6E6259]">Đang chờ ghép</div>
          <div className="text-2xl font-black text-[#3D352E] mt-1">{queueInfo.waitingCount || 0}</div>
          <div className="text-[11px] font-bold text-[#6E6259] mt-0.5">{queueInfo.activeRoomCodes || 0} mã phòng hoạt động</div>
        </div>
        <div className={`${cardCls} p-4`}>
          <div className="text-[11px] font-black uppercase tracking-wider text-[#6E6259]">Trạng thái Đấu trường</div>
          <div className={`text-lg font-black mt-1 ${gameSettings.maintenanceMode ? 'text-[#DE5D53]' : 'text-[#557A46]'}`}>
            {gameSettings.maintenanceMode ? 'Đang Bảo Trì' : 'Đang Mở'}
          </div>
          <div className="text-[11px] font-bold text-[#6E6259] mt-0.5">
            Sàn đọc Bot: {gameSettings.respectReadingFloor ? 'BẬT' : 'TẮT'}
          </div>
        </div>
      </div>

      {/* Status Notice Banner */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-2xl border-2 border-[#3D352E] flex items-center gap-2 text-xs font-extrabold ${
            notice.type === 'ok' ? 'bg-[#EAF3E7] text-[#2C4F20]' : 'bg-[#FEE2E2] text-[#991B1B]'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Sub-tab Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'bot', label: 'Độ khó Bot (6 Rank)', icon: Bot },
            { id: 'leaderboard', label: 'Bảng xếp hạng & XP', icon: Trophy },
            { id: 'queue', label: 'Hàng chờ Trực tiếp', icon: Activity },
            { id: 'settings', label: 'Luật chơi & Bảo trì', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl border-2 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[2px_2px_0px_#3D352E] text-[#3D352E]'
                    : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E] text-[#5E5147]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button type="button" onClick={() => loadOverview(playerQuery)} disabled={loading} className={btnGhostCls}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: 6-RANK BOT DIFFICULTY TUNER                              */}
      {/* =================================================================== */}
      {subTab === 'bot' && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#3D352E]">Điều chỉnh Độ khó Bot theo 6 Hạng Rank</h3>
                <p className="text-xs font-bold text-[#6E6259]">
                  Thay đổi có hiệu lực ngay lập tức ở trận đấu kế tiếp mà không cần deploy lại Worker.
                  {meta.botProfilesUpdatedAt ? (
                    <span className="ml-1.5 text-[#557A46]">
                      (Cập nhật gần nhất: {new Date(meta.botProfilesUpdatedAt).toLocaleString('vi-VN')})
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBotProfiles(scaleProfiles(defaultProfiles, -0.08, 1.15))}
                  className={btnGhostCls}
                >
                  Thân thiện (-8% acc, chậm 15%)
                </button>
                <button
                  type="button"
                  onClick={() => setBotProfiles(scaleProfiles(defaultProfiles, 0, 1))}
                  className={btnGhostCls}
                >
                  Chuẩn HiVocab
                </button>
                <button
                  type="button"
                  onClick={() => setBotProfiles(scaleProfiles(defaultProfiles, 0.05, 0.88))}
                  className={btnGhostCls}
                >
                  Thử thách (+5% acc, nhanh 12%)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5D8CD]">
              <label className="inline-flex items-center gap-2.5 text-xs font-extrabold text-[#3D352E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(gameSettings.respectReadingFloor)}
                  onChange={(e) =>
                    setGameSettings((prev) => ({ ...prev, respectReadingFloor: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#557A46]"
                />
                <span>
                  Giữ sàn thời gian đọc cho người thật (cộng thêm thời gian đọc câu dài &amp; nghe audio, khuyến nghị BẬT)
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button type="button" onClick={handleResetBotDefaults} disabled={saving} className={btnGhostCls}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục mặc định</span>
                </button>
                <button type="button" onClick={handleSaveBotProfiles} disabled={saving} className={btnPrimaryCls}>
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Đang lưu...' : 'Lưu & Áp dụng ngay'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 6 Rank Cards */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {RANK_META.map((rank) => {
              const p = botProfiles[rank.id] || DEFAULT_BOT_PROFILES[rank.id];
              const sim = estimateBotMetrics(p, gameSettings.respectReadingFloor);
              const warn = monotonicityWarnings[rank.id];
              const accPct = Math.round((p.accuracy || 0.6) * 100);

              return (
                <div key={rank.id} className={`${cardCls} p-4 space-y-3`}>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E5D8CD]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="px-2.5 py-1 rounded-xl border-2 border-[#3D352E] text-xs font-black"
                        style={{ backgroundColor: rank.bg, color: rank.color }}
                      >
                        {rank.name}
                      </span>
                      <span className="text-[11px] font-bold text-[#6E6259]">{rank.sub}</span>
                    </div>

                    {/* Live Simulator Preview Pill */}
                    <div className="flex items-center gap-1.5 text-[10.5px] font-black">
                      <span className="px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/30 text-[#3D352E]">
                        TB {sim.avgQuizSec}s
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF3E7] border border-[#557A46]/40 text-[#2C4F20]">
                        Win người ~{sim.estHumanWinPct}%
                      </span>
                    </div>
                  </div>

                  {warn && (
                    <div className="px-3 py-1.5 rounded-xl bg-[#FEF3C7] border border-[#D97706] text-[11px] font-extrabold text-[#92400E] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Cảnh báo cân bằng: {warn}</span>
                    </div>
                  )}

                  {/* Accuracy Slider */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="text-[#5E5147]">Tỉ lệ trả lời đúng (Accuracy)</span>
                      <span className="text-[#3D352E] font-black">{accPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={95}
                      step={1}
                      value={accPct}
                      onChange={(e) => updateTierField(rank.id, 'accuracy', Number(e.target.value) / 100)}
                      className="w-full accent-[#557A46] cursor-pointer"
                    />
                  </div>

                  {/* Tactical Ulti & Power-up Sliders */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl px-2.5 py-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] font-black">
                        <span className="text-[#DE5D53]">⚡ Tung Ulti</span>
                        <span className="text-[#3D352E]">{Math.round((p.ultiChance ?? DEFAULT_BOT_PROFILES[rank.id].ultiChance) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={2}
                        value={Math.round((p.ultiChance ?? DEFAULT_BOT_PROFILES[rank.id].ultiChance) * 100)}
                        onChange={(e) => updateTierField(rank.id, 'ultiChance', Number(e.target.value) / 100)}
                        className="w-full accent-[#DE5D53] cursor-pointer"
                      />
                    </div>
                    <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl px-2.5 py-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] font-black">
                        <span className="text-[#2A7BA0]">🎯 Power-up</span>
                        <span className="text-[#3D352E]">{Math.round((p.powerupChance ?? DEFAULT_BOT_PROFILES[rank.id].powerupChance) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={2}
                        value={Math.round((p.powerupChance ?? DEFAULT_BOT_PROFILES[rank.id].powerupChance) * 100)}
                        onChange={(e) => updateTierField(rank.id, 'powerupChance', Number(e.target.value) / 100)}
                        className="w-full accent-[#2A7BA0] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Reaction Time Inputs (seconds for human-friendly editing) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-2.5 space-y-1.5">
                      <div className="text-[10.5px] font-black text-[#557A46] uppercase">Trắc nghiệm / Nghe (s)</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.1"
                          min="1.8"
                          max="9.0"
                          value={formatSec(p.minDelayMs)}
                          onChange={(e) => updateTierField(rank.id, 'minDelayMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                          title="Thời gian nhanh nhất (giây)"
                        />
                        <span className="text-xs font-black text-[#6E6259]">–</span>
                        <input
                          type="number"
                          step="0.1"
                          min="2.4"
                          max="10.0"
                          value={formatSec(p.maxDelayMs)}
                          onChange={(e) => updateTierField(rank.id, 'maxDelayMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                          title="Thời gian chậm nhất (giây)"
                        />
                      </div>
                    </div>

                    <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-2.5 space-y-1.5">
                      <div className="text-[10.5px] font-black text-[#557A46] uppercase">Đoán chữ (s)</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.2"
                          min="4.0"
                          max="16.0"
                          value={formatSec(p.wordDuelMinMs)}
                          onChange={(e) => updateTierField(rank.id, 'wordDuelMinMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                        />
                        <span className="text-xs font-black text-[#6E6259]">–</span>
                        <input
                          type="number"
                          step="0.2"
                          min="4.8"
                          max="17.5"
                          value={formatSec(p.wordDuelMaxMs)}
                          onChange={(e) => updateTierField(rank.id, 'wordDuelMaxMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                        />
                      </div>
                    </div>

                    <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-2.5 space-y-1.5">
                      <div className="text-[10.5px] font-black text-[#557A46] uppercase">Ghép cặp (s)</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.5"
                          min="8.5"
                          max="30.0"
                          value={formatSec(p.flashMatchMinMs)}
                          onChange={(e) => updateTierField(rank.id, 'flashMatchMinMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                        />
                        <span className="text-xs font-black text-[#6E6259]">–</span>
                        <input
                          type="number"
                          step="0.5"
                          min="9.7"
                          max="32.0"
                          value={formatSec(p.flashMatchMaxMs)}
                          onChange={(e) => updateTierField(rank.id, 'flashMatchMaxMs', Math.round(Number(e.target.value) * 1000))}
                          className="w-full bg-white border border-[#3D352E]/40 rounded-lg px-2 py-1 text-xs font-black text-center"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: LEADERBOARD & XP MODERATION                              */}
      {/* =================================================================== */}
      {subTab === 'leaderboard' && (
        <div className={`${cardCls} p-4 space-y-4`}>
          <form onSubmit={handleSearchPlayers} className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#3D352E]">Bảng Xếp Hạng Đấu Trường (Top 80)</h3>
              <p className="text-xs font-bold text-[#6E6259]">Tìm kiếm người chơi để điều chỉnh điểm Rank XP hoặc reset tài khoản test.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6E6259] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={playerQuery}
                  onChange={(e) => setPlayerQuery(e.target.value)}
                  placeholder="Tên hiển thị hoặc User ID..."
                  className="bg-white border-2 border-[#3D352E] rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold w-56"
                />
              </div>
              <button type="submit" className={btnPrimaryCls}>Tìm</button>
            </div>
          </form>

          {editingPlayer && (
            <div className="p-3.5 rounded-2xl bg-[#FDF4DC] border-2 border-[#3D352E] flex flex-wrap items-end gap-3">
              <div className="min-w-[140px]">
                <div className="text-[10px] font-black uppercase text-[#6E6259]">Đang sửa</div>
                <div className="text-sm font-black text-[#3D352E]">{editingPlayer.displayName}</div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-[#557A46] block">Rank XP</label>
                <input
                  type="number"
                  min={0}
                  max={500000}
                  value={editingPlayer.xp}
                  onChange={(e) => setEditingPlayer((prev) => ({ ...prev, xp: e.target.value }))}
                  className="w-28 bg-white border-2 border-[#3D352E] rounded-xl px-2.5 py-1 text-xs font-black"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-[#557A46] block">Thắng</label>
                <input
                  type="number"
                  min={0}
                  value={editingPlayer.wins}
                  onChange={(e) => setEditingPlayer((prev) => ({ ...prev, wins: e.target.value }))}
                  className="w-20 bg-white border-2 border-[#3D352E] rounded-xl px-2.5 py-1 text-xs font-black"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-[#557A46] block">Thua</label>
                <input
                  type="number"
                  min={0}
                  value={editingPlayer.losses}
                  onChange={(e) => setEditingPlayer((prev) => ({ ...prev, losses: e.target.value }))}
                  className="w-20 bg-white border-2 border-[#3D352E] rounded-xl px-2.5 py-1 text-xs font-black"
                />
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditingPlayer((prev) => ({ ...prev, xp: 0, winStreak: 0 }))}
                  className={btnGhostCls}
                >
                  Reset 0 XP
                </button>
                <button type="button" onClick={() => setEditingPlayer(null)} className={btnGhostCls}>Hủy</button>
                <button type="button" onClick={handleSavePlayerEdit} disabled={saving} className={btnPrimaryCls}>
                  Lưu
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-[#E5D8CD] text-[10.5px] font-black uppercase text-[#6E6259]">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Người chơi</th>
                  <th className="py-2 pr-3">Hạng Rank</th>
                  <th className="py-2 pr-3">EXP</th>
                  <th className="py-2 pr-3">Thắng / Thua</th>
                  <th className="py-2 pr-3">Chuỗi</th>
                  <th className="py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D8CD]/70 font-bold">
                {players.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#6E6259]">Chưa có dữ liệu người chơi.</td>
                  </tr>
                ) : (
                  players.map((pl) => (
                    <tr key={pl.userId} className="hover:bg-[#FAF5EB]/70">
                      <td className="py-2.5 pr-3 font-black text-[#6E6259]">{pl.rank}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-[#3D352E]">{pl.displayName}</div>
                        <div className="text-[10px] text-[#86756C] font-mono">{pl.userId.slice(0, 18)}…</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-black" style={{ color: pl.tierColor || '#3D352E' }}>
                          {pl.tierName}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-black">{pl.xp.toLocaleString('vi-VN')}</td>
                      <td className="py-2.5 pr-3">{pl.wins}W / {pl.losses}L</td>
                      <td className="py-2.5 pr-3">{pl.winStreak} (max {pl.bestWinStreak})</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingPlayer({
                              userId: pl.userId,
                              displayName: pl.displayName,
                              xp: pl.xp,
                              wins: pl.wins,
                              losses: pl.losses,
                              winStreak: pl.winStreak,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#FDF4DC] border border-[#3D352E] text-[11px] font-black cursor-pointer"
                        >
                          Chỉnh XP
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: LIVE QUEUE MONITOR                                       */}
      {/* =================================================================== */}
      {subTab === 'queue' && (
        <div className={`${cardCls} p-4 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#3D352E]">Hàng chờ Ghép trận Trực tiếp (MatchmakerDO)</h3>
              <p className="text-xs font-bold text-[#6E6259]">
                Theo dõi các phòng đang đợi đối thủ 1v1 và dọn nhanh hàng chờ nếu phát sinh kẹt phòng.
              </p>
            </div>
            <button type="button" onClick={handleFlushQueue} disabled={saving} className={btnGhostCls}>
              <Trash2 className="w-3.5 h-3.5 text-[#DE5D53]" />
              <span>Dọn hàng chờ kẹt</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-3">
              <div className="text-[10.5px] font-black uppercase text-[#557A46] mb-1.5">Theo Chế độ</div>
              {Object.keys(queueInfo.byMode || {}).length === 0 ? (
                <div className="text-xs font-bold text-[#6E6259]">Không có phòng nào đang chờ</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(queueInfo.byMode).map(([k, v]) => (
                    <span key={k} className="px-2.5 py-1 rounded-full bg-white border border-[#3D352E]/30 text-xs font-black">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-3">
              <div className="text-[10.5px] font-black uppercase text-[#557A46] mb-1.5">Theo Level</div>
              {Object.keys(queueInfo.byLevel || {}).length === 0 ? (
                <div className="text-xs font-bold text-[#6E6259]">Không có phòng nào đang chờ</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(queueInfo.byLevel).map(([k, v]) => (
                    <span key={k} className="px-2.5 py-1 rounded-full bg-white border border-[#3D352E]/30 text-xs font-black">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {(queueInfo.queue || []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-2 border-[#E5D8CD] text-[10.5px] font-black uppercase text-[#6E6259]">
                    <th className="py-2 pr-3">Mã phòng</th>
                    <th className="py-2 pr-3">Chế độ</th>
                    <th className="py-2 pr-3">Level</th>
                    <th className="py-2 pr-3">Host XP</th>
                    <th className="py-2">Đã chờ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5D8CD]/70 font-bold">
                  {queueInfo.queue.map((q) => (
                    <tr key={q.roomId}>
                      <td className="py-2 pr-3 font-mono font-black">{q.roomCode}</td>
                      <td className="py-2 pr-3">{q.mode}</td>
                      <td className="py-2 pr-3 uppercase">{q.levelId}</td>
                      <td className="py-2 pr-3">{q.hostXp} EXP</td>
                      <td className="py-2">{q.waitSeconds}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: MATCHMAKING RULES & MAINTENANCE                          */}
      {/* =================================================================== */}
      {subTab === 'settings' && (
        <div className={`${cardCls} p-4 space-y-4`}>
          <div>
            <h3 className="text-base font-black text-[#3D352E]">Luật ghép trận &amp; Chế độ Bảo trì</h3>
            <p className="text-xs font-bold text-[#6E6259]">
              Bật Bảo trì sẽ tạm chặn tạo trận 1v1 mới và hiển thị thông báo tới người chơi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-3 space-y-1.5">
              <label className="text-xs font-black text-[#3D352E] block">
                Thời gian chờ trước khi ghép chéo Level (giây)
              </label>
              <input
                type="number"
                min={2}
                max={30}
                step={1}
                value={Math.round((gameSettings.crossLevelRelaxMs || 6000) / 1000)}
                onChange={(e) =>
                  setGameSettings((prev) => ({
                    ...prev,
                    crossLevelRelaxMs: Math.max(2000, Math.min(30000, Math.round(Number(e.target.value) * 1000))),
                  }))
                }
                className="w-32 bg-white border-2 border-[#3D352E] rounded-xl px-3 py-1.5 text-xs font-black"
              />
              <p className="text-[11px] font-bold text-[#6E6259]">Mặc định: 6 giây.</p>
            </div>

            <div className="bg-[#FAF5EB] border border-[#E5D8CD] rounded-xl p-3 space-y-1.5">
              <label className="text-xs font-black text-[#3D352E] block">
                Thời gian chờ trước khi gợi ý Đấu với Bot (giây)
              </label>
              <input
                type="number"
                min={4}
                max={45}
                step={1}
                value={Math.round((gameSettings.botWaitMs || 12000) / 1000)}
                onChange={(e) =>
                  setGameSettings((prev) => ({
                    ...prev,
                    botWaitMs: Math.max(4000, Math.min(45000, Math.round(Number(e.target.value) * 1000))),
                  }))
                }
                className="w-32 bg-white border-2 border-[#3D352E] rounded-xl px-3 py-1.5 text-xs font-black"
              />
              <p className="text-[11px] font-bold text-[#6E6259]">Mặc định: 12 giây.</p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border-2 border-[#DE5D53]/50 bg-[#FEE2E2]/40 space-y-2.5">
            <label className="inline-flex items-center gap-2.5 text-xs font-black text-[#991B1B] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(gameSettings.maintenanceMode)}
                onChange={(e) =>
                  setGameSettings((prev) => ({ ...prev, maintenanceMode: e.target.checked }))
                }
                className="w-4 h-4 accent-[#DE5D53]"
              />
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Bật chế độ Bảo trì Đấu trường (chặn mở trận mới)</span>
            </label>
            <input
              type="text"
              maxLength={220}
              value={gameSettings.maintenanceMessage || ''}
              onChange={(e) =>
                setGameSettings((prev) => ({ ...prev, maintenanceMessage: e.target.value }))
              }
              placeholder="Thông báo bảo trì hiển thị cho người chơi..."
              className="w-full bg-white border-2 border-[#3D352E] rounded-xl px-3 py-2 text-xs font-bold"
            />
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={handleSaveGameSettings} disabled={saving} className={btnPrimaryCls}>
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Đang lưu...' : 'Lưu Cài Đặt'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
