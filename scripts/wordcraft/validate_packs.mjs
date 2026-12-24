// scripts/wordcraft/validate_packs.mjs
// CI Provenance & Structural Gate for public/data/wordcraft/*.json
// Guarantees: 0 rules without >= 2 authoritative sources, 0 missing IPA/VI, 0 broken target refs.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PACK_DIR = path.resolve(__dirname, '../../public/data/wordcraft');

const manifestPath = path.join(PACK_DIR, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('❌ Missing public/data/wordcraft/manifest.json');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const errors = [];
let totalLevels = 0;
let totalRules = 0;

if (!manifest.verifiedZeroAI) {
  errors.push('manifest.verifiedZeroAI must be true');
}

for (const stage of manifest.stages || []) {
  const filePath = path.join(PACK_DIR, `stage-${stage.id}.json`);
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing stage pack: ${filePath}`);
    continue;
  }
  const pack = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const ruleMap = new Map((pack.rules || []).map((r) => [r.id, r]));
  totalRules += ruleMap.size;
  totalLevels += (pack.levels || []).length;

  for (const r of pack.rules || []) {
    const srcs = r.provenance?.sources || [];
    if (srcs.length < 2) {
      errors.push(`[${stage.id}] rule ${r.id} has < 2 authoritative sources: ${JSON.stringify(srcs)}`);
    }
    if (!r.result?.word || !r.result?.vi) {
      errors.push(`[${stage.id}] rule ${r.id} missing word or Vietnamese meaning`);
    }
    if (!r.result?.ipa) {
      errors.push(`[${stage.id}] rule ${r.id} (${r.result?.word}) missing IPA`);
    }
    if (!Array.isArray(r.inputs) || r.inputs.length !== 2) {
      errors.push(`[${stage.id}] rule ${r.id} must have exactly 2 inputs`);
    }

    // Strict academic grammar invariants on inflections (0 tolerance for UniMorph/scrape noise!)
    if (r.type === 'inflection') {
      const w = String(r.result?.word || '').toLowerCase();
      const mod = r.inputs.find((x) => x.startsWith('mod:')) || '';
      const base = (r.inputs.find((x) => x.startsWith('root:')) || '').replace(/^root:/, '').toLowerCase();
      if (['countable', 'uncountable', 'plural', 'singular', 'invariable', 'comparative', 'superlative'].includes(w)) {
        errors.push(`[${stage.id}] rule ${r.id} has garbage UniMorph token "${w}"`);
      }
      if (mod === 'mod:sup') {
        errors.push(`[${stage.id}] rule ${r.id} uses legacy mod:sup instead of canonical mod:super`);
      }
      if (mod === 'mod:comp') {
        const validComp = w.endsWith('er') || ['better', 'worse', 'less', 'more'].includes(w);
        if (!validComp || ['fly', 'grey', 'well', 'known'].includes(base)) {
          errors.push(`[${stage.id}] invalid comparative: ${base} + mod:comp => ${w}`);
        }
      }
      if (mod === 'mod:super') {
        const validSup = w.endsWith('est') || ['best', 'worst', 'least', 'most'].includes(w);
        if (!validSup || ['fly', 'grey', 'well', 'known'].includes(base)) {
          errors.push(`[${stage.id}] invalid superlative: ${base} + mod:super => ${w}`);
        }
      }
    }
  }

  for (const lv of pack.levels || []) {
    const availableIds = new Set();
    for (const k of ['roots', 'prefixes', 'suffixes', 'modifiers', 'leftTiles', 'rightTiles']) {
      for (const t of lv[k] || []) availableIds.add(t.id);
    }
    for (const target of lv.targets || []) {
      const rule = ruleMap.get(target.ruleId);
      if (!rule) {
        errors.push(`[${stage.id}] level ${lv.id} references missing ruleId ${target.ruleId}`);
        continue;
      }
      for (const inp of rule.inputs) {
        if (!availableIds.has(inp)) {
          errors.push(`[${stage.id}] level ${lv.id} missing input tile ${inp} for ${rule.id}`);
        }
      }
      // Once this target is crafted, its resulting word becomes an earned golden root for later Ladder steps!
      if (rule.result?.word) {
        availableIds.add(`root:${String(rule.result.word).trim().toLowerCase()}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`❌ Word Craft provenance gate FAILED (${errors.length} issues):`);
  for (const e of errors.slice(0, 20)) console.error('  -', e);
  process.exit(1);
}

console.log(
  `✅ Word Craft provenance gate PASSED: ${manifest.stages.length} CEFR stages (A1–C2), ${totalLevels} lessons, ${totalRules} 2-source verified rules, 0 errors.`
);
