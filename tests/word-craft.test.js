// tests/word-craft.test.js
// Unit tests for HiVocab Word Craft (strict zero-fake-word engine, 4-case invalid snap, chaining, daily puzzle)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  canRolesCombine,
  buildRuleIndex,
  evaluateCraft,
  buildDailyPuzzle,
  buildCrossStageDailyPuzzle,
  getLevelHint,
  formatDailyShareText,
} from '../src/services/wordCraftEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packPath = path.resolve(__dirname, '../src/data/wordcraft/wordcraft-data.json');

export async function runWordCraftTests() {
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

  const packData = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const index = buildRuleIndex(packData);

  // 1. Socket grammar validation
  assert(canRolesCombine('prefix', 'root') && canRolesCombine('root', 'suffix'), 'Socket grammar allows prefix+root and root+suffix');
  assert(canRolesCombine('root', 'modifier'), 'Socket grammar allows root+modifier (tense/plural/comp)');
  assert(canRolesCombine('col_left', 'col_right') && canRolesCombine('idiom_left', 'idiom_right'), 'Socket grammar allows chunk pairs');
  assert(!canRolesCombine('prefix', 'prefix') && !canRolesCombine('prefix', 'suffix'), 'Socket grammar rejects prefix+prefix and prefix+suffix');
  assert(!canRolesCombine('col_left', 'idiom_right'), 'Socket grammar rejects cross-type chunk pairing');

  // 2. Strict zero-fake-word enforcement & 4-case invalid matrix
  const resMismatch = evaluateCraft(
    index,
    { id: 'pre:un-', label: 'un-', role: 'prefix' },
    { id: 'pre:in-', label: 'in-', role: 'prefix' }
  );
  assert(resMismatch.status === 'socket_mismatch' && !resMismatch.accepted, 'Case 1: prefix+prefix returns socket_mismatch');

  const resFake = evaluateCraft(
    index,
    { id: 'root:happy', label: 'happy', role: 'root' },
    { id: 'suf:-ion', label: '-ion', role: 'suffix' }
  );
  assert(resFake.status === 'invalid_word' && !resFake.accepted, 'Case 2: non-existent English happy+-ion is strictly rejected');

  const resTrapCol = evaluateCraft(
    index,
    { id: 'colL:do', label: 'do', role: 'col_left' },
    { id: 'colR:a_decision', label: 'a decision', role: 'col_right' }
  );
  assert(
    resTrapCol.status === 'trap' && !resTrapCol.accepted && resTrapCol.messageVi.includes('make a decision'),
    'Case 3a: Vietnamese trap do+a decision rejected with THPT explanation'
  );

  const resTrapPre = evaluateCraft(
    index,
    { id: 'pre:in-', label: 'in-', role: 'prefix' },
    { id: 'root:possible', label: 'possible', role: 'root' }
  );
  assert(
    resTrapPre.status === 'trap' && !resTrapPre.accepted && resTrapPre.messageVi.includes('impossible'),
    'Case 3b: assimilation trap in-+possible rejected with im- explanation'
  );

  const resBonus = evaluateCraft(
    index,
    { id: 'root:create', label: 'create', role: 'root' },
    { id: 'suf:-or', label: '-or', role: 'suffix' },
    { mode: 'guided', targetRuleIds: ['wf_create_ion', 'wf_create_ive'], solvedRuleIds: [] }
  );
  assert(
    resBonus.status === 'bonus_discovery' && resBonus.accepted && resBonus.rule.result.word === 'creator',
    'Case 4: valid off-target word creator rewarded as bonus_discovery instead of marked wrong'
  );

  // 3. Valid inflection, multi-step chaining, collocation, and idiom crack
  const resPast = evaluateCraft(
    index,
    { id: 'root:go', label: 'go', role: 'root' },
    { id: 'mod:past', label: 'V2', role: 'modifier' },
    { mode: 'guided', targetRuleIds: ['inf_go_past'], solvedRuleIds: [] }
  );
  assert(
    resPast.status === 'target_hit' && resPast.rule.result.word === 'went',
    'Inflection go + [PAST] produces verified irregular "went"'
  );

  // 3-step chain: predict -> predictable -> unpredictable -> unpredictably
  const step1 = evaluateCraft(
    index,
    { id: 'root:predict', label: 'predict', role: 'root' },
    { id: 'suf:-able', label: '-able', role: 'suffix' },
    { mode: 'guided', targetRuleIds: ['wf_unpredictable_ly'], solvedRuleIds: [] }
  );
  assert(step1.accepted && step1.nextChainTile?.id === 'root:predictable', 'Chain step 1 produces chainable predictable tile');

  const step2 = evaluateCraft(
    index,
    { id: 'pre:un-', label: 'un-', role: 'prefix' },
    step1.nextChainTile,
    { mode: 'guided', targetRuleIds: ['wf_unpredictable_ly'], solvedRuleIds: [] }
  );
  assert(step2.status === 'chain_step' && step2.nextChainTile?.id === 'root:unpredictable', 'Chain step 2 recognizes intermediate unpredictable toward target');

  const step3 = evaluateCraft(
    index,
    step2.nextChainTile,
    { id: 'suf:-ly', label: '-ly', role: 'suffix' },
    { mode: 'guided', targetRuleIds: ['wf_unpredictable_ly'], solvedRuleIds: [] }
  );
  assert(step3.status === 'target_hit' && step3.rule.result.word === 'unpredictably', 'Chain step 3 hits unpredictably target cleanly');

  const resIdiom = evaluateCraft(
    index,
    { id: 'idmL:burn', label: 'burn', role: 'idiom_left' },
    { id: 'idmR:the_midnight_oil', label: 'the midnight oil', role: 'idiom_right' },
    { mode: 'guided', targetRuleIds: ['idm_burn_midnight'], solvedRuleIds: [] }
  );
  assert(
    resIdiom.status === 'target_hit' && Boolean(resIdiom.rule.result.literalVi),
    'Idiom chunk craft preserves literalVi -> figurative reveal'
  );

  // 4. Daily puzzle determinism + hint + share card
  const dailyA = buildDailyPuzzle(packData, '2026-12-20');
  const dailyB = buildDailyPuzzle(packData, '2026-12-20');
  assert(
    dailyA.stages.length === 4 &&
      dailyA.stages.every((s, i) => s.id === dailyB.stages[i].id),
    'Daily puzzle is deterministic across 4 THPT chapters for same VN date'
  );

  const lv26 = packData.levels.find((l) => l.id === 'lv_2_6');
  const hint = getLevelHint(index, lv26, [], []);
  assert(
    hint && hint.isIntermediate && hint.recommendedInputs.includes('root:educate'),
    'Hint engine detects intermediate chain step (educate -> education) before educational'
  );

  const shareText = formatDailyShareText({
    puzzleNumber: dailyA.puzzleNumber,
    dateKey: dailyA.dateKey,
    stageResults: dailyA.stages.map((s) => ({ chapter: s.chapter, completed: true })),
    mistakes: 1,
    bonusCount: 2,
  });
  assert(shareText.includes('🟨🟧🟩🟪') && shareText.includes('4/4') && shareText.includes('Ghép từ'), 'Daily share text formats Wordle-style chapter grid under Ghép từ brand');

  // 5. Three curated folders (THPT, 9+ THPT, Voca IELTS) & IELTS academic rules + traps
  const folderIds = (packData.folders || []).map((f) => f.id);
  assert(
    folderIds.includes('thpt') && folderIds.includes('thpt-9plus') && folderIds.includes('ielts'),
    'Pack organizes lessons into 3 distinct folders (thpt, thpt-9plus, ielts)'
  );
  assert(packData.levels.length >= 30 && packData.rules.length >= 150, 'Expanded dataset ships 30+ verified lessons and 150+ rules');

  const resIeltsCol = evaluateCraft(
    index,
    { id: 'colL:curb', label: 'curb', role: 'col_left' },
    { id: 'colR:emissions', label: 'emissions', role: 'col_right' },
    { mode: 'guided', targetRuleIds: ['ielts_col_curb_emissions'], solvedRuleIds: [] }
  );
  assert(
    resIeltsCol.status === 'target_hit' && resIeltsCol.rule.result.word === 'curb emissions',
    'IELTS collocation curb + emissions produces verified "curb emissions"'
  );

  const resIeltsTrap = evaluateCraft(
    index,
    { id: 'pre:in-', label: 'in-', role: 'prefix' },
    { id: 'root:legal', label: 'legal', role: 'root' }
  );
  assert(
    resIeltsTrap.status === 'trap' && !resIeltsTrap.accepted && resIeltsTrap.messageVi.includes('illegal'),
    '9+ THPT assimilation trap in-+legal strictly rejected with il- explanation'
  );

  // 6. Extended sockets & 2-source verified CEFR A1-C2 packs (zero-AI compiler output)
  assert(
    canRolesCombine('pv_verb', 'pv_particle') &&
      canRolesCombine('comp_left', 'comp_right') &&
      canRolesCombine('prefix', 'bound_root'),
    'Extended socket grammar supports phrasal verbs, semantic compounds, and classical bound roots'
  );

  const manifestPath = path.resolve(__dirname, '../public/data/wordcraft/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert(
    manifest.verifiedZeroAI === true && (manifest.stages || []).length === 6 && manifest.totalLevels >= 80,
    'Compiled CEFR manifest ships 6 A1-C2 stages with 80+ verified lessons and zero AI generation'
  );

  const a1Pack = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../public/data/wordcraft/stage-a1.json'), 'utf8')
  );
  const a1Index = buildRuleIndex(a1Pack);
  const sampleComp = a1Pack.rules.find((r) => r.type === 'compound');
  assert(
    Boolean(sampleComp) && (sampleComp.provenance?.sources?.length || 0) >= 2,
    'CEFR A1 pack contains 2-source verified semantic compound words'
  );
  if (sampleComp) {
    const [inA, inB] = sampleComp.inputs;
    const compRes = evaluateCraft(
      a1Index,
      { id: inA, label: inA.split(':')[1], role: 'comp_left' },
      { id: inB, label: inB.split(':')[1], role: 'comp_right' },
      { mode: 'guided', targetRuleIds: [sampleComp.id], solvedRuleIds: [] }
    );
    assert(
      compRes.status === 'target_hit' && compRes.rule.result.word === sampleComp.result.word,
      `Compound craft ${sampleComp.inputs.join(' + ')} produces verified "${sampleComp.result.word}"`
    );
  }

  // 7. Strict active-clue enforcement: crafting a different target's word is rejected,
  // while crafting the active clue or its intermediate chain step is accepted
  const wrongTargetRes = evaluateCraft(
    index,
    { id: 'root:create', label: 'create', role: 'root' },
    { id: 'suf:-ive', label: '-ive', role: 'suffix' },
    {
      mode: 'guided',
      targetRuleIds: ['wf_create_ion', 'wf_create_ive'],
      strictActiveTargetRuleId: 'wf_create_ion',
      solvedRuleIds: [],
    }
  );
  assert(
    wrongTargetRes.status === 'wrong_target' && !wrongTargetRes.accepted,
    'Strict active-clue mode rejects crafting another target word (creative when asking creation)'
  );

  const strictChainRes = evaluateCraft(
    index,
    { id: 'root:predict', label: 'predict', role: 'root' },
    { id: 'suf:-able', label: '-able', role: 'suffix' },
    {
      mode: 'guided',
      targetRuleIds: ['wf_unpredictable_ly'],
      strictActiveTargetRuleId: 'wf_unpredictable_ly',
      solvedRuleIds: [],
    }
  );
  assert(
    strictChainRes.status === 'chain_step' && strictChainRes.accepted,
    'Strict active-clue mode still permits intermediate chain steps required by the active clue'
  );

  // 8. 4-tier escalating Cross-Stage Daily Challenge (A1/A2 -> B1 -> B2 -> C1/C2) & High-Yield Alchemy Labs
  const packsById = {};
  for (const sid of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    packsById[sid] = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, `../public/data/wordcraft/stage-${sid}.json`), 'utf8')
    );
  }
  const crossDailyA = buildCrossStageDailyPuzzle(packsById, '2026-12-24');
  const crossDailyB = buildCrossStageDailyPuzzle(packsById, '2026-12-24');
  assert(
    crossDailyA.stages.length === 4 &&
      crossDailyA.dateLabelVi === '24/12' &&
      crossDailyA.stages.every((s, i) => s.id === crossDailyB.stages[i].id),
    'Cross-stage Daily Challenge deterministically escalates 4 tiers (A1/A2 -> B1 -> B2 -> C1/C2)'
  );
  const allLabsOk = Object.values(packsById).every(
    (p) => (p.sandboxPacks || []).length >= 2 && p.sandboxPacks.every((sb) => (sb.ruleIds || []).length >= 8)
  );
  assert(
    allLabsOk,
    'Every CEFR stage ships 2 high-yield Word Family Alchemy Labs with 8+ verified discoverable words each'
  );

  return { totalTests, passedTests };
}
