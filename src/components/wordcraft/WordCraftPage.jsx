// src/components/wordcraft/WordCraftPage.jsx
// Full-Screen Dotted Tabletop Word Craft Experience:
// - 100vw x 100dvh dotted puzzle tabletop canvas
// - Top-Left: strictly 2 tactile buttons (Exit + Circular GameHub Menu containing all 3 modes sequentially)
// - Top-Center: compact 3D Jigsaw-shaped Clue Card showing active THPT prompt (tap to view all clues)
// - Center + Lower Tabletop: 3D scattered jigsaw pieces that physically MERGE into 1 draggable 3D word block on valid craft
import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import {
  ArrowLeft,
  LayoutGrid,
  Lightbulb,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  X,
  Puzzle,
  Sparkles,
  Map as MapIcon,
  Loader2,
  Box,
} from 'lucide-react';
import {
  buildRuleIndex,
  evaluateCraft,
  buildDailyPuzzle,
  buildCrossStageDailyPuzzle,
  getLevelHint,
  formatVietnamShortDate,
  getVietnamDateKey,
} from '../../services/wordCraftEngine.js';
import {
  loadWordCraftManifest,
  loadWordCraftStagePack,
  getAllLoadedStagePacks,
} from '../../services/wordCraftPackLoader.js';
import {
  loadWordCraftProgress,
  recordDiscovery,
  recordTrapMistake,
  recordLevelCompletion,
  recordDailyCompletion,
  playTileSfx,
} from '../../services/wordCraftStorage.js';
import { playWordAudio, HiSound } from '../../services/audioService.js';
import { useAuth } from '../../providers/AuthProvider.jsx';
import { useRoute, checkGuestEntered } from '../../router/RouteContext.jsx';
import TabletopBoard from './TabletopBoard.jsx';
import CompletedTray from './CompletedTray.jsx';
import WordCraftRoadMap from './WordCraftRoadMap.jsx';

const ToyWoodBoard3D = lazy(() => import('./ToyWoodBoard3D.jsx'));
import {
  GameHubModal,
  ClueListModal,
  HelpModal,
  CodexModal,
  WordDetailModal,
  LevelCompleteModal,
  DailyShareModal,
} from './WordCraftModals.jsx';
import './wordcraft.css';

const EMPTY_PACK = {
  stageId: 'a1',
  cefr: 'A1',
  title: 'Level A1 — Nền tảng',
  subtitle: '',
  folders: [],
  chapters: [],
  levels: [],
  rules: [],
  traps: [],
  sandboxPacks: [],
};

function normalizeStagePack(rawPack) {
  if (!rawPack) return EMPTY_PACK;
  const stageId = rawPack.stageId || 'a1';
  const folders = Array.isArray(rawPack.folders) && rawPack.folders.length > 0
    ? rawPack.folders
    : [
        {
          id: stageId,
          title: rawPack.title || `Level ${String(stageId).toUpperCase()}`,
          subtitle: rawPack.subtitle || '',
          badge: rawPack.cefr || String(stageId).toUpperCase(),
          tone: 'terracotta',
          levelCount: (rawPack.levels || []).length,
        },
      ];
  return {
    ...EMPTY_PACK,
    ...rawPack,
    folders,
  };
}

