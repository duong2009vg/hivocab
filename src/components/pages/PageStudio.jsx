// src/components/pages/PageStudio.jsx
// Unified HiVocab Shadowing, Dictation & Pronunciation Studio
// Powered by cloned PeakFour core algorithms & datasets + Modal.com OpenPronounce/Kokoro API

import React, { useState, useEffect } from 'react';
import { Video, Keyboard, Volume2, Sparkles, Loader2, Plus } from 'lucide-react';
import {
  getPreferredStudioVoice,
  setPreferredStudioVoice,
  stopStudioAudio,
} from '../../services/studioService.js';
import { supabase } from '../../lib/supabaseClient.js';
import { registerReportContext } from '../../utils/browserLogger.js';
import ShadowingTab from '../studio/ShadowingTab.jsx';
import DictationTab from '../studio/DictationTab.jsx';
import IpaLabTab from '../studio/IpaLabTab.jsx';
import { CrayonCard, CrayonButton } from '../ui/crayon/index.jsx';

export function PageStudio({ onWorkspaceModeChange } = {}) {
  const [activeTab, setActiveTab] = useState('shadowing'); // 'shadowing' | 'dictation' | 'ipa'
  const [shadowingVideoOpen, setShadowingVideoOpen] = useState(false);
  const [showShadowingAddForm, setShowShadowingAddForm] = useState(false);
  const [shadowingQuota, setShadowingQuota] = useState({ used: 0, limit: 5, authenticated: false });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [shadowingClips, setShadowingClips] = useState([]);
  const [dictationCatalog, setDictationCatalog] = useState(null);
  const [phonemeData, setPhonemeData] = useState(null);
  const [minimalPairsData, setMinimalPairsData] = useState(null);
  const [voicesList, setVoicesList] = useState([]);

  const [selectedVoice, setSelectedVoice] = useState(() => getPreferredStudioVoice());

  useEffect(() => {
    let active = true;

    async function loadDatasets() {
      setLoading(true);
      setLoadError('');
      try {
        let authHeaders = {};
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session?.access_token) {
            authHeaders = { Authorization: `Bearer ${data.session.access_token}` };
          }
        } catch (_) {}

        const [shRes, dicRes, ipaRes, mpRes, vRes] = await Promise.all([
          fetch('/api/corpus?name=studio-shadowing-index', { headers: authHeaders }),
          fetch('/api/corpus?name=studio-dictation', { headers: authHeaders }),
          fetch('/api/corpus?name=studio-phoneme', { headers: authHeaders }),
          fetch('/api/corpus?name=studio-minimal-pairs', { headers: authHeaders }),
          fetch('/api/corpus?name=studio-voices', { headers: authHeaders }),
        ]);
        if (!shRes.ok || !dicRes.ok || !ipaRes.ok || !mpRes.ok) {
          throw new Error('Không thể tải dữ liệu học liệu Studio.');
        }
        const [shJson, dicJson, ipaJson, mpJson, vJson] = await Promise.all([
          shRes.json(),
          dicRes.json(),
          ipaRes.json(),
          mpRes.json(),
          vRes.ok ? vRes.json() : Promise.resolve({ voices: [] }),
        ]);

        if (!active) return;
        setShadowingClips(Array.isArray(shJson?.clips) ? shJson.clips : []);
        setDictationCatalog(dicJson);
        setPhonemeData(ipaJson);
        setMinimalPairsData(mpJson);
        setVoicesList(Array.isArray(vJson?.voices) ? vJson.voices : []);
      } catch (err) {
        if (active) setLoadError(err?.message || 'Lỗi tải dữ liệu.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDatasets();

    return () => {
      active = false;
      stopStudioAudio();
    };
  }, []);

  const isExpandedView = activeTab === 'shadowing' && shadowingVideoOpen;

  useEffect(() => {
    return registerReportContext('studio', () => ({
      activeTab,
      shadowingVideoOpen: Boolean(shadowingVideoOpen),
      selectedVoice: selectedVoice || null,
      loading: Boolean(loading),
      loadError: loadError || null,
    }));
  }, [activeTab, shadowingVideoOpen, selectedVoice, loading, loadError]);

  useEffect(() => {
    if (typeof onWorkspaceModeChange === 'function') {
      onWorkspaceModeChange(isExpandedView);
    }
  }, [isExpandedView, onWorkspaceModeChange]);

  useEffect(() => {
    return () => {
      if (typeof onWorkspaceModeChange === 'function') {
        onWorkspaceModeChange(false);
      }
    };
  }, [onWorkspaceModeChange]);

  const handleVoiceChange = (nextVoice) => {
    setSelectedVoice(nextVoice);
    setPreferredStudioVoice(nextVoice);
  };

  const tabs = [
    {
      id: 'shadowing',
      label: 'Shadowing Video',
      shortLabel: 'Shadowing',
      badge: shadowingClips.length || 12,
      icon: Video,
    },
    {
      id: 'dictation',
      label: 'Dictation Hội thoại',
      shortLabel: 'Dictation',
      badge: dictationCatalog?.lessons?.length || 139,
      icon: Keyboard,
    },
    {
      id: 'ipa',
      label: 'IPA & Phát âm AI',
      shortLabel: 'IPA & AI',
      badge: '44 âm',
      icon: Sparkles,
    },
  ];

  return (
    <div
      id="page-studio"
      className="page active min-h-screen text-[#3D352E] bg-[#FAF5EB] font-['Quicksand',sans-serif]"
    >
      <div className={`w-full min-w-0 ${isExpandedView ? 'pl-0' : 'lg:pl-[var(--sidebar-w,244px)]'}`}>
        <div
          className={`mx-auto px-3 sm:px-6 xl:px-8 pwa-safe-top ${
            isExpandedView
              ? 'max-w-[1600px] pt-2.5 sm:pt-3 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10'
              : 'max-w-[1440px] pt-3 sm:pt-4 lg:pt-5 space-y-3 sm:space-y-4 hi-mobile-pb lg:pb-12'
          }`}
        >
          {/* Compact Top Bar: Mode Switcher Pills + Right Action (hidden inside video study detail view) */}
          {!isExpandedView && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            <nav
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F5EFE3] border-[1.5px] border-[#E3D7C5] sm:bg-transparent sm:border-0 sm:p-0 sm:flex sm:flex-wrap sm:gap-2.5"
              aria-label="Chế độ luyện tập Studio"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-1.5 sm:py-2.5 rounded-full sm:border-2 text-xs sm:text-sm font-extrabold transition-all cursor-pointer min-w-0 ${
                      isActive
                        ? 'bg-[#3D6130] text-white sm:border-[#3D352E] shadow-[0_2px_0px_#3D352E]'
                        : 'text-[#554D42] sm:bg-white sm:border-[#3D352E] hover:bg-white/60 sm:hover:bg-[#FAF5EB] sm:hover:-translate-y-0.5 active:translate-y-0.5 sm:shadow-[0_2px_0px_#3D352E] sm:active:shadow-[0_1px_0px_#3D352E]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="sm:hidden truncate">{tab.shortLabel}</span>
                      <span className="hidden sm:inline truncate">{tab.label}</span>
                    </div>
                    <span
                      className={`hidden sm:inline-block px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black border leading-none ${
                        isActive
                          ? 'bg-[#F4E3B4] text-[#3D352E] border-[#3D352E]'
                          : 'bg-[#FAF5EB] text-[#786F66] border-[#E8DEC8]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Right action: Add YouTube button on Shadowing library, or Voice Selector on TTS tabs */}
            {activeTab === 'shadowing' && !shadowingVideoOpen && (
              <div className="flex items-center sm:ml-auto shrink-0">
                <CrayonButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowShadowingAddForm((prev) => !prev)}
                  className="w-full sm:w-auto min-h-[42px] gap-1.5 px-3.5 sm:px-4 shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Thêm video YouTube</span>
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-black leading-none tabular-nums">
                    {shadowingQuota.unlimited
                      ? `${shadowingQuota.used} · ∞`
                      : shadowingQuota.authenticated
                        ? `${shadowingQuota.used}/${shadowingQuota.limit}`
                        : `Tối đa ${shadowingQuota.limit}`}
                  </span>
                </CrayonButton>
              </div>
            )}

            {activeTab !== 'shadowing' && voicesList.length > 0 && (
              <div className="flex items-center sm:ml-auto shrink-0">
                <label className="flex items-center gap-1.5 bg-white border-2 border-[#3D352E] rounded-full px-3 sm:px-3.5 py-1.5 shadow-[0_2px_0px_#3D352E] text-[11px] sm:text-xs font-bold max-w-[210px] sm:max-w-none">
                  <Volume2 className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                  <select
                    value={selectedVoice}
                    onChange={(e) => handleVoiceChange(e.target.value)}
                    aria-label="Chọn giọng đọc Kokoro"
                    className="bg-transparent font-extrabold text-[#3D352E] focus:outline-none cursor-pointer truncate"
                  >
                    {voicesList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.accent})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            </div>
          )}

          {/* Main Content */}
          {loading ? (
            <CrayonCard variant="elevated" padding="lg" className="p-10 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#557A46]" />
              <p className="text-sm font-bold text-[#786F66]">Đang nạp học liệu Shadowing & Dictation…</p>
            </CrayonCard>
          ) : loadError ? (
            <CrayonCard variant="elevated" padding="md" className="bg-[#FDECE8] text-sm font-bold text-[#B53D2A]">
              {loadError}
            </CrayonCard>
          ) : (
            <>
              {activeTab === 'shadowing' && (
                <ShadowingTab
                  clips={shadowingClips}
                  voice={selectedVoice}
                  onVideoOpenChange={setShadowingVideoOpen}
                  showAddForm={showShadowingAddForm}
                  onShowAddFormChange={setShowShadowingAddForm}
                  onQuotaChange={setShadowingQuota}
                />
              )}
              {activeTab === 'dictation' && (
                <DictationTab
                  catalog={dictationCatalog}
                  voice={selectedVoice}
                />
              )}
              {activeTab === 'ipa' && (
                <IpaLabTab
                  phonemeData={phonemeData}
                  minimalPairsData={minimalPairsData}
                  voice={selectedVoice}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default PageStudio;
