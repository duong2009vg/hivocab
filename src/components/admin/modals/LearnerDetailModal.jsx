// src/components/admin/modals/LearnerDetailModal.jsx
// Detailed per-learner inspection modal for HiVocab Admin Studio.
import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../../lib/supabaseClient.js';
import { resolveEffectiveTier } from '../../../config/plans.js';
import { getRankTierById, XP_SOURCE_LABELS } from '../../../utils/xpConfig.js';
import {
  BookOpen,
  Award,
  Clock,
  Flame,
  GraduationCap,
  Search,
  Sparkles,
  X,
  CheckCircle2,
  Layers,
} from 'lucide-react';

const LEVEL_LABELS = {
  0: 'Mới tạo',
  1: 'Lv.1 Mới học',
  2: 'Lv.2 Nhớ tạm',
  3: 'Lv.3 Quen thuộc',
  4: 'Lv.4 Vững vàng',
  5: 'Lv.5 Thành thạo',
};

const FSRS_STATE_BADGE = {
  0: { label: 'Mới', cls: 'bg-[#FAF5EB] text-[#786F66] border-[#DECDBB]' },
  1: { label: 'Đang học', cls: 'bg-[#FEF3D6] text-[#B45309] border-[#ECA43B]' },
  2: { label: 'Ôn tập', cls: 'bg-[#EAF5E4] text-[#447034] border-[#8FB383]' },
  3: { label: 'Học lại', cls: 'bg-[#FEEFEA] text-[#DE5D53] border-[#DE5D53]/50' },
};

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

