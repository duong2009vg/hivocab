// tests/core-regression.test.js
// Deep regression tests for HiVocab's 4 core pillars:
// 1. FSRS-6 JS <-> PostgreSQL SQL weight & formula parity + Hard-mode stability cap
// 2. Hangman game state machine & normalization (hangmanUtils.js)
// 3. Studio Dictation / Shadowing edge cases (studioCore.js)
// 4. Battle Arena game modes & bot timing invariants (battleLogic.js / battleEngine.js)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FSRS6_DEFAULT_WEIGHTS,
  FSRS6_HARD_INITIAL_STABILITIES,
  FSRS_INTENSITY_PRESETS,
  scheduleFSRSReview,
  recalculateFSRSCardForRetention,
  calculateRetrievability,
} from '../src/utils/fsrs.js';
import {
  MAX_HANGMAN_WRONG,
  MAX_HANGMAN_HINTS,
  normalizeHangmanChar,
  getGuessableUniqueLetters,
  buildWordBlankParts,
  evaluateHangmanState,
  pickHangmanHintLetter,
} from '../src/components/learning/hangmanUtils.js';
import {
  compareDictation,
  expandDictationLesson,
  resolveActiveCueIndex,
  extractYoutubeVideoId,
} from '../src/utils/studioCore.js';
import {
  buildQuestionDeck,
  sanitizeRoundForClient,
  calculateHitOutcome,
  computeBotReactionDelayMs,
  getBotProfileForRank,
} from '../workers/battle-arena/src/battleLogic.js';
import { SOLO_STARTER_WORDS } from '../src/utils/battleEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let total = 0;
let passed = 0;
let failed = 0;

function assert(cond, label) {
  total++;
  if (cond) {
    passed++;
    console.log(`  ✅ PASS: ${label}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${label}`);
  }
}

console.log('===================================================================');
console.log('🧪 HIVOCAB CORE PILLAR REGRESSION SUITE (FSRS-6 · STUDIO · GAMES)');
console.log('===================================================================\n');

// ---------------------------------------------------------------------------
// 1. FSRS-6 JS <-> SQL Parity & Hard-Mode Stability Cap
// ---------------------------------------------------------------------------
console.log('1. Checking FSRS-6 SQL Migration Parity & Multi-Rep Hard Mode:');
const sqlPath = path.join(ROOT, 'supabase/migrations/20261201000100_fix_fsrs6_hard_mode_and_due_sync.sql');
const sqlText = fs.readFileSync(sqlPath, 'utf8');

const wMatch = sqlText.match(/w constant double precision\[\] := ARRAY\[\s*([\s\S]*?)\];/);
assert(Boolean(wMatch), 'SQL migration defines FSRS-6 21-parameter array w[]');
if (wMatch) {
  const sqlWeights = wMatch[1]
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  const exactMatch =
    sqlWeights.length === FSRS6_DEFAULT_WEIGHTS.length &&
    sqlWeights.every((v, idx) => Math.abs(v - FSRS6_DEFAULT_WEIGHTS[idx]) < 1e-7);
  assert(exactMatch, 'FSRS6_DEFAULT_WEIGHTS (21 weights) matches PostgreSQL review_word() 1:1');
}

const hardMatch = sqlText.match(/w_hard_s0 constant double precision\[\] := ARRAY\[([^\]]+)\]/);
assert(Boolean(hardMatch), 'SQL migration defines Hard-mode S0 array w_hard_s0[]');
if (hardMatch) {
  const sqlHardS0 = hardMatch[1]
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  const exactHard =
    sqlHardS0.length === FSRS6_HARD_INITIAL_STABILITIES.length &&
    sqlHardS0.every((v, idx) => Math.abs(v - FSRS6_HARD_INITIAL_STABILITIES[idx]) < 1e-7);
  assert(exactHard, 'FSRS6_HARD_INITIAL_STABILITIES matches PostgreSQL w_hard_s0[] 1:1');
}

assert(
  sqlText.includes('pg_advisory_xact_lock') &&
    sqlText.includes('CREATE OR REPLACE FUNCTION public.get_words_due_for_review') &&
    sqlText.includes('CREATE OR REPLACE FUNCTION public.recalculate_fsrs_schedule'),
  'SQL migration includes advisory lock, server-clock due RPC, and preset recalculation RPC'
);

