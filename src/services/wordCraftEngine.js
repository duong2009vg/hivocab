// src/services/wordCraftEngine.js
// Pure, deterministic Word Craft rule engine.
// Strict guarantee: NEVER creates words by naive string concatenation.
// Every accepted word/phrase must match a dictionary-verified rule in the compiled whitelist.

const ALLOWED_ROLE_PAIRS = new Set([
  'prefix|root',
  'root|suffix',
  'modifier|root',
  'bound_root|prefix',
  'bound_root|suffix',
  'pv_particle|pv_verb',
  'comp_left|comp_right',
  'col_left|col_right',
  'idiom_left|idiom_right',
]);

export function makePairKey(idA, idB) {
  return [String(idA || ''), String(idB || '')].sort().join('||');
}

export function canRolesCombine(roleA, roleB) {
  if (!roleA || !roleB) return false;
  const pair = [roleA, roleB].sort().join('|');
  return ALLOWED_ROLE_PAIRS.has(pair);
}

export function buildRuleIndex(packData) {
  const byPair = new Map();
  const byId = new Map();
  const trapsByPair = new Map();

  for (const rule of packData?.rules || []) {
    byId.set(rule.id, rule);
    if (Array.isArray(rule.inputs) && rule.inputs.length === 2) {
      byPair.set(makePairKey(rule.inputs[0], rule.inputs[1]), rule);
    }
  }

  for (const trap of packData?.traps || []) {
    if (Array.isArray(trap.inputs) && trap.inputs.length === 2) {
      trapsByPair.set(makePairKey(trap.inputs[0], trap.inputs[1]), trap);
    }
  }

  return { byPair, byId, trapsByPair };
}

export function makeChainedTile(rule) {
  if (!rule?.chainable || !rule?.result?.word) return null;
  return {
    id: `root:${rule.result.word.toLowerCase()}`,
    label: rule.result.word,
    role: 'root',
    sublabel: `${rule.result.pos} · chuỗi`,
    isChained: true,
    fromRuleId: rule.id,
  };
}