export function WordCraftPage() {
  const { user } = useAuth();
  const { navigateTo } = useRoute();

  // Manifest + lazy-loaded CEFR stage pack state
  const [view, setView] = useState('map'); // 'map' | 'play'
  const [use3DBoard, setUse3DBoard] = useState(true);
  const handleWebGLUnsupported = useCallback(() => setUse3DBoard(false), []);
  const [manifest, setManifest] = useState(null);
  const [manifestError, setManifestError] = useState('');
  const [activePackRaw, setActivePackRaw] = useState(null);
  const [crossDailyPuzzle, setCrossDailyPuzzle] = useState(null);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [codexRevision, setCodexRevision] = useState(0);

  const packData = useMemo(() => normalizeStagePack(activePackRaw), [activePackRaw]);
  const ruleIndex = useMemo(() => buildRuleIndex(packData), [packData]);
  const dailyPuzzle = useMemo(
    () => crossDailyPuzzle || buildDailyPuzzle(packData),
    [crossDailyPuzzle, packData]
  );
  const todayDateLabel = useMemo(() => formatVietnamShortDate(getVietnamDateKey()), []);

  // Load manifest on mount & quietly prefetch Level A1 so first click is instant
  useEffect(() => {
    let alive = true;
    loadWordCraftManifest()
      .then((m) => {
        if (!alive) return;
        setManifest(m);
        const first = m?.stages?.[0];
        if (first) {
          loadWordCraftStagePack(first.id, first.hash)
            .then((pack) => {
              if (!alive) return;
              setActivePackRaw((prev) => prev || pack);
              setCodexRevision((v) => v + 1);
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        if (alive) setManifestError(err?.message || 'Không tải được bản đồ lộ trình.');
      });
    return () => {
      alive = false;
    };
  }, []);

  const handlePrefetchStage = useCallback((stageId, hash) => {
    loadWordCraftStagePack(stageId, hash)
      .then(() => setCodexRevision((v) => v + 1))
      .catch(() => {});
  }, []);

  const handleLoadStage = useCallback(async (stageId, hash) => {
    const loaded = await loadWordCraftStagePack(stageId, hash);
    setCodexRevision((v) => v + 1);
    return loaded;
  }, []);

  // Core mode & stage selection
  const [mode, setMode] = useState('guided'); // 'guided' | 'sandbox' | 'daily'
  const [folderId, setFolderId] = useState('a1');
  const [levelId, setLevelId] = useState('lv_a1_1');
  const [sandboxId, setSandboxId] = useState('sb_a1_morph');
  const [dailyStageIdx, setDailyStageIdx] = useState(0);
  const [scatterSeed, setScatterSeed] = useState(1);

  // Persistent progress
  const [progress, setProgress] = useState(() => loadWordCraftProgress());

  // Active play state
  const [solvedRuleIds, setSolvedRuleIds] = useState([]);
  const [completedShelf, setCompletedShelf] = useState([]);
  const [pulseCompletedId, setPulseCompletedId] = useState(null);
  const [justFilledRuleId, setJustFilledRuleId] = useState(null);
  const [activeTileIdsOnBoard, setActiveTileIdsOnBoard] = useState([]);
  const [activeClueIdx, setActiveClueIdx] = useState(0);
  const [lastOutcome, setLastOutcome] = useState(null);
  const [toastVisible, setToastVisible] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [bonusCount, setBonusCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hintLevel, setHintLevel] = useState(0);

  // Daily progress
  const [dailyStageDone, setDailyStageDone] = useState([false, false, false, false]);
  const [dailyTotalMistakes, setDailyTotalMistakes] = useState(0);
  const [dailyTotalBonus, setDailyTotalBonus] = useState(0);

  // Responsive Modals
  const [hubOpen, setHubOpen] = useState(false);
  const [clueModalOpen, setClueModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [inspectRule, setInspectRule] = useState(null);
  const [levelCompleteOpen, setLevelCompleteOpen] = useState(false);
  const [dailyShareOpen, setDailyShareOpen] = useState(false);

  const toastTimerRef = useRef(null);
  const clueAdvanceTimerRef = useRef(null);
  const clueCardRef = useRef(null);
  const [clueBottomY, setClueBottomY] = useState(0);

  const activeLevel = useMemo(() => {
    if (mode === 'daily') {
      return dailyPuzzle.stages[dailyStageIdx] || dailyPuzzle.stages[0] || packData.levels[0] || null;
    }
    return packData.levels.find((l) => l.id === levelId) || packData.levels[0] || null;
  }, [mode, dailyPuzzle, dailyStageIdx, levelId, packData]);

  const activeSandbox = useMemo(
    () => packData.sandboxPacks.find((s) => s.id === sandboxId) || packData.sandboxPacks[0] || null,
    [sandboxId, packData]
  );

  const boardKey =
    mode === 'sandbox'
      ? `sb_${activeSandbox?.id || 'empty'}`
      : mode === 'daily'
        ? `daily_${dailyPuzzle.dateKey}_${dailyStageIdx}`
        : `lv_${activeLevel?.id || 'empty'}`;

  // Combined rules across all loaded CEFR stages for Sổ Giả Kim (Codex)
  const codexPackData = useMemo(() => {
    const loaded = getAllLoadedStagePacks();
    if (loaded.length === 0) return packData;
    const ruleMap = new Map();
    for (const p of loaded) {
      for (const r of p.rules || []) {
        if (!ruleMap.has(r.id)) ruleMap.set(r.id, r);
      }
    }
    return { ...packData, rules: Array.from(ruleMap.values()) };
  }, [packData, codexRevision]);

  const discoveredSet = useMemo(
    () => new Set(progress.discoveredRuleIds || []),
    [progress.discoveredRuleIds]
  );

  const clearClueAdvanceTimer = useCallback(() => {
    if (clueAdvanceTimerRef.current) {
      clearTimeout(clueAdvanceTimerRef.current);
      clueAdvanceTimerRef.current = null;
    }
    setJustFilledRuleId(null);
  }, []);

  const resetStageState = useCallback(() => {
    clearClueAdvanceTimer();
    setSolvedRuleIds([]);
    setCompletedShelf([]);
    setPulseCompletedId(null);
    setActiveClueIdx(0);
    setLastOutcome(null);
    setToastVisible(false);
    setMistakes(0);
    setBonusCount(0);
    setHintLevel(0);
    setLevelCompleteOpen(false);
  }, [clearClueAdvanceTimer]);

  const handleWordCompleted = useCallback((rule, mergedFrom) => {
    if (!rule?.id) return;
    setCompletedShelf((prev) => {
      if (prev.some((item) => item.rule.id === rule.id)) {
        return prev;
      }
      return [{ rule, mergedFrom }, ...prev];
    });
    setPulseCompletedId(rule.id);
    setTimeout(() => {
      setPulseCompletedId((cur) => (cur === rule.id ? null : cur));
    }, 650);
  }, []);

  const showToast = useCallback((outcome) => {
    setLastOutcome(outcome);
    setToastVisible(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    // Keep traps & valid discoveries visible a bit longer for comfortable reading
    const ms = outcome?.status === 'trap' ? 5200 : outcome?.accepted ? 4200 : 2800;
    toastTimerRef.current = setTimeout(() => {
      setToastVisible(false);
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (clueAdvanceTimerRef.current) clearTimeout(clueAdvanceTimerRef.current);
    };
  }, []);

  // Determine whether a consumed source tile should respawn on the tabletop
  // so multi-branch families (e.g. create -> creation / creative / recreate) never soft-lock
  const shouldRespawnTile = useCallback(
    (tileId, justSolvedRuleId) => {
      if (mode === 'sandbox') {
        // In Sandbox, base tray pieces always stay available for free experimentation
        return true;
      }
      const nextSolvedSet = new Set([...solvedRuleIds, justSolvedRuleId]);
      const remainingTargets = (activeLevel?.targets || []).filter(
        (t) => !nextSolvedSet.has(t.ruleId)
      );
      if (remainingTargets.length === 0) return false;

      // Check direct input OR indirect chain ancestor of any remaining unsolved target
      const visited = new Set();
      const neededInputs = new Set();
      const collectInputs = (ruleId) => {
        if (visited.has(ruleId)) return;
        visited.add(ruleId);
        const r = ruleIndex.byId.get(ruleId);
        if (!r) return;
        for (const inp of r.inputs) {
          neededInputs.add(inp);
          if (inp.startsWith('root:')) {
            // If inp is produced by another chainable rule, collect its inputs too
            for (const candidate of ruleIndex.byId.values()) {
              if (candidate.chainable && `root:${candidate.result.word.toLowerCase()}` === inp) {
                collectInputs(candidate.id);
              }
            }
          }
        }
      };

      for (const t of remainingTargets) {
        collectInputs(t.ruleId);
      }
      return neededInputs.has(tileId);
    },
    [mode, solvedRuleIds, activeLevel, ruleIndex]
  );

  // Determine whether a just-crafted target word (e.g. "predictable" at Step 1 of a Ladder)
  // MUST remain on the board as a glowing golden root because a later target (e.g. "unpredictable") needs it!
  const shouldKeepChainedResult = useCallback(
    (rule) => {
      if (!rule?.result?.word) return false;
      const producedRootId = `root:${String(rule.result.word).trim().toLowerCase()}`;
      if (mode === 'sandbox') return Boolean(rule.chainable);
      return shouldRespawnTile(producedRootId, rule.id);
    },
    [mode, shouldRespawnTile]
  );

  // Core pair evaluation invoked by TabletopBoard when 2 pieces snap together
  const handleEvaluatePair = useCallback(
    (tileA, tileB) => {
      const levelTargets = activeLevel?.targets || [];
      const targetIds = mode === 'sandbox' ? [] : levelTargets.map((t) => t.ruleId);
      const currentClue = levelTargets[activeClueIdx] || levelTargets[0] || null;
      const strictActiveTargetRuleId = mode === 'sandbox' ? null : (currentClue?.ruleId || null);

      const outcome = evaluateCraft(ruleIndex, tileA, tileB, {
        mode: mode === 'sandbox' ? 'sandbox' : 'guided',
        targetRuleIds: targetIds,
        strictActiveTargetRuleId,
        solvedRuleIds,
        discoveredIds: discoveredSet,
      });

      showToast(outcome);

      if (!outcome.accepted) {
        if (outcome.status !== 'socket_mismatch') {
          playTileSfx('reject');
          setCombo(0);
          setMistakes((m) => m + 1);
          if (mode === 'daily') setDailyTotalMistakes((m) => m + 1);
          if (outcome.status === 'trap' && outcome.trapKey) {
            setProgress((prev) => recordTrapMistake(prev, outcome.trapKey));
          }
        }
        return outcome;
      }

      // Valid standard English word!
      playTileSfx('snap');
      playWordAudio(outcome.rule.result.word);

      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setHintLevel(0);

      setProgress((prev) => recordDiscovery(prev, outcome.rule.id, nextCombo));

      if (outcome.status === 'bonus_discovery') {
        setBonusCount((b) => b + 1);
        if (mode === 'daily') setDailyTotalBonus((b) => b + 1);
        return outcome;
      }

      if (outcome.status === 'target_hit') {
        const nextSolved = [...new Set([...solvedRuleIds, outcome.rule.id])];
        setSolvedRuleIds(nextSolved);

        const levelTargets = activeLevel?.targets || [];
        const hitIdx = levelTargets.findIndex((t) => t.ruleId === outcome.rule.id);

        // Immediately show the filled-in gap on the solved sentence & hold for 2.2s so the learner reads it clearly!
        clearClueAdvanceTimer();
        if (hitIdx >= 0) {
          setActiveClueIdx(hitIdx);
          setJustFilledRuleId(outcome.rule.id);
        }

        const totalTargets = levelTargets.length;
        const allSolved = totalTargets > 0 && nextSolved.length >= totalTargets;
        const revealDelayMs = 2200;

        if (allSolved) {
          HiSound.playComplete?.();

          if (mode === 'guided') {
            setProgress((prev) =>
              recordLevelCompletion(prev, activeLevel.id, {
                mistakes,
                bonusCount,
              })
            );
            clueAdvanceTimerRef.current = setTimeout(() => {
              setJustFilledRuleId(null);
              setLevelCompleteOpen(true);
            }, revealDelayMs);
          } else if (mode === 'daily') {
            const nextStagesDone = dailyStageDone.map((d, i) => (i === dailyStageIdx ? true : d));
            setDailyStageDone(nextStagesDone);

            if (nextStagesDone.every(Boolean)) {
              const summary = {
                puzzleNumber: dailyPuzzle.puzzleNumber,
                dateKey: dailyPuzzle.dateKey,
                stageResults: dailyPuzzle.stages.map((st, idx) => ({
                  chapter: st.chapter,
                  completed: nextStagesDone[idx],
                })),
                mistakes: dailyTotalMistakes,
                bonusCount: dailyTotalBonus,
              };
              setProgress((prev) => recordDailyCompletion(prev, dailyPuzzle.dateKey, summary));
              clueAdvanceTimerRef.current = setTimeout(() => {
                setJustFilledRuleId(null);
                setDailyShareOpen(true);
              }, revealDelayMs);
            } else {
              const nextIdx = nextStagesDone.findIndex((d) => !d);
              if (nextIdx >= 0) {
                clueAdvanceTimerRef.current = setTimeout(() => {
                  setDailyStageIdx(nextIdx);
                  resetStageState();
                }, revealDelayMs);
              }
            }
          }
        } else {
          // Hold the filled-in sentence clearly for 2.2s, then advance smoothly to the next unsolved sentence
          const nextUnsolvedIdx = levelTargets.findIndex((t) => !nextSolved.includes(t.ruleId));
          if (nextUnsolvedIdx >= 0) {
            clueAdvanceTimerRef.current = setTimeout(() => {
              setJustFilledRuleId(null);
              setActiveClueIdx(nextUnsolvedIdx);
            }, revealDelayMs);
          }
        }
      }

      return outcome;
    },
    [
      mode,
      activeLevel,
      activeClueIdx,
      ruleIndex,
      solvedRuleIds,
      discoveredSet,
      showToast,
      combo,
      mistakes,
      bonusCount,
      dailyStageDone,
      dailyStageIdx,
      dailyPuzzle,
      dailyTotalMistakes,
      dailyTotalBonus,
      resetStageState,
      clearClueAdvanceTimer,
    ]
  );

  // Active Hint for Guided / Daily (strictly follows the currently displayed clue)
  const currentHint = useMemo(() => {
    if (mode === 'sandbox' || !activeLevel) return null;
    const levelTargets = activeLevel?.targets || [];
    const curClue = levelTargets[activeClueIdx] || levelTargets[0] || null;
    return getLevelHint(ruleIndex, activeLevel, solvedRuleIds, activeTileIdsOnBoard, curClue?.ruleId || null);
  }, [mode, activeLevel, activeClueIdx, ruleIndex, solvedRuleIds, activeTileIdsOnBoard]);

  const handleRequestHint = useCallback(() => {
    if (mode === 'sandbox') return;
    setHintLevel((prev) => {
      const next = prev >= 2 ? 2 : prev + 1;
      return next;
    });
  }, [mode]);

  // PC Keyboard Shortcuts
  useEffect(() => {
    const anyModalOpen =
      hubOpen || clueModalOpen || helpOpen || codexOpen || Boolean(inspectRule) || levelCompleteOpen || dailyShareOpen;
    const onKeyDown = (e) => {
      if (anyModalOpen) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'h' || e.key === 'H') handleRequestHint();
      else if (e.key === 'r' || e.key === 'R') setScatterSeed((s) => s + 1);
      else if (e.code === 'Space' && lastOutcome?.accepted && lastOutcome.rule) {
        e.preventDefault();
        playWordAudio(lastOutcome.rule.result.word);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hubOpen, clueModalOpen, helpOpen, codexOpen, inspectRule, levelCompleteOpen, dailyShareOpen, handleRequestHint, lastOutcome]);

  const handleExit = () => {
    if (user || checkGuestEntered()) {
      navigateTo('dashboard');
    } else {
      navigateTo('landing');
    }
  };

  // Next level navigation within the active CEFR stage
  const folderLevels = useMemo(
    () => packData.levels.filter((l) => l.folderId === (activeLevel?.folderId || folderId)),
    [packData, activeLevel, folderId]
  );
  const currentInFolderIdx = folderLevels.findIndex((l) => l.id === activeLevel?.id);
  const nextLevel =
    currentInFolderIdx >= 0 && currentInFolderIdx + 1 < folderLevels.length
      ? folderLevels[currentInFolderIdx + 1]
      : null;

  const activeFolderMeta = useMemo(
    () => (packData.folders || []).find((f) => f.id === (activeLevel?.folderId || folderId)),
    [packData, activeLevel, folderId]
  );

  const activeSource = mode === 'sandbox' ? activeSandbox : activeLevel;
  const boardRoots = useMemo(
    () => [...(activeSource?.roots || []), ...(activeSource?.leftTiles || [])],
    [activeSource]
  );
  const boardModifiers = useMemo(
    () => [
      ...(activeSource?.prefixes || []),
      ...(activeSource?.suffixes || []),
      ...(activeSource?.modifiers || []),
      ...(activeSource?.rightTiles || []),
    ],
    [activeSource]
  );

  const handleStartLessonFromMap = useCallback(
    (stagePack, selectedLevelId) => {
      setActivePackRaw(stagePack);
      setFolderId(stagePack.stageId || 'a1');
      setLevelId(selectedLevelId);
      setMode('guided');
      resetStageState();
      setView('play');
    },
    [resetStageState]
  );

  const handleStartSandboxFromMap = useCallback(
    (stagePack, sbId) => {
      setActivePackRaw(stagePack);
      setFolderId(stagePack.stageId || 'a1');
      setSandboxId(sbId);
      setMode('sandbox');
      resetStageState();
      setView('play');
    },
    [resetStageState]
  );

  const handleStartDailyFromMap = useCallback(async () => {
    const stages = manifest?.stages || [];
    if (stages.length === 0) return;
    setDailyLoading(true);
    try {
      // Load all 6 CEFR packs in parallel (cached in memory after 1st load!) for a true 4-tier A1->C2 Daily Run
      const loadedPairs = await Promise.all(
        stages.map(async (st) => {
          const pack = await handleLoadStage(st.id, st.hash);
          return [st.id, pack];
        })
      );
      const packsById = Object.fromEntries(loadedPairs);
      const daily = buildCrossStageDailyPuzzle(packsById);
      setCrossDailyPuzzle(daily);
      setActivePackRaw(daily.mergedPack);
      setFolderId('daily');
      setMode('daily');
      setDailyStageIdx(0);
      setDailyStageDone(daily.stages.map(() => false));
      setDailyTotalMistakes(0);
      setDailyTotalBonus(0);
      resetStageState();
      setView('play');
    } catch {
      // ignore
    } finally {
      setDailyLoading(false);
    }
  }, [manifest, handleLoadStage, resetStageState]);

  const targets = activeLevel?.targets || [];
  const activeClue = targets[activeClueIdx] || targets[0] || null;
  const activeClueSolved = activeClue ? solvedRuleIds.includes(activeClue.ruleId) : false;
  const activeClueRule = activeClue ? ruleIndex.byId.get(activeClue.ruleId) : null;
  const isSentenceFill = mode !== 'sandbox' && Boolean(activeClue?.sentenceEn);

  // Pre-compute exact horizontal rail width + upfront per-tile block widths so EVERY valid word
  // in this lesson fits the wooden tray wall-to-wall right from spawn (no post-solve stretching!)
  // (pure JS helper so Three.js remains 100% lazy-loaded inside ToyWoodBoard3D)
  const lessonTrayLayout = useMemo(() => {
    const isRootTileRole = (role) =>
      role === 'root' ||
      role === 'bound_root' ||
      role === 'col_left' ||
      role === 'idiom_left' ||
      role === 'pv_verb' ||
      role === 'comp_left';
    const isRootLikeId = (id, tile) =>
      tile ? isRootTileRole(tile.role) : String(id || '').startsWith('root:');
    const affixBlocksOf = (tile) => {
      if (!tile || isRootTileRole(tile.role) || tile.role === 'modifier') return 0;
      const clean = String(tile.label || '').trim().replace(/^-+|-+$/g, '').trim();
      return clean.length >= 4 || clean.includes(' ') ? 2 : 1;
    };

    const tileById = new Map();
    for (const t of boardRoots) tileById.set(t.id, t);
    for (const t of boardModifiers) tileById.set(t.id, t);

    const ruleIdsToCheck =
      mode === 'sandbox'
        ? activeSandbox?.ruleIds || []
        : targets.map((t) => t.ruleId);

    let maxCols = 0;
    const lessonRuleMap = new Map();

    for (const ruleId of ruleIdsToCheck) {
      const visited = new Set();
      let extraAffixBlocks = 0;

      const walkRule = (rid) => {
        if (visited.has(rid)) return;
        visited.add(rid);
        const r = ruleIndex.byId.get(rid);
        if (!r || !Array.isArray(r.inputs)) return;
        lessonRuleMap.set(r.id, r);
        for (const inp of r.inputs) {
          const tile = tileById.get(inp);
          if (tile) {
            extraAffixBlocks += affixBlocksOf(tile);
          } else if (inp.startsWith('root:')) {
            for (const candidate of ruleIndex.byId.values()) {
              if (candidate.chainable && `root:${candidate.result.word.toLowerCase()}` === inp) {
                walkRule(candidate.id);
                break;
              }
            }
          }
        }
      };

      walkRule(ruleId);
      maxCols = Math.max(maxCols, 3 + extraAffixBlocks);
    }

    if (maxCols <= 0) {
      let maxP = 0;
      let maxS = 0;
      for (const t of boardModifiers) {
        const b = affixBlocksOf(t);
        if (t.role === 'prefix') maxP = Math.max(maxP, b);
        else if (b > 0) maxS = Math.max(maxS, b);
      }
      maxCols = 3 + maxP + maxS;
    }

    const trayCols = Math.max(3, Math.min(8, maxCols));

    // Build bipartite graph of (rootId <-> affixId) across every craft step in this lesson
    const rootAdj = new Map();
    const affixAdj = new Map();
    const modifierRoots = new Set();

    const addEdge = (rId, aId) => {
      if (!rootAdj.has(rId)) rootAdj.set(rId, new Set());
      if (!affixAdj.has(aId)) affixAdj.set(aId, new Set());
      rootAdj.get(rId).add(aId);
      affixAdj.get(aId).add(rId);
    };

    for (const r of lessonRuleMap.values()) {
      if (!Array.isArray(r.inputs) || r.inputs.length !== 2) continue;
      const [idA, idB] = r.inputs;
      const tA = tileById.get(idA);
      const tB = tileById.get(idB);
      const aIsRoot = isRootLikeId(idA, tA);
      const bIsRoot = isRootLikeId(idB, tB);
      if (aIsRoot === bIsRoot) continue;
      const rootId = aIsRoot ? idA : idB;
      const otherId = aIsRoot ? idB : idA;
      const otherTile = aIsRoot ? tB : tA;
      if (otherTile?.role === 'modifier') {
        modifierRoots.add(rootId);
      } else {
        addEdge(rootId, otherId);
      }
    }

    const fitPairToTray = (baseAffix) => {
      let wR = 3;
      let wA = Math.max(1, baseAffix);
      if (wR + wA > trayCols) {
        wR = Math.max(2, trayCols - wA);
        wA = Math.max(1, trayCols - wR);
        return { wR, wA };
      }
      let deficit = trayCols - (wR + wA);
      let giveRoot = true;
      while (deficit > 0) {
        if (giveRoot || wA >= 3) {
          wR++;
        } else {
          wA++;
        }
        giveRoot = !giveRoot;
        deficit--;
      }
      return { wR, wA };
    };

    const tileBlockWidths = {};
    const visitedRoots = new Set();
    const visitedAffixes = new Set();

    for (const startRoot of rootAdj.keys()) {
      if (visitedRoots.has(startRoot)) continue;
      const compRoots = [];
      const compAffixes = [];
      const queue = [{ kind: 'root', id: startRoot }];
      visitedRoots.add(startRoot);

      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.kind === 'root') {
          compRoots.push(cur.id);
          for (const aId of rootAdj.get(cur.id) || []) {
            if (!visitedAffixes.has(aId)) {
              visitedAffixes.add(aId);
              queue.push({ kind: 'affix', id: aId });
            }
          }
        } else {
          compAffixes.push(cur.id);
          for (const rId of affixAdj.get(cur.id) || []) {
            if (!visitedRoots.has(rId)) {
              visitedRoots.add(rId);
              queue.push({ kind: 'root', id: rId });
            }
          }
        }
      }

      let maxBaseAffix = 1;
      for (const aId of compAffixes) {
        maxBaseAffix = Math.max(maxBaseAffix, affixBlocksOf(tileById.get(aId)) || 1);
      }
      const { wR, wA } = fitPairToTray(maxBaseAffix);
      for (const rId of compRoots) tileBlockWidths[rId] = wR;
      for (const aId of compAffixes) tileBlockWidths[aId] = wA;
    }

    // Fallback widths for modifier-only roots (full trayCols) & any distractor tiles
    const fallbackPair = fitPairToTray(
      boardModifiers.reduce((mx, t) => Math.max(mx, affixBlocksOf(t)), 1)
    );
    for (const r of boardRoots) {
      if (tileBlockWidths[r.id] != null) continue;
      tileBlockWidths[r.id] = modifierRoots.has(r.id) ? trayCols : fallbackPair.wR;
    }
    for (const m of boardModifiers) {
      if (m.role === 'modifier' || tileBlockWidths[m.id] != null) continue;
      tileBlockWidths[m.id] = fallbackPair.wA;
    }

    return { trayCols, tileBlockWidths };
  }, [boardRoots, boardModifiers, targets, mode, activeSandbox, ruleIndex]);

  // Measure actual bottom edge of the floating Clue Card so tabletop tiles NEVER sit underneath it
  useEffect(() => {
    if (view !== 'play') return undefined;
    const el = clueCardRef.current;
    if (!el || typeof window === 'undefined') return undefined;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect && rect.bottom > 0) {
        const quantized = Math.ceil(rect.bottom / 4) * 4;
        setClueBottomY((prev) => (prev === quantized ? prev : quantized));
      }
    };

    measure();
    const rafId = requestAnimationFrame(measure);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [view, activeClue?.ruleId, activeClueSolved, isSentenceFill, mode]);

  const renderFillSentence = () => {
    if (!activeClue?.sentenceEn) return null;
    const parts = activeClue.sentenceEn.split('_____');
    if (parts.length !== 2) return activeClue.sentenceEn;
    return (
      <>
        <span>{parts[0]}</span>
        {activeClueSolved && activeClueRule ? (
          <span
            data-testid="wc-filled-gap"
            className={`inline-block mx-1 px-2.5 py-0.5 rounded-lg bg-[#4D6B53] border-2 border-[#382E2B] text-white font-extrabold shadow-[0_2px_0_#382E2B] ${
              justFilledRuleId === activeClue.ruleId ? 'wc-fuse-pop' : ''
            }`}
          >
            {activeClueRule.result.word}
          </span>
        ) : (
          <span className="inline-block mx-1 px-3 py-0.5 rounded-lg bg-[#FDF3DF] border-2 border-dashed border-[#D98A1C] text-[#7C4B08] font-extrabold tracking-widest">
            ______
          </span>
        )}
        <span>{parts[1]}</span>
      </>
    );
  };

  const sandboxFoundCount = (activeSandbox?.ruleIds || []).filter((id) => discoveredSet.has(id)).length;

  const solvedRulesList = useMemo(
    () => solvedRuleIds.map((id) => ruleIndex.byId.get(id)).filter(Boolean),
    [solvedRuleIds, ruleIndex]
  );

  const dailySummaryForModal = useMemo(
    () => ({
      puzzleNumber: dailyPuzzle.puzzleNumber,
      dateKey: dailyPuzzle.dateKey,
      stageResults: dailyPuzzle.stages.map((st, idx) => ({
        chapter: st.chapter,
        completed: dailyStageDone[idx],
      })),
      mistakes: dailyTotalMistakes,
      bonusCount: dailyTotalBonus,
    }),
    [dailyPuzzle, dailyStageDone, dailyTotalMistakes, dailyTotalBonus]
  );

  if (view === 'map') {
    if (!manifest) {
      return (
        <div
          id="page-word-craft"
          className="page active fixed inset-0 w-screen h-[100dvh] bg-[#FAF5EB] flex flex-col items-center justify-center gap-3 text-[#382E2B] px-4 text-center"
        >
          {manifestError ? (
            <>
              <p className="text-sm font-extrabold text-[#C44F2E]">{manifestError}</p>
              <button
                type="button"
                onClick={handleExit}
                className="px-4 py-2 rounded-full bg-[#382E2B] text-white text-xs font-extrabold cursor-pointer"
              >
                Quay lại
              </button>
            </>
          ) : (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-[#D95D39]" />
              <p className="text-sm font-extrabold">Đang mở bản đồ Hành Trình Ghép Từ...</p>
            </>
          )}
        </div>
      );
    }

    return (
      <>
        <WordCraftRoadMap
          manifest={manifest}
          progress={progress}
          dailyDateLabel={todayDateLabel}
          dailyLoading={dailyLoading}
          onPrefetchStage={handlePrefetchStage}
          onLoadStage={handleLoadStage}
          onStartLesson={handleStartLessonFromMap}
          onStartSandbox={handleStartSandboxFromMap}
          onStartDaily={handleStartDailyFromMap}
          onOpenCodex={() => setCodexOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onExit={handleExit}
        />

        <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

        <CodexModal
          open={codexOpen}
          onClose={() => setCodexOpen(false)}
          packData={codexPackData}
          discoveredIds={progress.discoveredRuleIds}
          onSelectRule={(rule) => {
            setCodexOpen(false);
            setInspectRule(rule);
          }}
        />

        <WordDetailModal
          rule={inspectRule}
          open={Boolean(inspectRule)}
          onClose={() => setInspectRule(null)}
          user={user}
          onOpenLogin={() => {
            setInspectRule(null);
            navigateTo('login');
          }}
        />
      </>
    );
  }

  const boardFallback = (
    <TabletopBoard
      boardKey={boardKey}
      rootTiles={boardRoots}
      modifierTiles={boardModifiers}
      scatterSeed={scatterSeed}
      hasBigClue={isSentenceFill}
      clueBottomY={clueBottomY}
      onEvaluatePair={handleEvaluatePair}
      onWordCompleted={handleWordCompleted}
      shouldRespawnTile={shouldRespawnTile}
      shouldKeepChainedResult={shouldKeepChainedResult}
      hintIds={hintLevel >= 2 ? currentHint?.recommendedInputs || [] : []}
      onInspectRule={(rule) => setInspectRule(rule)}
      onActiveTileIdsChange={setActiveTileIdsOnBoard}
    />
  );

  return (
    <div id="page-word-craft" className="page active fixed inset-0 w-screen h-[100dvh] overflow-hidden">
      {/* ── FULL-SCREEN INTERACTIVE 3D TOY-WOOD BOARD (with instant 2D fallback) ── */}
      {use3DBoard ? (
        <Suspense fallback={boardFallback}>
          <ToyWoodBoard3D
            boardKey={boardKey}
            rootTiles={boardRoots}
            modifierTiles={boardModifiers}
            scatterSeed={scatterSeed}
            clueBottomY={clueBottomY}
            lessonMaxRailCols={lessonTrayLayout.trayCols}
            tileBlockWidths={lessonTrayLayout.tileBlockWidths}
            onEvaluatePair={handleEvaluatePair}
            onWordCompleted={handleWordCompleted}
            shouldRespawnTile={shouldRespawnTile}
            shouldKeepChainedResult={shouldKeepChainedResult}
            hintIds={hintLevel >= 2 ? currentHint?.recommendedInputs || [] : []}
            onActiveTileIdsChange={setActiveTileIdsOnBoard}
            onWebGLUnsupported={handleWebGLUnsupported}
          />
        </Suspense>
      ) : (
        boardFallback
      )}

      {/* ── RIGHT-HAND COMPLETED TRAY (PC vertical column | Mobile bottom-right pill + modal) ── */}
      <CompletedTray
        items={completedShelf}
        pulseRuleId={pulseCompletedId}
        onInspectRule={(rule) => setInspectRule(rule)}
      />

      {/* ── TOP-LEFT HUD: RETURN TO ROADMAP + CIRCULAR POP-UP MENU ── */}
      <div className="fixed top-2.5 left-2.5 sm:top-4 sm:left-4 z-50 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => {
            clearClueAdvanceTimer();
            setView('map');
          }}
          data-testid="wc-back-map-btn"
          aria-label="Quay lại bản đồ lộ trình"
          title="Về bản đồ lộ trình"
          className="h-10 sm:h-11 px-2.5 sm:px-3.5 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] sm:shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
        >
          <MapIcon className="w-4 h-4 shrink-0 text-[#4D6B53]" />
          <span className="hidden sm:inline">Bản đồ</span>
        </button>

        {/* Circular 3D Menu Pop-up Button */}
        <button
          type="button"
          onClick={() => setHubOpen(true)}
          data-testid="wc-hub-btn"
          aria-label="Mở bảng chế độ và thông tin game"
          title="Chế độ chơi, màn chơi & Sổ Giả Kim"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#D95D39] hover:bg-[#C24D2B] text-white border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] sm:shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-center transition-all cursor-pointer"
        >
          <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>
      </div>

      {/* ── TOP-RIGHT COMPACT UTILITIES (HINT + 3D/2D + RE-SCATTER) ── */}
      <div className="fixed top-2.5 right-2.5 sm:top-4 sm:right-4 z-50 flex items-center gap-1.5 sm:gap-2">
        {combo >= 2 && (
          <span className="hidden sm:inline-flex items-center px-2.5 h-9 rounded-full bg-[#FDF3DF] border-2 border-[#D98A1C] text-[#7C4B08] text-xs font-extrabold tabular-nums shadow-[0_3px_0_#A6660F]">
            ×{combo}
          </span>
        )}
        {mode !== 'sandbox' && (
          <button
            type="button"
            onClick={handleRequestHint}
            data-testid="wc-hint-btn"
            aria-label="Gợi ý (Phím H)"
            title="Gợi ý (Phím H)"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#FDF3DF] hover:bg-[#FBE7BF] text-[#7C4B08] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] sm:shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-center transition-all cursor-pointer"
          >
            <Lightbulb className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setUse3DBoard((v) => !v)}
          data-testid="wc-toggle-3d-btn"
          aria-label={use3DBoard ? 'Chuyển sang giao diện 2D nhẹ' : 'Bật giao diện gỗ 3D'}
          title={use3DBoard ? 'Đang bật 3D Gỗ · Bấm để chuyển 2D' : 'Đang bật 2D · Bấm để bật 3D Gỗ'}
          className={`h-10 sm:h-11 px-2 sm:px-2.5 rounded-full border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] sm:shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer ${
            use3DBoard
              ? 'bg-[#EAF7F1] hover:bg-[#D7F0E5] text-[#175B4B]'
              : 'bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B]'
          }`}
        >
          <Box className="w-3.5 h-3.5 shrink-0" />
          <span>{use3DBoard ? '3D' : '2D'}</span>
        </button>
        <button
          type="button"
          onClick={() => setScatterSeed((s) => s + 1)}
          data-testid="wc-scatter-btn"
          aria-label="Rải lại các mảnh ghép (Phím R)"
          title="Rải lại bàn (Phím R)"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#FFFDF9] hover:bg-[#F5EFE3] text-[#382E2B] border-2 border-[#382E2B] shadow-[0_3px_0_#382E2B] sm:shadow-[0_4px_0_#382E2B] active:translate-y-[3px] active:shadow-[0_1px_0_#382E2B] flex items-center justify-center transition-all cursor-pointer"
        >
          <Shuffle className="w-4 h-4" />
        </button>
      </div>

      {/* ── FLOATING COZY CRAYON JIGSAW CLUE PIECE (Compact & balanced; clear highlight for fill-in-the-blank) ── */}
      <div
        ref={clueCardRef}
        className={`fixed top-[66px] md:top-4 left-1/2 -translate-x-1/2 md:left-[calc((100vw-270px)/2)] z-40 pointer-events-none flex flex-col items-center gap-2 ${
          isSentenceFill ? 'w-[min(92vw,490px)]' : 'w-[min(90vw,400px)]'
        }`}
      >
        <div
          data-testid="wc-clue-piece"
          data-fill-sentence={isSentenceFill ? 'true' : 'false'}
          style={{
            background: 'linear-gradient(180deg, #FFFDF9 0%, #FAF3E6 100%)',
            boxShadow:
              '0 4px 0 #D6C6AE, 0 5.5px 0 #382E2B, inset 0 2px 0 rgba(255,255,255,0.9)',
          }}
          className={`pointer-events-auto relative w-full rounded-2xl border-2 border-[#382E2B] flex items-center justify-between gap-2 ${
            isSentenceFill ? 'px-3.5 py-2.5 sm:px-4 sm:py-3' : 'px-3 py-2 sm:px-3.5 sm:py-2'
          }`}
        >
          {/* Left & Right subtle jigsaw notch ears so the prompt card looks like a Cozy Crayon puzzle piece */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[9px] top-1/2 -translate-y-1/2 w-[9px] h-[16px] rounded-l-full bg-[#FAF3E6] border-y-2 border-l-2 border-[#382E2B]"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[9px] top-1/2 -translate-y-1/2 w-[9px] h-[16px] rounded-r-full bg-[#FAF3E6] border-y-2 border-r-2 border-[#382E2B]"
          />

          {mode === 'sandbox' ? (
            <button
              type="button"
              onClick={() => setClueModalOpen(true)}
              className="flex-1 min-w-0 text-left flex flex-col gap-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7C4B08] truncate">
                    Săn Word Form · {activeSandbox?.title}
                  </span>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#EAF1EC] border border-[#4D6B53]/40 text-[11px] font-black text-[#283C2C] tabular-nums">
                  {sandboxFoundCount}/{activeSandbox?.ruleIds?.length || 0} từ
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#EDE4D3] border border-[#382E2B]/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#5A9A5E] transition-all duration-300"
                  style={{
                    width: `${
                      activeSandbox?.ruleIds?.length
                        ? Math.round((sandboxFoundCount / activeSandbox.ruleIds.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11.5px] font-bold text-[#5E5147] truncate">
                {sandboxFoundCount >= (activeSandbox?.ruleIds?.length || 1)
                  ? '🎉 Đã săn trọn bộ Word Form trong xưởng này! Bấm để xem lại danh sách.'
                  : 'Ghép tự do các gốc từ & phụ tố để khám phá toàn bộ Word Form chuẩn từ điển.'}
              </p>
            </button>
          ) : (
            <>
              {targets.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    clearClueAdvanceTimer();
                    setActiveClueIdx((i) => (i - 1 + targets.length) % targets.length);
                  }}
                  aria-label="Câu mục tiêu trước"
                  className="shrink-0 w-7 h-7 rounded-lg hover:bg-[#EDE3D2] flex items-center justify-center text-[#382E2B] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setClueModalOpen(true)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#D95D39] truncate">
                    <Puzzle className="w-3 h-3 shrink-0" />
                    {mode === 'daily'
                      ? `${activeLevel?.dailyTierBadge || `Thử thách hôm nay (${dailyPuzzle.dateLabelVi || todayDateLabel})`} · `
                      : `${activeFolderMeta?.title || 'Ghép từ'} · `}
                    {activeClue?.slotLabel || activeLevel.title}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {justFilledRuleId === activeClue?.ruleId && (
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-[#4D6B53] text-white">
                        ✓ Đã điền
                      </span>
                    )}
                    <span className="text-[10.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-[#EAF1EC] text-[#283C2C] tabular-nums">
                      {solvedRuleIds.length}/{targets.length}
                    </span>
                  </div>
                </div>

                {isSentenceFill ? (
                  <div className="mt-1">
                    <p className="text-[13.5px] sm:text-base font-extrabold text-[#382E2B] leading-relaxed">
                      {renderFillSentence()}
                    </p>
                    {activeClue?.sentenceVi && (
                      <p className="text-[11.5px] sm:text-xs font-semibold text-[#6E6259] mt-1 leading-snug">
                        {activeClue.sentenceVi}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs sm:text-[13.5px] font-extrabold text-[#382E2B] leading-snug mt-0.5 line-clamp-2">
                    {`Ghép từ mang nghĩa: "${activeClue?.hintVi || ''}"`}
                  </p>
                )}
              </button>

              {targets.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    clearClueAdvanceTimer();
                    setActiveClueIdx((i) => (i + 1) % targets.length);
                  }}
                  aria-label="Câu mục tiêu tiếp theo"
                  className="shrink-0 w-7 h-7 rounded-lg hover:bg-[#EDE3D2] flex items-center justify-center text-[#382E2B] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Hint Pill if activated */}
        {hintLevel > 0 && currentHint && (
          <div className="pointer-events-auto wc-toast-enter w-full rounded-2xl bg-[#FDF3DF] border-2 border-[#D98A1C] shadow-[0_4px_12px_rgba(33,26,20,0.14)] px-3 py-2 flex items-start gap-2 text-xs font-bold text-[#7C4B08]">
            <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-[#D98A1C]" />
            <span className="flex-1">{hintLevel >= 2 ? currentHint.tier2Vi : currentHint.tier1Vi}</span>
            <button
              type="button"
              onClick={() => setHintLevel(0)}
              aria-label="Ẩn gợi ý"
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ── COZY CRAYON BOTTOM SLIDE-UP FEEDBACK POP-UP (Slides up from bottom like HiVocab's native web feedback sheet, compact & never overflows!) ── */}
      {toastVisible && lastOutcome && (
        <div
          data-testid="wc-feedback"
          data-status={lastOutcome.status}
          className={`fixed bottom-[64px] left-3 right-3 md:bottom-4 md:left-[calc((100vw-270px)/2)] md:right-auto md:-translate-x-1/2 md:w-[min(90vw,450px)] max-h-[min(36dvh,220px)] overflow-y-auto z-[70] wc-bottom-pop rounded-3xl border-2 border-[#382E2B] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[0_5px_0_#382E2B,0_14px_28px_rgba(56,46,43,0.18)] ${
            lastOutcome.accepted
              ? lastOutcome.status === 'bonus_discovery' || lastOutcome.status === 'chain_step'
                ? 'bg-[#FDF3DF] text-[#382E2B]'
                : 'bg-[#EAF1EC] text-[#382E2B]'
              : 'bg-[#FCECE6] text-[#382E2B]'
          }`}
        >
          {lastOutcome.accepted && lastOutcome.rule ? (
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => playWordAudio(lastOutcome.rule.result.word)}
                  aria-label="Nghe phát âm"
                  className="shrink-0 w-9 h-9 rounded-2xl bg-[#FFFDF9] hover:bg-[#FAF5EB] border-2 border-[#382E2B] shadow-[0_2px_0_#382E2B] active:translate-y-0.5 active:shadow-none flex items-center justify-center text-[#D95D39] cursor-pointer mt-0.5"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-base text-[#382E2B] leading-tight">
                      {lastOutcome.rule.result.word}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#6E6259]">
                      {lastOutcome.rule.result.ipa}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border border-[#382E2B]/30 ${
                        lastOutcome.status === 'bonus_discovery' || lastOutcome.status === 'chain_step'
                          ? 'bg-[#D98A1C] text-white'
                          : 'bg-[#4D6B53] text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {lastOutcome.status === 'bonus_discovery'
                        ? '+1 Bonus'
                        : lastOutcome.status === 'chain_step'
                          ? 'Ghép tiếp được'
                          : 'Chính xác'}
                    </span>
                  </div>
                  {lastOutcome.rule.result.literalVi ? (
                    <p className="text-xs font-bold mt-1 leading-snug">
                      <span className="line-through text-[#6E6259] mr-1.5">
                        {lastOutcome.rule.result.literalVi}
                      </span>
                      <span className="text-[#412A4D]">→ {lastOutcome.rule.result.vi}</span>
                    </p>
                  ) : (
                    <p className="text-xs sm:text-[13px] font-bold text-[#382E2B] mt-0.5 leading-snug">
                      {lastOutcome.rule.result.vi}
                    </p>
                  )}
                  {lastOutcome.rule.result.morphNote && (
                    <p className="text-[11px] font-semibold text-[#6E6259] mt-0.5 leading-snug">
                      {lastOutcome.rule.result.morphNote}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setToastVisible(false)}
                aria-label="Đóng thông báo"
                className="shrink-0 w-7 h-7 rounded-full bg-[#FFFDF9]/80 hover:bg-[#FFFDF9] border border-[#382E2B]/30 flex items-center justify-center text-[#382E2B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="shrink-0 w-8 h-8 rounded-2xl bg-[#FFFDF9] border-2 border-[#382E2B] shadow-[0_2px_0_#382E2B] flex items-center justify-center text-[#D95D39] mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-[13px] font-extrabold text-[#382E2B]">
                    {lastOutcome.status === 'trap'
                      ? 'Cẩn thận bẫy đề THPT!'
                      : lastOutcome.status === 'wrong_target'
                        ? 'Chưa đúng từ của câu đang hỏi!'
                        : lastOutcome.status === 'socket_mismatch'
                          ? 'Khớp nối chưa đúng loại'
                          : 'Không tồn tại từ tiếng Anh này'}
                  </p>
                  <p className="text-[11.5px] font-semibold text-[#5E5147] mt-0.5 leading-snug">
                    {lastOutcome.messageVi}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setToastVisible(false)}
                aria-label="Đóng thông báo"
                className="shrink-0 w-7 h-7 rounded-full bg-[#FFFDF9]/80 hover:bg-[#FFFDF9] border border-[#382E2B]/30 flex items-center justify-center text-[#382E2B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── VIEWPORT-FITTING RESPONSIVE MODALS ── */}
      <GameHubModal
        open={hubOpen}
        onClose={() => setHubOpen(false)}
        packData={packData}
        mode={mode}
        folderId={folderId}
        levelId={levelId}
        sandboxId={sandboxId}
        dailyPuzzle={dailyPuzzle}
        dailyStageIdx={dailyStageIdx}
        dailyStageDone={dailyStageDone}
        progress={progress}
        user={user}
        onSelectGuidedLevel={(fId, _chId, lvId) => {
          setMode('guided');
          setFolderId(fId || 'thpt');
          setLevelId(lvId);
          resetStageState();
        }}
        onSelectSandboxPack={(sbId) => {
          setMode('sandbox');
          setSandboxId(sbId);
          resetStageState();
        }}
        onSelectDailyStage={(idx) => {
          setMode('daily');
          setDailyStageIdx(idx);
          resetStageState();
        }}
        onOpenCodex={() => setCodexOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenDailyShare={() => setDailyShareOpen(true)}
        onOpenLogin={() => navigateTo('login')}
      />

      <ClueListModal
        open={clueModalOpen}
        onClose={() => setClueModalOpen(false)}
        mode={mode}
        level={activeLevel}
        sandbox={activeSandbox}
        ruleIndex={ruleIndex}
        solvedRuleIds={solvedRuleIds}
        discoveredSet={discoveredSet}
        onSelectRule={(rule) => {
          setClueModalOpen(false);
          setInspectRule(rule);
        }}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <CodexModal
        open={codexOpen}
        onClose={() => setCodexOpen(false)}
        packData={codexPackData}
        discoveredIds={progress.discoveredRuleIds}
        onSelectRule={(rule) => {
          setCodexOpen(false);
          setInspectRule(rule);
        }}
      />

      <WordDetailModal
        rule={inspectRule}
        open={Boolean(inspectRule)}
        onClose={() => setInspectRule(null)}
        user={user}
        onOpenLogin={() => {
          setInspectRule(null);
          navigateTo('login');
        }}
      />

      <LevelCompleteModal
        open={levelCompleteOpen}
        onClose={() => setLevelCompleteOpen(false)}
        level={activeLevel}
        solvedRules={solvedRulesList}
        mistakes={mistakes}
        bonusCount={bonusCount}
        hasNextLevel={Boolean(nextLevel)}
        onNextLevel={() => {
          if (nextLevel) {
            setFolderId(nextLevel.folderId || folderId);
            setLevelId(nextLevel.id);
            resetStageState();
          } else {
            setLevelCompleteOpen(false);
          }
        }}
        user={user}
        onOpenLogin={() => {
          setLevelCompleteOpen(false);
          navigateTo('login');
        }}
      />

      <DailyShareModal
        open={dailyShareOpen}
        onClose={() => setDailyShareOpen(false)}
        dailySummary={dailySummaryForModal}
        user={user}
        onOpenLogin={() => {
          setDailyShareOpen(false);
          navigateTo('login');
        }}
      />
    </div>
  );
}

export default WordCraftPage;