// Verify Hard-mode preset progression doesn't explode or trap same-day
const t0 = new Date('2026-12-09T08:00:00Z');
let hardCard = scheduleFSRSReview(0, 'good', { now: t0, desiredRetention: 0.95 });
const firstHardHours = (hardCard.nextReviewAt.getTime() - t0.getTime()) / 3600000;
assert(
  firstHardHours >= 0.9 && firstHardHours <= 1.1,
  `Hard intensity first Good schedules in ~1 hour (${firstHardHours.toFixed(2)}h)`
);

let prevScheduledDays = hardCard.scheduledDays;
let monotonicHardGrowth = true;
let cursorTime = hardCard.nextReviewAt;
for (let step = 0; step < 5; step++) {
  const nextCard = scheduleFSRSReview(
    {
      level: hardCard.newLevel,
      stability: hardCard.stability,
      difficulty: hardCard.difficulty,
      fsrsState: hardCard.state,
      lapses: hardCard.lapses,
      lastReviewedAt: cursorTime,
    },
    'good',
    { now: new Date(cursorTime.getTime() + Math.max(1, prevScheduledDays) * 86400000), desiredRetention: 0.95 }
  );
  if (!(nextCard.scheduledDays > prevScheduledDays) || nextCard.scheduledDays > 365) {
    monotonicHardGrowth = false;
  }
  prevScheduledDays = nextCard.scheduledDays;
  cursorTime = nextCard.nextReviewAt;
  hardCard = nextCard;
}
assert(
  monotonicHardGrowth && prevScheduledDays <= 60,
  `Hard intensity multi-rep Good grows smoothly without exploding (${prevScheduledDays.toFixed(2)}d after 6 Good reps)`
);

// Preset downgrade Easy <-> Hard preserves Retrievability curve sanity
const mediumCard = scheduleFSRSReview(0, 'good', { now: t0, desiredRetention: 0.90 });
const recalcToEasy = recalculateFSRSCardForRetention(
  {
    level: mediumCard.newLevel,
    stability: mediumCard.stability,
    difficulty: mediumCard.difficulty,
    fsrsState: mediumCard.state,
    lastReviewedAt: t0,
  },
  FSRS_INTENSITY_PRESETS[0].retention,
  { now: new Date(t0.getTime() + 3600 * 1000) }
);
const recalcToHard = recalculateFSRSCardForRetention(
  {
    level: mediumCard.newLevel,
    stability: mediumCard.stability,
    difficulty: mediumCard.difficulty,
    fsrsState: mediumCard.state,
    lastReviewedAt: t0,
  },
  FSRS_INTENSITY_PRESETS[2].retention,
  { now: new Date(t0.getTime() + 3600 * 1000) }
);
assert(
  recalcToHard.scheduledDays < recalcToEasy.scheduledDays,
  `Recalculating card retention: Hard (${recalcToHard.scheduledDays.toFixed(2)}d) < Easy (${recalcToEasy.scheduledDays.toFixed(2)}d)`
);
assert(
  calculateRetrievability(10, 0) === 1 && calculateRetrievability(10, 10) > 0.899,
  'Forgetting curve boundary checks hold for t=0 and t=S'
);

// ---------------------------------------------------------------------------
// 2. Hangman Game Logic (hangmanUtils.js)
// ---------------------------------------------------------------------------
console.log('\n2. Checking Hangman Game Normalization & Win/Loss States:');
assert(normalizeHangmanChar('á') === 'A' && normalizeHangmanChar('đ') === 'D', 'normalizeHangmanChar folds accented Vietnamese/Latin inputs');
assert(normalizeHangmanChar('-') === '' && normalizeHangmanChar(' ') === '', 'normalizeHangmanChar ignores punctuation & whitespace');

const parts = buildWordBlankParts("well-known friend's");
assert(
  parts.length === 2 &&
    parts[0][4].displayChar === '-' &&
    parts[0][4].isGuessable === false &&
    parts[1][6].displayChar === "'" &&
    parts[1][6].isGuessable === false,
  'buildWordBlankParts auto-reveals hyphens and apostrophes while keeping A-Z slots guessable'
);

