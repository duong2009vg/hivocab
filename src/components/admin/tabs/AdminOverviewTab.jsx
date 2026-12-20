// src/components/admin/tabs/AdminOverviewTab.jsx
// Studio Overview Dashboard with Realtime Metrics, Plan Breakdown, Quick DB Health Pop-up & Navigation
import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import DatabaseHealthModal from '../modals/DatabaseHealthModal.jsx';
import {
  SUPABASE_PLAN_QUOTAS,
  formatBytes,
  getQuotaStatus,
  loadSavedDbPlan,
} from '../../../utils/adminDbMetrics.js';

export function AdminOverviewTab({
  stats,
  orders = [],
  onSwitchTab,
}) {
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [dbMetrics, setDbMetrics] = useState(null);
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState('');

  const fetchDbMetrics = useCallback(async () => {
    setDbLoading(true);
    setDbError('');
    try {
      const { data, error } = await supabase.rpc('admin_get_database_metrics');
      if (error) throw error;
      setDbMetrics(data || null);
    } catch (err) {
      setDbError(err?.message || 'Không thể đo bộ nhớ Database.');
    } finally {
      setDbLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDbMetrics();
  }, [fetchDbMetrics]);

  const savedPlan = SUPABASE_PLAN_QUOTAS[loadSavedDbPlan()] || SUPABASE_PLAN_QUOTAS.free;
  const dbBytes = Number(dbMetrics?.database?.size_bytes || 0);
  const dbPct = dbBytes > 0 ? Math.min(100, Number(((dbBytes / savedPlan.dbLimitBytes) * 100).toFixed(1))) : 0;
  const dbStatus = getQuotaStatus(dbPct);
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
  };

  // 4 Unified KPI cards following Evondev single-color hierarchy (no rainbow cards)
  const kpis = [
    {
      title: 'TỔNG HỌC VIÊN',
      value: (stats.totalUsers || 0).toLocaleString(),
      subtitle: 'Tổng tài khoản trong hệ thống',
      icon: 'group',
      tab: 'users',
    },
    {
      title: 'HỘI VIÊN TRẢ PHÍ ACTIVE',
      value: (stats.activePro || 0).toLocaleString(),
      subtitle: `${stats.activeProOnly || 0} Pro · ${stats.activePremium || 0} Premium · ${stats.lifetimePro || 0} Trọn đời`,
      icon: 'card_giftcard',
      tab: 'subscriptions',
    },
    {
      title: 'TỔNG DOANH THU',
      value: formatCurrency(stats.totalRevenue),
      subtitle: `${stats.paidOrdersCount || 0} đơn hàng PayOS thành công`,
      icon: 'payments',
      tab: 'orders',
    },
    {
      title: 'HỌC LIỆU TRỌNG TÂM',
      value: `${stats.thptExamsCount == null ? '—' : stats.thptExamsCount} Đề / ${stats.readingsCount == null ? '—' : stats.readingsCount} Bài`,
      subtitle: `${stats.totalWords == null ? '—' : stats.totalWords.toLocaleString()} từ vựng trong hệ thống`,
      icon: 'school',
      tab: 'thpt',
    },
  ];

  const planBreakdown = [
    { label: 'Gói 1 Tháng (Pro 25k / Prem 69k)', count: stats.plan1m || 0, price: '25k / 69k', icon: 'looks_one' },
    { label: 'Gói 3 Tháng (Pro 65k / Prem 179k)', count: stats.plan3m || 0, price: '65k / 179k', icon: 'looks_3' },
    { label: 'Gói 6 Tháng (Pro 119k / Prem 329k)', count: stats.plan6m || 0, price: '119k / 329k', icon: 'looks_6' },
    { label: 'Gói 1 Năm (Pro 199k / Prem 549k)', count: stats.plan1y || 0, price: '199k / 549k', icon: 'event' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 4-Metric Unified KPI Cards (No Rainbow - Studio Standard) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map((kpi) => {
          return (
            <div
              key={kpi.title}
              onClick={() => onSwitchTab?.(kpi.tab)}
              className="p-3.5 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-2">
                  <span className="text-[10px] sm:text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider leading-tight">
                    {kpi.title}
                  </span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/30 flex items-center justify-center text-sm shadow-2xs group-hover:scale-105 transition-transform shrink-0">
                    <span className="material-symbols-outlined text-[16px] sm:text-[17px] text-[#3D352E]">{kpi.icon}</span>
                  </div>
                </div>
                <div className="font-quicksand font-black text-lg sm:text-2xl lg:text-3xl text-[#3D352E] tracking-tight mb-1 tabular-nums break-words">
                  {kpi.value}
                </div>
              </div>
              <p className="text-[11px] sm:text-[11.5px] font-semibold text-[#6E5D53] border-t border-[#3D352E]/10 pt-2 mt-2 line-clamp-2">
                {kpi.subtitle}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick Action Toolbar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2">
          <span className="text-base">⚡</span>
          <span className="font-quicksand font-black text-xs sm:text-sm text-[#3D352E]">Lối tắt nghiệp vụ:</span>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onSwitchTab?.('subscriptions')}
            className="min-h-[40px] sm:min-h-0 sm:h-[36px] px-3 sm:px-3.5 rounded-xl bg-[#DE5D53] hover:bg-[#C84F45] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span>🎁</span>
            <span className="truncate">Tặng PRO / Prem</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab?.('gating')}
            className="min-h-[40px] sm:min-h-0 sm:h-[36px] px-3 sm:px-3.5 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#3D352E] font-extrabold text-xs flex items-center justify-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span>🔒</span>
            <span className="truncate">Khóa học liệu</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab?.('thpt')}
            className="min-h-[40px] sm:min-h-0 sm:h-[36px] px-3 sm:px-3.5 rounded-xl bg-[#557A46] hover:bg-[#476739] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span>✏️</span>
            <span className="truncate">Soạn đề THPT</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab?.('reports')}
            className="min-h-[40px] sm:min-h-0 sm:h-[36px] px-3 sm:px-3.5 rounded-xl bg-white hover:bg-[#FAF5EB] text-[#3D352E] font-extrabold text-xs flex items-center justify-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
          >
            <span>🐞</span>
            <span className="truncate">Báo lỗi ({stats.pendingReportsCount || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDbModalOpen(true);
              if (!dbMetrics && !dbLoading) fetchDbMetrics();
            }}
            className="col-span-2 sm:col-span-1 min-h-[40px] sm:min-h-0 sm:h-[36px] px-3.5 rounded-xl bg-[#FAF5EB] hover:bg-[#F4E3B4] text-[#3D352E] font-extrabold text-xs flex items-center justify-center gap-1.5 border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer tabular-nums"
            title="Mở nhanh pop-up kiểm tra bộ nhớ & hiệu năng Database Supabase"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${dbStatus.dotClass}`} />
            <span className="material-symbols-outlined text-[16px] text-[#3D352E]">database</span>
            <span>
              {dbBytes > 0
                ? `DB: ${formatBytes(dbBytes)} / ${savedPlan.dbLimitLabel}`
                : dbLoading
                ? 'Đang đo DB...'
                : 'Bộ nhớ DB'}
            </span>
          </button>
        </div>
      </div>

      {/* Grid: Plan Breakdown & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 1 Col: Subscription Plan Breakdown */}
        <div className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[#DECDBB]">
            <div>
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">Phân bố Gói Hội viên</h3>
              <p className="text-[11px] font-semibold text-[#86756C]">Hội viên đang có hiệu lực</p>
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#EAF3E7] text-[#557A46] border border-[#8FB383] tabular-nums">
              {stats.activeProOnly || 0} Pro · {stats.activePremium || 0} Prem
            </span>
          </div>

          <div className="space-y-2.5">
            {planBreakdown.map((p) => {
              const percentage = stats.activePro > 0 ? Math.round((p.count / stats.activePro) * 100) : 0;

              return (
                <div key={p.label} className="p-2.5 rounded-xl bg-[#FFFDF9] border border-[#3D352E]/15 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-white border border-[#3D352E] text-[#3D352E] flex items-center justify-center font-bold shadow-2xs">
                        <span className="material-symbols-outlined text-[15px]">{p.icon}</span>
                      </div>
                      <div>
                        <p className="text-xs font-black text-[#3D352E]">{p.label}</p>
                        <p className="text-[10px] font-bold text-[#86756C]">{p.price}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-black text-[#DE5D53] tabular-nums">{p.count}</span>
                      <p className="text-[10px] font-bold text-[#86756C]">{percentage}%</p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 rounded-full bg-[#F1EBD9] border border-[#3D352E]/20 overflow-hidden">
                    <div
                      className="h-full bg-[#DE5D53] rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, percentage)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 2 Cols: Recent Transactions */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[#DECDBB]">
            <div>
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">Giao dịch Gần đây</h3>
              <p className="text-[11px] font-semibold text-[#86756C]">Đơn hàng PayOS & kích hoạt thủ công</p>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab?.('orders')}
              className="text-xs font-black text-[#DE5D53] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem tất cả</span>
              <span>➔</span>
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="py-12 text-center text-[#86756C] text-xs font-bold">
              Chưa có giao dịch phát sinh gần đây.
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-dashed divide-[#DECDBB] rounded-xl border border-[#DECDBB] bg-[#FFFDF9] overflow-hidden">
                {orders.slice(0, 6).map((order) => (
                  <div key={order.id} className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-black text-xs text-[#3D352E]">#{order.order_code}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          order.status === 'PAID'
                            ? 'bg-[#EAF3E7] text-[#557A46] border-[#8FB383]'
                            : 'bg-[#FEF3D6] text-[#B45309] border-[#ECA43B]'
                        }`}
                      >
                        {order.status === 'PAID' ? 'ĐÃ THANH TOÁN' : 'CHỜ THANH TOÁN'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#3D352E] truncate">{order.user_email || 'Ẩn danh'}</p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-black ${
                          String(order.plan_id || '').toLowerCase().startsWith('premium')
                            ? 'bg-[#F3E8FF] border-[#A855F7] text-[#6B21A8]'
                            : 'bg-[#FAF5EB] border-[#3D352E]/20 text-[#3D352E]'
                        }`}
                      >
                        {order.plan_id}
                      </span>
                      <span className="font-black text-[#3D352E] tabular-nums">
                        {order.amount ? formatCurrency(order.amount) : '0đ (Tặng)'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border-2 border-[#3D352E]">
                <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[#6E5D53] font-black text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">MÃ ĐƠN</th>
                    <th className="py-2.5 px-3">HỌC VIÊN</th>
                    <th className="py-2.5 px-3">GÓI</th>
                    <th className="py-2.5 px-3">SỐ TIỀN</th>
                    <th className="py-2.5 px-3">TRẠNG THÁI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DECDBB]">
                  {orders.slice(0, 6).map((order) => (
                    <tr key={order.id} className="hover:bg-[#FAF5EB]/50 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-black text-[#3D352E]">
                        #{order.order_code}
                      </td>
                      <td className="py-2.5 px-3 max-w-[160px] truncate text-[#3D352E] font-bold" title={order.user_email}>
                        {order.user_email || 'Ẩn danh'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#6E5D53]">
                        <span
                          className={`px-2 py-0.5 rounded-lg border text-[11px] font-black ${
                            String(order.plan_id || '').toLowerCase().startsWith('premium')
                              ? 'bg-[#F3E8FF] border-[#A855F7] text-[#6B21A8]'
                              : 'bg-[#FAF5EB] border-[#3D352E]/20 text-[#3D352E]'
                          }`}
                        >
                          {order.plan_id}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-black text-[#3D352E] tabular-nums">
                        {order.amount ? formatCurrency(order.amount) : '0đ (Tặng)'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                            order.status === 'PAID'
                              ? 'bg-[#EAF3E7] text-[#557A46] border-[#8FB383]'
                              : 'bg-[#FEF3D6] text-[#B45309] border-[#ECA43B]'
                          }`}
                        >
                          {order.status === 'PAID' ? 'ĐÃ THANH TOÁN' : 'CHỜ THANH TOÁN'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      </div>
      <DatabaseHealthModal
        isOpen={dbModalOpen}
        onClose={() => setDbModalOpen(false)}
        metrics={dbMetrics}
        loading={dbLoading}
        error={dbError}
        onRefresh={fetchDbMetrics}
        onOpenFullTab={() => onSwitchTab?.('database')}
      />
    </div>
  );
}

export default AdminOverviewTab;
