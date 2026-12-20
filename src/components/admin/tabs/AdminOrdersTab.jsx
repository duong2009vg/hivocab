// src/components/admin/tabs/AdminOrdersTab.jsx
// Revenue Management & PayOS Order Inspection with Manual Sync & Approval
import React, { useState, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { useToast } from '../../../context/ToastContext.jsx';
import { getPlanDisplayName } from '../../../config/plans.js';

const GIFT_PAYMENT_METHODS = new Set([
  'MANUAL_GIFT',
  'MANUAL_GIFT_BULK',
  'TELEGRAM_ADMIN_GIFT',
  'PROMO_SOCIAL_CLAIM',
  'ADMIN_BULK_GRANT',
]);

function isGiftOrder(order) {
  if (!order) return false;
  if (GIFT_PAYMENT_METHODS.has(order.payment_method)) return true;
  return order.status === 'PAID' && Number(order.amount) === 0;
}

export function AdminOrdersTab({ orders = [], onRefresh }) {
  const { showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PAID' | 'PENDING' | 'MANUAL_GIFT'
  const [tierFilter, setTierFilter] = useState('ALL'); // 'ALL' | 'PRO' | 'PREMIUM' | 'LIFETIME'
  const [processingOrderId, setProcessingOrderId] = useState(null);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
  };

  const formatDate = (isoStr) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const planIdLower = String(o.plan_id || '').toLowerCase();
      const matchSearch =
        String(o.order_code || '').includes(searchTerm.trim()) ||
        String(o.user_email || '').toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
        planIdLower.includes(searchTerm.toLowerCase().trim());

      let matchStatus = true;
      if (statusFilter === 'PAID') matchStatus = o.status === 'PAID' && !isGiftOrder(o);
      else if (statusFilter === 'PENDING') matchStatus = o.status === 'PENDING';
      else if (statusFilter === 'MANUAL_GIFT') matchStatus = isGiftOrder(o);

      let matchTier = true;
      if (tierFilter === 'PREMIUM') matchTier = planIdLower.startsWith('premium');
      else if (tierFilter === 'PRO') matchTier = planIdLower.startsWith('pro') && planIdLower !== 'pro_lifetime';
      else if (tierFilter === 'LIFETIME') matchTier = planIdLower === 'pro_lifetime' || planIdLower === 'lifetime';

      return matchSearch && matchStatus && matchTier;
    });
  }, [orders, searchTerm, statusFilter, tierFilter]);

  // Aggregate metrics
  const totalRevenue = useMemo(() => {
    return orders
      .filter((o) => o.status === 'PAID')
      .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  }, [orders]);

  const paidCount = orders.filter((o) => o.status === 'PAID').length;
  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;

  // Manual activate pending order
  const handleApprovePending = async (order) => {
    const planLabel = getPlanDisplayName(order.plan_id);
    if (!window.confirm(`Xác nhận đánh dấu đơn hàng #${order.order_code} là ĐÃ THANH TOÁN và kích hoạt gói ${planLabel} cho học viên ${order.user_email}?`)) {
      return;
    }

    setProcessingOrderId(order.id);
    try {
      const now = new Date();
      // 1. Mark order as PAID
      const { error: ordErr } = await supabase
        .from('orders')
        .update({
          status: 'PAID',
          payment_time: now.toISOString(),
          updated_at: now.toISOString(),
        })
        .eq('id', order.id);

      if (ordErr) throw ordErr;

      // 2. Activate PRO / PREMIUM on user's profile
      if (order.user_id) {
        const PLAN_DAYS = {
          pro_1m: 30,
          pro_3m: 90,
          pro_6m: 180,
          pro_1y: 365,
          premium_1m: 30,
          premium_3m: 90,
          premium_6m: 180,
          premium_1y: 365,
          pro_lifetime: 36500,
        };
        const days = PLAN_DAYS[order.plan_id] || 30;
        const isLifetime = order.plan_id === 'pro_lifetime' || order.plan_id === 'lifetime';
        const isPremiumPlan = String(order.plan_id || '').toLowerCase().startsWith('premium');

        // Check current profile expiry to extend if active
        const { data: prof } = await supabase
          .from('profiles')
          .select('subscription_expires_at')
          .eq('id', order.user_id)
          .maybeSingle();

        const currentExp = prof?.subscription_expires_at ? new Date(prof.subscription_expires_at) : null;
        const baseTime = (currentExp && currentExp > now) ? currentExp.getTime() : now.getTime();
        const newExpiresAt = isLifetime ? null : new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();

        await supabase
          .from('profiles')
          .update({
            tier: isLifetime ? 'lifetime' : isPremiumPlan ? 'premium' : 'pro',
            subscription_plan: order.plan_id,
            subscription_status: 'active',
            subscription_started_at: now.toISOString(),
            subscription_expires_at: newExpiresAt,
          })
          .eq('id', order.user_id);
      }

      showToast(`Đã kích hoạt đơn hàng #${order.order_code} thành công! 🎉`, 'success');
      onRefresh?.();
    } catch (err) {
      console.error('handleApprovePending error:', err);
      showToast(`Lỗi kích hoạt đơn hàng: ${err.message}`, 'error');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      showToast('Không có dữ liệu đơn hàng để xuất!', 'warning');
      return;
    }
    // Sanitize against CSV Formula Injection (CWE-1236)
    const sanitizeCsvCell = (val) => {
      const str = String(val ?? '');
      const escaped = str.replace(/"/g, '""');
      if (/^[=+\-@\t\r]/.test(str)) {
        return `"'${escaped}"`;
      }
      return `"${escaped}"`;
    };

    const headers = ['Mã Đơn', 'Email Học Viên', 'Gói Đăng Ký', 'Số Tiền (VND)', 'Trạng Thái', 'Phương Thức', 'Thời Gian'];
    const rows = filteredOrders.map((o) => [
      sanitizeCsvCell(o.order_code),
      sanitizeCsvCell(o.user_email),
      sanitizeCsvCell(o.plan_id),
      o.amount || 0,
      sanitizeCsvCell(o.status),
      sanitizeCsvCell(o.payment_method || 'PAYOS'),
      sanitizeCsvCell(o.created_at),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hivocab_orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Đã xuất file CSV thành công!', 'success');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <p className="text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">Doanh thu Thực nhận 💰</p>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#557A46] mt-1 tabular-nums">{formatCurrency(totalRevenue)}</p>
          <p className="text-[11.5px] font-semibold text-[#6E5D53] mt-1 border-t border-[#3D352E]/10 pt-1.5">{paidCount} đơn thanh toán thành công</p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <p className="text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">Đơn Chờ Xử lý ⏳</p>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#DE5D53] mt-1 tabular-nums">{pendingCount}</p>
          <p className="text-[11.5px] font-semibold text-[#6E5D53] mt-1 border-t border-[#3D352E]/10 pt-1.5">Khách đã mở mã QR PayOS</p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <p className="text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">Tổng Đơn Hệ thống 📦</p>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] mt-1 tabular-nums">{orders.length}</p>
          <p className="text-[11.5px] font-semibold text-[#6E5D53] mt-1 border-t border-[#3D352E]/10 pt-1.5">Bao gồm PayOS và Tặng quà</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-1 w-full sm:w-auto items-center gap-2">
          {/* Search Input */}
          <div className="relative col-span-2 sm:flex-1 sm:max-w-sm">
            <span className="material-symbols-outlined absolute left-3 top-2.5 text-[18px] text-[#86756C]">search</span>
            <input
              type="text"
              placeholder="Tìm mã đơn, email học viên..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[42px] sm:min-h-0 sm:h-[38px] pl-9 pr-8 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-bold text-[#3D352E] placeholder:text-[#86756C]/70 focus:outline-none focus:ring-2 focus:ring-[#557A46]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2.5 text-[#86756C] hover:text-[#3D352E]"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[38px] px-2.5 sm:px-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#557A46] cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PAID">Đã thanh toán (PAID)</option>
            <option value="PENDING">Chờ thanh toán (PENDING)</option>
            <option value="MANUAL_GIFT">Cấp tặng quà (GIFT)</option>
          </select>

          {/* Tier Filter */}
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[38px] px-2.5 sm:px-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#6B21A8] cursor-pointer"
          >
            <option value="ALL">Tất cả gói</option>
            <option value="PRO">Gói PRO</option>
            <option value="PREMIUM">Gói PREMIUM 💎</option>
            <option value="LIFETIME">Gói Trọn đời</option>
          </select>
        </div>

        {/* Export Button */}
        <button
          type="button"
          onClick={handleExportCSV}
          className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[38px] px-3.5 rounded-xl bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] text-xs font-black text-[#3D352E] flex items-center justify-center gap-1.5 transition-all active:translate-y-0.5 cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[16px] text-[#557A46]">download</span>
          <span>Xuất CSV</span>
        </button>
      </div>

      {/* Mobile Orders Card List */}
      <div className="md:hidden space-y-2.5">
        {filteredOrders.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border-2 border-[#3D352E] text-center text-xs font-bold text-[#86756C]">
            Không tìm thấy đơn hàng nào phù hợp với bộ lọc.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isPaid = order.status === 'PAID';
            const isGift = isGiftOrder(order);
            const isPremiumOrder = String(order.plan_id || '').toLowerCase().startsWith('premium');

            return (
              <div
                key={order.id}
                className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_2.5px_0px_#3D352E] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-black text-xs text-[#3D352E]">#{order.order_code}</span>
                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#EAF3E7] text-[#557A46] border border-[#8FB383]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#557A46]"></span>
                      <span>{isGift ? (isPremiumOrder ? 'TẶNG PREMIUM' : 'TẶNG PRO') : 'ĐÃ THANH TOÁN'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FEF3D6] text-[#B45309] border border-[#ECA43B]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] animate-pulse"></span>
                      <span>CHỜ THANH TOÁN</span>
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#3D352E] truncate">{order.user_email || '—'}</p>
                  <p className="text-[11px] font-mono text-[#86756C] mt-0.5">{formatDate(order.created_at)}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#DECDBB]">
                  <span
                    className={`px-2 py-0.5 rounded-lg font-black text-[11px] border ${
                      isPremiumOrder
                        ? 'bg-[#F3E8FF] border-[#A855F7] text-[#6B21A8]'
                        : 'bg-[#FAF5EB] border-[#3D352E]/20 text-[#3D352E]'
                    }`}
                  >
                    {getPlanDisplayName(order.plan_id, isPremiumOrder ? 'premium' : 'pro')}
                  </span>
                  <span className="text-sm font-black text-[#3D352E] tabular-nums">
                    {isGift ? <span className="text-[#DE5D53]">0đ (Tặng)</span> : formatCurrency(order.amount)}
                  </span>
                </div>

                {!isPaid && (
                  <button
                    type="button"
                    onClick={() => handleApprovePending(order)}
                    disabled={processingOrderId === order.id}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#4D6B53] hover:bg-[#3E5943] text-white font-black text-xs border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] active:translate-y-0.5 transition-all disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {processingOrderId === order.id ? (
                      <span className="material-symbols-outlined text-[15px] animate-spin">refresh</span>
                    ) : (
                      <span>✓</span>
                    )}
                    <span>Duyệt &amp; Kích hoạt đơn</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Orders Table */}
      <div className="hidden md:block bg-white rounded-2xl border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] overflow-hidden">
        <div className="overflow-x-auto max-h-[640px]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[#6E5D53] font-black uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3.5">MÃ ĐƠN</th>
                <th className="py-2.5 px-3.5">HỌC VIÊN</th>
                <th className="py-2.5 px-3.5">GÓI CƯỚC</th>
                <th className="py-2.5 px-3.5">SỐ TIỀN</th>
                <th className="py-2.5 px-3.5">TRẠNG THÁI</th>
                <th className="py-2.5 px-3.5">NGÀY TẠO</th>
                <th className="py-2.5 px-3.5 text-right">THAO TÁC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DECDBB]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#86756C] font-bold">
                    Không tìm thấy đơn hàng nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const isPaid = order.status === 'PAID';
                  const isGift = isGiftOrder(order);
                  const isPremiumOrder = String(order.plan_id || '').toLowerCase().startsWith('premium');

                  return (
                    <tr key={order.id} className="hover:bg-[#FAF5EB]/50 transition-colors">
                      <td className="py-2.5 px-3.5 font-mono font-black text-[#3D352E]">
                        #{order.order_code}
                      </td>

                      <td className="py-2.5 px-3.5">
                        <p className="font-bold text-[#3D352E] max-w-[200px] truncate" title={order.user_email}>
                          {order.user_email || '—'}
                        </p>
                        {order.user_id && (
                          <p className="text-[10px] font-mono text-[#86756C] truncate max-w-[200px]">
                            {order.user_id}
                          </p>
                        )}
                      </td>

                      <td className="py-2.5 px-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-black text-[11px] border ${
                            isPremiumOrder
                              ? 'bg-[#F3E8FF] border-[#A855F7] text-[#6B21A8]'
                              : 'bg-[#FAF5EB] border-[#3D352E]/20 text-[#3D352E]'
                          }`}
                          title={order.plan_id}
                        >
                          {getPlanDisplayName(order.plan_id, isPremiumOrder ? 'premium' : 'pro')}
                        </span>
                      </td>

                      <td className="py-2.5 px-3.5 font-black text-[#3D352E] tabular-nums">
                        {isGift ? (
                          <span className="text-[#DE5D53]">0đ (Quà tặng)</span>
                        ) : (
                          formatCurrency(order.amount)
                        )}
                      </td>

                      <td className="py-2.5 px-3.5">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#EAF3E7] text-[#557A46] border border-[#8FB383]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#557A46]"></span>
                            <span>{isGift ? (isPremiumOrder ? 'TẶNG PREMIUM' : 'TẶNG PRO') : 'ĐÃ THANH TOÁN'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FEF3D6] text-[#B45309] border border-[#ECA43B]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] animate-pulse"></span>
                            <span>CHỜ THANH TOÁN</span>
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3.5 font-mono text-[#86756C] font-bold text-[11px]">
                        {formatDate(order.created_at)}
                      </td>

                      <td className="py-2.5 px-3.5 text-right">
                        {!isPaid ? (
                          <button
                            type="button"
                            onClick={() => handleApprovePending(order)}
                            disabled={processingOrderId === order.id}
                            className="px-3 py-1.5 rounded-xl bg-[#557A46] hover:bg-[#476739] text-white font-black text-xs border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] active:translate-y-0.5 transition-all disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                            title="Xác nhận khách đã chuyển khoản thành công"
                          >
                            {processingOrderId === order.id ? (
                              <span className="material-symbols-outlined text-[14px] animate-spin">refresh</span>
                            ) : (
                              <span>✓</span>
                            )}
                            <span>Duyệt Đơn</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-bold text-[#557A46] flex items-center justify-end gap-1">
                            <span className="material-symbols-outlined text-[14px]">check_circle</span>
                            <span>Hoàn tất</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default AdminOrdersTab;