export function LearnerDetailModal({ userId, isOpen, onClose }) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [detail, setDetail] = useState(null);
  const [wordQuery, setWordQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('ALL');

  useEffect(() => {
    if (!isOpen || !userId) return undefined;
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    setDetail(null);
    setWordQuery('');
    setLevelFilter('ALL');

    (async () => {
      try {
        const { data, error } = await supabase.rpc('admin_get_learner_detail', { p_user_id: userId });
        if (error) throw error;
        if (!cancelled) {
          if (!data?.found) {
            setErrorMsg('Không tìm thấy dữ liệu tài khoản này.');
          } else {
            setDetail(data);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Không thể tải chi tiết học tập lúc này.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, userId]);

  const filteredWords = useMemo(() => {
    const list = Array.isArray(detail?.words) ? detail.words : [];
    const q = wordQuery.trim().toLowerCase();
    return list.filter((w) => {
      const matchLvl = levelFilter === 'ALL' || Number(w.level) === Number(levelFilter);
      if (!matchLvl) return false;
      if (!q) return true;
      return (
        String(w.word || '').toLowerCase().includes(q) ||
        String(w.meaning || '').toLowerCase().includes(q) ||
        String(w.topicName || '').toLowerCase().includes(q)
      );
    });
  }, [detail, wordQuery, levelFilter]);

  if (!isOpen) return null;

  const p = detail?.profile;
  const stats = detail?.stats || {};
  const effTier = p
    ? resolveEffectiveTier({
        tier: p.tier,
        subscription_plan: p.subscriptionPlan,
        subscription_status: p.subscriptionStatus,
        subscription_expires_at: p.subscriptionExpiresAt,
      })
    : 'free';
  const rankObj = p ? getRankTierById(p.rankTier || 'seedling') : null;
  const levelMap = new Map((detail?.levelBreakdown || []).map((row) => [Number(row.level), Number(row.count) || 0]));
  const totalWords = Number(stats.wordsStudied) || 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết học tập tài khoản"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-[#3D352E]/60 backdrop-blur-xs animate-fade-in font-nunito text-[#3D352E]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-4xl max-h-[93dvh] rounded-t-3xl sm:rounded-3xl border-t-2 sm:border-2 border-[#3D352E] bg-[#FAF5EB] shadow-[0_8px_0px_#3D352E] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="bg-white border-b-2 border-[#3D352E] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FFE8C2] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center font-quicksand font-black text-lg shrink-0">
              {p?.fullName?.charAt(0)?.toUpperCase() || p?.email?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-quicksand font-black text-base sm:text-lg text-[#3D352E] truncate">
                  {p?.fullName || p?.email || 'Chi tiết học tập học viên'}
                </h2>
                {p && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      effTier === 'premium' || effTier === 'lifetime'
                        ? 'bg-[#F3E8FF] text-[#6B21A8] border-[#A855F7]'
                        : effTier === 'pro'
                          ? 'bg-[#EAF5E4] text-[#557A46] border-[#8FB383]'
                          : 'bg-[#FAF5EB] text-[#786F66] border-[#3D352E]/25'
                    }`}
                  >
                    {effTier.toUpperCase()}
                  </span>
                )}
                {rankObj && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${rankObj.bgClass}`}>
                    {rankObj.emoji} {rankObj.name} · {(Number(p?.totalXp) || 0).toLocaleString('vi-VN')} EXP
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-[#786F66] truncate mt-0.5">
                {p?.email || userId} {p?.fsrsDesiredRetention ? `· FSRS Retention: ${Math.round(Number(p.fsrsDesiredRetention) * 100)}%` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="w-9 h-9 rounded-full bg-[#FAF5EB] hover:bg-[#FEEFEA] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {loading ? (
            <div className="py-16 text-center text-sm font-bold text-[#786F66]">
              Đang tổng hợp dữ liệu học tập của học viên…
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-2xl border-2 border-[#DE5D53] bg-[#FDEEE9] text-sm font-bold text-[#B3392F]">
              {errorMsg}
            </div>
          ) : detail ? (
            <>
              {/* 4 Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                  <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#86756C]">
                    <span>Từ đã học</span>
                    <BookOpen className="w-4 h-4 text-[#557A46]" />
                  </div>
                  <p className="font-quicksand font-black text-2xl text-[#3D352E] mt-1 tabular-nums">
                    {totalWords.toLocaleString('vi-VN')}
                  </p>
                  <p className="text-[11px] font-bold text-[#557A46] mt-0.5">
                    {Number(stats.masteredWords || 0)} thành thạo (Lv.4–5)
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                  <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#86756C]">
                    <span>Tổng lượt ôn</span>
                    <Flame className="w-4 h-4 text-[#DE5D53]" />
                  </div>
                  <p className="font-quicksand font-black text-2xl text-[#3D352E] mt-1 tabular-nums">
                    {Number(stats.totalReviews || 0).toLocaleString('vi-VN')}
                  </p>
                  <p className="text-[11px] font-bold text-[#786F66] mt-0.5">
                    7 ngày qua: {Number(stats.recent7dReviews || 0)} lượt
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                  <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#86756C]">
                    <span>Chuyên cần & FSRS</span>
                    <Clock className="w-4 h-4 text-[#D97706]" />
                  </div>
                  <p className="font-quicksand font-black text-2xl text-[#3D352E] mt-1 tabular-nums">
                    {Number(stats.studyDays || 0)} ngày
                  </p>
                  <p className="text-[11px] font-bold text-[#786F66] mt-0.5">
                    Stability TB: {stats.avgStability ?? 0}d · Quên: {stats.totalLapses ?? 0}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                  <div className="flex items-center justify-between text-[11px] font-black uppercase text-[#86756C]">
                    <span>Luyện đề & Ôn bù</span>
                    <GraduationCap className="w-4 h-4 text-[#6B21A8]" />
                  </div>
                  <p className="font-quicksand font-black text-2xl text-[#3D352E] mt-1 tabular-nums">
                    {Number(stats.examAttemptsCount || 0)} đề
                  </p>
                  <p className="text-[11px] font-bold text-[#DE5D53] mt-0.5">
                    Đến hạn ôn: {Number(stats.dueNowWords || 0)} từ
                  </p>
                </div>
              </div>

              {/* Level Breakdown & Top Topics */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Word Levels 1..5 */}
                <div className="p-4 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] space-y-3">
                  <div className="flex items-center justify-between border-b border-dashed border-[#DECDBB] pb-2">
                    <h3 className="font-quicksand font-black text-sm text-[#3D352E] flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#557A46]" />
                      <span>Phân bố Level từ vựng</span>
                    </h3>
                    <span className="text-[11px] font-bold text-[#786F66]">
                      Học gần nhất: {formatDateTime(stats.lastStudiedAt)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5].map((lvl) => {
                      const cnt = levelMap.get(lvl) || 0;
                      const pct = totalWords > 0 ? Math.round((cnt / totalWords) * 100) : 0;
                      const barColor = lvl >= 4 ? 'bg-[#557A46]' : lvl === 3 ? 'bg-[#2A7BA0]' : 'bg-[#F5B745]';
                      return (
                        <div key={lvl} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span>{LEVEL_LABELS[lvl]}</span>
                            <span className="tabular-nums text-[#3D352E]">
                              {cnt} từ <span className="text-[#86756C]">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#FAF5EB] border border-[#3D352E]/25 overflow-hidden">
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* EXP Sources */}
                  {Array.isArray(detail.xpBySource) && detail.xpBySource.length > 0 && (
                    <div className="pt-2 border-t border-dashed border-[#DECDBB] space-y-1.5">
                      <p className="text-[11px] font-black uppercase text-[#86756C]">Nguồn tích lũy EXP</p>
                      <div className="flex flex-wrap gap-1.5">
                        {detail.xpBySource.map((xs) => (
                          <span
                            key={xs.source}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#3D352E]/20 text-[11px] font-bold"
                          >
                            <Sparkles className="w-3 h-3 text-[#D97706]" />
                            <span>{XP_SOURCE_LABELS[xs.source] || xs.source}:</span>
                            <b>+{xs.totalAmount}</b>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Top Topics & Recent Sessions */}
                <div className="p-4 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] space-y-3">
                  <div className="flex items-center justify-between border-b border-dashed border-[#DECDBB] pb-2">
                    <h3 className="font-quicksand font-black text-sm text-[#3D352E] flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#DE5D53]" />
                      <span>Chủ đề học viên này học nhiều nhất</span>
                    </h3>
                  </div>

                  {!detail.topTopics?.length ? (
                    <p className="text-xs font-semibold text-[#86756C] py-4 text-center">
                      Học viên chưa có từ vựng nào gắn chủ đề.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {detail.topTopics.map((tp) => (
                        <div
                          key={tp.topicId}
                          className="p-2.5 rounded-xl bg-[#FFFDF9] border border-[#3D352E]/15 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-black text-[#3D352E] truncate" title={tp.name}>
                              {tp.name}
                            </p>
                            <p className="text-[10px] font-bold text-[#86756C]">
                              {tp.category || 'Chủ đề cá nhân'} · {tp.masteredWords}/{tp.wordsStudied} thành thạo
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-black text-[#557A46] tabular-nums">{tp.wordsStudied} từ</span>
                            <p className="text-[10px] font-bold text-[#86756C] tabular-nums">{tp.totalReviews} lượt</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(detail.recentSessions) && detail.recentSessions.length > 0 && (
                    <div className="pt-2 border-t border-dashed border-[#DECDBB]">
                      <p className="text-[11px] font-black uppercase text-[#86756C] mb-1.5">
                        Phiên học gần đây (tối đa 14 ngày)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {detail.recentSessions.map((s) => (
                          <span
                            key={s.sessionDate}
                            className="px-2 py-0.5 rounded-lg bg-[#EAF5E4] border border-[#557A46]/30 text-[10px] font-black text-[#2F5225]"
                          >
                            {formatShortDate(s.sessionDate)}: {s.wordsReviewed} lượt
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Exam Attempts if any */}
              {Array.isArray(detail.examAttempts) && detail.examAttempts.length > 0 && (
                <div className="p-4 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] space-y-2.5">
                  <h3 className="font-quicksand font-black text-sm text-[#3D352E]">
                    Kết quả Luyện đề THPT gần nhất
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {detail.examAttempts.map((ex) => (
                      <div
                        key={ex.id}
                        className="px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#3D352E]/20 text-xs flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                        <span className="font-bold">{ex.examTitle || 'Đề thi'}</span>
                        <span className="font-black text-[#DE5D53]">
                          {ex.score != null ? `${ex.score}đ` : `${ex.correctCount}/${ex.totalQuestions}`} ({ex.percentage ?? 0}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Learned Words Table */}
              <div className="rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] overflow-hidden">
                <div className="p-3.5 border-b-2 border-[#3D352E]/15 bg-[#FFFDF9] flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="font-quicksand font-black text-sm text-[#3D352E]">
                      Từ vựng đang học ({filteredWords.length}/{detail.words?.length || 0} gần nhất)
                    </h3>
                    <p className="text-[11px] font-semibold text-[#86756C]">
                      Hiển thị tối đa 150 từ ôn gần nhất
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#86756C]" />
                      <input
                        type="text"
                        value={wordQuery}
                        onChange={(e) => setWordQuery(e.target.value)}
                        placeholder="Lọc từ, nghĩa, chủ đề..."
                        className="h-8 pl-8 pr-3 rounded-xl border-2 border-[#3D352E] bg-white text-xs font-bold w-48"
                      />
                    </div>
                    <select
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value)}
                      className="h-8 px-2.5 rounded-xl border-2 border-[#3D352E] bg-white text-xs font-black cursor-pointer"
                    >
                      <option value="ALL">Mọi Level</option>
                      {[1, 2, 3, 4, 5].map((l) => (
                        <option key={l} value={String(l)}>Level {l}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#FAF5EB] border-b border-[#3D352E]/20 text-[10px] font-black uppercase text-[#6E5D53]">
                      <tr>
                        <th className="py-2 px-3">Từ vựng</th>
                        <th className="py-2 px-3">Chủ đề</th>
                        <th className="py-2 px-3">Level</th>
                        <th className="py-2 px-3">Trạng thái</th>
                        <th className="py-2 px-3">Lượt ôn</th>
                        <th className="py-2 px-3">Ôn gần nhất</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DECDBB]">
                      {filteredWords.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-[#86756C] font-bold">
                            Chưa có từ vựng nào khớp bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        filteredWords.map((w) => {
                          const fsBadge = FSRS_STATE_BADGE[w.fsrsState] || FSRS_STATE_BADGE[1];
                          return (
                            <tr key={w.wordId} className="hover:bg-[#FAF5EB]/50">
                              <td className="py-2 px-3">
                                <p className="font-black text-[#3D352E]">
                                  {w.word} {w.phonetic ? <span className="font-normal text-[#86756C] text-[11px]">{w.phonetic}</span> : null}
                                </p>
                                <p className="text-[11px] font-semibold text-[#6E5D53] max-w-[220px] truncate" title={w.meaning}>
                                  {w.meaning}
                                </p>
                              </td>
                              <td className="py-2 px-3 text-[11px] font-bold text-[#6E5D53] max-w-[160px] truncate" title={w.topicName}>
                                {w.topicName || '—'}
                              </td>
                              <td className="py-2 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                    Number(w.level) >= 4
                                      ? 'bg-[#EAF5E4] text-[#2F5225] border-[#557A46]'
                                      : 'bg-[#FAF5EB] text-[#3D352E] border-[#3D352E]/25'
                                  }`}
                                >
                                  Lv.{w.level}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${fsBadge.cls}`}>
                                  {fsBadge.label}
                                </span>
                              </td>
                              <td className="py-2 px-3 font-black tabular-nums">
                                {w.reviewCount} <span className="text-[10px] font-semibold text-[#86756C]">({w.stability}d)</span>
                              </td>
                              <td className="py-2 px-3 font-mono text-[11px] text-[#786F66]">
                                {formatDateTime(w.lastReviewedAt)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default LearnerDetailModal;
