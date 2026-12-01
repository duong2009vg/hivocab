// tests/xp-ranking.test.js
// Dedicated unit test suite for HiVocab's App-wide EXP & 7-Tier Ranking System

import {
  RANK_TIERS,
  XP_SOURCES,
  XP_DAILY_CAPS,
  getRankTierInfo,
  calculateVocabSessionXp,
  calculateBilingualGapFillXp,
  calculateStudioScoreXp,
  calculateThptXp,
} from '../src/utils/xpConfig.js';

export async function runXpRankingTests() {
  let totalTests = 0;
  let passedTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  ✅ PASS: ${message}`);
    } else {
      console.error(`  ❌ FAIL: ${message}`);
    }
  }

  console.log('\n=======================================================');
  console.log('🏆 TESTING APP-WIDE EXP & 7-TIER RANKING SYSTEM');
  console.log('=======================================================');

  // 1. 7-Tier Rank Boundaries
  assert(RANK_TIERS.length === 7, 'Defines exact 7 rank tiers (Seedling -> Grandmaster)');
  assert(getRankTierInfo(0).current.id === 'seedling', '0 EXP resolves to seedling (Mầm Non)');
  assert(getRankTierInfo(299).current.id === 'seedling', '299 EXP stays seedling');
  assert(getRankTierInfo(300).current.id === 'bronze', '300 EXP promotes to bronze (Đồng)');
  assert(getRankTierInfo(1000).current.id === 'silver', '1000 EXP promotes to silver (Bạc)');
  assert(getRankTierInfo(2500).current.id === 'gold', '2500 EXP promotes to gold (Vàng)');
  assert(getRankTierInfo(6000).current.id === 'platinum', '6000 EXP promotes to platinum (Bạch Kim)');
  assert(getRankTierInfo(12000).current.id === 'diamond', '12000 EXP promotes to diamond (Kim Cương)');
  const gm = getRankTierInfo(25000);
  assert(gm.current.id === 'grandmaster' && gm.next === null && gm.progressPct === 100, '25000 EXP reaches grandmaster with 100% progress');

  // 2. Games / Battle Arena strictly excluded from XP_SOURCES
  const sourceValues = Object.values(XP_SOURCES);
  assert(
    !sourceValues.includes('battle_arena') && !sourceValues.includes('game'),
    'Battle Arena / games are strictly excluded from XP_SOURCES'
  );
  assert(
    sourceValues.every((src) => Number(XP_DAILY_CAPS[src]) > 0),
    'Every whitelisted XP source has a positive daily cap'
  );

  // 3. Activity EXP Formulas
  assert(calculateVocabSessionXp(15, 93) === 100, 'Vocab 15 words @ 93% awards 75 + 10 + 15 = 100 EXP');
  assert(calculateVocabSessionXp(5, 80) === 30, 'Vocab 5 words @ 80% awards 25 + 5 = 30 EXP');
  assert(calculateVocabSessionXp(0, 100) === 0, 'Vocab 0 words awards 0 EXP');

  assert(calculateBilingualGapFillXp(6, 6) === 50, 'Bilingual Gap-Fill 6/6 awards 30 + 20 = 50 EXP');
  assert(calculateBilingualGapFillXp(3, 6) === 15, 'Bilingual Gap-Fill partial 3/6 awards 15 EXP');

  assert(calculateStudioScoreXp('shadowing', 90) === 12, 'Shadowing >= 85% awards 12 EXP');
  assert(calculateStudioScoreXp('shadowing', 65) === 8, 'Shadowing 60-84% awards 8 EXP');
  assert(calculateStudioScoreXp('shadowing', 50) === 0, 'Shadowing < 60% awards 0 EXP');

  assert(calculateStudioScoreXp('dictation', 100) === 12, 'Dictation 100% awards 12 EXP');
  assert(calculateStudioScoreXp('dictation', 85) === 8, 'Dictation 80-99% awards 8 EXP');
  assert(calculateStudioScoreXp('dictation', 70) === 0, 'Dictation < 80% awards 0 EXP');

  assert(calculateStudioScoreXp('ipa', 75) === 6, 'IPA Lab >= 70% awards 6 EXP');

  assert(
    calculateThptXp({ isExercise: false, correct: 36, total: 40, answered: 40, score: 9.0 }) === 127,
    'THPT Mock Exam 36/40 (9.0) awards 72 + 30 + 25 = 127 EXP'
  );
  assert(
    calculateThptXp({ isExercise: true, correct: 16, total: 20, answered: 20, score: 8.0 }) === 63,
    'THPT Exercise 16/20 (80%) awards 48 + 15 = 63 EXP'
  );

  return { totalTests, passedTests };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  const { totalTests, passedTests } = await runXpRankingTests();
  console.log(`\nEXP & Ranking Tests: ${passedTests}/${totalTests} PASSED`);
  process.exit(passedTests === totalTests ? 0 : 1);
}
