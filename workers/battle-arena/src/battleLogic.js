// Shared game rules, deck generators, damage/score formulas, and ELO math
// Used by both BattleRoomDO (authoritative server) and Solo Arcade mode.

export const START_HP = 220;
export const VS_INTRO_MS = 4800;
export const AUTO_CLEANUP_MS = 5 * 60 * 1000;
export const BOT_FALLBACK_WAIT_MS = 8000;
export const FAST_CLASH_REVEAL_MS = 320;
export const MISS_REVEAL_MS = 550;
export const COUNTER_WINDOW_MS = 4500;
export const ULTI_DAMAGE = 35;
export const ULTI_MANA_GAIN = 25;
export const STAGE_IDS = ['muyecun', 'pubu', 'jingyantin', 'liuhunjie', 'desert', 'louding'];

export function pickRandomStageId(excludeId = '') {
  const pool = STAGE_IDS.filter((id) => id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)] || STAGE_IDS[0];
}

export function getComboChainMeta(streak = 0, mode = 'speed_blitz') {
  const s = Math.max(1, Number(streak) || 1);
  const tier = Math.min(5, s);
  const isWordDuel = mode === 'word_duel';
  const dmgTable = isWordDuel ? [1.0, 1.25, 1.5, 1.8, 2.1] : [1.0, 1.25, 1.55, 1.9, 2.3];
  const ptsTable = [1.0, 1.25, 1.5, 1.75, 2.0];
  return {
    tier,
    label: tier >= 5 ? '5x' : `${tier}x`,
    damageMultiplier: dmgTable[tier - 1],
    pointsMultiplier: ptsTable[tier - 1],
  };
}

export const ALLOWED_EMOTES = new Set(['fire', 'bolt', 'sweat', 'clap']);
export const ALLOWED_POWERUPS = new Set(['fifty_fifty', 'slow_audio', 'double_strike']);

export const MODE_CONFIG = Object.freeze({
  speed_blitz: {
    id: 'speed_blitz',
    label: 'Tốc Độ Phản Xạ',
    shortDesc: 'Tối đa 24 câu đối kháng nhanh · 10s/câu',
    totalRounds: 24,
    roundTimeMs: 10000,
    revealMs: 320,
    startHp: START_HP,
    durationHint: '~1 phút',
  },
  audio_sniper: {
    id: 'audio_sniper',
    label: 'Nghe Tiếng Bắt Chữ',
    shortDesc: 'Tối đa 24 câu nghe phát âm & IPA · 10s/câu',
    totalRounds: 24,
    roundTimeMs: 10000,
    revealMs: 320,
    startHp: START_HP,
    durationHint: '~1 phút',
  },
  word_duel: {
    id: 'word_duel',
    label: 'Giải Mã Sinh Tử',
    shortDesc: 'Tối đa 12 từ đoán chữ siêu tốc · 16s/từ',
    totalRounds: 12,
    roundTimeMs: 16000,
    revealMs: 320,
    startHp: START_HP,
    durationHint: '~1 phút',
  },
  flash_match: {
    id: 'flash_match',
    label: 'Ghép Cặp Chớp Nhoáng',
    shortDesc: '3 đợt × 6 cặp (18 từ) · 30s/đợt',
    totalRounds: 3,
    pairsPerWave: 6,
    roundTimeMs: 30000,
    revealMs: 360,
    startHp: START_HP,
    durationHint: '~1 phút',
  },
});

export function getModeConfig(mode) {
  return MODE_CONFIG[mode] || MODE_CONFIG.speed_blitz;
}