function isChainAncestorForTarget(index, candidateRule, targetRuleId, visited = new Set()) {
  if (!candidateRule?.chainable || !candidateRule?.result?.word || !targetRuleId) return false;
  if (visited.has(targetRuleId)) return false;
  visited.add(targetRuleId);

  const targetRule = index.byId.get(targetRuleId);
  if (!targetRule || !Array.isArray(targetRule.inputs)) return false;

  const candidateRootId = `root:${candidateRule.result.word.toLowerCase()}`;
  if (targetRule.inputs.includes(candidateRootId)) return true;

  for (const inp of targetRule.inputs) {
    if (!inp.startsWith('root:')) continue;
    for (const parent of index.byId.values()) {
      if (parent.chainable && `root:${parent.result.word.toLowerCase()}` === inp) {
        if (isChainAncestorForTarget(index, candidateRule, parent.id, visited)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Evaluates snapping two tiles together under strict whitelist validation.
 * Returns one of:
 * - 'socket_mismatch'  : incompatible socket shapes (e.g. prefix + prefix)
 * - 'target_hit'       : valid English word AND solves an active target in Guided/Daily
 * - 'already_solved'   : valid English word already solved in this level (still supports chaining)
 * - 'chain_step'       : valid English intermediate word needed to chain toward an unsolved target
 * - 'bonus_discovery'  : valid English word outside the current level targets (never marked wrong)
 * - 'sandbox_discovery': valid English word discovered in Discovery Sandbox mode
 * - 'trap'             : known THPT exam distractor / Vietnamese word-by-word trap with explanation
 * - 'invalid_word'     : sockets match but no valid standard English word exists (rejected cleanly)
 */
export function evaluateCraft(index, tileA, tileB, context = {}) {
  if (!tileA || !tileB || tileA.id === tileB.id) {
    return {
      status: 'socket_mismatch',
      accepted: false,
      messageVi: 'Hãy chọn hai mảnh ghép khác nhau để nối.',
    };
  }

  if (!canRolesCombine(tileA.role, tileB.role)) {
    return {
      status: 'socket_mismatch',
      accepted: false,
      messageVi: 'Hai loại khớp này không thể gắn vào nhau.',
    };
  }

  const key = makePairKey(tileA.id, tileB.id);
  const rule = index.byPair.get(key);

  if (rule) {
    const nextChainTile = makeChainedTile(rule);

    if (context.mode === 'sandbox') {
      const already = Boolean(context.discoveredIds?.has(rule.id));
      return {
        status: 'sandbox_discovery',
        accepted: true,
        isNew: !already,
        rule,
        nextChainTile,
        messageVi: already
          ? `Đã có trong Sổ Giả Kim: ${rule.result.word}`
          : `Khám phá mới: ${rule.result.word} (${rule.result.vi})`,
      };
    }

    const targetIds = new Set(context.targetRuleIds || []);
    const solvedIds = new Set(context.solvedRuleIds || []);
    const strictActiveId = context.strictActiveTargetRuleId || null;

    // Strict active-question lock: learner MUST craft the exact word asked by the active clue
    // (or a required intermediate chain step leading to it). Any other word is cleanly rejected!
    if (strictActiveId) {
      if (rule.id === strictActiveId) {
        if (solvedIds.has(rule.id)) {
          return {
            status: 'already_solved',
            accepted: true,
            rule,
            nextChainTile,
            messageVi: nextChainTile
              ? `Đã mở "${rule.result.word}" — bạn có thể gắn thêm tiền/hậu tố vào từ này!`
              : `Bạn đã hoàn thành từ "${rule.result.word}" ở câu này rồi.`,
          };
        }
        return {
          status: 'target_hit',
          accepted: true,
          rule,
          nextChainTile,
          messageVi: `Chính xác! ${rule.result.word} — ${rule.result.vi}`,
        };
      }

      if (!solvedIds.has(strictActiveId) && isChainAncestorForTarget(index, rule, strictActiveId)) {
        return {
          status: 'chain_step',
          accepted: true,
          rule,
          nextChainTile,
          messageVi: `Bước đệm chuẩn: "${rule.result.word}" (${rule.result.pos}) — ghép tiếp tiền/hậu tố vào mảnh này để tạo đáp án!`,
        };
      }

      return {
        status: 'wrong_target',
        accepted: false,
        rule,
        messageVi: `"${rule.result.word}" (${rule.result.vi}) là từ đúng nhưng chưa phải đáp án của câu đang hỏi. Hãy ghép đúng từ câu hiện tại nhé!`,
      };
    }

    if (targetIds.has(rule.id)) {
      if (solvedIds.has(rule.id)) {
        return {
          status: 'already_solved',
          accepted: true,
          rule,
          nextChainTile,
          messageVi: nextChainTile
            ? `Đã mở "${rule.result.word}" — bạn có thể gắn thêm tiền/hậu tố vào từ này!`
            : `Bạn đã hoàn thành từ "${rule.result.word}" ở màn này rồi.`,
        };
      }
      return {
        status: 'target_hit',
        accepted: true,
        rule,
        nextChainTile,
        messageVi: `Chính xác! ${rule.result.word} — ${rule.result.vi}`,
      };
    }

    // Valid English word, not directly a target of this level:
    // Check if it is an intermediate chain step toward an unsolved target!
    const isIntermediateForTarget = Boolean(
      nextChainTile &&
        [...targetIds].some((tid) => {
          if (solvedIds.has(tid)) return false;
          const targetRule = index.byId.get(tid);
          return targetRule?.inputs?.includes(nextChainTile.id);
        })
    );

    if (isIntermediateForTarget) {
      return {
        status: 'chain_step',
        accepted: true,
        rule,
        nextChainTile,
        messageVi: `Bước đệm chuẩn: "${rule.result.word}" (${rule.result.pos}) — ghép tiếp tiền/hậu tố vào mảnh này để tạo đáp án!`,
      };
    }

    return {
      status: 'bonus_discovery',
      accepted: true,
      rule,
      nextChainTile,
      messageVi: `Từ đúng (Bonus Discovery)! "${rule.result.word}" đã lưu vào Sổ Giả Kim — nhưng màn này cần mục tiêu khác nhé.`,
    };
  }

  // Not a valid rule -> check known THPT traps for high-value educational feedback
  const trap = index.trapsByPair.get(key);
  if (trap) {
    return {
      status: 'trap',
      accepted: false,
      trapKey: key,
      messageVi: trap.reasonVi,
    };
  }

  // Strictly reject any non-existent English combination
  return {
    status: 'invalid_word',
    accepted: false,
    messageVi: 'Tổ hợp này không tạo thành từ tiếng Anh hợp lệ.',
  };
}

/**
 * Returns Vietnam local date string YYYY-MM-DD (UTC+7) so Daily Puzzle resets at 00:00 VN time.
 */
export function getVietnamDateKey(date = new Date()) {
  const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
  const vnDate = new Date(utcMs + 7 * 3600000);
  const y = vnDate.getFullYear();
  const m = String(vnDate.getMonth() + 1).padStart(2, '0');
  const d = String(vnDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyPuzzleNumber(dateKey) {
  const epoch = new Date('2026-01-01T00:00:00Z').getTime();
  const cur = new Date(`${dateKey}T00:00:00Z`).getTime();
  return Math.max(1, Math.floor((cur - epoch) / 86400000) + 1);
}

export function formatVietnamShortDate(dateKey = getVietnamDateKey()) {
  const parts = String(dateKey || '').split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
  return dateKey;
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Builds the deterministic 4-stage Daily THPT Challenge (1 stage from each chapter).
 */
export function buildDailyPuzzle(packData, dateKey = getVietnamDateKey()) {
  const seed = hashSeed(`hivocab-wordcraft-${dateKey}`);
  const pickedLevels = [];

  for (let ch = 1; ch <= 4; ch++) {
    const chLevels = (packData?.levels || []).filter((l) => l.chapter === ch);
    if (chLevels.length > 0) {
      const pick = chLevels[(seed + ch * 17) % chLevels.length];
      pickedLevels.push(pick);
    }
  }

  return {
    dateKey,
    dateLabelVi: formatVietnamShortDate(dateKey),
    puzzleNumber: getDailyPuzzleNumber(dateKey),
    stages: pickedLevels,
  };
}

/**
 * Builds the deterministic 4-tier escalating Daily Challenge across CEFR levels:
 * Stage 1: A1/A2 (Khởi động) -> Stage 2: B1 (Tăng tốc) -> Stage 3: B2 (Vượt đèo) -> Stage 4: C1/C2 (Chốt hạ).
 * Every user on the same VN date receives the exact same 4-stage run.
 */
export function buildCrossStageDailyPuzzle(stagePacksById = {}, dateKey = getVietnamDateKey()) {
  const seed = hashSeed(`hivocab-wordcraft-daily-cefr-${dateKey}`);
  const tiers = [
    { ids: ['a1', 'a2'], badge: 'Chặng 1 · Khởi động (A1–A2)', chapter: 1 },
    { ids: ['b1'], badge: 'Chặng 2 · Tăng tốc (B1)', chapter: 2 },
    { ids: ['b2'], badge: 'Chặng 3 · Vượt đèo (B2)', chapter: 3 },
    { ids: ['c1', 'c2'], badge: 'Chặng 4 · Chốt hạ (C1–C2)', chapter: 4 },
  ];

  const pickedStages = [];
  const mergedRulesMap = new Map();
  const mergedTrapsMap = new Map();
  const mergedLevels = [];

  tiers.forEach((tier, idx) => {
    const pool = [];
    for (const sid of tier.ids) {
      const pack = stagePacksById[sid];
      if (!pack) continue;
      for (const r of pack.rules || []) {
        if (!mergedRulesMap.has(r.id)) mergedRulesMap.set(r.id, r);
      }
      for (const tr of pack.traps || []) {
        const k = Array.isArray(tr.inputs) ? makePairKey(tr.inputs[0], tr.inputs[1]) : '';
        if (k && !mergedTrapsMap.has(k)) mergedTrapsMap.set(k, tr);
      }
      for (const lv of pack.levels || []) {
        pool.push({ ...lv, dailyTierBadge: tier.badge, dailyChapter: tier.chapter });
      }
    }
    if (pool.length > 0) {
      const pick = pool[(seed + (idx + 1) * 31) % pool.length];
      pickedStages.push(pick);
      mergedLevels.push(pick);
    }
  });

  const mergedPack = {
    stageId: 'daily',
    cefr: 'A1→C2',
    title: `Thử thách hôm nay (${formatVietnamShortDate(dateKey)})`,
    subtitle: '4 chặng leo thang từ A1 đến C2 · Đổi đề mỗi 00:00',
    chapters: [
      { id: 1, slug: 'a1-a2', title: 'Chặng 1: A1–A2', shortTitle: 'A1–A2', tone: 'amber' },
      { id: 2, slug: 'b1', title: 'Chặng 2: B1', shortTitle: 'B1', tone: 'terracotta' },
      { id: 3, slug: 'b2', title: 'Chặng 3: B2', shortTitle: 'B2', tone: 'sage' },
      { id: 4, slug: 'c1-c2', title: 'Chặng 4: C1–C2', shortTitle: 'C1–C2', tone: 'plum' },
    ],
    levels: mergedLevels,
    rules: Array.from(mergedRulesMap.values()),
    traps: Array.from(mergedTrapsMap.values()),
    sandboxPacks: [],
  };

  return {
    dateKey,
    dateLabelVi: formatVietnamShortDate(dateKey),
    puzzleNumber: getDailyPuzzleNumber(dateKey),
    stages: pickedStages,
    mergedPack,
  };
}

/**
 * Finds the next hint for an unsolved target in the active level.
 * Tier 1: highlights the target's POS/role hint.
 * Tier 2: reveals the exact input tile IDs to snap next (including intermediate chain step if needed).
 */
export function getLevelHint(
  index,
  level,
  solvedRuleIds = [],
  currentBoardRootIds = [],
  preferredTargetRuleId = null
) {
  const solvedSet = new Set(solvedRuleIds);
  const targets = level?.targets || [];
  const preferredTarget =
    preferredTargetRuleId && !solvedSet.has(preferredTargetRuleId)
      ? targets.find((t) => t.ruleId === preferredTargetRuleId)
      : null;
  const nextTarget = preferredTarget || targets.find((t) => !solvedSet.has(t.ruleId));
  if (!nextTarget) return null;

  const targetRule = index.byId.get(nextTarget.ruleId);
  if (!targetRule) return null;

  // Check if target requires an intermediate chained root that is not yet on the tray/board
  const availableRootIds = new Set([
    ...(level.roots || []).map((r) => r.id),
    ...currentBoardRootIds,
  ]);

  const missingRootInput = targetRule.inputs.find(
    (inp) => inp.startsWith('root:') && !availableRootIds.has(inp)
  );

  if (missingRootInput) {
    // Find the chainable rule that produces this intermediate root
    for (const r of index.byId.values()) {
      if (r.chainable && `root:${r.result.word.toLowerCase()}` === missingRootInput) {
        return {
          targetRuleId: targetRule.id,
          isIntermediate: true,
          recommendedInputs: r.inputs,
          tier1Vi: `Mục tiêu "${nextTarget.slotLabel}" cần ghép 2 bước — trước tiên hãy tạo bước đệm "${r.result.word}".`,
          tier2Vi: `Ghép hai mảnh đang phát sáng để tạo bước đệm "${r.result.word}" trước.`,
        };
      }
    }
  }

  return {
    targetRuleId: targetRule.id,
    isIntermediate: false,
    recommendedInputs: targetRule.inputs,
    tier1Vi: `Gợi ý (${nextTarget.slotLabel}): ${targetRule.result.morphNote}`,
    tier2Vi: `Ghép hai mảnh đang phát sáng để hoàn thành "${nextTarget.slotLabel}".`,
  };
}

const CHAPTER_SQUARES = {
  1: '🟨',
  2: '🟧',
  3: '🟩',
  4: '🟪',
};

export function formatDailyShareText({ puzzleNumber, dateKey, stageResults = [], mistakes = 0, bonusCount = 0 }) {
  const squares = stageResults
    .map((st) => (st.completed ? CHAPTER_SQUARES[st.chapter] || '🟩' : '⬜'))
    .join('');
  const completedCount = stageResults.filter((s) => s.completed).length;
  const totalCount = stageResults.length || 4;

  const lines = [
    `HiVocab Ghép từ #${puzzleNumber} (${dateKey})`,
    `${squares} ${completedCount}/${totalCount} chặng · ${mistakes} lần ghép sai${bonusCount > 0 ? ` · +${bonusCount} Bonus` : ''}`,
    `Thử sức Ghép từ THPT, 9+ & Voca IELTS tại: https://hivocab.pages.dev/#word-craft`,
  ];
  return lines.join('\n');
}
