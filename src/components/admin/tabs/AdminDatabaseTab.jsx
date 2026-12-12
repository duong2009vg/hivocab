// src/components/admin/tabs/AdminDatabaseTab.jsx
// Professional Supabase PostgreSQL & Storage Telemetry Dashboard for HiVocab Studio Admin.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { useToast } from '../../../context/ToastContext.jsx';
import {
  SUPABASE_PLAN_QUOTAS,
  formatBytes,
  formatCompactNumber,
  formatRelativeTimeVi,
  getQuotaStatus,
  loadSavedDbPlan,
  saveDbPlan,
} from '../../../utils/adminDbMetrics.js';

const COMPOSITION_COLORS = [
  'bg-[#4D6B53]',
  'bg-[#DE5D53]',
  'bg-[#D9822B]',
  'bg-[#5B7FA6]',
  'bg-[#8A6B94]',
  'bg-[#B8A895]',
  'bg-[#3D352E]',
];

export function AdminDatabaseTab() {
  const { showToast } = useToast();
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [planId, setPlanId] = useState(() => loadSavedDbPlan());
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('total_bytes'); // 'total_bytes' | 'live_rows' | 'index_bytes' | 'dead_rows'
  const [cleaningLogs, setCleaningLogs] = useState(false);

  const loadMetrics = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data, error: rpcErr } = await supabase.rpc('admin_get_database_metrics');
      if (rpcErr) throw rpcErr;
      setMetrics(data || null);
    } catch (err) {
      console.error('[AdminDatabaseTab] loadMetrics error:', err);
      setError(err?.message || 'Không thể đọc thông số Database Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const handlePlanChange = (nextId) => {
    setPlanId(saveDbPlan(nextId));
  };

  const handleCleanupLogs = async () => {
    if (
      !window.confirm(
        'Dọn các bản ghi system_error_logs cũ hơn 30 ngày và word_review_logs cũ hơn 180 ngày?'
      )
    ) {
      return;
    }
    setCleaningLogs(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('cleanup_old_database_logs', {
        p_error_log_days: 30,
        p_review_log_days: 180,
      });
      if (rpcErr) throw rpcErr;
      const errDel = Number(data?.errorLogsDeleted || 0);
      const revDel = Number(data?.reviewLogsDeleted || 0);
      showToast(
        `Đã dọn ${errDel} log lỗi và ${revDel} log ôn tập cũ.`,
        'success'
      );
      await loadMetrics({ silent: true });
    } catch (err) {
      console.error('[AdminDatabaseTab] cleanup error:', err);
      showToast(`Lỗi dọn log: ${err?.message || 'Thử lại sau'}`, 'error');
    } finally {
      setCleaningLogs(false);
    }
  };

  const plan = SUPABASE_PLAN_QUOTAS[planId] || SUPABASE_PLAN_QUOTAS.free;
  const db = metrics?.database || {};
  const conns = metrics?.connections || {};
  const perf = metrics?.performance || {};
  const storage = metrics?.storage || {};
  const schemas = Array.isArray(metrics?.schemas) ? metrics.schemas : [];
  const tables = Array.isArray(metrics?.tables) ? metrics.tables : [];
  const maintenance = metrics?.maintenance || {};

  const dbBytes = Number(db.size_bytes || 0);
  const dbPct = Math.min(100, Number(((dbBytes / plan.dbLimitBytes) * 100).toFixed(1)));
  const dbStatus = getQuotaStatus(dbPct);

  const storageBytes = Number(storage.total_bytes || 0);
  const storagePct = Math.min(100, Number(((storageBytes / plan.storageLimitBytes) * 100).toFixed(2)));
  const storageStatus = getQuotaStatus(storagePct);

  const connPct = Number(conns.usage_pct || 0);
  const connStatus = getQuotaStatus(connPct);

  const cacheHitPct = Number(perf.cache_hit_pct ?? 100);
  const cacheHealthy = cacheHitPct >= 95;

  // Build stacked storage composition segments (Top 5 tables + Other public + System/internal)
  const compositionSegments = useMemo(() => {
    if (!dbBytes) return [];
    const top5 = tables.slice(0, 5);
    const top5Sum = top5.reduce((s, t) => s + Number(t.total_bytes || 0), 0);
    const publicTotal = Number(db.public_total_bytes || top5Sum);
    const otherPublic = Math.max(0, publicTotal - top5Sum);
    const systemOverhead = Math.max(0, dbBytes - publicTotal);

    const raw = [
      ...top5.map((t) => ({ label: t.table_name, bytes: Number(t.total_bytes || 0) })),
      ...(otherPublic > 0 ? [{ label: 'Các bảng public khác', bytes: otherPublic }] : []),
      ...(systemOverhead > 0 ? [{ label: 'Hệ thống (pg_catalog, auth...)', bytes: systemOverhead }] : []),
    ];

    return raw
      .filter((item) => item.bytes > 0)
      .map((item, idx) => ({
        ...item,
        pct: Number(((item.bytes / dbBytes) * 100).toFixed(1)),
        colorClass: COMPOSITION_COLORS[idx % COMPOSITION_COLORS.length],
      }));
  }, [dbBytes, db.public_total_bytes, tables]);

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? tables.filter((t) => String(t.table_name || '').toLowerCase().includes(q))
      : [...tables];
    list.sort((a, b) => Number(b[sortBy] || 0) - Number(a[sortBy] || 0));
    return list;
  }, [tables, searchQuery, sortBy]);

  const maxTableBytes = Math.max(1, Number(tables[0]?.total_bytes || 1));

  if (loading && !metrics) {
    return (
      <div className="py-20 text-center space-y-3">
        <span className="material-symbols-outlined text-4xl text-[#86756C] animate-spin">
          progress_activity
        </span>
        <p className="text-sm font-black text-[#6E5D53]">Đang đo thông số Database Supabase...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in font-nunito text-[#3D352E]">
      {/* Top Executive Control Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px] text-[#3D352E]">database</span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-quicksand font-black text-base sm:text-lg text-[#3D352E]">
                Supabase PostgreSQL Telemetry
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-[#EAF3E7] text-[#355A3B] border border-[#8FB383]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#557A46] animate-pulse" />
                <span>PG {db.pg_version || '17'}</span>
              </span>
            </div>
            <p className="text-xs font-semibold text-[#86756C]">
              Đo realtime dung lượng, index, kết nối &amp; độ phình bảng · Cập nhật{' '}
              {formatRelativeTimeVi(metrics?.measured_at)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF5EB] border-2 border-[#3D352E]/20">
            {['free', 'pro'].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => handlePlanChange(id)}
                className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  planId === id
                    ? 'bg-[#3D352E] text-white shadow-2xs'
                    : 'text-[#6E5D53] hover:text-[#3D352E]'
                }`}
              >
                {id === 'free' ? 'Hạn mức Free (500 MB)' : 'Hạn mức Pro (8 GB)'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadMetrics()}
            disabled={loading}
            className="h-[38px] px-3.5 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4] text-[#3D352E] font-extrabold text-xs flex items-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            <span
              className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}
            >
              refresh
            </span>
            <span>Đo lại</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-[#FDECE8] border-2 border-[#DE5D53] text-xs font-bold text-[#A8321F]">
          {error}
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Database Size */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#86756C]">
                DUNG LƯỢNG DATABASE
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${dbStatus.badgeClass}`}
              >
                {dbStatus.label}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] tabular-nums">
                {formatBytes(dbBytes)}
              </span>
              <span className="text-xs font-bold text-[#86756C] tabular-nums">
                / {plan.dbLimitLabel}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-[#EFE7D6] border border-[#3D352E]/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${dbStatus.barClass}`}
                style={{ width: `${Math.max(2, dbPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E5D53] tabular-nums">
              <span>Đã dùng {dbPct}% hạn mức</span>
              <span>{db.table_count ?? 0} bảng public</span>
            </div>
          </div>
        </div>

        {/* KPI 2: Active Connections */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#86756C]">
                KẾT NỐI POSTGRES
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${connStatus.badgeClass}`}
              >
                {connPct}%
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] tabular-nums">
                {conns.total ?? 0}
              </span>
              <span className="text-xs font-bold text-[#86756C] tabular-nums">
                / {conns.max ?? 60} kết nối tối đa
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-[#EFE7D6] border border-[#3D352E]/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${connStatus.barClass}`}
                style={{ width: `${Math.max(3, Math.min(100, connPct))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E5D53] tabular-nums">
              <span>Đang chạy: {conns.active ?? 0}</span>
              <span>Nhàn rỗi: {conns.idle ?? 0}</span>
              <span>Treo TX: {conns.idle_in_transaction ?? 0}</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Cache & Index Efficiency */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#86756C]">
                HIỆU NĂNG BỘ NHỚ ĐỆM
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                  cacheHealthy
                    ? 'bg-[#EAF3E7] text-[#355A3B] border-[#8FB383]'
                    : 'bg-[#FFF5DC] text-[#8A4F0B] border-[#D9822B]'
                }`}
              >
                {cacheHealthy ? 'Tối ưu' : 'Đọc đĩa nhiều'}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] tabular-nums">
                {cacheHitPct}%
              </span>
              <span className="text-xs font-bold text-[#86756C] tabular-nums">
                Index hit {perf.index_hit_pct ?? 100}%
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#3D352E]/10 flex items-center justify-between text-[11px] font-semibold text-[#6E5D53] tabular-nums">
            <span>Commit: {formatCompactNumber(perf.xact_commit)}</span>
            <span>Rollback: {formatCompactNumber(perf.xact_rollback)}</span>
            <span>Deadlock: {perf.deadlocks ?? 0}</span>
          </div>
        </div>

        {/* KPI 4: Supabase Storage */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#86756C]">
                SUPABASE STORAGE
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${storageStatus.badgeClass}`}
              >
                {storage.file_count ?? 0} tệp
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] tabular-nums">
                {formatBytes(storageBytes)}
              </span>
              <span className="text-xs font-bold text-[#86756C] tabular-nums">
                / {plan.storageLimitLabel}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 rounded-full bg-[#EFE7D6] border border-[#3D352E]/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${storageStatus.barClass}`}
                style={{ width: `${storageBytes > 0 ? Math.max(2, storagePct) : 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E5D53] tabular-nums">
              <span>{(storage.buckets || []).length} bucket đang dùng</span>
              <span>Đã dùng {storagePct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Storage Composition Stacked Bar */}
      <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-[#DECDBB]">
          <div>
            <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
              Cơ cấu phân bổ bộ nhớ ({formatBytes(dbBytes)})
            </h3>
            <p className="text-[11.5px] font-semibold text-[#86756C]">
              Tỉ trọng các bảng lớn nhất và phần dữ liệu hệ thống PostgreSQL
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold tabular-nums">
            <span className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#DECDBB] text-[#3D352E]">
              Data: {formatBytes(db.public_data_bytes)}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#DECDBB] text-[#3D352E]">
              Index: {formatBytes(db.public_index_bytes)}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#DECDBB] text-[#3D352E]">
              TOAST: {formatBytes(db.public_toast_bytes)}
            </span>
          </div>
        </div>

        {/* Stacked Segment Bar */}
        <div className="h-4 rounded-full bg-[#EFE7D6] border border-[#3D352E]/25 overflow-hidden flex">
          {compositionSegments.map((seg) => (
            <div
              key={seg.label}
              className={`${seg.colorClass} h-full transition-all duration-500 border-r border-white/40 last:border-r-0`}
              style={{ width: `${Math.max(1.2, seg.pct)}%` }}
              title={`${seg.label}: ${formatBytes(seg.bytes)} (${seg.pct}%)`}
            />
          ))}
        </div>

        {/* Legend */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {compositionSegments.map((seg) => (
            <div
              key={seg.label}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#E6DAC7] text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.colorClass}`} />
                <span className="font-mono font-bold text-[#3D352E] truncate" title={seg.label}>
                  {seg.label}
                </span>
              </div>
              <span className="font-black text-[#6E5D53] shrink-0 tabular-nums">
                {formatBytes(seg.bytes)} <span className="opacity-70">({seg.pct}%)</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Full Sortable & Searchable Table Breakdown */}
      <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-dashed border-[#DECDBB]">
          <div>
            <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
              Chi tiết dung lượng &amp; hiệu năng từng bảng ({filteredTables.length}/{tables.length})
            </h3>
            <p className="text-[11.5px] font-semibold text-[#86756C]">
              Tổng {formatCompactNumber(db.total_live_rows)} dòng sống ·{' '}
              {formatCompactNumber(db.total_dead_rows)} dòng rác chờ Autovacuum
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <span className="material-symbols-outlined text-[16px] text-[#86756C] absolute left-2.5 top-1/2 -translate-y-1/2">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên bảng..."
                className="h-[34px] pl-8 pr-3 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/30 text-xs font-bold text-[#3D352E] placeholder-[#9B8B80] focus:outline-none focus:border-[#3D352E]"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/20">
              {[
                { key: 'total_bytes', label: 'Dung lượng' },
                { key: 'live_rows', label: 'Số dòng' },
                { key: 'index_bytes', label: 'Index' },
                { key: 'dead_rows', label: 'Dòng rác' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortBy(opt.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                    sortBy === opt.key
                      ? 'bg-[#3D352E] text-white'
                      : 'text-[#6E5D53] hover:text-[#3D352E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border-2 border-[#3D352E]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[#6E5D53] font-black text-[10.5px] uppercase tracking-wider">
                <th className="py-2.5 px-3">BẢNG (PUBLIC)</th>
                <th className="py-2.5 px-3">TỔNG DUNG LƯỢNG</th>
                <th className="py-2.5 px-3">DATA / INDEX / TOAST</th>
                <th className="py-2.5 px-3 text-right">DÒNG SỐNG</th>
                <th className="py-2.5 px-3 text-right">DÒNG RÁC</th>
                <th className="py-2.5 px-3 text-right">INDEX SCAN</th>
                <th className="py-2.5 px-3">VACUUM GẦN NHẤT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DECDBB]">
              {filteredTables.map((t) => {
                const barPct = Math.max(3, Math.round((Number(t.total_bytes || 0) / maxTableBytes) * 100));
                const liveRows = Number(t.live_rows || 0);
                const deadRows = Number(t.dead_rows || 0);
                const bloatPct = Number(t.bloat_pct || 0);
                const idxPct = t.idx_usage_pct != null ? Number(t.idx_usage_pct) : null;
                const highBloat = deadRows >= 100 && bloatPct >= 20;
                const lowIndexOnBigTable = liveRows >= 500 && idxPct !== null && idxPct < 50;

                return (
                  <tr key={t.table_name} className="hover:bg-[#FAF5EB]/55 transition-colors">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-[#3D352E]">{t.table_name}</span>
                        {highBloat && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-[#FFF5DC] text-[#8A4F0B] border border-[#D9822B]/50"
                            title="Số dòng rác cao — Postgres Autovacuum sẽ dọn định kỳ"
                          >
                            Rác {bloatPct}%
                          </span>
                        )}
                        {lowIndexOnBigTable && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[9.5px] font-black bg-[#FDECE8] text-[#A8321F] border border-[#DE5D53]/50"
                            title="Bảng lớn nhưng tỉ lệ quét bằng Index thấp"
                          >
                            Thiếu Index
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 min-w-[140px]">
                      <div className="space-y-1">
                        <span className="font-black text-[#3D352E] tabular-nums">
                          {formatBytes(t.total_bytes)}
                        </span>
                        <div className="h-1.5 w-28 rounded-full bg-[#EFE7D6] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4D6B53]"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#6E5D53] tabular-nums whitespace-nowrap">
                      {formatBytes(t.data_bytes)} / {formatBytes(t.index_bytes)} /{' '}
                      {formatBytes(t.toast_bytes)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-black text-[#3D352E] tabular-nums">
                      {liveRows.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <span
                        className={`font-bold ${
                          highBloat ? 'text-[#B45309] font-black' : 'text-[#6E5D53]'
                        }`}
                      >
                        {deadRows.toLocaleString('vi-VN')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {idxPct === null ? (
                        <span className="text-[#9B8B80]">—</span>
                      ) : (
                        <span
                          className={`font-black ${
                            lowIndexOnBigTable
                              ? 'text-[#A8321F]'
                              : idxPct >= 80
                              ? 'text-[#355A3B]'
                              : 'text-[#6E5D53]'
                          }`}
                        >
                          {idxPct}%
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] font-semibold text-[#6E5D53] whitespace-nowrap">
                      {formatRelativeTimeVi(t.last_vacuum_at || t.last_analyze_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2-Column Panel: Schemas & Maintenance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Schemas & Storage Buckets */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
          <div className="pb-3 border-b-2 border-dashed border-[#DECDBB]">
            <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
              Phân bổ theo Schema &amp; Storage Bucket
            </h3>
            <p className="text-[11px] font-semibold text-[#86756C]">
              Bao gồm schema ứng dụng và các schema nội bộ của Supabase
            </p>
          </div>

          <div className="space-y-2">
            {schemas.map((s) => (
              <div
                key={s.schema_name}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#E6DAC7] text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-black text-[#3D352E]">{s.schema_name}</span>
                  <span className="text-[10.5px] font-bold text-[#86756C]">
                    ({s.table_count} bảng)
                  </span>
                </div>
                <span className="font-black text-[#3D352E] tabular-nums">
                  {formatBytes(s.total_bytes)}
                </span>
              </div>
            ))}
          </div>

          {(storage.buckets || []).length > 0 && (
            <div className="pt-2 border-t border-[#E6DAC7] space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase text-[#86756C]">
                Storage Buckets
              </div>
              {storage.buckets.map((b) => (
                <div
                  key={b.bucket_id}
                  className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#FAF5EB] text-xs"
                >
                  <span className="font-mono font-bold text-[#3D352E]">
                    {b.bucket_id} ({b.file_count} tệp)
                  </span>
                  <span className="font-black tabular-nums">{formatBytes(b.size_bytes)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Maintenance & Cleanup */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="pb-3 border-b-2 border-dashed border-[#DECDBB]">
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
                Bảo trì &amp; Dọn dẹp Log Database
              </h3>
              <p className="text-[11px] font-semibold text-[#86756C]">
                Theo dõi các bảng log tăng trưởng theo thời gian và dọn rác an toàn
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECDBB]">
                <div className="text-[10.5px] font-extrabold text-[#86756C]">LOG ÔN TẬP (FSRS)</div>
                <div className="font-quicksand font-black text-lg text-[#3D352E] tabular-nums mt-0.5">
                  {Number(maintenance.word_review_logs_count || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10.5px] font-semibold text-[#6E5D53]">word_review_logs</div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECDBB]">
                <div className="text-[10.5px] font-extrabold text-[#86756C]">LOG LỖI HỆ THỐNG</div>
                <div className="font-quicksand font-black text-lg text-[#3D352E] tabular-nums mt-0.5">
                  {Number(maintenance.system_error_logs_count || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10.5px] font-semibold text-[#6E5D53]">system_error_logs</div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECDBB]">
                <div className="text-[10.5px] font-extrabold text-[#86756C]">CACHE TỪ ĐIỂN AI</div>
                <div className="font-quicksand font-black text-lg text-[#3D352E] tabular-nums mt-0.5">
                  {Number(maintenance.dictionary_ai_cache_count || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10.5px] font-semibold text-[#6E5D53]">dictionary_ai_cache</div>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF5EB] border border-[#DECDBB]">
                <div className="text-[10.5px] font-extrabold text-[#86756C]">BÁO LỖI HỌC VIÊN</div>
                <div className="font-quicksand font-black text-lg text-[#3D352E] tabular-nums mt-0.5">
                  {Number(maintenance.user_bug_reports_count || 0).toLocaleString('vi-VN')}
                </div>
                <div className="text-[10.5px] font-semibold text-[#6E5D53]">user_bug_reports</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCleanupLogs}
              disabled={cleaningLogs}
              className="w-full h-[40px] px-4 rounded-xl bg-[#3D352E] hover:bg-[#2B2520] text-white font-black text-xs flex items-center justify-center gap-2 border-2 border-[#3D352E] shadow-[2px_2.5px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[17px]">cleaning_services</span>
              <span>
                {cleaningLogs
                  ? 'Đang dọn log cũ...'
                  : 'Dọn log lỗi (>30 ngày) & log ôn tập (>180 ngày)'}
              </span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#FFFDF9] border border-[#E6DAC7] text-[11px] font-semibold text-[#6E5D53] leading-relaxed">
            <strong className="font-black text-[#3D352E]">Lưu ý hạ tầng:</strong> Các chỉ số CPU%, RAM
            máy chủ, Disk IOPS và Egress băng thông tháng thuộc tầng hạ tầng Supabase — xem thêm trực
            tiếp trên Supabase Dashboard khi cần đối chiếu tải đỉnh.
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminDatabaseTab;
