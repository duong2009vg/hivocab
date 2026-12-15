// src/components/dashboard/LeaderboardCard.jsx
// Cozy Crayon One EXP Leaderboard Widget for Home Dashboard (Desktop & Mobile)

import React, { useMemo, useState } from 'react';
import { Trophy, Crown, RefreshCw, Sparkles, Flame, LogIn, ChevronDown, ChevronUp, ChevronRight, X } from 'lucide-react';
import { useLeaderboard } from '../../hooks/useLeaderboard.js';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { getRankTierById, getRankTierInfo } from '../../utils/xpConfig.js';
import { CrayonCard, CrayonButton, CrayonSheet } from '../ui/crayon/index.jsx';
import RankCrestBadge from '../common/RankCrestBadge.jsx';

const PERIOD_TABS = [
  { id: 'weekly', label: 'Tuần này' },
  { id: 'monthly', label: 'Tháng này' },
  { id: 'all_time', label: 'Tổng EXP' },
];

function getInitials(name) {
  const clean = String(name || 'HV').trim();
  if (!clean) return 'HV';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function formatResetCountdown(resetIso) {
  if (!resetIso) return '';
  const diffMs = new Date(resetIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Sắp tổng kết';
  const totalHours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (totalHours >= 24) {
    const days = Math.ceil(totalHours / 24);
    return `Còn ${days} ngày`;
  }
  return `Còn ${totalHours} giờ`;
}

function StreakBadge({ streak, compact = false }) {
  const days = Math.max(0, Number(streak ?? 0));
  const isActive = days > 0;
  return (
    <span
      title={`Chuỗi học liên tiếp ${days} ngày`}
      className={`inline-flex items-center gap-0.5 rounded-full border font-extrabold tabular-nums shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px] sm:text-[11px]'
      } ${
        isActive
          ? 'bg-[#FFF3E0] border-[#F6B76B] text-[#C2410C]'
          : 'bg-[#F4EFE6] border-[#E2D9C8] text-[#8E8176]'
      }`}
    >
      <Flame className={`${compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} ${isActive ? 'fill-[#F97316] text-[#EA580C]' : 'text-[#A09386]'}`} />
      <span>{compact ? `${days}d` : `${days} ngày`}</span>
    </span>
  );
}

function PodiumSlot({ entry, place, compact = false }) {
  if (!entry) return <div className="flex-1" />;
  const tier = getRankTierById(entry.rankTier);
  const isFirst = place === 1;
  const isSecond = place === 2;

  const ringClass = isFirst
    ? 'border-[#E5A13C] bg-[#FFF8E5]'
    : isSecond
      ? 'border-[#94A3B8] bg-[#F8FAFC]'
      : 'border-[#D9A77A] bg-[#FDF4EC]';

  const medalBadge = isFirst
    ? 'bg-[#E5A13C] text-white'
    : isSecond
      ? 'bg-[#64748B] text-white'
      : 'bg-[#B87333] text-white';

  return (
    <div
      className={`flex-1 min-w-0 flex flex-col items-center text-center rounded-2xl border-[1.5px] px-2 py-2.5 transition-transform ${
        isFirst ? '-mt-2 border-[#D98A1C]' : ''
      } ${entry.isMe ? 'ring-2 ring-[#D95D39] ring-offset-1' : ''} ${ringClass}`}
    >
      <div className="relative mb-1.5">
        {isFirst && (
          <Crown className="w-4 h-4 text-[#D97706] fill-[#FBBF24] absolute -top-3 left-1/2 -translate-x-1/2 drop-shadow-2xs" />
        )}
        <div
          className={`${compact ? 'w-10 h-10 text-xs' : 'w-11 h-11 text-sm'} rounded-full border-2 border-[#382E2B] flex items-center justify-center font-black text-white shadow-2xs`}
          style={{ backgroundColor: tier.color }}
        >
          {getInitials(entry.displayName)}
        </div>
        <span
          className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white text-[10px] font-black flex items-center justify-center ${medalBadge}`}
        >
          {place}
        </span>
      </div>

      <div className="w-full truncate text-xs font-extrabold text-[#382E2B]" title={entry.displayName}>
        {entry.displayName}
      </div>

      <span className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-bold ${tier.bgClass}`}>
        <RankCrestBadge tierId={tier.id} size={16} animated={false} />
        <span className="truncate max-w-[68px]">{tier.name}</span>
      </span>

      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1 tabular-nums">
        <div className="text-xs sm:text-sm font-black text-[#D95D39]">
          {Number(entry.periodXp || 0).toLocaleString('vi-VN')} <span className="text-[10px] font-bold text-[#7A6B62]">EXP</span>
        </div>
        <StreakBadge streak={entry.streak} compact />
      </div>
    </div>
  );
}

export function LeaderboardCard({ variant = 'desktop', onRequireLogin }) {
  const isMobile = variant === 'mobile';
  const { user, profile } = useAuth();
  const {
    period,
    setPeriod,
    entries,
    myRank,
    totalParticipants,
    periodResetAt,
    loading,
    error,
    refresh,
  } = useLeaderboard('weekly', 20);
  const [expanded, setExpanded] = useState(false);

  const topThree = useMemo(() => entries.slice(0, 3), [entries]);
  const restEntries = useMemo(() => {
    const rest = entries.slice(3);
    return expanded ? rest : rest.slice(0, isMobile ? 5 : 7);
  }, [entries, expanded, isMobile]);

  const myTotalXp = myRank?.totalXp ?? profile?.total_xp ?? 0;
  const myTierInfo = useMemo(() => getRankTierInfo(myTotalXp), [myTotalXp]);
  const resetText = useMemo(() => formatResetCountdown(periodResetAt), [periodResetAt]);
  const [sheetOpen, setSheetOpen] = useState(false);

  const renderLeaderboardBody = () => (
    <>
      {/* Period Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Chu kỳ bảng xếp hạng"
        className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F5EFE3] border-[1.5px] border-[#E3D7C5]"
      >
        {PERIOD_TABS.map((tab) => {
          const active = period === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setPeriod(tab.id);
                setExpanded(false);
              }}
              className={`min-h-[38px] py-1.5 px-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                active
                  ? 'bg-[#382E2B] text-white shadow-[0_1.5px_0px_#1E1816]'
                  : 'text-[#6E6259] hover:text-[#382E2B] hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content States */}
      {loading && entries.length === 0 ? (
        <div className="space-y-2.5 py-2">
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-[#F3ECE0] animate-pulse border border-[#E3D7C5]" />
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 rounded-xl bg-[#F3ECE0] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-3.5 rounded-2xl bg-[#FBECE7] border-[1.5px] border-[#D95D39] text-center space-y-2">
          <p className="text-xs font-bold text-[#A8382E]">{error}</p>
          <CrayonButton variant="outline" size="sm" onClick={refresh}>
            Thử tải lại
          </CrayonButton>
        </div>
      ) : entries.length === 0 ? (
        <div className="py-5 px-3 rounded-2xl bg-[#FAF5EB] border-[1.5px] border-dashed border-[#D5C7B2] text-center space-y-2">
          <Sparkles className="w-6 h-6 text-[#D98A1C] mx-auto" />
          <p className="text-xs sm:text-sm font-extrabold text-[#382E2B]">
            {period === 'weekly'
              ? 'Tuần mới vừa bắt đầu!'
              : period === 'monthly'
                ? 'Tháng mới chưa có điểm EXP!'
                : 'Chưa có học viên nào ghi điểm EXP.'}
          </p>
          <p className="text-[11px] font-semibold text-[#6E6259]">
            Hoàn thành 1 bài học từ vựng, đọc song ngữ, Shadowing hoặc Dictation để chiếm ngay Top #1!
          </p>
          {period !== 'all_time' && (
            <button
              type="button"
              onClick={() => setPeriod('all_time')}
              className="mt-1 inline-flex items-center gap-1 min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#382E2B] text-xs font-extrabold text-[#382E2B] hover:bg-[#FEF6E0] cursor-pointer"
            >
              Xem Bảng Tổng EXP →
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Top 3 Podium */}
          <div className="flex items-end gap-2 pt-3">
            <PodiumSlot entry={topThree[1]} place={2} compact={isMobile} />
            <PodiumSlot entry={topThree[0]} place={1} compact={isMobile} />
            <PodiumSlot entry={topThree[2]} place={3} compact={isMobile} />
          </div>

          {/* Ranks #4+ */}
          {restEntries.length > 0 && (
            <div className="bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] rounded-2xl overflow-hidden divide-y divide-[#E3D7C5]/70">
              {restEntries.map((entry) => {
                const tier = getRankTierById(entry.rankTier);
                return (
                  <div
                    key={entry.userId || entry.rank}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 transition-colors ${
                      entry.isMe ? 'bg-[#FBECE7]/70' : 'bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 text-center text-xs font-black text-[#6E6259] tabular-nums shrink-0">
                        #{entry.rank}
                      </span>
                      <div
                        className="w-8 h-8 rounded-full border-[1.5px] border-[#382E2B] flex items-center justify-center text-[11px] font-black text-white shrink-0"
                        style={{ backgroundColor: tier.color }}
                      >
                        {getInitials(entry.displayName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-[#382E2B] truncate">
                            {entry.displayName}
                          </span>
                          {entry.isMe && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#D95D39] text-white text-[9px] font-black shrink-0">
                              Bạn
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-[#6E6259]">
                          <RankCrestBadge tierId={tier.id} size={16} animated={false} />
                          <span>{tier.name}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <StreakBadge streak={entry.streak} />
                      <div className="text-right tabular-nums min-w-[46px]">
                        <div className="text-xs sm:text-sm font-black text-[#D95D39]">
                          {Number(entry.periodXp || 0).toLocaleString('vi-VN')}
                        </div>
                        <div className="text-[9px] font-bold text-[#6E6259] uppercase">EXP</div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {entries.length > (isMobile ? 8 : 10) && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="w-full min-h-[42px] py-2 bg-[#FAF5EB] hover:bg-[#EFE6D6] text-xs font-extrabold text-[#382E2B] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  {expanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Thu gọn danh sách</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Xem thêm Top {entries.length}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );

  // Mobile native minimalist view: compact 1-row summary card -> opens full CrayonSheet
  if (isMobile) {
    const rankDisplay = myRank?.rank ? `Hạng #${myRank.rank}` : myTierInfo.current.name;
    const subDisplay = totalParticipants > 0
      ? `${totalParticipants} học viên${resetText ? ` · ${resetText}` : ''}`
      : 'Xem bảng xếp hạng EXP tuần này';
    return (
      <>
        <section className="mb-4">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="w-full min-h-[64px] px-3.5 py-3 rounded-2xl bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] active:bg-[#F5EFE3] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FEF6E0] border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-[#D98A1C]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-black text-[#382E2B] truncate">
                    Bảng xếp hạng EXP
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FEF6E0] text-[#8C5311] text-[10.5px] font-extrabold tabular-nums shrink-0">
                    {rankDisplay}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#6E6259] truncate mt-0.5">
                  {subDisplay}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A09488] shrink-0" />
          </button>
        </section>

        <CrayonSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          labelledBy="mobile-leaderboard-sheet-title"
          className="max-w-lg px-4 pt-1 pb-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E3D7C5]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FEF6E0] border-[1.5px] border-[#382E2B] flex items-center justify-center shrink-0">
                <Trophy className="w-4.5 h-4.5 text-[#D98A1C]" />
              </div>
              <div className="min-w-0">
                <h2 id="mobile-leaderboard-sheet-title" className="text-base font-black text-[#382E2B] truncate">
                  Bảng xếp hạng EXP
                </h2>
                <p className="text-[11px] font-semibold text-[#6E6259] truncate">
                  {subDisplay}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={refresh}
                disabled={loading}
                aria-label="Làm mới bảng xếp hạng"
                className="w-10 h-10 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Đóng"
                className="w-10 h-10 rounded-full bg-[#FFFDF9] border-[1.5px] border-[#E3D7C5] flex items-center justify-center text-[#382E2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3.5">
            {renderLeaderboardBody()}
          </div>
        </CrayonSheet>
      </>
    );
  }

  return (
    <CrayonCard
      as="section"
      padding="lg"
      className="dashboard-desktop-card space-y-4"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[#FEF6E0] border-2 border-[#382E2B] shadow-[1.5px_2px_0px_#382E2B] flex items-center justify-center shrink-0">
            <Trophy className="w-4.5 h-4.5 text-[#D97706]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base lg:text-lg font-black text-[#382E2B] font-quicksand flex items-center gap-1.5 truncate">
              <span>Bảng xếp hạng EXP</span>
            </h3>
            <p className="text-[11px] font-semibold text-[#6E6259] truncate">
              {totalParticipants > 0
                ? `${totalParticipants} học viên thi đua${resetText ? ` · ${resetText}` : ''}`
                : 'Tích EXP từ mọi bài học (trừ Game)'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Làm mới bảng xếp hạng"
          title="Làm mới"
          className="w-8 h-8 rounded-xl bg-[#FAF5EB] hover:bg-[#EFE6D6] border-2 border-[#382E2B]/30 flex items-center justify-center text-[#382E2B] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {renderLeaderboardBody()}

      {/* Footer: Current User Rank & Tier Progress OR Guest CTA */}
      <div className="pt-3 border-t-2 border-dashed border-[#E3D7C5]">
        {user ? (
          <div className="rounded-2xl bg-[#FAF5EB] border-2 border-[#382E2B] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-lg bg-[#382E2B] text-white text-xs font-black tabular-nums shrink-0">
                  {myRank?.rank ? `#${myRank.rank}` : 'Chưa xếp hạng'}
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${myTierInfo.current.bgClass}`}>
                  <RankCrestBadge tierId={myTierInfo.current.id} size={18} animated={false} />
                  <span>{myTierInfo.current.name}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <StreakBadge streak={myRank?.streak} />
                <span className="text-xs font-black text-[#D95D39] tabular-nums">
                  {Number(myRank?.periodXp ?? 0).toLocaleString('vi-VN')} EXP
                  {period !== 'all_time' ? ` · Tổng ${myTierInfo.totalXp.toLocaleString('vi-VN')}` : ''}
                </span>
              </div>
            </div>

            {/* Tier Progress Bar */}
            <div className="w-full h-2.5 bg-[#EBDDCB] rounded-full p-0.5 border border-[#382E2B] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${myTierInfo.progressPct}%`, backgroundColor: myTierInfo.current.barColor }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6E6259]">
              <span className="truncate">
                {myRank?.rank === 1
                  ? '🏆 Bạn đang dẫn đầu bảng xếp hạng!'
                  : myRank?.xpToOvertake > 0
                    ? `Còn +${myRank.xpToOvertake.toLocaleString('vi-VN')} EXP để vượt hạng trên`
                    : myTierInfo.next
                      ? `Còn +${myTierInfo.xpToNextTier.toLocaleString('vi-VN')} EXP lên ${myTierInfo.next.emoji} ${myTierInfo.next.name}`
                      : '👑 Đã đạt bậc Huyền Thoại!'}
              </span>
              {myTierInfo.next && (
                <span className="font-extrabold text-[#382E2B] tabular-nums shrink-0">
                  {myTierInfo.progressPct}% → {myTierInfo.next.emoji}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#FEF6E0] border-2 border-[#382E2B] p-3 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-black text-[#382E2B]">Ghi tên lên Bảng xếp hạng!</div>
              <div className="text-[11px] font-semibold text-[#6E6259]">
                Đăng nhập để tích EXP và thăng 7 bậc hạng cùng HiVocab.
              </div>
            </div>
            <CrayonButton
              variant="primary"
              size="sm"
              onClick={onRequireLogin}
              className="shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng nhập</span>
            </CrayonButton>
          </div>
        )}
      </div>
    </CrayonCard>
  );
}

export default LeaderboardCard;
