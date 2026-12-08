// src/components/arena/CharacterSelectView.jsx
// Dedicated 16-Fighter Selector built 100% with Official HiVocab Crayon One UI Components.
import React, { useState } from 'react';
import { ArrowLeft, Check, Swords, Sparkles } from 'lucide-react';
import { ARENA_CHARACTERS, getCharacterById } from './CharacterRoster.js';
import ArenaStageCanvas from '../arena3d/ArenaStageCanvas.jsx';
import BvnFaceImg from './BvnFaceImg.jsx';
import { playBattleSfx, playCharacterUltiSfx } from '../../services/sound.js';
import { CrayonButton, CrayonCard, CrayonChip } from '../ui/crayon/index.jsx';

export default function CharacterSelectView({
  selectedCharacterId,
  lobbyBg,
  graphicsMode = '3d',
  onSelectCharacter,
  onBack,
  soundMuted,
}) {
  const activeChar = getCharacterById(selectedCharacterId);
  const [previewTrigger, setPreviewTrigger] = useState(null);

  const bleachChars = ARENA_CHARACTERS.filter((c) => c.faction === 'bleach');
  const narutoChars = ARENA_CHARACTERS.filter((c) => c.faction === 'naruto');

  const handlePickChar = (charId) => {
    if (!soundMuted) playBattleSfx('ui_select');
    onSelectCharacter(charId);
    setPreviewTrigger({ id: `pick-${Date.now()}`, clip: 'win' });
  };

  const triggerMove = (clip) => {
    if (!soundMuted) {
      if (clip === 'super') playCharacterUltiSfx(activeChar.id);
      else playBattleSfx('hit');
    }
    setPreviewTrigger({ id: `move-${clip}-${Date.now()}`, clip });
  };

  const renderFighterTile = (char) => {
    const isSelected = char.id === activeChar.id;
    return (
      <button
        key={char.id}
        type="button"
        onClick={() => handlePickChar(char.id)}
        className={`px-focus relative rounded-2xl p-1.5 sm:p-2 border-2 text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
          isSelected
            ? 'bg-[#FDF4DC] border-[#3D352E] shadow-[0_3px_0_#3D352E] -translate-y-0.5'
            : 'bg-white border-[#3D352E]/25 hover:border-[#3D352E] hover:shadow-[0_2px_0_#3D352E]'
        }`}
      >
        {isSelected && (
          <span className="absolute -top-2 right-1 text-[9.5px] font-black bg-[#557A46] text-white px-1.5 py-0.5 rounded-full border border-[#3D352E] z-10 leading-none">
            P1
          </span>
        )}
        <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-[#FAF5EB] border-[1.5px] border-[#3D352E]/40 overflow-hidden flex items-center justify-center shrink-0">
          <BvnFaceImg characterId={char.id} variant="face" size={56} className="w-full h-full object-cover" />
        </div>
        <div className="min-w-0 w-full">
          <div className="text-[10.5px] sm:text-[11px] font-black text-[#3D352E] truncate">{char.shortName}</div>
          <div className="hidden sm:block text-[9.5px] font-bold text-[#6E6259] truncate">{char.name}</div>
        </div>
      </button>
    );
  };

  return (
    <div
      className="relative min-h-[100dvh] w-full overflow-x-clip flex flex-col font-['Quicksand',sans-serif] bg-[#FAF5EB]"
      style={{
        backgroundImage: 'radial-gradient(#E2D6C3 1.2px, transparent 1.2px)',
        backgroundSize: '24px 24px',
      }}
    >
      <div className="relative z-10 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-3.5 sm:py-5 pb-[calc(1rem+env(safe-area-inset-bottom))] flex-1 flex flex-col justify-between gap-4">
        <header className="flex items-center justify-between gap-2.5">
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={() => {
              if (!soundMuted) playBattleSfx('ui_select');
              onBack();
            }}
          >
            <ArrowLeft className="w-4 h-4 text-[#DE5D53]" />
            <span>Quay lại</span>
          </CrayonButton>

          <div className="text-right min-w-0">
            <h1 className="font-crayon text-lg sm:text-2xl font-extrabold text-[#3D352E] leading-tight truncate">
              Chọn Chiến Binh
            </h1>
            <div className="text-[10.5px] sm:text-xs font-bold text-[#6E6259] truncate">
              16 Chiến Binh · Sàn đấu mở hòm ngẫu nhiên mỗi trận
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start lg:items-center my-auto">
          {/* Left Character Showcase */}
          <CrayonCard variant="elevated" padding="md" className="lg:col-span-5 flex flex-col justify-between gap-3">
            <div className="relative h-[215px] sm:h-[285px] rounded-2xl border-2 border-[#3D352E] bg-gradient-to-b from-[#EAF3E7] via-[#FAF5EB] to-[#EFE7DA] overflow-hidden flex flex-col justify-end">
              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10 pointer-events-none">
                <CrayonChip tone="primary" active className="text-[10px] py-0.5 px-2.5">
                  Đang chọn
                </CrayonChip>
                <CrayonChip tone="neutral" className="text-[10px] py-0.5 px-2.5">
                  {activeChar.factionLabel}
                </CrayonChip>
              </div>

              <div className="absolute top-2.5 right-2.5 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border-2 border-[#3D352E] shadow-[0_2px_0_#3D352E] overflow-hidden z-10 pointer-events-none">
                <BvnFaceImg characterId={activeChar.id} variant="big" className="w-full h-full object-cover" />
              </div>

              <div className="absolute inset-0 bottom-14">
                <ArenaStageCanvas
                  graphicsMode={graphicsMode}
                  previewMode
                  transparentBg
                  p1Id={activeChar.id}
                  stageId={lobbyBg?.id || 'muyecun'}
                  previewTrigger={previewTrigger}
                />
              </div>

              <div className="relative z-10 px-3 pb-2.5 pt-2 bg-white/92 border-t-2 border-[#3D352E]/15 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#DE5D53] truncate">
                    {activeChar.title}
                  </div>
                  <h2 className="font-crayon text-base sm:text-xl font-extrabold text-[#3D352E] leading-tight truncate">
                    {activeChar.name}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <CrayonButton variant="outline" size="sm" onClick={() => triggerMove('attack1')} className="min-h-[32px] px-2.5 py-1 text-[11px]">
                    <Swords className="w-3.5 h-3.5 text-[#2A7BA0]" />
                    Đánh
                  </CrayonButton>
                  <CrayonButton variant="secondary" size="sm" onClick={() => triggerMove('super')} className="min-h-[32px] px-2.5 py-1 text-[11px]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Ulti
                  </CrayonButton>
                </div>
              </div>
            </div>

            <CrayonCard variant="soft" padding="sm" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span className="text-[#6E6259]">Tuyệt chiêu tối thượng</span>
                <span className="text-[#DE5D53] font-black text-right">{activeChar.ultiName}</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-[#5E5147] italic leading-relaxed border-l-[3px] border-[#ECA43B] pl-3">
                “{activeChar.quote}”
              </p>
              <CrayonButton variant="primary" size="md" onClick={onBack} className="w-full">
                <Check className="w-4 h-4" />
                Chọn {activeChar.name}
              </CrayonButton>
            </CrayonCard>
          </CrayonCard>

          {/* Right 16-Fighter 2-Faction Grid */}
          <CrayonCard variant="elevated" padding="md" className="lg:col-span-7 space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#E5D8CD] pb-2.5">
              <h3 className="text-sm sm:text-base font-black text-[#3D352E]">
                Danh Sách Chiến Binh ({ARENA_CHARACTERS.length})
              </h3>
              <CrayonChip tone="primary" className="text-[10.5px]">
                BLEACH vs NARUTO
              </CrayonChip>
            </div>

            <div className="space-y-3.5">
              <div>
                <div className="text-[11px] font-black text-[#2A7BA0] mb-2 tracking-wider uppercase">
                  Phe Bleach ({bleachChars.length})
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                  {bleachChars.map(renderFighterTile)}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-black text-[#DE5D53] mb-2 tracking-wider uppercase">
                  Phe Naruto ({narutoChars.length})
                </div>
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                  {narutoChars.map(renderFighterTile)}
                </div>
              </div>
            </div>
          </CrayonCard>
        </div>

        <footer className="text-center text-[11px] font-bold text-[#6E6259]">
          Muốn đổi khung cảnh sảnh chính? Vào mục SETTING ở Menu chính nhé!
        </footer>
      </div>
    </div>
  );
}
