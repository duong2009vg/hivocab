// tests/battle-arena.test.js
// Unit tests for Battle Arena game rules, 1-2 minute pacing deck builders, scoring, ELO & security sanitization
import {
  MODE_CONFIG,
  START_HP,
  buildQuestionDeck,
  sanitizeRoundForClient,
  calculateHitOutcome,
  calculateEloDelta,
  getRankTier,
  cleanBattleMeaning,
  cleanBattleWord,
  getBotProfileForRank,
  computeBotReactionDelayMs,
  planBotRoundActions,
  sanitizeBotProfilesConfig,
  sanitizeGameSettings,
  CROSS_LEVEL_RELAX_MS,
  selectQuickMatchCandidate,
} from '../workers/battle-arena/src/battleLogic.js';
import {
  BATTLE_MODES,
  SOLO_STARTER_WORDS,
  generateSoloDeck,
  calculateRoundScoreAndDamage,
  cleanBattleMeaning as clientCleanBattleMeaning,
  cleanBattleWord as clientCleanBattleWord,
  matchesBattleTopicLevel as clientMatchesBattleTopicLevel,
} from '../src/utils/battleEngine.js';
import {
  isPublicBattleTopic,
  matchesBattleTopicLevel as serverMatchesBattleTopicLevel,
} from '../functions/api/battle/[[path]].js';

