// src/components/admin/PageAdmin.jsx
// HiVocab Studio Master Admin Dashboard Shell (Option A: Modern Studio Sidebar Layout)
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { checkIsPro, useAuth } from '../../providers/AuthProvider.jsx';
import { resolveEffectiveTier } from '../../config/plans.js';
import { lazyWithRetry as lazy } from '../../utils/lazyWithRetry.js';
import AdminProtectedRoute from '../common/AdminProtectedRoute.jsx';
import AdminSidebar from './AdminSidebar.jsx';
import AdminHeader from './AdminHeader.jsx';

// Keep the admin shell light. Each tab is loaded only when selected.
const AdminOverviewTab = lazy(() => import('./tabs/AdminOverviewTab.jsx'));
const AdminOrdersTab = lazy(() => import('./tabs/AdminOrdersTab.jsx'));
const AdminSubscriptionsTab = lazy(() => import('./tabs/AdminSubscriptionsTab.jsx'));
const AdminPromoCampaignTab = lazy(() => import('./tabs/AdminPromoCampaignTab.jsx'));
const AdminContentGatingTab = lazy(() => import('./tabs/AdminContentGatingTab.jsx'));
const AdminLearnersTab = lazy(() => import('./tabs/AdminLearnersTab.jsx'));
const AdminUsersTab = lazy(() => import('./tabs/AdminUsersTab.jsx'));
const AdminThptTab = lazy(() => import('./tabs/AdminThptTab.jsx'));
const AdminReadingTab = lazy(() => import('./tabs/AdminReadingTab.jsx'));
const AdminShadowingDictationTab = lazy(() => import('./tabs/AdminShadowingDictationTab.jsx'));
const AdminGameTab = lazy(() => import('./tabs/AdminGameTab.jsx'));
const AdminWordsTab = lazy(() => import('./tabs/AdminWordsTab.jsx'));
const AdminFoldersTab = lazy(() => import('./tabs/AdminFoldersTab.jsx'));
const AdminBulkImportTab = lazy(() => import('./tabs/AdminBulkImportTab.jsx'));
const AdminReportsTab = lazy(() => import('./tabs/AdminReportsTab.jsx'));
const AdminDatabaseTab = lazy(() => import('./tabs/AdminDatabaseTab.jsx'));
const AdminSystemTab = lazy(() => import('./tabs/AdminSystemTab.jsx'));

const TAB_TITLES = {
  overview: 'Tổng quan Studio',
  orders: 'Doanh thu & Đơn hàng PayOS',
  subscriptions: 'Hội viên & Cấp tặng Gói PRO',
  promo_campaign: 'Quản lý Pro hàng loạt & Chiến dịch Tặng quà',
  gating: 'Khóa Học liệu PRO / Miễn phí',
  folders: 'Quản lý Thư mục & Khóa học Public',
  thpt: 'Ngân hàng Đề thi THPT Quốc Gia',
  reading: 'Bài đọc Song ngữ Cambridge IELTS',
  shadowing_dictation: 'Shadowing & Dictation Studio (AI & Credit)',
  game: 'Quản trị Game · Đấu trường Vocab Battle',
  words: 'Cơ sở Dữ liệu 66k Từ vựng',
  import: 'Thêm Từ vựng Hàng loạt (Prompt AI & Excel)',
  learners: 'Quản lý Người học & Thống kê Học tập',
  users: 'Quản lý Tài khoản & Phân quyền',
  reports: 'Báo cáo Lỗi & Phản hồi Học viên',
  database: 'Bộ nhớ & Hiệu năng Database Supabase',
  system: 'Sức khỏe & Kiến trúc Hệ thống',
};

