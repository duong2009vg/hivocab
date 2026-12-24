"""Exhaustive academic linguistic audit of all compiled Word Craft packs (A1-C2)."""
import glob
import json

vi = json.load(open("scripts/wordcraft/raw_sources/hivocab_vi_lexicon.json", encoding="utf-8"))
PACKS = sorted(glob.glob("public/data/wordcraft/stage-*.json"))

print("=== FULL A2 INFLECTIONS + ALL POS-GLOSS MISMATCHES (A1-C2) ===")
for p in PACKS:
    d = json.load(open(p, encoding="utf-8"))
    st = d["stageId"].upper()
    for r in d["rules"]:
        if r["type"] != "inflection":
            continue
        base = r["inputs"][0].replace("root:", "")
        mod = r["inputs"][1]
        vpos = (vi.get(base) or {}).get("pos", "")
        res = r["result"]
        mismatch = (
            (mod in ("mod:past", "mod:v3") and vpos and not vpos.startswith("v"))
            or (mod == "mod:plural" and vpos and not vpos.startswith("n"))
            or (mod in ("mod:comp", "mod:super") and vpos and not vpos.startswith("a"))
        )
        if st == "A2" or mismatch:
            tag = " [POS_MISMATCH]" if mismatch else ""
            print(f"  {st} {base:14s} + {mod:10s} => {res['word']:14s} (lex_pos={vpos:10s}){tag} | {res['vi'][:55]}")