const uniqueCat = getGuessableUniqueLetters('cat');
assert(uniqueCat.length === 3 && uniqueCat.join('') === 'CAT', 'getGuessableUniqueLetters extracts unique target letters');

const winEval = evaluateHangmanState('apple', ['A', 'P', 'L', 'E'], MAX_HANGMAN_WRONG);
assert(winEval.status === 'won' && winEval.wrongCount === 0 && winEval.remainingLives === MAX_HANGMAN_WRONG, 'evaluateHangmanState detects clean victory with zero lives lost');

const lossGuesses = ['Q', 'W', 'R', 'T', 'Y', 'U', 'I', 'O', 'S', 'D'];
const loseEval = evaluateHangmanState('apple', lossGuesses, MAX_HANGMAN_WRONG);
assert(loseEval.status === 'lost' && loseEval.wrongCount === MAX_HANGMAN_WRONG && loseEval.remainingLives === 0, 'evaluateHangmanState triggers loss at exactly MAX_HANGMAN_WRONG (10)');

const hint1 = pickHangmanHintLetter('resilient', ['R', 'E']);
assert(hint1 === 'S' && MAX_HANGMAN_HINTS === 2, 'pickHangmanHintLetter selects first unguessed target letter cleanly');

// ---------------------------------------------------------------------------
// 3. Studio Dictation & Shadowing Edge Cases
// ---------------------------------------------------------------------------
console.log('\n3. Checking Studio Dictation & Shadowing Core Edge Cases:');
const contrMatch = compareDictation("It's Dr. Watson's turn, isn't it?", "it's dr watson's turn isn't it");
assert(contrMatch.score === 100 && contrMatch.correct === true, 'compareDictation keeps contractions intact regardless of punctuation/casing');

const segmented = expandDictationLesson({
  id: 'dr-split-test',
  lines: [{ speaker: 'A', text: 'Dr. Lee arrived at 8 a.m. Did you meet him?' }],
});
assert(segmented.lines.length === 2 && segmented.lines[0].text.includes('Dr. Lee'), 'expandDictationLesson preserves Dr. abbreviation without false split');

assert(
  extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share') === 'dQw4w9WgXcQ',
  'extractYoutubeVideoId parses YouTube Shorts URLs cleanly'
);
assert(
  resolveActiveCueIndex(2.5, { start_seconds: 0, end_seconds: 20 }, [
    { start: 0, end: 3, text: 'one' },
    { start: 3, end: 8, text: 'two' },
  ]) === 0,
  'resolveActiveCueIndex identifies first active cue accurately'
);

// ---------------------------------------------------------------------------
// 4. Battle Arena Deck, Sanitization & Bot Pacing Edge Cases
// ---------------------------------------------------------------------------
console.log('\n4. Checking Battle Arena 4-Mode Decks, Anti-Cheat & Bot Floor:');
const audioDeck = buildQuestionDeck(SOLO_STARTER_WORDS, 'audio_sniper');
const safeAudio = sanitizeRoundForClient(audioDeck[0]);
assert(
  audioDeck.length === 24 && !('correctAnswer' in safeAudio) && Boolean(safeAudio.audioWord),
  'audio_sniper exposes audioWord for TTS while stripping correctAnswer'
);

const botGold = getBotProfileForRank(2600); // Vàng/Bạch Kim range
const botDelayAudio = computeBotReactionDelayMs(botGold, audioDeck[0], 'audio_sniper', 10000);
assert(
  botDelayAudio >= 2850 && botDelayAudio <= 9800,
  `Audio Sniper bot delay respects >=2.85s human listening floor (${botDelayAudio}ms)`
);

const wordDuelHit = calculateHitOutcome({
  isCorrect: true,
  elapsedMs: 1200,
  timeLimitMs: 16000,
  streak: 4,
  doubleStrike: true,
  mode: 'word_duel',
});
assert(
  wordDuelHit.comboTier === 5 && wordDuelHit.comboLabel === '5x' && wordDuelHit.enemyDamage > 60,
  `Word Duel 5x + Double Strike computes valid burst damage (${wordDuelHit.enemyDamage})`
);

console.log('\n===================================================================');
console.log(`📊 CORE REGRESSION RESULTS: ${passed}/${total} PASSED (${failed} FAILED)`);
console.log('===================================================================');
if (failed > 0) process.exit(1);