export function fisherYatesShuffle(items) {
  const arr = [...(items || [])];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function cleanBattleWord(raw) {
  let text = String(raw || '');
  // Strip any parenthetical/bracketed POS or tense notes attached to English word entries
  for (let i = 0; i < 4; i += 1) {
    const next = text
      .replace(/\([^()]*\)/g, ' ')
      .replace(/\[[^[\]]*\]/g, ' ')
      .replace(/\{[^{}]*\}/g, ' ');
    if (next === text) break;
    text = next;
  }
  return text.replace(/\s+/g, ' ').trim();
}

const GRAMMAR_PREFIX_RE =
  /^(?:(?:v[ti]?|n|adj|adv|prep|conj|pron|det|interj|art|aux|num|phr\.?\s*v|phrasal\s*verb|idiom|slang|formal|informal|uk|us)\s*[.:/-]\s*|(?:thì\s+)?(?:hiện tại đơn|hiện tại tiếp diễn|hiện tại hoàn thành(?: tiếp diễn)?|quá khứ đơn|quá khứ tiếp diễn|quá khứ hoàn thành(?: tiếp diễn)?|quá khứ phân từ|phân từ\s*(?:1|2|một|hai|hiện tại|quá khứ)|tương lai đơn|tương lai gần|tương lai tiếp diễn|tương lai hoàn thành|dạng\s+(?:quá khứ|phân từ|nguyên mẫu|số nhiều|số ít|bị động|so sánh)|động từ\s*(?:bất quy tắc|nguyên mẫu|khuyết thiếu|nội|ngoại)?|danh\s*động\s*từ|danh\s*từ(?:\s*(?:đếm được|không đếm được|số nhiều|số ít))?|tính\s*từ|trạng\s*từ|giới\s*từ|liên\s*từ|đại\s*từ|thán\s*từ|cụm\s*động\s*từ|thành\s*ngữ)\s*[:–—-]\s*)/i;

const PURE_GRAMMAR_ONLY_RE =
  /^(?:(?:thì\s+)?(?:hiện tại đơn|hiện tại tiếp diễn|hiện tại hoàn thành(?: tiếp diễn)?|quá khứ đơn|quá khứ tiếp diễn|quá khứ hoàn thành(?: tiếp diễn)?|quá khứ phân từ|phân từ\s*(?:1|2|một|hai|hiện tại|quá khứ)|tương lai đơn|tương lai gần|tương lai tiếp diễn|tương lai hoàn thành|động từ bất quy tắc|động từ nguyên mẫu|danh động từ|danh từ|động từ|tính từ|trạng từ|giới từ|liên từ|đại từ|thán từ|cụm động từ|thành ngữ|số nhiều|số ít|so sánh hơn|so sánh nhất|bị động|chủ động|v1|v2|v3|v-?ing|v-?ed|past simple|past participle|present simple|present participle|future simple|gerund|infinitive|noun|verb|adjective|adverb|preposition|conjunction|idiom|phrasal verb)(?:\s+(?:của|of)\s+[\p{L}\p{N}\s'’-]+)?)$/iu;

export function cleanBattleMeaning(raw) {
  let text = String(raw || '');
  // 1. Strip ALL parenthetical/bracketed grammar, tense, POS, or usage tags anywhere in the string
  for (let i = 0; i < 4; i += 1) {
    const next = text
      .replace(/\([^()]*\)/g, ' ')
      .replace(/\[[^[\]]*\]/g, ' ')
      .replace(/\{[^{}]*\}/g, ' ');
    if (next === text) break;
    text = next;
  }
  text = text.replace(/\s+/g, ' ').trim();
  // 2. Strip leading POS / Vietnamese tense prefixes repeatedly (e.g. "v. hiện tại đơn: đi")
  for (let i = 0; i < 4; i += 1) {
    const next = text.replace(GRAMMAR_PREFIX_RE, '').trim();
    if (next === text) break;
    text = next;
  }
  // 3. Clean dangling separators and collapse whitespace
  text = text
    .replace(/^[\s:;,\-–—/•·|]+/, '')
    .replace(/[\s:;,\-–—/•·|]+$/, '')
    .replace(/\s+([,;:.!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || PURE_GRAMMAR_ONLY_RE.test(text)) {
    return '';
  }
  return text.slice(0, 90);
}

export function isSingleWordTarget(word) {
  return /^[A-Za-z][A-Za-z'-]{2,15}$/.test(String(word || '').trim());
}

export function buildSentenceBlank(sentence, targetWord) {
  const cleanSentence = String(sentence || '').trim();
  const cleanWord = String(targetWord || '').trim();
  if (!cleanSentence || !cleanWord) return '';
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}(?:s|es|ed|ing|d)?\\b`, 'gi');
  if (!regex.test(cleanSentence)) return '';
  const mask = cleanWord
    .split(/\s+/)
    .map((p) => '_'.repeat(Math.max(3, p.length)))
    .join(' ');
  return cleanSentence.replace(new RegExp(`\\b${escaped}(?:s|es|ed|ing|d)?\\b`, 'gi'), mask);
}

export function normalizeWordPool(rawWords) {
  const seen = new Set();
  const clean = [];
  for (const row of rawWords || []) {
    const word = cleanBattleWord(row?.word);
    const meaning = cleanBattleMeaning(row?.meaning);
    if (!word || !meaning || word.length > 36) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({
      id: row?.id || key,
      word,
      phonetic: String(row?.phonetic || '').trim(),
      meaning,
      example_sentence: String(row?.example_sentence || '').trim(),
    });
  }
  return clean;
}

function pickDistractors(targetWordObj, pool, field, count = 3) {
  const targetVal = String(targetWordObj[field] || '').toLowerCase();
  const candidates = fisherYatesShuffle(
    pool.filter((item) => {
      const val = String(item[field] || '').trim();
      return val && val.toLowerCase() !== targetVal;
    })
  );
  const picked = [];
  const used = new Set([targetVal]);
  for (const item of candidates) {
    const val = String(item[field]).trim();
    const low = val.toLowerCase();
    if (used.has(low)) continue;
    used.add(low);
    picked.push(val);
    if (picked.length >= count) break;
  }
  return picked;
}

export function buildQuestionDeck(rawPool, mode = 'speed_blitz') {
  const cfg = getModeConfig(mode);
  const pool = fisherYatesShuffle(normalizeWordPool(rawPool));
  if (pool.length < 4) {
    throw new Error('Không đủ từ vựng (cần ít nhất 4 từ) để tạo trận đấu.');
  }

  if (mode === 'flash_match') {
    const waves = [];
    const pairsPerWave = cfg.pairsPerWave || 6;
    for (let w = 0; w < cfg.totalRounds; w++) {
      const waveWords = [];
      for (let i = 0; i < pairsPerWave; i++) {
        waveWords.push(pool[(w * pairsPerWave + i) % pool.length]);
      }
      // Deduplicate within a single wave if pool is small
      const uniqueWave = [];
      const seenWave = new Set();
      for (const item of [...waveWords, ...pool]) {
        const key = item.word.toLowerCase();
        if (!seenWave.has(key)) {
          seenWave.add(key);
          uniqueWave.push(item);
        }
        if (uniqueWave.length >= pairsPerWave) break;
      }
      const pairs = uniqueWave.map((item, idx) => {
        const randL = Math.random().toString(36).slice(2, 8);
        const randR = Math.random().toString(36).slice(2, 8);
        return {
          pairId: `w${w}_p${idx}`,
          leftCardId: `L_${w}_${randL}_${idx}`,
          rightCardId: `R_${w}_${randR}_${idx}`,
          wordId: item.id,
          word: item.word,
          phonetic: item.phonetic,
          meaning: item.meaning,
          example: item.example_sentence,
        };
      });
      waves.push({
        roundIndex: w,
        kind: 'flash_match',
        leftCards: fisherYatesShuffle(
          pairs.map((p) => ({ cardId: p.leftCardId, text: p.word }))
        ),
        rightCards: fisherYatesShuffle(
          pairs.map((p) => ({ cardId: p.rightCardId, text: p.meaning }))
        ),
        pairs,
        correctAnswer: JSON.stringify(pairs.map((p) => p.pairId)),
      });
    }
    return waves;
  }

  if (mode === 'word_duel') {
    const duelCandidates = pool.filter((item) => isSingleWordTarget(item.word));
    const source = duelCandidates.length >= 4 ? duelCandidates : pool;
    const rounds = [];
    for (let i = 0; i < cfg.totalRounds; i++) {
      const target = source[i % source.length];
      const upper = target.word.toUpperCase();
      rounds.push({
        roundIndex: i,
        kind: 'word_duel',
        wordId: target.id,
        word: target.word,
        phonetic: target.phonetic,
        meaning: target.meaning,
        example: target.example_sentence,
        letterCount: upper.replace(/[^A-Z]/g, '').length,
        wordLength: target.word.length,
        correctAnswer: upper,
      });
    }
    return rounds;
  }

  // speed_blitz & audio_sniper: STRICTLY meaning-matching (EN->VI, VI->EN) or audio-to-word (no sentence_cloze)
  const rounds = [];
  for (let i = 0; i < cfg.totalRounds; i++) {
    const target = pool[i % pool.length];
    let qType = 'en_to_vi';

    if (mode === 'audio_sniper') {
      qType = 'audio_to_word';
    } else {
      const pattern = i % 3;
      if (pattern === 1) qType = 'vi_to_en';
      else if (pattern === 2) qType = 'audio_to_word';
      else qType = 'en_to_vi';
    }

    const answerField = qType === 'en_to_vi' ? 'meaning' : 'word';
    const correctAnswer = target[answerField];
    const distractors = pickDistractors(target, pool, answerField, 3);
    const options = fisherYatesShuffle([correctAnswer, ...distractors]);

    let promptTitle = target.word;
    let promptSubtitle = target.phonetic || '';
    if (qType === 'vi_to_en') {
      promptTitle = target.meaning;
      promptSubtitle = 'Chọn từ tiếng Anh tương ứng';
    } else if (qType === 'audio_to_word') {
      promptTitle = 'Nghe phát âm và chọn từ đúng';
      promptSubtitle = target.phonetic || 'Bấm nút loa để nghe lại';
    }

    rounds.push({
      roundIndex: i,
      kind: qType,
      wordId: target.id,
      word: target.word,
      phonetic: target.phonetic,
      meaning: target.meaning,
      example: target.example_sentence,
      promptTitle,
      promptSubtitle,
      audioWord: target.word,
      options,
      correctAnswer,
    });
  }
  return rounds;
}

export function sanitizeRoundForClient(round) {
  if (!round) return null;
  if (round.kind === 'flash_match') {
    return {
      roundIndex: round.roundIndex,
      kind: round.kind,
      leftCards: round.leftCards,
      rightCards: round.rightCards,
      pairCount: round.pairs.length,
    };
  }
  if (round.kind === 'word_duel') {
    return {
      roundIndex: round.roundIndex,
      kind: round.kind,
      meaning: round.meaning,
      phonetic: round.phonetic,
      letterCount: round.letterCount,
      wordLength: round.wordLength,
      pattern: round.word
        .split('')
        .map((ch) => (/[A-Za-z]/.test(ch) ? '_' : ch))
        .join(''),
    };
  }
  return {
    roundIndex: round.roundIndex,
    kind: round.kind,
    promptTitle: round.promptTitle,
    promptSubtitle: round.promptSubtitle,
    audioWord: round.kind === 'audio_to_word' || round.kind === 'en_to_vi' ? round.word : '',
    options: round.options,
  };
}

export function calculateHitOutcome({
  isCorrect,
  elapsedMs = 5000,
  timeLimitMs = 12000,
  streak = 0,
  doubleStrike = false,
  mode = 'speed_blitz',
}) {
  if (!isCorrect) {
    const selfDamage = mode === 'word_duel' ? 18 : 14;
    return {
      points: 0,
      enemyDamage: 0,
      selfDamage,
      nextStreak: 0,
      speedBonus: 0,
      comboTier: 0,
      comboLabel: '1x',
      damageMultiplier: 1,
    };
  }

  const nextStreak = streak + 1;
  const safeLimit = Math.max(1000, Number(timeLimitMs) || 12000);
  const clampedElapsed = Math.max(0, Math.min(safeLimit, Number(elapsedMs) || safeLimit));
  const speedRatio = 1 - clampedElapsed / safeLimit;
  const mult = doubleStrike ? 2 : 1;
  const chain = getComboChainMeta(nextStreak, mode);

  if (mode === 'word_duel') {
    const baseDmg = 18 + Math.round(speedRatio * 4);
    const enemyDamage = Math.round(baseDmg * chain.damageMultiplier) * mult;
    const points = Math.round((150 + speedRatio * 90) * chain.pointsMultiplier) * mult;
    return {
      points,
      enemyDamage,
      selfDamage: 0,
      nextStreak,
      speedBonus: Math.round(speedRatio * 90),
      comboTier: chain.tier,
      comboLabel: chain.label,
      damageMultiplier: chain.damageMultiplier,
    };
  }

  // Balanced 1-3 minute fighting curve against 450 HP:
  // 1x (10-12) -> 2x (13-15) -> 3x (16-19) -> 4x (19-23) -> 5x MAX (23-28)
  const baseDmg = 10 + (speedRatio >= 0.72 ? 2 : speedRatio >= 0.42 ? 1 : 0);
  const enemyDamage = Math.round(baseDmg * chain.damageMultiplier) * mult;
  const speedBonus = Math.round(speedRatio * 60);
  const points = Math.round((100 + speedBonus) * chain.pointsMultiplier) * mult;

  return {
    points,
    enemyDamage,
    selfDamage: 0,
    nextStreak,
    speedBonus,
    comboTier: chain.tier,
    comboLabel: chain.label,
    damageMultiplier: chain.damageMultiplier,
  };
}

export function calculateEloDelta(playerElo = 1000, opponentElo = 1000, actualScore = 0.5, kFactor = 24) {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  return Math.round(kFactor * (actualScore - expected));
}

export const ARENA_RANK_TIERS = Object.freeze([
  { id: 'bronze', name: 'Đồng', divisions: 4, stepExp: 100, minExp: 0, color: '#B86B35', accent: '#E09A60', bg: '#FDF0E4', emoji: '🥉' },
  { id: 'silver', name: 'Bạc', divisions: 4, stepExp: 150, minExp: 400, color: '#64748B', accent: '#CBD5E1', bg: '#F1F5F9', emoji: '🥈' },
  { id: 'gold', name: 'Vàng', divisions: 4, stepExp: 200, minExp: 1000, color: '#CA8A04', accent: '#FACC15', bg: '#FEF6DC', emoji: '🥇' },
  { id: 'diamond', name: 'Kim Cương', divisions: 5, stepExp: 250, minExp: 1800, color: '#0284C7', accent: '#38BDF8', bg: '#E0F4FE', emoji: '💎' },
  { id: 'elite', name: 'Tinh Anh', divisions: 5, stepExp: 300, minExp: 3050, color: '#7C3AED', accent: '#C084FC', bg: '#F3ECFF', emoji: '⚜️' },
  { id: 'master', name: 'Cao Thủ', divisions: 0, stepExp: 0, minExp: 4550, color: '#DE5D53', accent: '#ECA43B', bg: '#FFF0EE', emoji: '👑' },
]);

export function getRankTier(exp = 0) {
  const safeExp = Math.max(0, Math.floor(Number(exp) || 0));
  for (let i = ARENA_RANK_TIERS.length - 1; i >= 0; i -= 1) {
    const tier = ARENA_RANK_TIERS[i];
    if (safeExp >= tier.minExp) {
      if (tier.divisions === 0) {
        return {
          tierId: tier.id,
          tierName: tier.name,
          division: null,
          divisionsTotal: 0,
          name: tier.name,
          exp: safeExp,
          tierMinExp: tier.minExp,
          nextTierExp: null,
          expInDivision: safeExp - tier.minExp,
          expNeededForNext: 0,
          progressPct: 100,
          isMaster: true,
          emoji: tier.emoji,
          color: tier.color,
          accent: tier.accent,
          bg: tier.bg,
        };
      }
      const offset = safeExp - tier.minExp;
      const divIndex = Math.min(tier.divisions - 1, Math.floor(offset / tier.stepExp));
      const division = tier.divisions - divIndex;
      const divStart = tier.minExp + divIndex * tier.stepExp;
      const divEnd = divStart + tier.stepExp;
      const expInDivision = safeExp - divStart;
      return {
        tierId: tier.id,
        tierName: tier.name,
        division,
        divisionsTotal: tier.divisions,
        name: `${tier.name} ${division}`,
        exp: safeExp,
        tierMinExp: divStart,
        nextTierExp: divEnd,
        expInDivision,
        expNeededForNext: tier.stepExp,
        progressPct: Math.max(0, Math.min(100, Math.round((expInDivision / tier.stepExp) * 100))),
        isMaster: false,
        emoji: tier.emoji,
        color: tier.color,
        accent: tier.accent,
        bg: tier.bg,
      };
    }
  }
  return getRankTier(0);
}

// 6-Tier Rank-Scaled Human-Like Bot AI profiles (speed, Ulti & Power-up tactics scale
// proportionally with player Rank while strictly enforcing a vocabulary reading-time floor).
export const BOT_RANK_PROFILES = Object.freeze({
  bronze: {
    accuracy: 0.56,
    minDelayMs: 4800,
    maxDelayMs: 7400,
    wordDuelMinMs: 9500,
    wordDuelMaxMs: 13500,
    flashMatchMinMs: 18500,
    flashMatchMaxMs: 25000,
    ultiChance: 0.4,
    ultiDelayMinMs: 2400,
    ultiDelayMaxMs: 3400,
    powerupChance: 0.15,
    emoteChance: 0.18,
  },
  silver: {
    accuracy: 0.64,
    minDelayMs: 4200,
    maxDelayMs: 6500,
    wordDuelMinMs: 8500,
    wordDuelMaxMs: 12000,
    flashMatchMinMs: 16500,
    flashMatchMaxMs: 22500,
    ultiChance: 0.58,
    ultiDelayMinMs: 2100,
    ultiDelayMaxMs: 3000,
    powerupChance: 0.3,
    emoteChance: 0.22,
  },
  gold: {
    accuracy: 0.72,
    minDelayMs: 3600,
    maxDelayMs: 5600,
    wordDuelMinMs: 7400,
    wordDuelMaxMs: 10600,
    flashMatchMinMs: 14500,
    flashMatchMaxMs: 19800,
    ultiChance: 0.72,
    ultiDelayMinMs: 1800,
    ultiDelayMaxMs: 2700,
    powerupChance: 0.48,
    emoteChance: 0.25,
  },
  diamond: {
    accuracy: 0.79,
    minDelayMs: 3100,
    maxDelayMs: 4800,
    wordDuelMinMs: 6500,
    wordDuelMaxMs: 9400,
    flashMatchMinMs: 12800,
    flashMatchMaxMs: 17400,
    ultiChance: 0.82,
    ultiDelayMinMs: 1600,
    ultiDelayMaxMs: 2400,
    powerupChance: 0.65,
    emoteChance: 0.28,
  },
  elite: {
    accuracy: 0.85,
    minDelayMs: 2600,
    maxDelayMs: 4100,
    wordDuelMinMs: 5700,
    wordDuelMaxMs: 8200,
    flashMatchMinMs: 11200,
    flashMatchMaxMs: 15200,
    ultiChance: 0.88,
    ultiDelayMinMs: 1400,
    ultiDelayMaxMs: 2200,
    powerupChance: 0.78,
    emoteChance: 0.3,
  },
  master: {
    accuracy: 0.9,
    minDelayMs: 2200,
    maxDelayMs: 3500,
    wordDuelMinMs: 5000,
    wordDuelMaxMs: 7200,
    flashMatchMinMs: 9800,
    flashMatchMaxMs: 13400,
    ultiChance: 0.94,
    ultiDelayMinMs: 1200,
    ultiDelayMaxMs: 2000,
    powerupChance: 0.88,
    emoteChance: 0.32,
  },
});

export const BOT_RANK_TIERS_ORDER = Object.freeze(['bronze', 'silver', 'gold', 'diamond', 'elite', 'master']);

export const DEFAULT_GAME_SETTINGS = Object.freeze({
  respectReadingFloor: true,
  crossLevelRelaxMs: 6000,
  botWaitMs: 12000,
  maintenanceMode: false,
  maintenanceMessage: 'Đấu trường đang bảo trì để nâng cấp. Vui lòng quay lại sau ít phút!',
});

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeBotProfilesConfig(raw = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const tierId of BOT_RANK_TIERS_ORDER) {
    const def = BOT_RANK_PROFILES[tierId];
    const item = src[tierId] && typeof src[tierId] === 'object' ? src[tierId] : {};
    const accuracy = Number(clampNum(item.accuracy, 0.35, 0.95, def.accuracy).toFixed(3));
    const minDelayMs = Math.round(clampNum(item.minDelayMs, 1800, 9000, def.minDelayMs));
    const maxDelayMs = Math.round(clampNum(item.maxDelayMs, minDelayMs + 600, 10000, Math.max(minDelayMs + 600, def.maxDelayMs)));
    const wordDuelMinMs = Math.round(clampNum(item.wordDuelMinMs, 4000, 16000, def.wordDuelMinMs));
    const wordDuelMaxMs = Math.round(
      clampNum(item.wordDuelMaxMs, wordDuelMinMs + 800, 17500, Math.max(wordDuelMinMs + 800, def.wordDuelMaxMs))
    );
    const flashMatchMinMs = Math.round(clampNum(item.flashMatchMinMs, 8500, 30000, def.flashMatchMinMs));
    const flashMatchMaxMs = Math.round(
      clampNum(item.flashMatchMaxMs, flashMatchMinMs + 1200, 32000, Math.max(flashMatchMinMs + 1200, def.flashMatchMaxMs))
    );
    const ultiChance = Number(clampNum(item.ultiChance, 0, 1, def.ultiChance).toFixed(2));
    const ultiDelayMinMs = Math.round(clampNum(item.ultiDelayMinMs, 1000, 4500, def.ultiDelayMinMs));
    const ultiDelayMaxMs = Math.round(
      clampNum(item.ultiDelayMaxMs, ultiDelayMinMs + 400, 5500, Math.max(ultiDelayMinMs + 400, def.ultiDelayMaxMs))
    );
    const powerupChance = Number(clampNum(item.powerupChance, 0, 1, def.powerupChance).toFixed(2));
    const emoteChance = Number(clampNum(item.emoteChance, 0, 0.5, def.emoteChance).toFixed(2));
    out[tierId] = {
      accuracy,
      minDelayMs,
      maxDelayMs,
      wordDuelMinMs,
      wordDuelMaxMs,
      flashMatchMinMs,
      flashMatchMaxMs,
      ultiChance,
      ultiDelayMinMs,
      ultiDelayMaxMs,
      powerupChance,
      emoteChance,
    };
  }
  return out;
}

export function sanitizeGameSettings(raw = null) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    respectReadingFloor:
      typeof src.respectReadingFloor === 'boolean'
        ? src.respectReadingFloor
        : DEFAULT_GAME_SETTINGS.respectReadingFloor,
    crossLevelRelaxMs: Math.round(clampNum(src.crossLevelRelaxMs, 2000, 30000, DEFAULT_GAME_SETTINGS.crossLevelRelaxMs)),
    botWaitMs: Math.round(clampNum(src.botWaitMs, 4000, 45000, DEFAULT_GAME_SETTINGS.botWaitMs)),
    maintenanceMode: Boolean(src.maintenanceMode),
    maintenanceMessage:
      String(src.maintenanceMessage || DEFAULT_GAME_SETTINGS.maintenanceMessage)
        .trim()
        .slice(0, 220) || DEFAULT_GAME_SETTINGS.maintenanceMessage,
  };
}

export function getBotProfileForRank(playerXp = 0, customProfiles = null, { respectReadingFloor = true } = {}) {
  const tier = getRankTier(playerXp);
  const profiles = customProfiles ? sanitizeBotProfilesConfig(customProfiles) : BOT_RANK_PROFILES;
  const base = profiles[tier.tierId] || BOT_RANK_PROFILES.bronze;

  // Smooth fine-tuning across sub-divisions (4 -> 1 or 5 -> 1) within the same rank tier
  let divNorm = 0.5;
  if (!tier.isMaster && tier.divisionsTotal > 1 && tier.division != null) {
    divNorm = (tier.divisionsTotal - tier.division) / (tier.divisionsTotal - 1);
  }
  const shift = divNorm - 0.5; // -0.5 (lowest division) .. +0.5 (division 1)

  const quizFloor = respectReadingFloor ? 2200 : 1800;
  const minDelayMs = Math.max(quizFloor, Math.round(base.minDelayMs - shift * 220));
  const maxDelayMs = Math.max(minDelayMs + 600, Math.round(base.maxDelayMs - shift * 260));
  const wordDuelMinMs = Math.max(4000, Math.round(base.wordDuelMinMs - shift * 350));
  const wordDuelMaxMs = Math.max(wordDuelMinMs + 800, Math.round(base.wordDuelMaxMs - shift * 450));
  const flashMatchMinMs = Math.max(8500, Math.round(base.flashMatchMinMs - shift * 600));
  const flashMatchMaxMs = Math.max(flashMatchMinMs + 1200, Math.round(base.flashMatchMaxMs - shift * 800));
  const ultiChance = Number(clampNum(base.ultiChance + shift * 0.06, 0, 1, base.ultiChance).toFixed(2));
  const ultiDelayMinMs = Math.max(1000, Math.round((base.ultiDelayMinMs || 1800) - shift * 180));
  const ultiDelayMaxMs = Math.max(ultiDelayMinMs + 400, Math.round((base.ultiDelayMaxMs || 2700) - shift * 220));
  const powerupChance = Number(clampNum(base.powerupChance + shift * 0.06, 0, 1, base.powerupChance).toFixed(2));

  return {
    tierId: tier.tierId,
    tierName: tier.tierName,
    rankName: tier.name,
    xp: tier.exp,
    accuracy: Number(Math.max(0.35, Math.min(0.95, base.accuracy + shift * 0.03)).toFixed(3)),
    minDelayMs,
    maxDelayMs,
    wordDuelMinMs,
    wordDuelMaxMs,
    flashMatchMinMs,
    flashMatchMaxMs,
    ultiChance,
    ultiDelayMinMs,
    ultiDelayMaxMs,
    powerupChance,
    emoteChance: Number(clampNum(base.emoteChance, 0, 0.5, 0.22).toFixed(2)),
    respectReadingFloor: Boolean(respectReadingFloor),
  };
}

function sampleHumanBell(randFn = Math.random) {
  const a = Math.max(0, Math.min(1, Number(randFn()) || 0));
  const b = Math.max(0, Math.min(1, Number(randFn()) || 0));
  const c = Math.max(0, Math.min(1, Number(randFn()) || 0));
  return (a + b + c) / 3;
}

export function computeBotReactionDelayMs(
  bot,
  round,
  mode = 'speed_blitz',
  roundTimeMs = 10000,
  randFn = Math.random,
  context = {}
) {
  const bell = sampleHumanBell(randFn);
  const moodRoll = Math.max(0, Math.min(1, Number(randFn()) || 0));
  const respectFloor = bot?.respectReadingFloor !== false;
  const botRattled = Boolean(context?.botRattled);
  const humanMissStreak = Math.max(0, Number(context?.humanMissStreak) || 0);

  // Match psychology adjustments:
  // - Rattled after eating human Crit/Ulti -> slight hesitation (+420ms)
  // - Anti-stomp Learning Cushion when learner missed >= 2 in a row -> breathing room (+650ms)
  const rattleBonus = botRattled ? 420 : 0;
  const cushionBonus = humanMissStreak >= 2 ? 650 : 0;
  // Natural human variance: 15% hesitation spike on tricky words, 15% quick recall on familiar words
  const varianceFactor = moodRoll > 0.85 ? 1.18 : moodRoll < 0.15 ? 0.91 : 1.0;

  if (mode === 'flash_match') {
    const floorMs = respectFloor ? 9800 : 8500;
    const minMs = Math.max(floorMs, Number(bot?.flashMatchMinMs) || 16500);
    const maxMs = Math.max(minMs + 1200, Number(bot?.flashMatchMaxMs) || 22500);
    const pairTextLen = (round?.pairs || []).reduce(
      (sum, p) => sum + String(p?.word || '').length + String(p?.meaning || '').length,
      0
    );
    const readBonus = respectFloor && pairTextLen > 110 ? Math.min(2000, Math.round((pairTextLen - 110) * 12)) : 0;
    const baseSample = (minMs + Math.floor(bell * (maxMs - minMs))) * varianceFactor;
    const raw = Math.round(baseSample) + readBonus + rattleBonus + cushionBonus;
    return Math.min(Math.max(floorMs, roundTimeMs - 2000), Math.max(floorMs, raw));
  }

  if (mode === 'word_duel') {
    const floorMs = respectFloor ? 5000 : 4000;
    const minMs = Math.max(floorMs, Number(bot?.wordDuelMinMs) || 8500);
    const maxMs = Math.max(minMs + 800, Number(bot?.wordDuelMaxMs) || 12000);
    const meaningLen = String(round?.meaning || '').length;
    const readBonus = respectFloor && meaningLen > 22 ? Math.min(1100, Math.round((meaningLen - 22) * 18)) : 0;
    const baseSample = (minMs + Math.floor(bell * (maxMs - minMs))) * varianceFactor;
    const raw = Math.round(baseSample) + readBonus + rattleBonus + cushionBonus;
    return Math.min(Math.max(floorMs, roundTimeMs - 1600), Math.max(floorMs, raw));
  }

  // Standard 4-choice quiz (speed_blitz / audio_sniper):
  // Vocabulary Reading-Time Floor guarantees the human learner can read the prompt, listen to audio,
  // and scan all 4 Vietnamese/English options before the Bot acts.
  const promptLen = String(round?.promptTitle || '').length;
  const options = Array.isArray(round?.options) ? round.options : [];
  const optionsLen = options.reduce((sum, opt) => sum + String(opt || '').length, 0);
  const promptReadMs = respectFloor ? 650 + Math.min(650, Math.round(promptLen * 14)) : 450;
  const optionsScanMs = respectFloor
    ? 1040 + (optionsLen > 48 ? Math.min(950, Math.round((optionsLen - 48) * 10)) : 0)
    : 750;
  const audioBonus = respectFloor && (round?.kind === 'audio_to_word' || mode === 'audio_sniper') ? 750 : 0;
  const baseFloor = respectFloor ? 2200 : 1800;
  const readingFloorMs = Math.max(baseFloor + audioBonus, Math.round((promptReadMs + optionsScanMs) * 0.92) + audioBonus);

  const minMs = Math.max(baseFloor, Number(bot?.minDelayMs) || 4200);
  const maxMs = Math.max(minMs + 600, Number(bot?.maxDelayMs) || 6500);
  const textReadBonus = respectFloor && promptLen + optionsLen > 52 ? Math.min(1050, Math.round((promptLen + optionsLen - 52) * 11)) : 0;
  const hesitationExtra = moodRoll > 0.85 ? 750 : 0;

  const baseSample = (minMs + Math.floor(bell * (maxMs - minMs))) * varianceFactor;
  const raw = Math.round(baseSample) + textReadBonus + audioBonus + hesitationExtra + rattleBonus + cushionBonus;
  const ceiling = Math.max(readingFloorMs, roundTimeMs - 1100);
  return Math.min(ceiling, Math.max(readingFloorMs, raw));
}

export function planBotRoundActions(
  bot,
  human,
  round,
  mode = 'speed_blitz',
  roundTimeMs = 10000,
  context = {},
  randFn = Math.random
) {
  const answerDelayMs = computeBotReactionDelayMs(bot, round, mode, roundTimeMs, randFn, context);
  const botRattled = Boolean(context?.botRattled);
  const baseAcc = clampNum(bot?.accuracy, 0.35, 0.95, 0.64);
  let effectiveAccuracy = botRattled ? Math.max(0.35, baseAcc - 0.04) : baseAcc;

  // 1. Tactical Ulti planning: only when Bot genuinely accumulated 100% Mana
  let ultiDelayMs = null;
  if ((Number(bot?.mana) || 0) >= 100) {
    const ultiChance = clampNum(bot?.ultiChance, 0, 1, 0.65);
    const humanLowHp = human && (Number(human.hp) || 0) <= 65;
    const botLowHp = (Number(bot?.hp) || 0) <= 55;
    // Slight tactical boost when finishing blow or comeback is on the line
    const tacticalChance = Math.min(0.98, ultiChance + (humanLowHp || botLowHp ? 0.12 : 0));
    if (randFn() < tacticalChance) {
      const uMin = Math.max(1000, Number(bot?.ultiDelayMinMs) || 1600);
      const uMax = Math.max(uMin + 400, Number(bot?.ultiDelayMaxMs) || 2600);
      const sampled = uMin + Math.floor(sampleHumanBell(randFn) * (uMax - uMin));
      // Fire Ulti before the round expires (and slightly before or alongside the answer window)
      ultiDelayMs = Math.min(Math.max(1100, roundTimeMs - 2200), sampled);
    }
  }

  // 2. Tactical Power-Up planning: strictly respects Bot's real inventory (max 1 each per match)
  let plannedPowerup = null;
  const powerupChance = clampNum(bot?.powerupChance, 0, 1, 0.4);
  const powerUps = bot?.powerUps || {};
  const canDouble = (Number(powerUps.double_strike) || 0) > 0;
  const canFifty = (Number(powerUps.fifty_fifty) || 0) > 0 && mode !== 'flash_match';

  const botCombo = Number(bot?.combo) || 0;
  const botLowHp = (Number(bot?.hp) || 100) <= 55;
  const optionsLen = (round?.options || []).reduce((sum, opt) => sum + String(opt || '').length, 0);
  const isHardPrompt = optionsLen >= 72 || String(round?.promptTitle || '').length >= 26;

  if (canDouble && (botCombo >= 2 || botLowHp) && randFn() < powerupChance * 0.55) {
    plannedPowerup = 'double_strike';
  } else if (canFifty && isHardPrompt && randFn() < powerupChance * 0.45) {
    plannedPowerup = 'fifty_fifty';
    effectiveAccuracy = Math.min(0.95, Number((effectiveAccuracy + 0.16).toFixed(3)));
  }

  return {
    answerDelayMs,
    ultiDelayMs,
    plannedPowerup,
    effectiveAccuracy: Number(effectiveAccuracy.toFixed(3)),
  };
}

export const QUICK_QUEUE_TTL_MS = 90 * 1000;
export const CROSS_LEVEL_RELAX_MS = 6 * 1000;
export const ALLOWED_LEVEL_IDS = new Set(['mixed', 'a1_a2', 'b1_b2', 'c1_c2']);

export function normalizeLevelId(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  return ALLOWED_LEVEL_IDS.has(clean) ? clean : 'mixed';
}

// Pure Quick-Match Candidate Selector (shared by MatchmakerDO & unit tests):
// - Enforces same mode & different userId
// - Explicit topicId matches only identical topic_id
// - Auto/Level pool (topicId === null): prefers exact level_id first, then relaxes across levels after CROSS_LEVEL_RELAX_MS
// - Ranks eligible candidates strictly by closest XP rank (ABS(host_xp - xp)), tie-broken by longest wait (created_at ASC)
export function selectQuickMatchCandidate(
  candidates = [],
  { userId, mode, xp = 0, levelId = 'mixed', topicId = null, now = Date.now(), allowRelaxSelf = false } = {}
) {
  const targetUserId = String(userId || '').trim();
  const targetMode = String(mode || 'speed_blitz').trim();
  const targetXp = Math.max(0, Number(xp) || 0);
  const targetLevel = normalizeLevelId(levelId);
  const targetTopic = topicId ? String(topicId) : null;

  const eligible = [];
  for (const row of candidates || []) {
    if (!row || row.mode !== targetMode) continue;
    if (!targetUserId || row.host_user_id === targetUserId) continue;

    const rowTopic = row.topic_id ? String(row.topic_id) : null;
    const rowLevel = normalizeLevelId(row.level_id);
    const waitMs = Math.max(0, now - (Number(row.created_at) || now));

    if (targetTopic) {
      if (rowTopic !== targetTopic) continue;
      eligible.push({ row, levelPenalty: 0, xpDiff: Math.abs((Number(row.host_xp) || 0) - targetXp) });
      continue;
    }

    // Standard random/level pool must not hijack players waiting on an explicit private/custom topic
    if (rowTopic) continue;

    const sameLevel = rowLevel === targetLevel;
    if (!sameLevel && !allowRelaxSelf && waitMs < CROSS_LEVEL_RELAX_MS) {
      continue;
    }

    eligible.push({
      row,
      levelPenalty: sameLevel ? 0 : 1,
      xpDiff: Math.abs((Number(row.host_xp) || 0) - targetXp),
    });
  }

  eligible.sort((a, b) => {
    if (a.levelPenalty !== b.levelPenalty) return a.levelPenalty - b.levelPenalty;
    if (a.xpDiff !== b.xpDiff) return a.xpDiff - b.xpDiff;
    return (Number(a.row.created_at) || 0) - (Number(b.row.created_at) || 0);
  });

  return eligible[0]?.row || null;
}
