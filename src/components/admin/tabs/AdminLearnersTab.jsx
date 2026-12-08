// src/components/admin/tabs/AdminLearnersTab.jsx
// Learner Analytics & Per-Account Inspection Tab for HiVocab Admin Studio.
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { resolveEffectiveTier } from '../../../config/plans.js';
import { RANK_TIERS, getRankTierById } from '../../../utils/xpConfig.js';
import LearnerDetailModal from '../modals/LearnerDetailModal.jsx';
import {
  BookOpen,
  Users,
  BarChart3,
  Trophy,
  RefreshCw,
  Search,
  Eye,
  Flame,
  Layers,
} from 'lucide-react';

const LEVEL_NAMES = {
  0: 'Level 0 (Mới tạo)',
  1: 'Level 1 (Mới học)',
  2: 'Level 2 (Nhớ tạm)',
  3: 'Level 3 (Quen thuộc)',
  4: 'Level 4 (Vững vàng)',
  5: 'Level 5 (Thành thạo)',
};

const FSRS_LABELS = {
  0: 'Mới',
  1: 'Đang học (Learning)',
  2: 'Ôn tập (Review)',
  3: 'Học lại (Relearning)',
};

function formatShortDateTime(iso) {
  if (!iso) return 'Chưa học';
  try {
    return new Date(iso).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function AdminLearnersTab() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [activityFilter, setActivityFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE' | 'PRO'
  const [sortBy, setSortBy] = useState('wordsStudied'); // 'wordsStudied' | 'totalReviews' | 'totalXp' | 'lastStudiedAt'
  const [selectedLearnerId, setSelectedLearnerId] = useState(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { data: rpcData, error } = await supabase.rpc('admin_get_learner_overview');
      if (error) throw error;
      setData(rpcData || null);
    } catch (err) {
      console.error('[AdminLearnersTab] loadOverview error:', err);
      setErrorMsg(err?.message || 'Không thể tải dữ liệu thống kê người học.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const summary = data?.summary || {};
  const wordLevels = useMemo(() => {
    const raw = Array.isArray(data?.wordLevels) ? data.wordLevels : [];
    const byLevel = new Map(raw.map((r) => [Number(r.level), Number(r.count) || 0]));
    const total = Array.from(byLevel.values()).reduce((s, n) => s + n, 0);
    return [1, 2, 3, 4, 5].map((lvl) => {
      const count = byLevel.get(lvl) || 0;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { level: lvl, label: LEVEL_NAMES[lvl], count, pct };
    });
  }, [data]);

  const topWordLevel = useMemo(() => {
    if (!wordLevels.length) return { level: 1, count: 0, pct: 0 };
    return wordLevels.reduce((best, cur) => (cur.count > best.count ? cur : best), wordLevels[0]);
  }, [wordLevels]);

  const rankDistribution = useMemo(() => {
    const raw = Array.isArray(data?.rankTiers) ? data.rankTiers : [];
    const countMap = new Map(raw.map((r) => [String(r.rankTier || 'seedling').toLowerCase(), Number(r.count) || 0]));
    const totalUsers = Array.from(countMap.values()).reduce((s, n) => s + n, 0);
    return RANK_TIERS.map((tier) => {
      const count = countMap.get(tier.id) || 0;
      const pct = totalUsers > 0 ? Math.round((count / totalUsers) * 100) : 0;
      return { ...tier, count, pct };
    });
  }, [data]);

  const topRankTier = useMemo(() => {
    if (!rankDistribution.length) return { ...RANK_TIERS[0], count: 0, pct: 0 };
    return rankDistribution.reduce((best, cur) => (cur.count > best.count ? cur : best), rankDistribution[0]);
  }, [rankDistribution]);

  const fsrsStates = useMemo(() => {
    const raw = Array.isArray(data?.fsrsStates) ? data.fsrsStates : [];
    return raw.map((r) => ({
      state: Number(r.state),
      label: FSRS_LABELS[Number(r.state)] || `State ${r.state}`,
      count: Number(r.count) || 0,
    }));
  }, [data]);

  const topTopics = useMemo(() => (Array.isArray(data?.topTopics) ? data.topTopics : []), [data]);

  const filteredLearners = useMemo(() => {
    const list = Array.isArray(data?.learners) ? data.learners : [];
    const q = searchTerm.trim().toLowerCase();

    const filtered = list.filter((l) => {
      const matchSearch =
        !q ||
        String(l.email || '').toLowerCase().includes(q) ||
        String(l.fullName || '').toLowerCase().includes(q) ||
        String(l.id || '').toLowerCase().includes(q);
      if (!matchSearch) return false;

      if (activityFilter === 'ACTIVE') return Number(l.wordsStudied) > 0 || Number(l.studyDays) > 0;
      if (activityFilter === 'INACTIVE') return Number(l.wordsStudied) === 0 && Number(l.studyDays) === 0;
      if (activityFilter === 'PRO') {
        const effTier = resolveEffectiveTier({
          tier: l.tier,
          subscription_plan: l.subscriptionPlan,
          subscription_status: l.subscriptionStatus,
          subscription_expires_at: l.subscriptionExpiresAt,
        });
        return effTier !== 'free';
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'totalReviews') return (Number(b.totalReviews) || 0) - (Number(a.totalReviews) || 0);
      if (sortBy === 'totalXp') return (Number(b.totalXp) || 0) - (Number(a.totalXp) || 0);
      if (sortBy === 'lastStudiedAt') {
        const ta = a.lastStudiedAt ? new Date(a.lastStudiedAt).getTime() : 0;
        const tb = b.lastStudiedAt ? new Date(b.lastStudiedAt).getTime() : 0;
        return tb - ta;
      }
      return (Number(b.wordsStudied) || 0) - (Number(a.wordsStudied) || 0);
    });
  }, [data, searchTerm, activityFilter, sortBy]);

  if (loading && !data) {
    return (
      <div className="p-10 text-center text-sm font-bold text-[#786F66]">
        Đang tổng hợp thống kê học tập toàn hệ thống…
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EAF5E4] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5 text-[#557A46]" />
          </div>
          <div>
            <h2 className="font-quicksand font-black text-base sm:text-lg text-[#3D352E]">
              Tổng quan Tiến độ & Hoạt động Người học
            </h2>
            <p className="text-xs font-semibold text-[#786F66]">
              Số liệu trực tiếp từ <code>word_progress</code>, <code>word_review_logs</code>, <code>study_sessions</code> &amp; <code>profiles</code>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#FAF5EB] border-2 border-[#3D352E] shadow-[1.5px_2px_0px_#3D352E] text-xs font-black text-[#3D352E] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới số liệu</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl border-2 border-[#DE5D53] bg-[#FDEEE9] text-sm font-bold text-[#B3392F]">
          {errorMsg}
        </div>
      )}

      {/* 4 Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">
            <span>Tổng từ đã học</span>
            <BookOpen className="w-4 h-4 text-[#557A46]" />
          </div>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] mt-1.5 tabular-nums">
            {Number(summary.totalWordsStudied || 0).toLocaleString('vi-VN')}
          </p>
          <p className="text-[11px] font-semibold text-[#6E5D53] border-t border-[#3D352E]/10 pt-2 mt-2">
            {Number(summary.uniqueWordsStudied || 0).toLocaleString('vi-VN')} từ riêng biệt · <b>{Number(summary.masteredWords || 0)}</b> thành thạo
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">
            <span>Người học hoạt động</span>
            <Users className="w-4 h-4 text-[#DE5D53]" />
          </div>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] mt-1.5 tabular-nums">
            {Number(summary.activeLearners || 0)} / {Number(summary.totalLearners || 0)}
          </p>
          <p className="text-[11px] font-semibold text-[#6E5D53] border-t border-[#3D352E]/10 pt-2 mt-2">
            <b>{Number(summary.activeLast7d || 0)}</b> học 7 ngày qua · TB {summary.avgWordsPerActiveLearner ?? 0} từ/người
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">
            <span>Level từ phổ biến nhất</span>
            <Layers className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] mt-1.5 tabular-nums">
            Level {topWordLevel.level}
          </p>
          <p className="text-[11px] font-semibold text-[#6E5D53] border-t border-[#3D352E]/10 pt-2 mt-2">
            {topWordLevel.count.toLocaleString('vi-VN')} từ ({topWordLevel.pct}%) · {Number(summary.totalReviews || 0).toLocaleString('vi-VN')} lượt ôn
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E]">
          <div className="flex items-center justify-between text-[11px] font-extrabold text-[#86756C] uppercase tracking-wider">
            <span>Cấp bậc phổ biến nhất</span>
            <Trophy className="w-4 h-4 text-[#6B21A8]" />
          </div>
          <p className="font-quicksand font-black text-2xl lg:text-3xl text-[#3D352E] mt-1.5">
            {topRankTier.emoji} {topRankTier.name}
          </p>
          <p className="text-[11px] font-semibold text-[#6E5D53] border-t border-[#3D352E]/10 pt-2 mt-2">
            {topRankTier.count} tài khoản ({topRankTier.pct}%) · {Number(summary.totalXpEarned || 0).toLocaleString('vi-VN')} EXP
          </p>
        </div>
      </div>

      {/* Level Breakdown (Word Levels + Rank Tiers) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Word Mastery Levels */}
        <section className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
          <div className="flex items-center justify-between border-b-2 border-dashed border-[#DECDBB] pb-3">
            <div>
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
                Phân bố Level Từ vựng Toàn Hệ Thống
              </h3>
              <p className="text-[11px] font-semibold text-[#86756C]">
                Thống kê theo cấp độ ghi nhớ FSRS (Level 1 → Level 5)
              </p>
            </div>
            <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-[#FFE8C2] border border-[#3D352E] text-[#3D352E]">
              Phổ biến: Lv.{topWordLevel.level}
            </span>
          </div>

          <div className="space-y-3">
            {wordLevels.map((wl) => {
              const isMostPopular = wl.level === topWordLevel.level && wl.count > 0;
              const barColor =
                wl.level >= 4 ? 'bg-[#557A46]' : wl.level === 3 ? 'bg-[#2A7BA0]' : isMostPopular ? 'bg-[#DE5D53]' : 'bg-[#F5B745]';
              return (
                <div key={wl.level} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5">
                      <span>{wl.label}</span>
                      {isMostPopular && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#FEEFEA] text-[#DE5D53] border border-[#DE5D53]/40 text-[10px] font-black">
                          Phổ biến nhất
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums font-black text-[#3D352E]">
                      {wl.count.toLocaleString('vi-VN')} từ <span className="text-[#86756C] font-bold">({wl.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/25 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${wl.pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {fsrsStates.length > 0 && (
            <div className="pt-2 border-t border-dashed border-[#DECDBB] flex flex-wrap gap-2">
              {fsrsStates.map((st) => (
                <span
                  key={st.state}
                  className="px-2.5 py-1 rounded-xl bg-[#FAF5EB] border border-[#3D352E]/20 text-[11px] font-bold text-[#6E5D53]"
                >
                  {st.label}: <b className="text-[#3D352E]">{st.count.toLocaleString('vi-VN')}</b>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Right: Rank Tiers Popularity */}
        <section className="p-5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] space-y-4">
          <div className="flex items-center justify-between border-b-2 border-dashed border-[#DECDBB] pb-3">
            <div>
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
                Phân bố Cấp bậc Học viên (Rank EXP)
              </h3>
              <p className="text-[11px] font-semibold text-[#86756C]">
                Tổng hợp 7 bậc từ Mầm Non tới Huyền Thoại
              </p>
            </div>
            <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-[#EAF5E4] border border-[#557A46] text-[#2F5225]">
              {topRankTier.emoji} {topRankTier.name}
            </span>
          </div>

          <div className="space-y-2.5">
            {rankDistribution.map((rt) => {
              const isTop = rt.id === topRankTier.id && rt.count > 0;
              return (
                <div key={rt.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5">
                      <span>{rt.emoji}</span>
                      <span>{rt.name}</span>
                      <span className="text-[10px] font-semibold text-[#86756C]">
                        ({rt.minXp.toLocaleString('vi-VN')}+ EXP)
                      </span>
                      {isTop && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#EAF5E4] text-[#2F5225] border border-[#557A46]/40 text-[10px] font-black">
                          Đông nhất
                        </span>
                      )}
                    </span>
                    <span className="tabular-nums font-black text-[#3D352E]">
                      {rt.count} <span className="text-[#86756C] font-bold">({rt.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#FAF5EB] border border-[#3D352E]/25 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${rt.pct}%`, backgroundColor: rt.barColor || '#557A46' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Top Studied Topics */}
      <section className="bg-white rounded-2xl border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] overflow-hidden">
        <div className="p-4 border-b-2 border-[#3D352E]/15 bg-[#FFFDF9] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#DE5D53]" />
            <div>
              <h3 className="font-quicksand font-black text-sm sm:text-base text-[#3D352E]">
                Top Chủ đề Được Học Nhiều Nhất
              </h3>
              <p className="text-[11px] font-semibold text-[#86756C]">
                Xếp hạng theo số người đang học thực tế, tổng lượt ôn tập và số từ đã mở
              </p>
            </div>
          </div>
          <span className="text-xs font-black text-[#6E5D53]">
            Top {topTopics.length} chủ đề sôi nổi nhất
          </span>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[10.5px] font-black uppercase text-[#6E5D53]">
              <tr>
                <th className="py-2.5 px-3.5">#</th>
                <th className="py-2.5 px-3.5">Chủ đề / Danh mục</th>
                <th className="py-2.5 px-3.5">Người học</th>
                <th className="py-2.5 px-3.5">Từ đang học</th>
                <th className="py-2.5 px-3.5">Thành thạo (Lv.4+)</th>
                <th className="py-2.5 px-3.5">Tổng lượt ôn</th>
                <th className="py-2.5 px-3.5">Clone / Like</th>
                <th className="py-2.5 px-3.5">Học gần nhất</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DECDBB]">
              {topTopics.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-[#86756C] font-bold">
                    Chưa có dữ liệu chủ đề được học.
                  </td>
                </tr>
              ) : (
                topTopics.map((tp, idx) => (
                  <tr key={tp.topicId} className="hover:bg-[#FAF5EB]/60">
                    <td className="py-2.5 px-3.5 font-quicksand font-black text-[#DE5D53]">
                      #{idx + 1}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <p className="font-black text-[#3D352E] max-w-[280px] truncate" title={tp.name}>
                        {tp.name}
                      </p>
                      <p className="text-[10.5px] font-bold text-[#86756C]">
                        {tp.category || 'Chung'} · {Number(tp.wordCount || 0).toLocaleString('vi-VN')} từ gốc
                      </p>
                    </td>
                    <td className="py-2.5 px-3.5 font-black tabular-nums text-[#557A46]">
                      {tp.learnerCount} người
                    </td>
                    <td className="py-2.5 px-3.5 font-bold tabular-nums">
                      {Number(tp.studiedWordsCount || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3.5 font-bold tabular-nums text-[#2F5225]">
                      {Number(tp.masteredCount || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3.5 font-black tabular-nums text-[#3D352E]">
                      {Number(tp.totalReviews || 0).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3.5 text-[11px] font-bold text-[#6E5D53] tabular-nums">
                      {tp.cloneCount || 0} clone · {tp.likeCount || 0} thích
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#786F66]">
                      {formatShortDateTime(tp.lastStudiedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Individual Learner Inspection List */}
      <section className="space-y-3">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap flex-1 items-center gap-2">
            <div className="relative flex-1 min-w-[210px] max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#86756C]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm người học theo email, tên, ID..."
                className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-bold text-[#3D352E]"
              />
            </div>

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="h-[38px] px-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black cursor-pointer"
            >
              <option value="ALL">Tất cả học viên</option>
              <option value="ACTIVE">Đã có học từ</option>
              <option value="INACTIVE">Chưa học từ nào</option>
              <option value="PRO">Gói PRO / Premium</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-[38px] px-3 rounded-xl bg-white border-2 border-[#3D352E] text-xs font-black cursor-pointer"
            >
              <option value="wordsStudied">Xếp theo: Từ đã học</option>
              <option value="totalReviews">Xếp theo: Lượt ôn</option>
              <option value="totalXp">Xếp theo: EXP cao nhất</option>
              <option value="lastStudiedAt">Xếp theo: Mới học gần đây</option>
            </select>
          </div>

          <span className="text-xs font-bold text-[#6E5D53]">
            Hiển thị <b>{filteredLearners.length}</b> tài khoản
          </span>
        </div>

        <div className="bg-white rounded-2xl border-2 border-[#3D352E] shadow-[2.5px_3px_0px_#3D352E] overflow-hidden">
          <div className="overflow-x-auto max-h-[620px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#FAF5EB] border-b-2 border-[#3D352E] text-[10.5px] font-black uppercase text-[#6E5D53]">
                <tr>
                  <th className="py-2.5 px-3.5">Người học</th>
                  <th className="py-2.5 px-3.5">Rank &amp; EXP</th>
                  <th className="py-2.5 px-3.5">Từ đã học</th>
                  <th className="py-2.5 px-3.5">Chủ đề / Ngày học</th>
                  <th className="py-2.5 px-3.5">Tổng lượt ôn</th>
                  <th className="py-2.5 px-3.5">Học gần nhất</th>
                  <th className="py-2.5 px-3.5 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DECDBB]">
                {filteredLearners.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="py-12 text-center text-[#86756C] font-bold">
                      Không tìm thấy tài khoản nào phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredLearners.map((learner) => {
                    const effTier = resolveEffectiveTier({
                      tier: learner.tier,
                      subscription_plan: learner.subscriptionPlan,
                      subscription_status: learner.subscriptionStatus,
                      subscription_expires_at: learner.subscriptionExpiresAt,
                    });
                    const rankObj = getRankTierById(learner.rankTier || 'seedling');
                    const studied = Number(learner.wordsStudied) || 0;
                    const mastered = Number(learner.masteredWords) || 0;
                    const masterPct = studied > 0 ? Math.round((mastered / studied) * 100) : 0;

                    return (
                      <tr key={learner.id} className="hover:bg-[#FAF5EB]/55 transition-colors">
                        <td className="py-2.5 px-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-[#FFE8C2] border border-[#3D352E]/40 flex items-center justify-center font-quicksand font-black text-xs shrink-0">
                              {learner.fullName?.charAt(0)?.toUpperCase() || learner.email?.charAt(0)?.toUpperCase() || 'U'}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-[#3D352E] max-w-[190px] truncate" title={learner.email}>
                                  {learner.email || 'Ẩn danh'}
                                </p>
                                {effTier !== 'free' && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#EAF5E4] border border-[#557A46]/40 text-[9px] font-black text-[#2F5225] uppercase">
                                    {effTier}
                                  </span>
                                )}
                              </div>
                              {learner.fullName && (
                                <p className="text-[10.5px] font-semibold text-[#86756C] truncate max-w-[200px]">
                                  {learner.fullName}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-3.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black border ${rankObj.bgClass}`}>
                            <span>{rankObj.emoji}</span>
                            <span>{rankObj.name}</span>
                          </span>
                          <p className="text-[10.5px] font-bold text-[#86756C] mt-0.5 tabular-nums">
                            {Number(learner.totalXp || 0).toLocaleString('vi-VN')} EXP
                          </p>
                        </td>

                        <td className="py-2.5 px-3.5">
                          <p className="font-black text-[#3D352E] tabular-nums">
                            {studied.toLocaleString('vi-VN')} từ
                          </p>
                          <p className="text-[10.5px] font-bold text-[#557A46] tabular-nums">
                            {mastered} thuộc ({masterPct}%)
                          </p>
                        </td>

                        <td className="py-2.5 px-3.5 font-bold text-[#6E5D53] tabular-nums">
                          {learner.topicsCount} chủ đề · {learner.studyDays} ngày
                        </td>

                        <td className="py-2.5 px-3.5 font-black text-[#3D352E] tabular-nums">
                          {Number(learner.totalReviews || 0).toLocaleString('vi-VN')}
                        </td>

                        <td className="py-2.5 px-3.5 font-mono text-[11px] text-[#786F66]">
                          {formatShortDateTime(learner.lastStudiedAt)}
                        </td>

                        <td className="py-2.5 px-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedLearnerId(learner.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFE8C2] hover:bg-[#F5B745] text-[#3D352E] border-2 border-[#3D352E] shadow-[1.5px_1.5px_0px_#3D352E] active:translate-y-0.5 text-[11px] font-black cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Chi tiết</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <LearnerDetailModal
        userId={selectedLearnerId}
        isOpen={Boolean(selectedLearnerId)}
        onClose={() => setSelectedLearnerId(null)}
      />
    </div>
  );
}

export default AdminLearnersTab;
