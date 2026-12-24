"""Fetch & inspect authoritative open-license linguistic sources for HiVocab Word Craft.

Sources (all commercial-safe with attribution — zero AI-generated words):
1. UniMorph English (unimorph/eng, CC BY-SA 3.0/4.0) — Inflectional morphology
2. MorphyNet English (kbatsuren/MorphyNet, SIGMORPHON, CC BY-SA 3.0) — Derivational morphology
3. Open English WordNet 2026 (globalwordnet/english-wordnet, CC BY 4.0) — Synsets, definitions, examples, MWEs
4. CEFR-J Vocabulary Profile 1.5 + Octanove C1/C2 (Tono Lab TUFS, commercial-free + CC BY-SA 4.0) — CEFR A1-C2
5. Open IPA Dictionary (open-dict-data/ipa-dict, MIT/CC) — UK & US IPA
6. HiVocab curated Supabase `public.words` — English->Vietnamese meanings & examples
"""
from __future__ import annotations

import json
import os
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = Path(__file__).resolve().parent / "raw_sources"
RAW_DIR.mkdir(parents=True, exist_ok=True)

SOURCES = {
    "unimorph_eng.tsv": "https://raw.githubusercontent.com/unimorph/eng/master/eng",
    "morphynet_deriv.tsv": "https://raw.githubusercontent.com/kbatsuren/MorphyNet/main/eng/eng.derivational.v1.tsv",
    "cefrj_1.5.csv": "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/cefrj-vocabulary-profile-1.5.csv",
    "octanove_c1c2.csv": "https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master/octanove-vocabulary-profile-c1c2-1.0.csv",
    "ipa_uk.txt": "https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_UK.txt",
    "ipa_us.txt": "https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_US.txt",
    "oewn-2026-json.zip": "https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026-json.zip",
    "awl.json": "https://raw.githubusercontent.com/lpmi-13/machine_readable_wordlists/master/Academic/AWL/AWL.json",
}


def download_all() -> None:
    for name, url in SOURCES.items():
        dst = RAW_DIR / name
        if dst.exists() and dst.stat().st_size > 1000:
            print(f"[cached] {name} ({dst.stat().st_size:,} bytes)")
            continue
        print(f"[fetch]  {name} ...")
        req = urllib.request.Request(url, headers={"User-Agent": "HiVocab-WordCraft-Compiler/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp, open(dst, "wb") as out:
            out.write(resp.read())
        print(f"[saved]  {name} ({dst.stat().st_size:,} bytes)")


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    env_path = ROOT / ".env"
    if not env_path.exists():
        return env
    for raw_line in env_path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def export_hivocab_vi_lexicon() -> None:
    dst = RAW_DIR / "hivocab_vi_lexicon.json"
    if dst.exists() and dst.stat().st_size > 100_000:
        data = json.loads(dst.read_text(encoding="utf-8"))
        print(f"[cached] hivocab_vi_lexicon.json ({len(data):,} unique words)")
        return

    env = {**load_env(), **os.environ}
    sb_url = (env.get("VITE_SUPABASE_URL") or env.get("SUPABASE_URL") or "").rstrip("/")
    sb_key = env.get("VITE_SUPABASE_ANON_KEY") or env.get("SUPABASE_ANON_KEY") or ""
    if not sb_url or not sb_key:
        print("[warn] Supabase env missing; skipping hivocab_vi_lexicon export")
        return

    lex: dict[str, dict] = {}
    offset = 0
    page = 1000
    total_rows = 0
    while True:
        url = (
            f"{sb_url}/rest/v1/words"
            f"?select=word,pos,phonetic,meaning,example_sentence,english_meaning"
            f"&order=id.asc&limit={page}&offset={offset}"
        )
        req = urllib.request.Request(
            url,
            headers={"apikey": sb_key, "Authorization": f"Bearer {sb_key}"},
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
        if not rows:
            break
        total_rows += len(rows)
        for row in rows:
            w_raw = (row.get("word") or "").strip()
            w = w_raw.lower()
            m = (row.get("meaning") or "").strip()
            if not w or not m:
                continue
            score = (
                (2 if row.get("example_sentence") else 0)
                + (1 if row.get("phonetic") else 0)
                + (1 if 2 <= len(m) <= 90 else 0)
            )
            cur = lex.get(w)
            if cur is None or score > cur["_s"]:
                lex[w] = {
                    "word": w_raw,
                    "pos": (row.get("pos") or "").strip().lower(),
                    "ipa": (row.get("phonetic") or "").strip(),
                    "vi": m,
                    "exampleEn": (row.get("example_sentence") or "").strip(),
                    "enDef": (row.get("english_meaning") or "").strip(),
                    "_s": score,
                }
        offset += len(rows)
        if len(rows) < page:
            break

    for item in lex.values():
        item.pop("_s", None)
    dst.write_text(json.dumps(lex, ensure_ascii=False), encoding="utf-8")
    print(f"[saved]  hivocab_vi_lexicon.json ({len(lex):,} unique words from {total_rows:,} rows)")


def inspect_samples() -> None:
    for fn in ["morphynet_deriv.tsv", "unimorph_eng.tsv", "cefrj_1.5.csv", "octanove_c1c2.csv", "ipa_uk.txt"]:
        print(f"=== {fn} ===")
        with open(RAW_DIR / fn, encoding="utf-8", errors="replace") as f:
            for _ in range(4):
                print(" ", f.readline().rstrip("\r\n"))

    with zipfile.ZipFile(RAW_DIR / "oewn-2026-json.zip") as z:
        entry_files = [n for n in z.namelist() if "entries-" in n]
        syn_files = [n for n in z.namelist() if n.endswith(".json") and "entries-" not in n]
        d = json.loads(z.read(entry_files[0]).decode("utf-8"))
        k0 = next(iter(d))
        print(f"=== OEWN {entry_files[0]} ===")
        print(" ", k0, str(d[k0])[:280])
        s = json.loads(z.read(syn_files[0]).decode("utf-8"))
        sk0 = next(iter(s))
        print(f"=== OEWN {syn_files[0]} ===")
        print(" ", sk0, str(s[sk0])[:280])


if __name__ == "__main__":
    download_all()
    export_hivocab_vi_lexicon()
    inspect_samples()
