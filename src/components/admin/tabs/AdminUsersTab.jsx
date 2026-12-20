// src/components/admin/tabs/AdminUsersTab.jsx
// User Account Management with Role Switching (Admin/User), Password Reset & Details
import React, { useState, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { useToast } from '../../../context/ToastContext.jsx';
import { useAuth } from '../../../providers/AuthProvider.jsx';
import { resolveEffectiveTier } from '../../../config/plans.js';
import GrantProModal from '../modals/GrantProModal.jsx';
import LearnerDetailModal from '../modals/LearnerDetailModal.jsx';

export function AdminUsersTab({ profiles = [], onRefresh }) {
  const { showToast } = useToast();
  const { user: currentAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL'); // 'ALL' | 'admin' | 'user'
  const [tierFilter, setTierFilter] = useState('ALL'); // 'ALL' | 'premium' | 'pro' | 'lifetime' | 'free'
  const [processingId, setProcessingId] = useState(null);
  const [grantTargetUser, setGrantTargetUser] = useState(null);
  const [detailLearnerId, setDetailLearnerId] = useState(null);

  const filteredUsers = useMemo(() => {
    return profiles.filter((p) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        String(p.email || '').toLowerCase().includes(q) ||
        String(p.full_name || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q);

      let matchRole = true;
      if (roleFilter !== 'ALL') {
        matchRole = (p.role || 'user') === roleFilter;
      }

      let matchTier = true;
      if (tierFilter !== 'ALL') {
        const effTier = resolveEffectiveTier(p);
        matchTier = effTier === tierFilter;
      }

      return matchSearch && matchRole && matchTier;
    });
  }, [profiles, searchTerm, roleFilter, tierFilter]);

  const handleToggleAdminRole = async (p) => {
    const isCurrentlyAdmin = p.role === 'admin';
    const nextRole = isCurrentlyAdmin ? 'user' : 'admin';

    if (p.id === currentAdmin?.id && isCurrentlyAdmin) {
      showToast('Bạn không thể tự hạ quyền Admin của chính mình!', 'warning');
      return;
    }

    if (!window.confirm(`Xác nhận đổi vai trò của ${p.email} thành: ${nextRole.toUpperCase()}?`)) {
      return;
    }

    setProcessingId(p.id);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: nextRole })
        .eq('id', p.id);

      if (error) throw error;
      showToast(`Đã đổi vai trò thành ${nextRole.toUpperCase()} thành công!`, 'success');
      onRefresh?.();
    } catch (err) {
      console.error('handleToggleAdminRole error:', err);
      showToast(`Lỗi phân quyền: ${err.message}`, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSendResetPassword = async (email) => {
    if (!email) {
      showToast('Tài khoản này chưa có email hợp lệ.', 'warning');
      return;
    }
    if (!window.confirm(`Gửi email đặt lại mật khẩu đến: ${email}?`)) {
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/#settings`,
      });
      if (error) throw error;
      showToast(`Đã gửi email khôi phục mật khẩu đến ${email}!`, 'success');
    } catch (err) {
      console.error('handleSendResetPassword error:', err);
      showToast(`Lỗi gửi email: ${err.message}`, 'error');
    }
  };

  const formatDate = (isoStr) => {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Filter and Search Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-1 w-full sm:w-auto items-center gap-2">
          <div className="relative col-span-2 sm:flex-1 sm:max-w-sm">
            <span className="material-symbols-outlined absolute left-3 top-2.5 text-[18px] text-[#86756C]">search</span>
            <input
              type="text"
              placeholder="Tìm tài khoản theo email, tên, ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[42px] sm:min-h-0 sm:h-[38px] pl-9 pr-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-bold text-[#3D352E] placeholder:text-[#86756C]/70 focus:outline-none focus:ring-2 focus:ring-[#557A46]"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#557A46] cursor-pointer"
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="admin">Quản trị viên (Admin)</option>
            <option value="user">Học viên thường (User)</option>
          </select>

          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black text-[#3D352E] focus:outline-none focus:ring-2 focus:ring-[#6B21A8] cursor-pointer"
          >
            <option value="ALL">Tất cả hạng</option>
            <option value="premium">PREMIUM 💎</option>
            <option value="pro">PRO 👑</option>
            <option value="lifetime">Trọn đời ✨</option>
            <option value="free">Miễn phí 🌱</option>
          </select>
        </div>

        <div className="text-xs font-bold text-[#6E5D53] self-end sm:self-auto">
          Tổng cộng: <span className="font-black text-[#3D352E] px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/20">{filteredUsers.length}</span> tài khoản
        </div>
      </div>

      {/* Mobile Users Card List */}
      <div className="md:hidden space-y-2.5">
        {filteredUsers.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border-2 border-[#3D352E] text-center text-xs font-bold text-[#86756C]">
            Không tìm thấy tài khoản người dùng nào.
          </div>
        ) : (
          filteredUsers.map((p) => {
            const isAdmin = p.role === 'admin';
            const initial = p.full_name?.charAt(0) || p.email?.charAt(0).toUpperCase() || 'U';
            const effTier = resolveEffectiveTier(p);

            return (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2px_2.5px_0px_#3D352E] space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl font-black text-xs flex items-center justify-center shrink-0 border border-[#3D352E]/30 ${
                      isAdmin ? 'bg-[#FEEFEA] text-[#DE5D53]' : 'bg-[#FAF5EB] text-[#86756C]'
                    }`}
                  >
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#3D352E] truncate">
                      {p.email || 'Chưa liên kết email'}
                    </p>
                    {p.full_name && <p className="text-[11px] font-semibold text-[#86756C] truncate">{p.full_name}</p>}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {isAdmin && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FEEFEA] text-[#DE5D53] border border-[#DE5D53]">
                          🛡️ ADMIN
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          effTier === 'lifetime'
                            ? 'bg-[#F3E8FF] text-[#7E22CE] border-[#C084FC]'
                            : effTier === 'premium'
                            ? 'bg-[#F3E8FF] text-[#6B21A8] border-[#A855F7]'
                            : effTier === 'pro'
                            ? 'bg-[#EAF3E7] text-[#557A46] border-[#8FB383]'
                            : 'bg-[#FAF5EB] text-[#86756C] border-[#3D352E]/20'
                        }`}
                      >
                        {effTier === 'lifetime'
                          ? 'Trọn đời ✨'
                          : effTier === 'premium'
                          ? 'PREMIUM 💎'
                          : effTier === 'pro'
                          ? 'PRO 👑'
                          : 'Miễn phí 🌱'}
                      </span>
                      <span className="text-[10.5px] font-mono font-bold text-[#86756C]">
                        {formatDate(p.created_at)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-dashed border-[#DECDBB]">
                  <button
                    type="button"
                    onClick={() => setDetailLearnerId(p.id)}
                    className="min-h-[38px] px-2 rounded-xl text-[11px] font-black bg-[#EAF5E4] text-[#2F5225] border border-[#3D352E] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>📊</span>
                    <span>Học tập</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGrantTargetUser({
                        id: p.id,
                        email: p.email,
                        expiresAt: p.subscription_expires_at,
                        tier: p.tier || 'free',
                      })
                    }
                    className="min-h-[38px] px-2 rounded-xl text-[11px] font-black bg-[#FFF8EE] text-[#8C5311] border border-[#3D352E] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>🎁</span>
                    <span>Cấp gói</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleAdminRole(p)}
                    disabled={processingId === p.id}
                    className={`min-h-[38px] px-2 rounded-xl text-[11px] font-black border border-[#3D352E] inline-flex items-center justify-center gap-1 cursor-pointer ${
                      isAdmin ? 'bg-white text-[#DE5D53]' : 'bg-[#4D6B53] text-white'
                    }`}
                  >
                    <span>{isAdmin ? 'Gỡ Admin' : 'Cấp Admin'}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Users Table */}
      <div className="hidden md:block bg-white rounded-2xl border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] overflow-hidden">
        <div className="overflow-x-auto max-h-[640px]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[#6E5D53] font-black uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3.5">TÀI KHOẢN</th>
                <th className="py-2.5 px-3.5">VAI TRÒ</th>
                <th className="py-2.5 px-3.5">GÓI TÀI KHOẢN</th>
                <th className="py-2.5 px-3.5">NGÀY THAM GIA</th>
                <th className="py-2.5 px-3.5 text-right">THAO TÁC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DECDBB]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-[#86756C] font-bold">
                    Không tìm thấy tài khoản người dùng nào.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((p) => {
                  const isAdmin = p.role === 'admin';
                  const initial = p.full_name?.charAt(0) || p.email?.charAt(0).toUpperCase() || 'U';

                  return (
                    <tr key={p.id} className="hover:bg-[#FAF5EB]/50 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 border border-[#3D352E]/30 ${
                              isAdmin
                                ? 'bg-[#FEEFEA] text-[#DE5D53]'
                                : 'bg-[#FAF5EB] text-[#86756C]'
                            }`}
                          >
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#3D352E] max-w-[220px] truncate" title={p.email}>
                              {p.email || 'Chưa liên kết email'}
                            </p>
                            {p.full_name && (
                              <p className="text-[10px] text-[#86756C] truncate max-w-[220px]">
                                {p.full_name}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3.5">
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FEEFEA] text-[#DE5D53] border border-[#DE5D53]">
                            <span>🛡️</span>
                            <span>ADMIN</span>
                          </span>
                        ) : (
                          <span className="text-[#86756C] font-bold text-[11px]">User</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3.5">
                        {(() => {
                          const effTier = resolveEffectiveTier(p);
                          if (effTier === 'lifetime') {
                            return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F3E8FF] text-[#7E22CE] border border-[#C084FC]">Trọn đời ✨</span>;
                          }
                          if (effTier === 'premium') {
                            return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F3E8FF] text-[#6B21A8] border border-[#A855F7]">PREMIUM 💎</span>;
                          }
                          if (effTier === 'pro') {
                            return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#EAF3E7] text-[#557A46] border border-[#8FB383]">HiVocab PRO 👑</span>;
                          }
                          return <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF5EB] text-[#86756C] border border-[#3D352E]/20">Miễn phí 🌱</span>;
                        })()}
                      </td>

                      <td className="py-2.5 px-3.5 font-mono font-bold text-[11px] text-[#86756C]">
                        {formatDate(p.created_at)}
                      </td>

                      <td className="py-2.5 px-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Inspect Learner Activity */}
                          <button
                            type="button"
                            onClick={() => setDetailLearnerId(p.id)}
                            className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-[#EAF5E4] hover:bg-[#d7ebd0] text-[#2F5225] border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all inline-flex items-center gap-1 cursor-pointer"
                            title="Xem chi tiết quá trình học tập"
                          >
                            <span>📊</span>
                            <span>Học tập</span>
                          </button>

                          {/* Quick Grant Pro / Premium */}
                          <button
                            type="button"
                            onClick={() =>
                              setGrantTargetUser({
                                id: p.id,
                                email: p.email,
                                expiresAt: p.subscription_expires_at,
                                tier: p.tier || 'free',
                              })
                            }
                            className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-[#FFF8EE] hover:bg-[#FFE8C2] text-[#8C5311] border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all inline-flex items-center gap-1 cursor-pointer"
                            title="Cấp hoặc nâng hạng PRO / PREMIUM"
                          >
                            <span>🎁</span>
                            <span>Cấp gói</span>
                          </button>

                          {/* Toggle Admin */}
                          <button
                            type="button"
                            onClick={() => handleToggleAdminRole(p)}
                            disabled={processingId === p.id}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-black border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 transition-all inline-flex items-center gap-1 cursor-pointer ${
                              isAdmin
                                ? 'bg-white hover:bg-[#FAF5EB] text-[#DE5D53]'
                                : 'bg-[#557A46] hover:bg-[#476739] text-white'
                            }`}
                            title={isAdmin ? 'Hạ quyền xuống User thường' : 'Thăng cấp thành Admin'}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {isAdmin ? 'remove_moderator' : 'add_moderator'}
                            </span>
                            <span>{isAdmin ? 'Gỡ Admin' : 'Cấp Admin'}</span>
                          </button>

                          {/* Reset Password */}
                          <button
                            type="button"
                            onClick={() => handleSendResetPassword(p.email)}
                            className="p-1 rounded-xl border border-transparent hover:border-[#3D352E] hover:bg-[#FAF5EB] text-[#3D352E] transition-colors cursor-pointer"
                            title="Gửi email đổi mật khẩu"
                          >
                            <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {grantTargetUser && (
        <GrantProModal
          isOpen={Boolean(grantTargetUser)}
          targetUser={grantTargetUser}
          onClose={() => setGrantTargetUser(null)}
          onSuccess={onRefresh}
        />
      )}

      <LearnerDetailModal
        userId={detailLearnerId}
        isOpen={Boolean(detailLearnerId)}
        onClose={() => setDetailLearnerId(null)}
      />
    </div>
  );
}

export default AdminUsersTab;