export async function runBattleArenaTests() {
  let totalTests = 0;
  let passedTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
    }
  }

  // 1. Pacing & Mode config (~1 minute natural KO First-Strike matches)
  assert(MODE_CONFIG.speed_blitz.totalRounds === 24 && MODE_CONFIG.speed_blitz.roundTimeMs === 10000, 'speed_blitz uses up to 24 rounds x 10s for ~1 min pacing');
  assert(MODE_CONFIG.audio_sniper.totalRounds === 24 && MODE_CONFIG.audio_sniper.roundTimeMs === 10000, 'audio_sniper uses up to 24 rounds x 10s for ~1 min pacing');
  assert(MODE_CONFIG.word_duel.totalRounds === 12 && MODE_CONFIG.word_duel.roundTimeMs === 16000, 'word_duel uses up to 12 rounds x 16s for ~1 min pacing');
  assert(MODE_CONFIG.flash_match.totalRounds === 3 && MODE_CONFIG.flash_match.pairsPerWave === 6, 'flash_match uses 3 waves x 6 pairs = 18 words');
  assert(START_HP === 220, 'Starting HP is 220 so natural KO battles pace around ~1 min');
  assert(BATTLE_MODES.length === 4, 'Client BATTLE_MODES defines all 4 game modes');

  // 2. Deck generation & answer hiding (anti-cheat)
  const blitzDeck = buildQuestionDeck(SOLO_STARTER_WORDS, 'speed_blitz');
  assert(blitzDeck.length === 24, 'buildQuestionDeck(speed_blitz) produces 24 questions');
  assert(blitzDeck.every((q) => Array.isArray(q.options) && q.options.length === 4 && q.options.includes(q.correctAnswer)), 'Every speed_blitz round has 4 options including correctAnswer');
  const safeBlitz = sanitizeRoundForClient(blitzDeck[0]);
  assert(!('correctAnswer' in safeBlitz), 'sanitizeRoundForClient strips correctAnswer before sending to PvP clients');

  const duelDeck = buildQuestionDeck(SOLO_STARTER_WORDS, 'word_duel');
  assert(duelDeck.length === 12, 'buildQuestionDeck(word_duel) produces 12 words');
  const safeDuel = sanitizeRoundForClient(duelDeck[0]);
  assert(!('word' in safeDuel) && !('correctAnswer' in safeDuel) && safeDuel.pattern.includes('_'), 'sanitizeRoundForClient hides target word in word_duel');

  const matchDeck = buildQuestionDeck(SOLO_STARTER_WORDS, 'flash_match');
  assert(matchDeck.length === 3 && matchDeck[0].pairs.length === 6, 'buildQuestionDeck(flash_match) produces 3 waves of 6 pairs');
  const safeMatch = sanitizeRoundForClient(matchDeck[0]);
  assert(!('correctAnswer' in safeMatch) && safeMatch.leftCards.length === 6 && safeMatch.rightCards.length === 6, 'sanitizeRoundForClient preserves flash_match cards cleanly');

  // 3. Scoring, escalating 1x..5x combo damage & ELO math
  const hit1x = calculateHitOutcome({ isCorrect: true, elapsedMs: 2000, timeLimitMs: 12000, streak: 0, doubleStrike: false, mode: 'speed_blitz' });
  const hit2x = calculateHitOutcome({ isCorrect: true, elapsedMs: 2000, timeLimitMs: 12000, streak: 1, doubleStrike: false, mode: 'speed_blitz' });
  const hit3x = calculateHitOutcome({ isCorrect: true, elapsedMs: 2000, timeLimitMs: 12000, streak: 2, doubleStrike: false, mode: 'speed_blitz' });
  const missOutcome = calculateHitOutcome({ isCorrect: false, elapsedMs: 3000, timeLimitMs: 12000, streak: 3, doubleStrike: false, mode: 'speed_blitz' });
  assert(
    hit1x.comboLabel === '1x' && hit2x.comboLabel === '2x' && hit3x.comboLabel === '3x',
    'Consecutive hits escalate combo chain labels 1x -> 2x -> 3x'
  );
  assert(
    hit1x.enemyDamage < hit2x.enemyDamage && hit2x.enemyDamage < hit3x.enemyDamage,
    'Escalating combo chain strictly increases damage (1x < 2x < 3x)'
  );
  assert(
    missOutcome.nextStreak === 0 && missOutcome.selfDamage >= 10 && missOutcome.enemyDamage === 0,
    'Wrong answer resets combo streak to 0, deals self HP penalty, and forfeits attack'
  );

  const doubleHit = calculateHitOutcome({ isCorrect: true, elapsedMs: 2500, timeLimitMs: 12000, streak: 0, doubleStrike: true, mode: 'speed_blitz' });
  const normalHit = calculateHitOutcome({ isCorrect: true, elapsedMs: 2500, timeLimitMs: 12000, streak: 0, doubleStrike: false, mode: 'speed_blitz' });
  assert(doubleHit.enemyDamage === normalHit.enemyDamage * 2 && doubleHit.points === normalHit.points * 2, 'Double Strike power-up doubles both damage and points');

  const clientOutcome = calculateRoundScoreAndDamage({ isCorrect: true, elapsedMs: 2500, timeLimitMs: 12000, streak: 2, doubleStrike: false, mode: 'speed_blitz' });
  const workerCombo3 = calculateHitOutcome({ isCorrect: true, elapsedMs: 2500, timeLimitMs: 12000, streak: 2, doubleStrike: false, mode: 'speed_blitz' });
  assert(
    clientOutcome.points === workerCombo3.points &&
      clientOutcome.enemyDamage === workerCombo3.enemyDamage &&
      clientOutcome.comboLabel === workerCombo3.comboLabel,
    'Client Solo scoring & combo chain matches Worker authoritative scoring'
  );

  const winDelta = calculateEloDelta(1000, 1000, 1);
  const lossDelta = calculateEloDelta(1000, 1000, 0);
  assert(winDelta === 12 && lossDelta === -12, 'Evenly matched ELO K=24 delta is +12 / -12');
  assert(
    getRankTier(0).name === 'Đồng 4' &&
      getRankTier(300).name === 'Đồng 1' &&
      getRankTier(400).name === 'Bạc 4' &&
      getRankTier(1000).name === 'Vàng 4' &&
      getRankTier(1800).name === 'Kim Cương 5' &&
      getRankTier(3050).name === 'Tinh Anh 5' &&
      getRankTier(4550).name === 'Cao Thủ' &&
      getRankTier(4550).isMaster === true,
    'Rank tiers resolve correctly (Đồng 4->1 -> Bạc 4->1 -> Vàng 4->1 -> Kim Cương 5->1 -> Tinh Anh 5->1 -> Cao Thủ)'
  );

  // 4. Solo Arcade generator & strict meaning/audio-only channels
  const soloAudio = generateSoloDeck([], 'audio_sniper');
  assert(soloAudio.length === 24 && soloAudio.every((q) => Boolean(q.audioWord) && q.options.length === 4), 'Solo Arcade works offline/guest using starter deck');

  const allowedBlitzKinds = new Set(['en_to_vi', 'vi_to_en', 'audio_to_word']);
  const soloBlitz = generateSoloDeck(SOLO_STARTER_WORDS, 'speed_blitz');
  assert(
    blitzDeck.every((q) => allowedBlitzKinds.has(q.kind)) &&
      soloBlitz.every((q) => allowedBlitzKinds.has(q.kind)),
    'speed_blitz (Worker & Solo) only uses en_to_vi, vi_to_en, audio_to_word (never sentence_cloze)'
  );

  // 5. Strict meaning & word sanitizer (strips grammar/tense/POS labels like "(hiện tại đơn)")
  assert(
    cleanBattleMeaning('(hiện tại đơn) chạy nhanh [động từ]') === 'chạy nhanh' &&
      clientCleanBattleMeaning('(hiện tại đơn) chạy nhanh [động từ]') === 'chạy nhanh',
    'cleanBattleMeaning strips Vietnamese tense & POS brackets anywhere in string'
  );
  assert(
    cleanBattleMeaning('v. hiện tại đơn: đi học (thường ngày)') === 'đi học' &&
      cleanBattleMeaning('hiện tại đơn') === '' &&
      cleanBattleMeaning('quá khứ phân từ của go') === '' &&
      cleanBattleMeaning('danh từ') === '',
    'cleanBattleMeaning strips tense prefixes and drops pure grammar-only labels'
  );
  assert(
    cleanBattleWord('go (v)') === 'go' &&
      clientCleanBattleWord('went [quá khứ đơn]') === 'went',
    'cleanBattleWord strips POS/tense notes attached to English words'
  );

  // 6. 6-tier Rank-scaled Bot AI speed & fair human reading-time floor
  const botBronze = getBotProfileForRank(0);
  const botSilver = getBotProfileForRank(400);
  const botGold = getBotProfileForRank(1000);
  const botDiamond = getBotProfileForRank(1800);
  const botElite = getBotProfileForRank(3050);
  const botMaster = getBotProfileForRank(4550);
  assert(
    botBronze.minDelayMs > botSilver.minDelayMs &&
      botSilver.minDelayMs > botGold.minDelayMs &&
      botGold.minDelayMs > botDiamond.minDelayMs &&
      botDiamond.minDelayMs > botElite.minDelayMs &&
      botElite.minDelayMs > botMaster.minDelayMs &&
      botBronze.accuracy < botMaster.accuracy,
    'Bot reaction speed & accuracy scale monotonically across all 6 ranks (Đồng -> Cao Thủ)'
  );
  const fastestMasterQuizMs = computeBotReactionDelayMs(botMaster, blitzDeck[0], 'speed_blitz', 10000, () => 0);
  const fastestMasterAudioMs = computeBotReactionDelayMs(
    botMaster,
    { kind: 'audio_to_word', promptTitle: 'Nghe phát âm và chọn từ đúng', options: ['resilient', 'ubiquitous', 'mitigate', 'pragmatic'] },
    'audio_sniper',
    10000,
    () => 0
  );
  assert(
    fastestMasterQuizMs >= 2200 && fastestMasterAudioMs >= 2850,
    'Even Cao Thủ bot respects human reading-time & audio playback floor (>=2.2s quiz, >=2.85s audio)'
  );

  // 7. XP-priority matchmaking & 6s progressive cross-level queue relaxation
  const baseNow = 1_700_000_000_000;
  const xpCandidates = [
    { room_id: 'r_far_xp', mode: 'speed_blitz', host_user_id: 'u1', host_elo: 1000, host_xp: 3500, level_id: 'b1_b2', topic_id: null, created_at: baseNow - 5000 },
    { room_id: 'r_near_xp', mode: 'speed_blitz', host_user_id: 'u2', host_elo: 1800, host_xp: 1120, level_id: 'b1_b2', topic_id: null, created_at: baseNow - 2000 },
    { room_id: 'r_wrong_lvl_fresh', mode: 'speed_blitz', host_user_id: 'u3', host_elo: 1000, host_xp: 1100, level_id: 'a1_a2', topic_id: null, created_at: baseNow - 1500 },
  ];
  const pickedSameLvlXp = selectQuickMatchCandidate(xpCandidates, {
    userId: 'u_me',
    mode: 'speed_blitz',
    xp: 1100,
    levelId: 'b1_b2',
    topicId: null,
    now: baseNow,
  });
  assert(
    pickedSameLvlXp?.room_id === 'r_near_xp',
    'Matchmaking ranks by closest Rank XP (ignores old ELO) and prefers exact level_id first'
  );

  const blockedFreshCross = selectQuickMatchCandidate(
    [{ room_id: 'r_other_fresh', mode: 'speed_blitz', host_user_id: 'u4', host_xp: 500, level_id: 'a1_a2', topic_id: null, created_at: baseNow - 2500 }],
    { userId: 'u_me', mode: 'speed_blitz', xp: 500, levelId: 'mixed', topicId: null, now: baseNow }
  );
  const matchedRelaxedCross = selectQuickMatchCandidate(
    [{ room_id: 'r_other_aged', mode: 'speed_blitz', host_user_id: 'u4', host_xp: 500, level_id: 'a1_a2', topic_id: null, created_at: baseNow - (CROSS_LEVEL_RELAX_MS + 100) }],
    { userId: 'u_me', mode: 'speed_blitz', xp: 500, levelId: 'mixed', topicId: null, now: baseNow }
  );
  assert(
    blockedFreshCross === null && matchedRelaxedCross?.room_id === 'r_other_aged',
    'Cross-level rooms stay separate under 6s wait and auto-merge after CROSS_LEVEL_RELAX_MS (6s)'
  );

  const customTopicIsolation = selectQuickMatchCandidate(
    [{ room_id: 'r_custom', mode: 'speed_blitz', host_user_id: 'u5', host_xp: 100, level_id: 'mixed', topic_id: 'topic-uuid-123', created_at: baseNow - 20000 }],
    { userId: 'u_me', mode: 'speed_blitz', xp: 100, levelId: 'mixed', topicId: null, now: baseNow, allowRelaxSelf: true }
  );
  assert(
    customTopicIsolation === null,
    'Auto/Level quick queue never steals players waiting on an explicit specific topic_id'
  );

  // 8. Admin dynamic Bot difficulty sanitization & custom profile override
  const clampedProfiles = sanitizeBotProfilesConfig({
    bronze: { accuracy: 0.05, minDelayMs: 100, maxDelayMs: 200 },
    master: { accuracy: 1.5, minDelayMs: 20000, maxDelayMs: 500 },
  });
  assert(
    clampedProfiles.bronze.accuracy === 0.35 &&
      clampedProfiles.bronze.minDelayMs === 1800 &&
      clampedProfiles.bronze.maxDelayMs >= 2400 &&
      clampedProfiles.master.accuracy === 0.95 &&
      clampedProfiles.master.minDelayMs === 9000 &&
      clampedProfiles.master.maxDelayMs >= 9600,
    'sanitizeBotProfilesConfig clamps extreme admin values into safe bounds'
  );

  const customBronze = getBotProfileForRank(0, {
    bronze: { accuracy: 0.45, minDelayMs: 5500, maxDelayMs: 7800 },
  });
  assert(
    customBronze.accuracy >= 0.43 && customBronze.accuracy <= 0.47 && customBronze.minDelayMs >= 5400,
    'getBotProfileForRank applies admin custom tier overrides cleanly'
  );

  const cleanSettings = sanitizeGameSettings({
    respectReadingFloor: false,
    crossLevelRelaxMs: 500,
    botWaitMs: 999999,
    maintenanceMode: true,
    maintenanceMessage: 'Đang bảo trì hệ thống',
  });
  assert(
    cleanSettings.respectReadingFloor === false &&
      cleanSettings.crossLevelRelaxMs === 2000 &&
      cleanSettings.botWaitMs === 45000 &&
      cleanSettings.maintenanceMode === true &&
      cleanSettings.maintenanceMessage === 'Đang bảo trì hệ thống',
    'sanitizeGameSettings clamps timings and preserves maintenance switches'
  );

  // 9. Human-like Bot AI simulation: Ulti planning, Power-up fairness, Learning Cushion & reading floor
  const longOptionsRound = {
    kind: 'en_to_vi',
    promptTitle: 'come to terms with something',
    options: [
      'học cách chấp nhận sự thật đau buồn khó khăn',
      'nảy ra trong đầu ngay lập tức một ý tưởng mới',
      'viết thư hoặc nhắn tin liên lạc ngắn cho ai đó',
      'có chuyện bực mình cần nói thẳng cho ra lẽ',
    ],
  };
  const masterBot = {
    ...getBotProfileForRank(5200),
    hp: 90,
    mana: 100,
    combo: 2,
    powerUps: { double_strike: 1, fifty_fifty: 1, slow_audio: 1 },
  };
  const normalDelay = computeBotReactionDelayMs(masterBot, longOptionsRound, 'speed_blitz', 10000, () => 0.5, {});
  const cushionDelay = computeBotReactionDelayMs(
    masterBot,
    longOptionsRound,
    'speed_blitz',
    10000,
    () => 0.5,
    { humanMissStreak: 2, botRattled: true }
  );
  assert(
    normalDelay >= 3100 && cushionDelay > normalDelay,
    `Long-option vocabulary reading floor (${normalDelay}ms) & Learning Cushion (${cushionDelay}ms) give human learners time to read`
  );

  const planWithMana = planBotRoundActions(
    masterBot,
    { hp: 50 },
    longOptionsRound,
    'speed_blitz',
    10000,
    {},
    () => 0.1
  );
  const planNoManaNoPu = planBotRoundActions(
    { ...masterBot, mana: 75, powerUps: { double_strike: 0, fifty_fifty: 0, slow_audio: 0 } },
    { hp: 50 },
    longOptionsRound,
    'speed_blitz',
    10000,
    {},
    () => 0.1
  );
  assert(
    planWithMana.ultiDelayMs !== null &&
      planWithMana.ultiDelayMs >= 1000 &&
      planWithMana.plannedPowerup === 'double_strike' &&
      planNoManaNoPu.ultiDelayMs === null &&
      planNoManaNoPu.plannedPowerup === null,
    'Bot plans Ulti only at 100% Mana with human delay and never cheats empty Power-up inventory'
  );

  assert(
    getBotProfileForRank(0).ultiChance < getBotProfileForRank(1000).ultiChance &&
      getBotProfileForRank(1000).ultiChance < getBotProfileForRank(5200).ultiChance &&
      getBotProfileForRank(0).powerupChance < getBotProfileForRank(5200).powerupChance,
    'Bot Ulti & Power-up tactical rates scale monotonically across ranks (Bronze -> Gold -> Master)'
  );

  // 10. Level C1-C2 matcher includes "Học sinh giỏi" + SAT & treats system topics (user_id === null) as public
  const hsgTopic = { id: 'c1000000-0000-4000-8000-000000000001', name: 'Đời sống, Con người & Quan hệ', category: 'Học sinh giỏi', user_id: null, is_public: false };
  const satTopic = { id: 'sat-1', name: 'Digital SAT Core', category: 'SAT', user_id: null, is_public: false };
  const commonTopic = { id: 'cw-1', name: 'Common Words 1', category: 'Common Words', user_id: null, is_public: false };
  const privateUserTopic = { id: 'priv-1', name: 'My Private Deck', category: 'Từ vựng của tôi', user_id: 'user-123', is_public: false };
  assert(
    clientMatchesBattleTopicLevel(hsgTopic, 'c1_c2') === true &&
      serverMatchesBattleTopicLevel(hsgTopic, 'c1_c2') === true &&
      clientMatchesBattleTopicLevel(satTopic, 'c1_c2') === true &&
      serverMatchesBattleTopicLevel(satTopic, 'c1_c2') === true &&
      clientMatchesBattleTopicLevel(hsgTopic, 'mixed') === true &&
      serverMatchesBattleTopicLevel(hsgTopic, 'mixed') === true &&
      clientMatchesBattleTopicLevel(hsgTopic, 'a1_a2') === false &&
      serverMatchesBattleTopicLevel(hsgTopic, 'a1_a2') === false &&
      clientMatchesBattleTopicLevel(hsgTopic, 'b1_b2') === false &&
      serverMatchesBattleTopicLevel(hsgTopic, 'b1_b2') === false &&
      clientMatchesBattleTopicLevel(commonTopic, 'c1_c2') === false &&
      serverMatchesBattleTopicLevel(commonTopic, 'c1_c2') === false,
    'Client & server c1_c2 level matchers both include "Học sinh giỏi" alongside SAT and exclude lower levels'
  );
  assert(
    isPublicBattleTopic(hsgTopic) === true &&
      isPublicBattleTopic(satTopic) === true &&
      isPublicBattleTopic(privateUserTopic) === false &&
      isPublicBattleTopic({ ...privateUserTopic, is_public: true }) === true,
    'isPublicBattleTopic treats system folders (user_id === null) and explicitly public decks as public while blocking private user decks'
  );

  return { totalTests, passedTests };
}
