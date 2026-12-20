// src/components/admin/modals/DatabaseHealthModal.jsx
// Compact executive pop-up for quick Supabase DB storage & health inspection from Admin Overview.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  SUPABASE_PLAN_QUOTAS,
  formatBytes,
  formatCompactNumber,
  formatRelativeTimeVi,
  getQuotaStatus,
  loadSavedDbPlan,
  saveDbPlan,
} from '../../../utils/adminDbMetrics.js';

export function DatabaseHealthModal({
  isOpen,
  onClose,
  metrics,
  loading = false,
  error = '',
  onRefresh,
  onOpenFullTab,
}) {
  const [planId, setPlanId] = useState(() => loadSavedDbPlan());

  useEffect(() => {
    if (!isOpen) return undefined;
    setPlanId(loadSavedDbPlan());
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const plan = SUPABASE_PLAN_QUOTAS[planId] || SUPABASE_PLAN_QUOTAS.free;
  const db = metrics?.database || {};
  const conns = metrics?.connections || {};
  const perf = metrics?.performance || {};
  const storage = metrics?.storage || {};
  const tables = Array.isArray(metrics?.tables) ? metrics.tables : [];

  const dbBytes = Number(db.size_bytes || 0);
  const dbPct = Math.min(100, Number(((dbBytes / plan.dbLimitBytes) * 100).toFixed(1)));
  const dbStatus = getQuotaStatus(dbPct);
  const topTables = tables.slice(0, 5);
  const maxTableBytes = Math.max(1, Number(topTables[0]?.total_bytes || 1));

  const handlePlanChange = (nextPlan) => {
    setPlanId(saveDbPlan(nextPlan));
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-[#2E2823]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-db-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col bg-[#FFFDF9] border-t-2 sm:border-2 border-[#3D352E] rounded-t-3xl sm:rounded-3xl shadow-[4px_5px_0px_#3D352E] overflow-hidden animate-in fade-in zoom-in-95 duration-150 font-nunito text-[#3D352E]">
        {/* Header */}
        <div className="px-5 py-4 border-b-2 border-[#3D352E]/15 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px] text-[#3D352E]">database</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  id="admin-db-modal-title"
                  className="font-quicksand font-black text-base text-[#3D352E] truncate"
                >
                  Bộ nhớ Database Supabase
                </h3>
                {db.pg_version && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FAF5EB] text-[#6E5D53] border border-[#3D352E]/20">
                    PG {db.pg_version}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-[#86756C]">
                {metrics?.measured_at
                  ? `Cập nhật: ${formatRelativeTimeVi(metrics.measured_at)}`
                  : 'Đang lấy thông số realtime từ PostgreSQL'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Làm mới thông số"
              className="w-8 h-8 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4] border border-[#3D352E]/30 flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
            >
              <span
                className={`material-symbols-outlined text-[18px] text-[#3D352E] ${
                  loading ? 'animate-spin' : ''
                }`}
              >
                refresh
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng pop-up"
              className="w-8 h-8 rounded-xl bg-[#FDECE8] hover:bg-[#fad5cc] border border-[#3D352E] flex items-center justify-center cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[18px] text-[#3D352E]">close</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {error ? (
            <div className="p-4 rounded-2xl bg-[#FDECE8] border border-[#DE5D53] text-xs font-bold text-[#A8321F] space-y-2">
              <p>Không thể tải thông số Database: {error}</p>
              <button
                type="button"
                onClick={onRefresh}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#3D352E] text-[#3D352E] text-xs font-black cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : !metrics && loading ? (
            <div className="py-10 text-center space-y-2">
              <span className="material-symbols-outlined text-3xl text-[#86756C] animate-spin">
                progress_activity
              </span>
              <p className="text-xs font-bold text-[#86756C]">Đang đo bộ nhớ PostgreSQL...</p>
            </div>
          ) : (
            <>
              {/* Storage Quota Hero Card */}
              <div className="p-4 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_2.5px_0px_#3D352E] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#86756C]">
                      Tổng dung lượng Database
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="font-quicksand font-black text-2xl text-[#3D352E] tabular-nums">
                        {formatBytes(dbBytes)}
                      </span>
                      <span className="text-xs font-bold text-[#86756C] tabular-nums">
                        / {plan.dbLimitLabel} ({dbPct}%)
                      </span>
                    </div>
                  </div>

                  {/* Plan Quota Switcher */}
                  <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/20">
                    {['free', 'pro'].map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handlePlanChange(id)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer ${
                          planId === id
                            ? 'bg-[#3D352E] text-white'
                            : 'text-[#6E5D53] hover:text-[#3D352E]'
                        }`}
                      >
                        {id === 'free' ? 'Free · 500MB' : 'Pro · 8GB'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="h-2.5 rounded-full bg-[#EFE7D6] border border-[#3D352E]/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${dbStatus.barClass}`}
                    style={{ width: `${Math.max(2, dbPct)}%` }}
                  />
                </div>

                {/* Data / Index / TOAST split */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] font-bold text-[#6E5D53] tabular-nums">
                  <span>Dữ liệu: {formatBytes(db.public_data_bytes)}</span>
                  <span>Index: {formatBytes(db.public_index_bytes)}</span>
                  <span>TOAST: {formatBytes(db.public_toast_bytes)}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${dbStatus.badgeClass}`}
                  >
                    {dbStatus.label}
                  </span>
                </div>
              </div>

              {/* 3 Compact Telemetry Pills */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#FAF5EB] border border-[#DECDBB] space-y-0.5">
                  <div className="text-[10px] font-extrabold uppercase text-[#86756C]">Kết nối</div>
                  <div className="font-quicksand font-black text-base text-[#3D352E] tabular-nums">
                    {conns.total ?? 0}
                    <span className="text-xs font-bold text-[#86756C]">/{conns.max ?? 60}</span>
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#6E5D53]">
                    {conns.active ?? 0} đang chạy
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#FAF5EB] border border-[#DECDBB] space-y-0.5">
                  <div className="text-[10px] font-extrabold uppercase text-[#86756C]">Cache Hit</div>
                  <div className="font-quicksand font-black text-base text-[#3D352E] tabular-nums">
                    {perf.cache_hit_pct ?? 100}%
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#6E5D53]">
                    Index {perf.index_hit_pct ?? 100}%
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-[#FAF5EB] border border-[#DECDBB] space-y-0.5">
                  <div className="text-[10px] font-extrabold uppercase text-[#86756C]">Storage</div>
                  <div className="font-quicksand font-black text-base text-[#3D352E] tabular-nums">
                    {formatBytes(storage.total_bytes)}
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#6E5D53]">
                    {storage.file_count ?? 0} tệp tin
                  </div>
                </div>
              </div>

              {/* Top 5 Tables */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-quicksand font-black text-[#3D352E]">
                    Top 5 bảng chiếm bộ nhớ nhiều nhất
                  </span>
                  <span className="text-[11px] font-bold text-[#86756C] tabular-nums">
                    {db.table_count ?? tables.length} bảng · {formatCompactNumber(db.total_live_rows)} dòng
                  </span>
                </div>

                <div className="rounded-2xl border border-[#DECDBB] bg-white divide-y divide-[#EFE6D6] overflow-hidden">
                  {topTables.map((t) => {
                    const relPct = Math.max(4, Math.round((Number(t.total_bytes || 0) / maxTableBytes) * 100));
                    return (
                      <div key={t.table_name} className="px-3.5 py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-black text-[#3D352E] truncate">
                            {t.table_name}
                          </span>
                          <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                            <span className="text-[11px] font-semibold text-[#86756C]">
                              {formatCompactNumber(t.live_rows)} dòng
                            </span>
                            <span className="font-black text-[#3D352E] min-w-[58px] text-right">
                              {formatBytes(t.total_bytes)}
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F3ECE0] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#4D6B53]"
                            style={{ width: `${relPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#DECDBB] bg-[#FAF5EB] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4E3B4]/40 border border-[#3D352E]/30 text-xs font-extrabold text-[#3D352E] cursor-pointer"
          >
            Đóng
          </button>

          <button
            type="button"
            onClick={() => {
              onClose?.();
              onOpenFullTab?.();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3D352E] hover:bg-[#2B2520] text-white text-xs font-black border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span>Mở tab Bộ nhớ &amp; Database</span>
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DatabaseHealthModal;
