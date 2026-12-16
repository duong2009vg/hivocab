// src/components/common/ProfilePromoBanner.jsx
// Collapsed Cozy Crayon gift bar rendered at top of PageProfile when user skipped the promo popup
// and hasn't claimed the reward yet. Disappears permanently once claimed.
import React, { useState, useEffect, useCallback } from 'react';
import { Gift, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider.jsx';
import {
  fetchUserPromoStatus,
  getCompletedPromoTaskIds,
} from '../../config/promoCampaign.js';

export function ProfilePromoBanner({ className = '' }) {
  const { user, tier } = useAuth();
  const userId = user?.id || '';

  const [campaign, setCampaign] = useState(null);
  const [claimed, setClaimed] = useState(true);
  const [doneCount, setDoneCount] = useState(0);

  const syncStatus = useCallback(async () => {
    if (!userId) {
      setCampaign(null);
      setClaimed(true);
      return;
    }
    const status = await fetchUserPromoStatus(userId);
    setCampaign(status.campaign);
    setClaimed(status.claimed);
    if (status.campaign && !status.claimed) {
      const done = getCompletedPromoTaskIds(userId, status.campaign.campaignId);
      const validIds = new Set((status.campaign.tasks || []).map((t) => t.id));
      setDoneCount(done.filter((id) => validIds.has(id)).length);
    }
  }, [userId]);

  useEffect(() => {
    syncStatus();
  }, [syncStatus]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleRefresh = () => syncStatus();
    const handleClaimed = () => setClaimed(true);
    window.addEventListener('hivocab:promo-updated', handleRefresh);
    window.addEventListener('hivocab:promo-config-changed', handleRefresh);
    window.addEventListener('hivocab:promo-claimed', handleClaimed);
    return () => {
      window.removeEventListener('hivocab:promo-updated', handleRefresh);
      window.removeEventListener('hivocab:promo-config-changed', handleRefresh);
      window.removeEventListener('hivocab:promo-claimed', handleClaimed);
    };
  }, [syncStatus]);

  if (!userId || claimed || !campaign?.enabled || tier !== 'free') {
    return null;
  }

  const tierLabel = campaign.tier === 'premium' ? 'Premium' : 'Pro';
  const totalTasks = Array.isArray(campaign.tasks) ? campaign.tasks.length : 0;

  return (
    <section
      aria-label="Quà tặng Pro chưa nhận"
      className={`rounded-3xl border-2 border-[#3D352E] bg-gradient-to-r from-[#FFF0C2] via-[#FAF5EB] to-[#FDE8DF] shadow-[0_4px_0px_#3D352E] p-4 sm:px-5 sm:py-4 font-['Quicksand',sans-serif] ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] p-1 shrink-0 -rotate-3">
            <img
              src={`/mascot/${campaign.mascot || 'mascot_celebrating.png'}`}
              alt="Bé Hổ HiVocab"
              className="w-full h-full object-contain"
              onError={(e) => {
                e.currentTarget.src = '/mascot/mascot_cozy.png';
              }}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#F5B745] border border-[#3D352E] text-[#3D352E]">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Chưa nhận quà</span>
              </span>
              <span className="text-[11px] font-black text-[#557A46]">
                {totalTasks > 0
                  ? `Tiến độ: ${doneCount}/${totalTasks} bước`
                  : 'Miễn phí · Không cần nhiệm vụ'}
              </span>
            </div>
            <h3 className="font-heading font-black text-sm sm:text-base text-[#3D352E] mt-1 truncate">
              {campaign.title} ({tierLabel} {campaign.months} tháng)
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('hivocab:open-promo-modal'))}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#DE5D53] hover:bg-[#cc4c42] text-white border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] active:translate-y-0.5 text-xs sm:text-sm font-black shrink-0 cursor-pointer transition-all"
        >
          <Gift className="w-4 h-4 shrink-0" />
          <span>{totalTasks === 0 || doneCount >= totalTasks ? campaign.claimButtonText : 'Mở nhận quà'}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </section>
  );
}

export default ProfilePromoBanner;
