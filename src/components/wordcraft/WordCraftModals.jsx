// src/components/wordcraft/WordCraftModals.jsx
// All Word Craft pop-ups built on ResponsiveModal -> guaranteed to fit PC & mobile viewports cleanly.
import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Copy,
  FlaskConical,
  Folder,
  HelpCircle,
  LayoutGrid,
  LogIn,
  Puzzle,
  Share2,
  Sparkles,
  Trophy,
  Volume2,
  ArrowRight,
  Search,
} from 'lucide-react';
import ResponsiveModal from './ResponsiveModal.jsx';
import { CrayonButton } from '../ui/crayon/index.jsx';
import { playWordAudio } from '../../services/audioService.js';
import { formatDailyShareText } from '../../services/wordCraftEngine.js';
import { SOURCE_LABELS } from '../../services/wordCraftPackLoader.js';

/**
 * Circular Top-Left Button Pop-up: contains ALL game info & sequential mode/chapter/level selectors.
 */
export function GameHubModal({
  open,
  onClose,
  packData,
  mode,
  folderId,
  levelId,
  sandboxId,
  dailyPuzzle,
  dailyStageIdx,
  dailyStageDone,
  progress,
  user,
  onSelectGuidedLevel,
  onSelectSandboxPack,
  onSelectDailyStage,
  onOpenCodex,
  onOpenHelp,
  onOpenDailyShare,
  onOpenLogin,
}) {
  const [tab, setTab] = useState(mode || 'guided');
  const [selectedFolderId, setSelectedFolderId] = useState(folderId || 'thpt');
  const discoveredSet = new Set(progress?.discoveredRuleIds || []);

  // Keep active tab & folder synced when opened
  React.useEffect(() => {
    if (open) {
      setTab(mode || 'guided');
      if (folderId) setSelectedFolderId(folderId);
    }
  }, [open, mode, folderId]);

  const folders = packData?.folders || [];
  const activeFolder = folders.find((f) => f.id === selectedFolderId) || folders[0];
  const folderLevels = (packData?.levels || []).filter((lv) => lv.folderId === activeFolder?.id);
  const chapterShortMap = new Map(
    (packData?.chapters || []).map((c) => [c.id, c.shortTitle || c.title])
  );

  const folderToneMap = {
    terracotta: { active: 'bg-[#D95D39] text-white border-[#382E2B]', badge: 'bg-[#FCECE6] text-[#8C331A]' },
    plum: { active: 'bg-[#6B4C7A] text-white border-[#382E2B]', badge: 'bg-[#F3ECF6] text-[#412A4D]' },
    cerulean: { active: 'bg-[#2A7BA0] text-white border-[#382E2B]', badge: 'bg-[#E6F2F7] text-[#1B4F69]' },
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Ghép từ"
      subtitle={`Đã mở ${progress?.discoveredRuleIds?.length || 0}/${packData?.rules?.length || 0} từ · Chọn thư mục & bài học`}
      icon={<LayoutGrid className="w-5 h-5 text-[#D95D39]" />}
      size="lg"
      testId="wc-hub-modal"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CrayonButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose?.();
                onOpenCodex?.();
              }}
              data-testid="wc-open-codex"
            >
              <BookOpen className="w-4 h-4 text-[#4D6B53]" />
              Sổ Giả Kim ({progress?.discoveredRuleIds?.length || 0})
            </CrayonButton>
            <CrayonButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose?.();
                onOpenHelp?.();
              }}
              data-testid="wc-open-help"
            >
              <HelpCircle className="w-4 h-4 text-[#2A7BA0]" />
              Cách chơi
            </CrayonButton>
          </div>

          {!user && onOpenLogin && (
            <CrayonButton
              variant="primary"
              size="sm"
              onClick={() => {
                onClose?.();
                onOpenLogin();
              }}
            >
              <LogIn className="w-4 h-4" />
              Lưu vào FSRS-6
            </CrayonButton>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* 3 Modes Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#F5EFE3] p-1.5 rounded-2xl border border-[#E3D7C5]">
          {[
            { id: 'guided', label: 'Ghép từ', icon: Compass },
            { id: 'sandbox', label: 'Săn Word Form', icon: FlaskConical },
            { id: 'daily', label: `Hôm nay (${dailyPuzzle.dateLabelVi || `#${dailyPuzzle.puzzleNumber}`})`, icon: CalendarDays },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`wc-hub-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#FFFDF9] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_2px_0_#382E2B]'
                    : 'text-[#6E6259] hover:text-[#382E2B] border-2 border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* MODE 1: GHÉP TỪ — Separate Selectable Folders (Ôn thi THPT · THPT 9+ · Voca IELTS) */}
        {tab === 'guided' && (
          <div className="space-y-3.5">
            {/* Folder Cards Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {folders.map((folder) => {
                const fLevels = (packData?.levels || []).filter((l) => l.folderId === folder.id);
                const fDone = fLevels.filter((l) => progress?.completedLevels?.[l.id]).length;
                const isSelected = activeFolder?.id === folder.id;
                const tone = folderToneMap[folder.tone] || folderToneMap.terracotta;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    data-testid={`wc-folder-${folder.id}`}
                    onClick={() => setSelectedFolderId(folder.id)}
                    className={`text-left rounded-2xl border-2 p-3 transition-all cursor-pointer ${
                      isSelected
                        ? `${tone.active} shadow-[0_3px_0_#382E2B]`
                        : 'bg-[#FAF5EB] text-[#382E2B] border-[#E3D7C5] hover:border-[#382E2B]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-xs sm:text-sm truncate">
                        <Folder className="w-4 h-4 shrink-0" />
                        <span className="truncate">{folder.title}</span>
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold tabular-nums ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-[#FFFDF9] text-[#382E2B] border border-[#E3D7C5]'
                        }`}
                      >
                        {fDone}/{fLevels.length}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] font-semibold mt-1 line-clamp-2 ${
                        isSelected ? 'text-white/85' : 'text-[#6E6259]'
                      }`}
                    >
                      {folder.badge} · {fLevels.length} bài học
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Folder's Sequential Lessons */}
            {activeFolder && (
              <section
                data-testid={`wc-folder-panel-${activeFolder.id}`}
                className="rounded-2xl bg-[#FAF5EB] border-2 border-[#E3D7C5] p-3 space-y-2.5"
              >
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-[#382E2B]">
                    Thư mục: {activeFolder.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#6E6259]">{activeFolder.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {folderLevels.map((lv) => {
                    const isActive = mode === 'guided' && levelId === lv.id;
                    const isDone = Boolean(progress?.completedLevels?.[lv.id]);
                    const chTag = chapterShortMap.get(lv.chapter) || '';
                    return (
                      <button
                        key={lv.id}
                        type="button"
                        data-testid={`wc-select-level-${lv.id}`}
                        onClick={() => {
                          onSelectGuidedLevel?.(lv.folderId, lv.chapter, lv.id);
                          onClose?.();
                        }}
                        className={`text-left rounded-xl border-2 px-3 py-2 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isActive
                            ? 'bg-[#382E2B] text-white border-[#382E2B]'
                            : isDone
                              ? 'bg-[#EAF1EC] text-[#283C2C] border-[#4D6B53]/60 hover:border-[#4D6B53]'
                              : 'bg-[#FFFDF9] text-[#382E2B] border-[#E3D7C5] hover:border-[#382E2B]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">
                            {lv.folderOrder || lv.order}. {lv.title}
                          </p>
                          <p
                            className={`text-[11px] font-semibold truncate mt-0.5 ${
                              isActive ? 'text-white/75' : 'text-[#6E6259]'
                            }`}
                          >
                            {chTag} · {lv.targets.length} câu
                          </p>
                        </div>
                        {isDone ? (
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#A7E3B5]' : 'text-[#4D6B53]'}`}
                          />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* MODE 2: SĂN WORD FORM — High-yield Word Family Alchemy Labs */}
        {tab === 'sandbox' && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#6E6259]">
              Kéo thả ghép tự do các gốc từ &amp; phụ tố trên bàn — 100% từ ghép ra đều chuẩn từ điển tiếng Anh.
            </p>
            {(packData?.sandboxPacks || []).length === 0 ? (
              <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-4 text-center text-xs font-semibold text-[#6E6259]">
                Hãy quay lại Bản đồ và chọn một Level (A1 → C2) để mở xưởng Săn Word Form của trình độ đó.
              </div>
            ) : (
              (packData?.sandboxPacks || []).map((sb, idx) => {
                const sbRuleIds = Array.isArray(sb?.ruleIds) ? sb.ruleIds : [];
                const found = sbRuleIds.filter((id) => discoveredSet.has(id)).length;
                const isActive = mode === 'sandbox' && sandboxId === sb.id;
                return (
                  <button
                    key={sb.id}
                    type="button"
                    data-testid={`wc-select-sandbox-${sb.id}`}
                    onClick={() => {
                      onSelectSandboxPack?.(sb.id);
                      onClose?.();
                    }}
                    className={`w-full text-left rounded-2xl border-2 px-3.5 py-3 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isActive
                        ? 'bg-[#382E2B] text-white border-[#382E2B]'
                        : 'bg-[#FAF5EB] text-[#382E2B] border-[#E3D7C5] hover:border-[#382E2B]/55'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">
                        {idx + 1}. {sb.title}
                      </p>
                      <p
                        className={`text-xs font-semibold mt-0.5 truncate ${
                          isActive ? 'text-white/75' : 'text-[#6E6259]'
                        }`}
                      >
                        {sb.subtitle}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-[#FFFDF9] text-[#4D6B53] border border-[#E3D7C5]'
                      }`}
                    >
                      {found}/{sbRuleIds.length}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* MODE 3: DAILY PUZZLE — Sequential Stages 1 -> 4 */}
        {tab === 'daily' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#FDF3DF] border border-[#D98A1C]/50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-extrabold text-[#7C4B08]">
                  Thử thách THPT #{dailyPuzzle.puzzleNumber} ({dailyPuzzle.dateKey})
                </p>
                <p className="text-[11px] font-semibold text-[#7C4B08]/85">
                  4 chặng xuyên suốt 4 chương — làm mới mỗi ngày lúc 00:00 giờ VN
                </p>
              </div>
              {dailyStageDone?.some(Boolean) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onOpenDailyShare?.();
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#D95D39] text-white text-xs font-extrabold cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Chia sẻ
                </button>
              )}
            </div>

            <div className="space-y-2">
              {dailyPuzzle.stages.map((st, idx) => {
                const done = Boolean(dailyStageDone?.[idx]);
                const active = mode === 'daily' && dailyStageIdx === idx;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`wc-select-daily-${idx}`}
                    onClick={() => {
                      onSelectDailyStage?.(idx);
                      onClose?.();
                    }}
                    className={`w-full text-left rounded-2xl border-2 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      active
                        ? 'bg-[#D95D39] text-white border-[#382E2B]'
                        : done
                          ? 'bg-[#EAF1EC] text-[#283C2C] border-[#4D6B53]/55'
                          : 'bg-[#FAF5EB] text-[#382E2B] border-[#E3D7C5] hover:border-[#382E2B]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold truncate">
                        Chặng {idx + 1} (Chương {st.chapter}): {st.title}
                      </p>
                      <p
                        className={`text-[11px] font-semibold truncate ${
                          active ? 'text-white/80' : 'text-[#6E6259]'
                        }`}
                      >
                        {st.targets.length} mục tiêu
                      </p>
                    </div>
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 shrink-0 opacity-50" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}

/**
 * Full Target List Pop-up when clicking the floating jigsaw clue piece on the tabletop.
 */
export function ClueListModal({
  open,
  onClose,
  mode,
  level,
  sandbox,
  ruleIndex,
  solvedRuleIds = [],
  discoveredSet,
  onSelectRule,
}) {
  const solvedSet = new Set(solvedRuleIds);

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={mode === 'sandbox' ? sandbox?.title || 'Săn Word Form' : level?.title || 'Nhiệm vụ màn chơi'}
      subtitle={mode === 'sandbox' ? sandbox?.subtitle : level?.subtitle}
      icon={<Puzzle className="w-5 h-5 text-[#4D6B53]" />}
      size="md"
      testId="wc-clue-modal"
    >
      {mode === 'sandbox' ? (
        <div className="space-y-2">
          {(sandbox?.ruleIds || []).map((rid) => {
            const rule = ruleIndex.byId.get(rid);
            if (!rule) return null;
            const found = discoveredSet?.has(rid);
            return (
              <div
                key={rid}
                onClick={() => found && onSelectRule?.(rule)}
                className={`rounded-2xl border-2 p-3 flex items-center justify-between gap-2 ${
                  found
                    ? 'bg-[#EAF1EC] border-[#4D6B53] cursor-pointer'
                    : 'bg-[#FAF5EB] border-[#E3D7C5]'
                }`}
              >
                {found ? (
                  <>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <CheckCircle2 className="w-4 h-4 text-[#4D6B53] shrink-0" />
                        <span className="font-extrabold text-sm text-[#382E2B]">{rule.result.word}</span>
                        <span className="font-mono text-[11px] text-[#6E6259]">{rule.result.ipa}</span>
                      </div>
                      <p className="text-xs font-semibold text-[#6E6259] mt-0.5">{rule.result.vi}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playWordAudio(rule.result.word);
                      }}
                      className="shrink-0 w-9 h-9 rounded-xl bg-[#E6F2F7] text-[#1D5B78] flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <span className="text-xs font-bold text-[#6E6259]">
                    ? ? ? ({rule.result.pos}) — Kéo mảnh ghép trên bàn để khám phá
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {(level?.targets || []).map((target) => {
            const solved = solvedSet.has(target.ruleId);
            const rule = ruleIndex.byId.get(target.ruleId);
            return (
              <div
                key={target.ruleId}
                onClick={() => solved && rule && onSelectRule?.(rule)}
                className={`rounded-2xl border-2 p-3 transition-all ${
                  solved ? 'bg-[#EAF1EC] border-[#4D6B53] cursor-pointer' : 'bg-[#FAF5EB] border-[#E3D7C5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
                    {target.slotLabel}
                  </span>
                  {solved ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#283C2C]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4D6B53]" />
                      {rule?.result?.word}
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-[#D98A1C]">Cần ghép</span>
                  )}
                </div>
                {target.sentenceEn ? (
                  <>
                    <p className="text-xs sm:text-sm font-bold text-[#382E2B]">
                      {solved && rule
                        ? target.sentenceEn.replace('_____', `[ ${rule.result.word} ]`)
                        : target.sentenceEn}
                    </p>
                    <p className="text-xs font-semibold text-[#6E6259] mt-1">{target.sentenceVi}</p>
                  </>
                ) : (
                  <p className="text-xs sm:text-sm font-bold text-[#382E2B]">
                    Nghĩa cần tạo: <span className="text-[#6E6259]">{target.hintVi}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ResponsiveModal>
  );
}

export function HelpModal({ open, onClose }) {
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Cách chơi Ghép từ"
      subtitle="Nắm luật ghép trên bàn 3D trong 20 giây"
      icon={<HelpCircle className="w-5 h-5 text-[#2A7BA0]" />}
      size="md"
      testId="wc-help-modal"
      footer={
        <div className="flex justify-end">
          <CrayonButton variant="primary" size="sm" onClick={onClose}>
            Đã hiểu, vào ghép ngay
          </CrayonButton>
        </div>
      }
    >
      <div className="space-y-3.5 text-sm leading-relaxed">
        <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3">
          <p className="font-extrabold text-[#382E2B] mb-1">1. Kéo-thả tự do như chơi xếp hình thật</p>
          <p className="text-xs sm:text-sm text-[#6E6259] font-semibold">
            Kéo bất kỳ mảnh ghép 3D nào thả chồng lên nhau (hoặc chạm 2 mảnh liên tiếp). Khi ghép đúng, <strong>hai mảnh sẽ gộp lại thành một khối 3D duy nhất</strong> và biến đổi ngay lập tức thành từ tiếng Anh chuẩn. Bạn có thể kéo khối đã ghép đi bất cứ đâu hoặc tiếp tục gắn thêm tiền/hậu tố vào nó!
          </p>
        </div>

        <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 space-y-2">
          <p className="font-extrabold text-[#382E2B]">2. Phân biệt màu &amp; khớp mảnh 3D</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-bold">
            <div className="px-2.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#382E2B]/40 text-[#382E2B]">
              Kem gỗ (ở giữa) — Từ gốc cần biến đổi
            </div>
            <div className="px-2.5 py-2 rounded-xl bg-[#FDF3DF] border border-[#D98A1C]/50 text-[#7C4B08]">
              Vàng Amber — Chip thì ([V2], [V3], [V-ing], [Số nhiều])
            </div>
            <div className="px-2.5 py-2 rounded-xl bg-[#E6F2F7] border border-[#2A7BA0]/50 text-[#1D5B78]">
              Xanh Cerulean — Tiền tố gắn đầu (un-, im-, ir-, re-)
            </div>
            <div className="px-2.5 py-2 rounded-xl bg-[#FCECE6] border border-[#D95D39]/50 text-[#8C331A]">
              Cam Terracotta — Hậu tố gắn đuôi (-ion, -ive, -ly, -ment)
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3 space-y-1.5">
          <p className="font-extrabold text-[#382E2B]">3. Nguồn ngữ liệu từ điển chuẩn (0% AI tự bịa từ)</p>
          <ul className="text-xs sm:text-sm text-[#6E6259] font-semibold list-disc pl-4 space-y-1">
            <li>Mọi từ ghép, gốc từ &amp; phiên âm đều được kiểm chứng chéo ≥ 2 nguồn học thuật uy tín: <strong>Open English WordNet 2026</strong> (CC BY 4.0), <strong>MorphyNet</strong> (CC BY-SA 3.0), <strong>UniMorph English</strong> (CC BY-SA 4.0), <strong>CEFR-J / Octanove</strong> &amp; <strong>Open IPA Dict</strong>.</li>
            <li>Từ không tồn tại hoặc rơi đúng bẫy dịch Việt–Anh (<em>do a decision</em>, <em>inpossible</em>) sẽ rung và bật lại kèm giải thích.</li>
            <li>Từ đúng tiếng Anh nhưng chưa phải đích của màn vẫn gộp thành công và tặng <strong>+1 Bonus</strong> lưu vào Sổ Giả Kim.</li>
          </ul>
        </div>
      </div>
    </ResponsiveModal>
  );
}

export function CodexModal({ open, onClose, packData, discoveredIds = [], onSelectRule }) {
  const [filterCh, setFilterCh] = useState(0);
  const [query, setQuery] = useState('');
  const discoveredSet = new Set(discoveredIds);

  const rules = (packData?.rules || []).filter((r) => {
    if (filterCh !== 0 && r.chapter !== filterCh) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        r.result.word.toLowerCase().includes(q) ||
        r.result.vi.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalCount = packData?.rules?.length || 0;

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Sổ Giả Kim Từ Vựng"
      subtitle={`Đã mở khóa ${discoveredIds.length}/${totalCount} từ & cụm chuẩn THPT`}
      icon={<BookOpen className="w-5 h-5 text-[#4D6B53]" />}
      size="lg"
      testId="wc-codex-modal"
    >
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6E6259] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm từ đã ghép hoặc nghĩa tiếng Việt..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF5EB] border border-[#E3D7C5] text-sm font-semibold text-[#382E2B] focus:outline-none focus:border-[#4D6B53]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 0, label: 'Tất cả' },
              { id: 1, label: 'Biến hình' },
              { id: 2, label: 'Gia đình từ' },
              { id: 3, label: 'Collocation' },
              { id: 4, label: 'Idiom' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterCh(tab.id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  filterCh === tab.id
                    ? 'bg-[#4D6B53] text-white border-[#382E2B]'
                    : 'bg-[#FFFDF9] text-[#6E6259] border-[#E3D7C5] hover:bg-[#FAF5EB]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {rules.map((rule) => {
            const unlocked = discoveredSet.has(rule.id);
            return (
              <div
                key={rule.id}
                onClick={() => unlocked && onSelectRule?.(rule)}
                className={`rounded-2xl border p-3 transition-all ${
                  unlocked
                    ? 'bg-[#FFFDF9] border-[#382E2B]/35 hover:border-[#4D6B53] cursor-pointer'
                    : 'bg-[#FAF5EB]/70 border-[#E3D7C5] opacity-70'
                }`}
              >
                {unlocked ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-sm text-[#382E2B]">
                          {rule.result.word}
                        </span>
                        <span className="font-mono text-[11px] text-[#6E6259]">
                          {rule.result.ipa}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#6E6259] mt-0.5 line-clamp-2">
                        {rule.result.vi}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playWordAudio(rule.result.word);
                      }}
                      aria-label={`Nghe ${rule.result.word}`}
                      className="shrink-0 w-9 h-9 rounded-xl bg-[#E6F2F7] hover:bg-[#D5E9F2] text-[#1D5B78] flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-sm text-[#6E6259] tracking-widest">
                        • • • • •
                      </p>
                      <p className="text-[11px] font-semibold text-[#6E6259] mt-0.5">
                        Chương {rule.chapter} · Chưa khám phá
                      </p>
                    </div>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#E3D7C5]/60 text-[#6E6259]">
                      Khóa
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ResponsiveModal>
  );
}

export function WordDetailModal({ rule, open, onClose, user, onOpenLogin }) {
  if (!rule) return null;
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={rule.result.word}
      subtitle={`${rule.result.ipa} · ${rule.result.pos}`}
      icon={<Sparkles className="w-5 h-5 text-[#D98A1C]" />}
      size="sm"
      testId="wc-word-detail-modal"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={() => playWordAudio(rule.result.word)}
          >
            <Volume2 className="w-4 h-4" />
            Nghe phát âm
          </CrayonButton>
          {!user && onOpenLogin && (
            <CrayonButton variant="primary" size="sm" onClick={onOpenLogin}>
              <LogIn className="w-4 h-4" />
              Lưu vào FSRS-6
            </CrayonButton>
          )}
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        {rule.result.literalVi ? (
          <div className="rounded-2xl bg-[#F3ECF6] border border-[#6B4C7A]/35 p-3">
            <p className="text-xs line-through text-[#6E6259] font-semibold">
              {rule.result.literalVi}
            </p>
            <p className="text-sm font-extrabold text-[#442C50] mt-1">
              Nghĩa bóng: {rule.result.vi}
            </p>
          </div>
        ) : (
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
              Nghĩa tiếng Việt
            </p>
            <p className="font-extrabold text-base text-[#382E2B] mt-0.5">{rule.result.vi}</p>
          </div>
        )}

        {rule.result.enDef && (
          <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E6259]">
              Định nghĩa tiếng Anh (WordNet)
            </p>
            <p className="text-xs font-semibold text-[#382E2B] mt-0.5 italic">
              {rule.result.enDef}
            </p>
          </div>
        )}

        {rule.result.morphNote && (
          <div className="rounded-2xl bg-[#FDF3DF]/80 border border-[#D98A1C]/40 p-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#7C4B08]">
              Quy tắc biến đổi hình thái
            </p>
            <p className="text-xs sm:text-sm font-semibold text-[#382E2B] mt-1">
              {rule.result.morphNote}
            </p>
          </div>
        )}

        {rule.provenance?.sources?.length > 0 && (
          <div className="rounded-2xl bg-[#EAF1EC]/85 border border-[#4D6B53]/35 p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#283C2C]">
                Đã kiểm chứng từ điển
              </span>
              {rule.provenance?.cefr && (
                <span className="px-2 py-0.5 rounded-full bg-[#382E2B] text-[#FFFDF9] text-[10px] font-extrabold">
                  CEFR {rule.provenance.cefr}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {rule.provenance.sources.map((srcId) => (
                <span
                  key={srcId}
                  className="px-2 py-0.5 rounded-lg bg-[#FFFDF9] border border-[#4D6B53]/30 text-[10.5px] font-bold text-[#283C2C]"
                >
                  {SOURCE_LABELS[srcId] || srcId}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
            Ví dụ trong câu
          </p>
          <p className="font-bold text-[#382E2B] mt-1">{rule.result.exampleEn}</p>
          <p className="text-xs font-semibold text-[#6E6259] mt-1">{rule.result.exampleVi}</p>
        </div>
      </div>
    </ResponsiveModal>
  );
}

export function LevelCompleteModal({
  open,
  onClose,
  level,
  solvedRules = [],
  mistakes = 0,
  bonusCount = 0,
  hasNextLevel = false,
  onNextLevel,
  user,
  onOpenLogin,
}) {
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title="Hoàn thành màn chơi!"
      subtitle={level?.title || ''}
      icon={<Trophy className="w-5 h-5 text-[#D98A1C]" />}
      size="md"
      testId="wc-level-complete-modal"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!user && onOpenLogin ? (
            <CrayonButton variant="outline" size="sm" onClick={onOpenLogin}>
              <LogIn className="w-4 h-4" />
              Lưu từ vào FSRS-6
            </CrayonButton>
          ) : (
            <span className="text-xs font-bold text-[#4D6B53]">Đã lưu vào Sổ Giả Kim</span>
          )}
          {hasNextLevel ? (
            <CrayonButton variant="primary" size="sm" onClick={onNextLevel}>
              Màn tiếp theo
              <ArrowRight className="w-4 h-4" />
            </CrayonButton>
          ) : (
            <CrayonButton variant="primary" size="sm" onClick={onClose}>
              Tiếp tục khám phá
            </CrayonButton>
          )}
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-[#EAF1EC] border border-[#4D6B53]/35 p-2.5">
            <p className="text-lg font-extrabold text-[#283C2C] tabular-nums">{solvedRules.length}</p>
            <p className="text-[11px] font-bold text-[#4D6B53]">Từ đã ghép</p>
          </div>
          <div className="rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] p-2.5">
            <p className="text-lg font-extrabold text-[#382E2B] tabular-nums">{mistakes}</p>
            <p className="text-[11px] font-bold text-[#6E6259]">Lần thử sai</p>
          </div>
          <div className="rounded-2xl bg-[#FDF3DF] border border-[#D98A1C]/40 p-2.5">
            <p className="text-lg font-extrabold text-[#7C4B08] tabular-nums">+{bonusCount}</p>
            <p className="text-[11px] font-bold text-[#7C4B08]">Bonus</p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E6259]">
            Từ vựng bạn vừa chế tạo
          </p>
          {solvedRules.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-2xl bg-[#FAF5EB] border border-[#E3D7C5] px-3 py-2"
            >
              <div className="min-w-0">
                <span className="font-extrabold text-sm text-[#382E2B]">{r.result.word}</span>
                <span className="font-mono text-[11px] text-[#6E6259] ml-1.5">{r.result.ipa}</span>
                <p className="text-xs font-semibold text-[#6E6259] truncate">{r.result.vi}</p>
              </div>
              <button
                type="button"
                onClick={() => playWordAudio(r.result.word)}
                aria-label={`Nghe ${r.result.word}`}
                className="shrink-0 w-9 h-9 rounded-xl bg-[#E6F2F7] text-[#1D5B78] flex items-center justify-center cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </ResponsiveModal>
  );
}

export function DailyShareModal({ open, onClose, dailySummary, user, onOpenLogin }) {
  const [copied, setCopied] = useState(false);

  if (!dailySummary) return null;
  const shareText = formatDailyShareText(dailySummary);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={`Hoàn thành Thử thách #${dailySummary.puzzleNumber}!`}
      subtitle={`Ngày ${dailySummary.dateKey} · 4 chặng chuẩn THPT Quốc Gia`}
      icon={<Share2 className="w-5 h-5 text-[#D95D39]" />}
      size="sm"
      testId="wc-daily-share-modal"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CrayonButton variant="secondary" size="sm" onClick={handleCopy}>
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Đã copy thẻ kết quả!' : 'Copy chia sẻ nhóm ôn thi'}
          </CrayonButton>
          {!user && onOpenLogin && (
            <CrayonButton variant="primary" size="sm" onClick={onOpenLogin}>
              <LogIn className="w-4 h-4" />
              Lưu streak
            </CrayonButton>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        <pre className="whitespace-pre-wrap break-words rounded-2xl bg-[#FAF5EB] border-2 border-[#382E2B] p-3.5 text-xs sm:text-sm font-bold text-[#382E2B] leading-relaxed font-sans">
          {shareText}
        </pre>
        <p className="text-xs font-semibold text-[#6E6259]">
          Mỗi ngày lúc 00:00 (giờ Việt Nam) sẽ mở một bộ 4 chặng mới cho toàn bộ học sinh ôn THPT cùng thi đua.
        </p>
      </div>
    </ResponsiveModal>
  );
}