async function fetchAllTableRows(table, selectCols, maxRows = 5000) {
  const rows = [];
  const pageSize = 1000;
  for (let from = 0; from < maxRows; from += pageSize) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from(table)
      .select(selectCols)
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;
    if (!Array.isArray(data) || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

export function PageAdmin() {
  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Core Data Collections
  const [profiles, setProfiles] = useState([]);
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({
    thptExams: null,
    readings: null,
    words: null,
    pendingReports: null,
  });

  const loadAllAdminData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      try {
        await supabase.rpc('sync_expired_subscriptions');
      } catch (_) {}
      const [
        profRes,
        orderRes,
        thptCountRes,
        passageCountRes,
        wordCountRes,
        userBugCountRes,
        answerReportCountRes,
        sysErrorCountRes,
      ] = await Promise.allSettled([
        fetchAllTableRows(
          'profiles',
          'id, email, full_name, role, tier, subscription_plan, subscription_status, subscription_started_at, subscription_expires_at, created_at'
        ),
        fetchAllTableRows(
          'orders',
          'id, order_code, user_id, user_email, plan_id, amount, status, payment_method, payment_time, created_at, paid_at'
        ),
        supabase.from('thpt_exams').select('id', { count: 'exact', head: true }),
        supabase.from('passages').select('id', { count: 'exact', head: true }),
        supabase.from('topics').select('word_count'),
        supabase.from('user_bug_reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('answer_reports').select('id', { count: 'exact', head: true }),
        supabase.from('system_error_logs').select('id', { count: 'exact', head: true }),
      ]);

      if (profRes.status === 'fulfilled' && Array.isArray(profRes.value)) {
        setProfiles(profRes.value);
      }
      if (orderRes.status === 'fulfilled' && Array.isArray(orderRes.value)) {
        setOrders(orderRes.value);
      }
      const readCount = (result) => (
        result.status === 'fulfilled' && !result.value.error
          ? (result.value.count ?? 0)
          : null
      );
      const totalWordsFromTopics =
        wordCountRes.status === 'fulfilled' && !wordCountRes.value.error && Array.isArray(wordCountRes.value.data)
          ? wordCountRes.value.data.reduce((sum, t) => sum + (Number(t.word_count) || 0), 0)
          : null;
      const userBugs = readCount(userBugCountRes) ?? 0;
      const answerReps = readCount(answerReportCountRes) ?? 0;
      const sysErrors = readCount(sysErrorCountRes) ?? 0;
      const totalPending = userBugs + answerReps + sysErrors;

      setCounts({
        thptExams: readCount(thptCountRes),
        readings: readCount(passageCountRes),
        words: totalWordsFromTopics,
        pendingReports: totalPending,
      });
    } catch (err) {
      console.error('[PageAdmin] loadAllAdminData error:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const { isAdmin } = useAuth();

  useEffect(() => {
    if (isAdmin) {
      loadAllAdminData();
    }
  }, [isAdmin, loadAllAdminData]);

  // Aggregate Metrics for Overview
  const stats = useMemo(() => {
    const totalUsers = profiles.length;
    let activePro = 0;
    let activeProOnly = 0;
    let activePremium = 0;
    let lifetimePro = 0;
    let plan1m = 0;
    let plan3m = 0;
    let plan6m = 0;
    let plan1y = 0;

    profiles.forEach((p) => {
      const effTier = resolveEffectiveTier(p);
      if (effTier !== 'free') {
        activePro++;
        const isLifetimeUser = effTier === 'lifetime';
        const isPremiumUser = effTier === 'premium';

        if (isLifetimeUser) {
          lifetimePro++;
        } else if (isPremiumUser) {
          activePremium++;
        } else {
          activeProOnly++;
        }

        if (!isLifetimeUser) {
          if (p.subscription_plan?.includes('1m')) plan1m++;
          else if (p.subscription_plan?.includes('3m')) plan3m++;
          else if (p.subscription_plan?.includes('6m')) plan6m++;
          else if (p.subscription_plan?.includes('1y')) plan1y++;
        }
      }
    });

    const paidOrders = orders.filter((o) => o.status === 'PAID');
    const totalRevenue = paidOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    return {
      totalUsers,
      activePro,
      activeProOnly,
      activePremium,
      lifetimePro,
      plan1m,
      plan3m,
      plan6m,
      plan1y,
      totalRevenue,
      paidOrdersCount: paidOrders.length,
      thptExamsCount: counts.thptExams,
      readingsCount: counts.readings,
      totalWords: counts.words,
      pendingReportsCount: counts.pendingReports,
    };
  }, [profiles, orders, counts]);

  // Badges for sidebar items
  const sidebarBadges = {
    subscriptions: stats.activePro > 0 ? `${stats.activePro} Hội viên` : null,
    reports: counts.pendingReports > 0 ? counts.pendingReports : null,
  };

  const renderActiveTabContent = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <AdminOverviewTab
            stats={stats}
            orders={orders}
            onSwitchTab={setActiveTab}
          />
        );
      case 'orders':
        return <AdminOrdersTab orders={orders} onRefresh={loadAllAdminData} />;
      case 'subscriptions':
        return <AdminSubscriptionsTab profiles={profiles} onRefresh={loadAllAdminData} />;
      case 'promo_campaign':
        return <AdminPromoCampaignTab profiles={profiles} onRefresh={loadAllAdminData} />;
      case 'gating':
        return <AdminContentGatingTab />;
      case 'folders':
        return <AdminFoldersTab />;
      case 'thpt':
        return <AdminThptTab />;
      case 'reading':
        return <AdminReadingTab />;
      case 'shadowing_dictation':
        return <AdminShadowingDictationTab />;
      case 'game':
        return <AdminGameTab />;
      case 'words':
        return <AdminWordsTab />;
      case 'import':
        return <AdminBulkImportTab onRefresh={loadAllAdminData} />;
      case 'learners':
        return <AdminLearnersTab />;
      case 'users':
        return <AdminUsersTab profiles={profiles} onRefresh={loadAllAdminData} />;
      case 'reports':
        return <AdminReportsTab />;
      case 'database':
        return <AdminDatabaseTab />;
      case 'system':
        return <AdminSystemTab />;
      default:
        return (
          <AdminOverviewTab
            stats={stats}
            orders={orders}
            onSwitchTab={setActiveTab}
          />
        );
    }
  };

  return (
    <AdminProtectedRoute>
      <div
        className="min-h-screen bg-[#FAF5EB] text-[#382E2B] flex font-nunito relative overflow-x-hidden selection:bg-[#EBDDC8] selection:text-[#382E2B]"
        style={{
          backgroundImage: 'radial-gradient(#E2D6C3 1.2px, transparent 1.2px)',
          backgroundSize: '24px 24px',
        }}
      >
        {/* Sidebar */}
        <AdminSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          isMobileOpen={isMobileOpen}
          onCloseMobile={() => setIsMobileOpen(false)}
          badges={sidebarBadges}
        />

        {/* Main Content Area (Offset by Sidebar on Desktop) */}
        <div className="flex-1 flex flex-col min-w-0 lg:pl-64 min-h-screen">
          <AdminHeader
            activeTab={activeTab}
            activeTabTitle={TAB_TITLES[activeTab] || 'Studio'}
            onOpenMobile={() => setIsMobileOpen(true)}
            onRefresh={loadAllAdminData}
            isRefreshing={isRefreshing}
            activeProCount={stats.activePro}
            pendingReportsCount={counts.pendingReports || 0}
            onSelectTab={setActiveTab}
          />

          <main className="flex-1 px-3 py-3.5 sm:p-4 lg:p-7 pb-[max(24px,env(safe-area-inset-bottom,0px))] max-w-[1560px] w-full mx-auto animate-fade-in">
            {renderActiveTabContent()}
          </main>
        </div>
      </div>
    </AdminProtectedRoute>
  );
}

export default PageAdmin;
