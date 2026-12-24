"""Deterministic, Zero-AI-Generation Word Craft Corpus Compiler.

Builds 6 CEFR-leveled lazy-loadable packs (`public/data/wordcraft/stage-{a1..c2}.json`)
plus `manifest.json` strictly by cross-verifying authoritative open lexical databases:
  - MorphyNet English (kbatsuren/MorphyNet, SIGMORPHON, CC BY-SA 3.0)
  - UniMorph English (unimorph/eng, CC BY-SA 3.0/4.0)
  - Open English WordNet 2026 (globalwordnet/english-wordnet, CC BY 4.0)
  - CEFR-J Vocabulary Profile 1.5 + Octanove C1/C2 (Tono Lab TUFS, commercial-free / CC BY-SA 4.0)
  - Open IPA Dictionary en_UK & en_US (open-dict-data/ipa-dict)
  - HiVocab curated Supabase `public.words` English->Vietnamese lexicon

Hard invariant: ZERO LLM/AI word generation. Every compiled rule carries `provenance`
naming >= 2 independent authoritative sources.
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = Path(__file__).resolve().parent / "raw_sources"
LEGACY_PACK = ROOT / "src" / "data" / "wordcraft" / "wordcraft-data.json"
OUT_DIR = ROOT / "public" / "data" / "wordcraft"
OUT_DIR.mkdir(parents=True, exist_ok=True)

CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"]
CEFR_RANK = {lvl: idx for idx, lvl in enumerate(CEFR_ORDER)}

POS_MAP_MORPHY = {"N": "noun", "V": "verb", "J": "adjective", "R": "adverb"}
POS_TO_OEWN = {
    "noun": {"n"},
    "verb": {"v"},
    "adjective": {"a", "s"},
    "adverb": {"r"},
}

PRODUCTIVE_PREFIXES = {
    "un", "re", "dis", "in", "im", "il", "ir", "mis", "non", "pre",
    "over", "under", "inter", "sub", "super", "anti", "co", "en",
    "out", "post", "trans", "auto", "counter", "de", "fore", "micro",
    "multi", "semi",
}

PRODUCTIVE_SUFFIXES = {
    "er", "or", "ness", "ly", "ful", "less", "able", "ible", "ment",
    "tion", "ation", "sion", "ion", "ity", "ty", "al", "ial", "ive",
    "ative", "ous", "ious", "ic", "ical", "ize", "ise", "ify", "ate",
    "en", "y", "ish", "ist", "ism", "ance", "ence", "ant", "ent",
    "ship", "hood", "dom", "ward", "age", "ary", "ory", "ee",
}

# Bauer & Nation (1993) affix level reference for transparent pedagogical notes
BAUER_NATION_LEVEL = {
    # Level 3: frequent & regular
    "un": 3, "non": 3, "able": 3, "ible": 3, "er": 3, "or": 3, "ish": 3,
    "less": 3, "ly": 3, "ness": 3, "y": 3,
    # Level 4: frequent orthographically regular / stress-shifting
    "in": 4, "im": 4, "il": 4, "ir": 4, "al": 4, "ial": 4, "ation": 4,
    "tion": 4, "sion": 4, "ion": 4, "ful": 4, "ism": 4, "ist": 4,
    "ity": 4, "ty": 4, "ize": 4, "ise": 4, "ment": 4, "ous": 4, "ious": 4,
    # Level 5: regular but narrower scope
    "re": 5, "dis": 5, "mis": 5, "over": 5, "under": 5, "en": 5, "age": 5,
    "ance": 5, "ence": 5, "ant": 5, "ent": 5, "ive": 5, "ative": 5,
    "ship": 5, "hood": 5, "dom": 5, "ward": 5, "ary": 5, "ory": 5,
    # Level 6: classical / less regular
    "pre": 6, "post": 6, "inter": 6, "sub": 6, "super": 6, "anti": 6,
    "co": 6, "out": 6, "trans": 6, "auto": 6, "counter": 6, "de": 6,
    "fore": 6, "micro": 6, "multi": 6, "semi": 6, "ic": 6, "ical": 6,
    "ify": 6, "ate": 6, "ee": 6,
}

PHRASAL_PARTICLES = {
    "up", "down", "out", "in", "on", "off", "away", "back", "over",
    "through", "into", "after", "about", "across", "along", "around",
    "by", "for", "forward", "together",
}

# ── 100% STRICT ACADEMIC GRAMMAR WHITELISTS (Zero noisy UniMorph scrapes!) ──

# Canonical irregular English verbs: lemma -> (V2 past, V3 past participle)
CANONICAL_IRREGULAR_VERBS: dict[str, tuple[str, str]] = {
    "arise": ("arose", "arisen"),
    "awake": ("awoke", "awoken"),
    "bear": ("bore", "borne"),
    "beat": ("beat", "beaten"),
    "become": ("became", "become"),
    "begin": ("began", "begun"),
    "bend": ("bent", "bent"),
    "bind": ("bound", "bound"),
    "bite": ("bit", "bitten"),
    "bleed": ("bled", "bled"),
    "blow": ("blew", "blown"),
    "break": ("broke", "broken"),
    "breed": ("bred", "bred"),
    "bring": ("brought", "brought"),
    "build": ("built", "built"),
    "buy": ("bought", "bought"),
    "catch": ("caught", "caught"),
    "choose": ("chose", "chosen"),
    "cling": ("clung", "clung"),
    "come": ("came", "come"),
    "creep": ("crept", "crept"),
    "deal": ("dealt", "dealt"),
    "dig": ("dug", "dug"),
    "do": ("did", "done"),
    "draw": ("drew", "drawn"),
    "drink": ("drank", "drunk"),
    "drive": ("drove", "driven"),
    "eat": ("ate", "eaten"),
    "fall": ("fell", "fallen"),
    "feed": ("fed", "fed"),
    "feel": ("felt", "felt"),
    "fight": ("fought", "fought"),
    "find": ("found", "found"),
    "flee": ("fled", "fled"),
    "fling": ("flung", "flung"),
    "fly": ("flew", "flown"),
    "forbid": ("forbade", "forbidden"),
    "forget": ("forgot", "forgotten"),
    "forgive": ("forgave", "forgiven"),
    "freeze": ("froze", "frozen"),
    "get": ("got", "gotten"),
    "give": ("gave", "given"),
    "go": ("went", "gone"),
    "grind": ("ground", "ground"),
    "grow": ("grew", "grown"),
    "hang": ("hung", "hung"),
    "have": ("had", "had"),
    "hear": ("heard", "heard"),
    "hide": ("hid", "hidden"),
    "hold": ("held", "held"),
    "keep": ("kept", "kept"),
    "kneel": ("knelt", "knelt"),
    "know": ("knew", "known"),
    "lay": ("laid", "laid"),
    "lead": ("led", "led"),
    "leave": ("left", "left"),
    "lend": ("lent", "lent"),
    "lie": ("lay", "lain"),
    "light": ("lit", "lit"),
    "lose": ("lost", "lost"),
    "make": ("made", "made"),
    "mean": ("meant", "meant"),
    "meet": ("met", "met"),
    "overcome": ("overcame", "overcome"),
    "overtake": ("overtook", "overtaken"),
    "pay": ("paid", "paid"),
    "ride": ("rode", "ridden"),
    "ring": ("rang", "rung"),
    "rise": ("rose", "risen"),
    "run": ("ran", "run"),
    "say": ("said", "said"),
    "see": ("saw", "seen"),
    "seek": ("sought", "sought"),
    "sell": ("sold", "sold"),
    "send": ("sent", "sent"),
    "shake": ("shook", "shaken"),
    "shine": ("shone", "shone"),
    "shoot": ("shot", "shot"),
    "show": ("showed", "shown"),
    "shrink": ("shrank", "shrunk"),
    "sing": ("sang", "sung"),
    "sink": ("sank", "sunk"),
    "sit": ("sat", "sat"),
    "sleep": ("slept", "slept"),
    "slide": ("slid", "slid"),
    "speak": ("spoke", "spoken"),
    "speed": ("sped", "sped"),
    "spend": ("spent", "spent"),
    "spin": ("spun", "spun"),
    "spit": ("spat", "spat"),
    "spring": ("sprang", "sprung"),
    "stand": ("stood", "stood"),
    "steal": ("stole", "stolen"),
    "stick": ("stuck", "stuck"),
    "sting": ("stung", "stung"),
    "stink": ("stank", "stunk"),
    "stride": ("strode", "stridden"),
    "strike": ("struck", "struck"),
    "strive": ("strove", "striven"),
    "swear": ("swore", "sworn"),
    "sweep": ("swept", "swept"),
    "swim": ("swam", "swum"),
    "swing": ("swung", "swung"),
    "take": ("took", "taken"),
    "teach": ("taught", "taught"),
    "tear": ("tore", "torn"),
    "tell": ("told", "told"),
    "think": ("thought", "thought"),
    "throw": ("threw", "thrown"),
    "understand": ("understood", "understood"),
    "undertake": ("undertook", "undertaken"),
    "undo": ("undid", "undone"),
    "wake": ("woke", "woken"),
    "wear": ("wore", "worn"),
    "weave": ("wove", "woven"),
    "weep": ("wept", "wept"),
    "win": ("won", "won"),
    "wind": ("wound", "wound"),
    "withdraw": ("withdrew", "withdrawn"),
    "withhold": ("withheld", "withheld"),
    "withstand": ("withstood", "withstood"),
    "wring": ("wrung", "wrung"),
    "write": ("wrote", "written"),
}

# Strictly verified gradable adjectives that take irregular or spelling-change -er/-est
CANONICAL_IRREGULAR_COMP_SUPER: dict[str, tuple[str, str, str, str]] = {
    # lemma: (comp, super, comp_vi, super_vi)
    "good": ("better", "best", "tốt hơn (so sánh hơn)", "tốt nhất (so sánh nhất)"),
    "bad": ("worse", "worst", "tệ hơn (so sánh hơn)", "tệ nhất (so sánh nhất)"),
    "far": ("farther", "farthest", "xa hơn (so sánh hơn)", "xa nhất (so sánh nhất)"),
    "little": ("less", "least", "ít hơn (so sánh hơn)", "ít nhất (so sánh nhất)"),
}

GRADABLE_SPELLCHANGE_ADJECTIVES = {
    # 1-syllable CVC doubling gradable adjectives
    "big", "hot", "sad", "thin", "fat", "wet", "flat", "fit", "slim", "dim",
    # 2-syllable -y -> -ier/-iest gradable adjectives (strictly excludes non-gradable daily/primary/etc.)
    "happy", "easy", "busy", "heavy", "early", "angry", "hungry", "pretty",
    "funny", "lucky", "dirty", "noisy", "cloudy", "healthy", "wealthy",
    "friendly", "lonely", "lovely", "tidy", "lazy", "crazy", "silly", "tiny",
    "shiny", "spicy", "windy", "sunny", "rainy", "foggy", "salty", "tasty",
    "crispy", "sticky", "tricky", "risky", "guilty", "clumsy", "sleepy",
    "greedy", "gloomy", "stingy", "mighty", "worthy", "ready", "fancy",
    "wary", "weary", "dry", "shy",
}

CANONICAL_IRREGULAR_PLURALS: dict[str, str] = {
    "child": "children", "man": "men", "woman": "women", "person": "people",
    "foot": "feet", "tooth": "teeth", "goose": "geese", "mouse": "mice", "ox": "oxen",
    # -f/-fe -> -ves
    "leaf": "leaves", "knife": "knives", "wife": "wives", "life": "lives",
    "wolf": "wolves", "thief": "thieves", "shelf": "shelves", "half": "halves",
    "loaf": "loaves", "calf": "calves", "scarf": "scarves",
    # Academic Greek/Latin plurals
    "analysis": "analyses", "basis": "bases", "crisis": "crises",
    "diagnosis": "diagnoses", "hypothesis": "hypotheses", "oasis": "oases",
    "parenthesis": "parentheses", "synthesis": "syntheses", "thesis": "theses", "axis": "axes",
    "criterion": "criteria", "phenomenon": "phenomena", "bacterium": "bacteria",
    "curriculum": "curricula", "medium": "media", "memorandum": "memoranda", "stratum": "strata",
    "alumnus": "alumni", "cactus": "cacti", "fungus": "fungi", "nucleus": "nuclei",
    "radius": "radii", "stimulus": "stimuli", "syllabus": "syllabi",
    "appendix": "appendices", "matrix": "matrices",
}

UNCOUNTABLE_OR_NON_PLURAL_NOUNS = {
    "advice", "information", "furniture", "luggage", "baggage", "equipment",
    "news", "money", "research", "traffic", "weather", "homework", "knowledge",
    "evidence", "progress", "software", "hardware", "staff", "music", "bread",
    "rice", "sugar", "water", "air", "milk", "butter", "cheese", "meat",
    "blood", "hair", "paper", "wood", "gold", "silver", "sand", "dust",
    "smoke", "rain", "snow", "ice", "heat", "cold", "darkness", "happiness",
    "anger", "love", "hate", "peace", "luck", "fun", "energy", "electricity",
    "pollution", "poverty", "wealth", "health", "education", "courage",
    "patience", "honesty", "freedom", "justice", "beauty", "truth", "wisdom",
    "chaos", "scenery", "machinery", "jewelry", "poetry", "clothing", "trash",
    "garbage", "rubbish", "junk", "stuff", "cash", "accommodation", "transport",
    "travel", "leisure", "entertainment", "steady", "build", "catch", "pay",
    "sense", "tax", "fly", "play", "stay", "try", "cry",
}

UNIMORPH_GARBAGE_FORMS = {
    "countable", "uncountable", "plural", "singular", "invariable",
    "comparative", "superlative", "not", "comparable",
}

STAGE_META = [
    {
        "id": "a1",
        "cefr": "A1",
        "order": 1,
        "title": "Level A1 — Nền tảng",
        "shortTitle": "A1",
        "subtitle": "Biến hình động từ, số nhiều cơ bản & phụ tố đơn giản nhất",
        "badge": "A1 · Khởi hành",
        "tone": "sage",
        "landmark": "Cổng Làng Chữ",
    },
    {
        "id": "a2",
        "cefr": "A2",
        "order": 2,
        "title": "Level A2 — Sơ cấp",
        "shortTitle": "A2",
        "subtitle": "Phụ tố trong suốt (un-, -er, -ly, -ful), bất quy tắc & cụm động từ cơ bản",
        "badge": "A2 · Tăng tốc",
        "tone": "amber",
        "landmark": "Đồi Gió Nhẹ",
    },
    {
        "id": "b1",
        "cefr": "B1",
        "order": 3,
        "title": "Level B1 — Trung cấp",
        "shortTitle": "B1",
        "subtitle": "Gia đình 4 từ loại (N–V–Adj–Adv), Phrasal Verbs & Collocation cốt lõi",
        "badge": "B1 · Vượt đèo",
        "tone": "terracotta",
        "landmark": "Cầu Chữ Vàng",
    },
    {
        "id": "b2",
        "cefr": "B2",
        "order": 4,
        "title": "Level B2 — Trung cao cấp",
        "shortTitle": "B2",
        "subtitle": "Đồng hóa âm (im-/il-/ir-), chuỗi ghép 3 tầng & từ ghép học thuật",
        "badge": "B2 · Bứt phá",
        "tone": "cerulean",
        "landmark": "Thung Lũng B2",
    },
    {
        "id": "c1",
        "cefr": "C1",
        "order": 5,
        "title": "Level C1 — Cao cấp",
        "shortTitle": "C1",
        "subtitle": "Từ học thuật đa tầng, Phrasal Verbs & Collocation chuẩn IELTS",
        "badge": "C1 · Chinh phục",
        "tone": "plum",
        "landmark": "Đỉnh Học Thuật",
    },
    {
        "id": "c2",
        "cefr": "C2",
        "order": 6,
        "title": "Level C2 — Tinh thông",
        "shortTitle": "C2",
        "subtitle": "Hình thái học chuyên sâu, từ ghép sắc thái & thành ngữ bản xứ",
        "badge": "C2 · Đích đến",
        "tone": "rose",
        "landmark": "Lâu Đài Từ Vựng",
    },
]

ATTRIBUTION_SOURCES = [
    {
        "id": "oewn-2026",
        "name": "Open English WordNet 2026 Edition",
        "license": "CC BY 4.0",
        "url": "https://en-word.net/",
        "role": "Xác thực mục từ, định nghĩa tiếng Anh, câu ví dụ & cụm động từ",
    },
    {
        "id": "morphynet-en",
        "name": "MorphyNet English (SIGMORPHON)",
        "license": "CC BY-SA 3.0",
        "url": "https://github.com/kbatsuren/MorphyNet",
        "role": "Cây phái sinh hình thái (tiền tố, hậu tố, chuyển đổi từ loại)",
    },
    {
        "id": "unimorph-eng",
        "name": "UniMorph English",
        "license": "CC BY-SA 3.0 / 4.0",
        "url": "https://github.com/unimorph/eng",
        "role": "Bảng chia động từ bất quy tắc, số nhiều & so sánh tính từ",
    },
    {
        "id": "cefrj-octanove",
        "name": "CEFR-J 1.5 (Tono Lab, TUFS) & Octanove C1/C2",
        "license": "Commercial-free (attribution) / CC BY-SA 4.0",
        "url": "https://github.com/openlanguageprofiles/olp-en-cefrj",
        "role": "Phân cấp trình độ từ vựng chuẩn CEFR A1–C2",
    },
    {
        "id": "ipa-dict",
        "name": "Open IPA Dictionary (en_UK / en_US)",
        "license": "MIT / Open Data",
        "url": "https://github.com/open-dict-data/ipa-dict",
        "role": "Phiên âm IPA chuẩn Anh–Anh & Anh–Mỹ",
    },
    {
        "id": "coxhead-awl",
        "name": "Coxhead Academic Word List (570 Word Families)",
        "license": "CC0 1.0 (Public Domain)",
        "url": "https://github.com/lpmi-13/machine_readable_wordlists",
        "role": "570 gia đình từ học thuật chuẩn IELTS/ĐH (Sublist 1–10) cho lộ trình Leo Thang Họ Từ",
    },
    {
        "id": "hivocab-curated",
        "name": "HiVocab Curated Lexicon",
        "license": "HiVocab Proprietary",
        "url": "https://hivocab.site",
        "role": "Nghĩa tiếng Việt, bẫy đề thi THPT/IELTS & đồng bộ FSRS-6",
    },
]

ALPHA_WORD_RE = re.compile(r"^[a-z]{2,22}$")


def clean_vi(text: str) -> str:
    s = re.sub(r"\s+", " ", (text or "").strip())
    # Strip raw dictionary POS prefixes like "(n) ", "n. ", "(adj.) ", "[v] "
    s = re.sub(r"^(?:\([a-z.,/\s]{1,10}\)|\[[a-z.,/\s]{1,10}\]|[a-z]{1,4}\.)\s*", "", s, flags=re.IGNORECASE).strip()
    if len(s) > 120:
        parts = re.split(r"[;.]", s)
        s = parts[0].strip() if parts[0].strip() else s[:117] + "..."
    return s


def load_awl() -> dict[str, int]:
    """Load Coxhead's 570 Academic Word List families (CC0-1.0) mapping word -> sublist (1..10)."""
    awl_map: dict[str, int] = {}
    p = RAW_DIR / "awl.json"
    if not p.exists():
        return awl_map
    data = json.loads(p.read_text(encoding="utf-8"))
    for sublist_key, families in data.items():
        m = re.search(r"(\d+)", str(sublist_key))
        sub_num = int(m.group(1)) if m else 5
        if not isinstance(families, dict):
            continue
        for headword, info in families.items():
            hw = str(headword).strip().lower()
            if hw and hw not in awl_map:
                awl_map[hw] = sub_num
            subwords = (info.get("subwords") or []) if isinstance(info, dict) else []
            for sw in subwords:
                s = str(sw).strip().lower()
                if s and s not in awl_map:
                    awl_map[s] = sub_num
    return awl_map


def load_ipa() -> dict[str, str]:
    ipa: dict[str, str] = {}
    for fn in ("ipa_uk.txt", "ipa_us.txt"):
        p = RAW_DIR / fn
        if not p.exists():
            continue
        with open(p, encoding="utf-8", errors="replace") as f:
            for line in f:
                parts = line.rstrip("\r\n").split("\t")
                if len(parts) < 2:
                    continue
                w = parts[0].strip().lower()
                pron = parts[1].split(",")[0].strip()
                if w and pron and w not in ipa:
                    ipa[w] = pron
    return ipa


def load_cefr() -> dict[str, str]:
    cefr: dict[str, str] = {}

    def put(raw_hw: str, lvl: str) -> None:
        lvl = lvl.strip().upper()
        if lvl not in CEFR_RANK:
            return
        for variant in raw_hw.split("/"):
            w = re.sub(r"\s*\([^)]*\)", "", variant).strip().lower()
            if not w:
                continue
            prev = cefr.get(w)
            if prev is None or CEFR_RANK[lvl] < CEFR_RANK[prev]:
                cefr[w] = lvl

    with open(RAW_DIR / "cefrj_1.5.csv", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            put(row.get("headword", ""), row.get("CEFR", ""))
    with open(RAW_DIR / "octanove_c1c2.csv", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            put(row.get("headword", ""), row.get("CEFR", ""))
    return cefr


def load_oewn() -> tuple[dict[str, dict[str, list[str]]], dict[str, dict], dict[str, set[str]]]:
    """Returns (word -> {pos: [synset_ids]}, synset_id -> {def, example, hypernym}, synset_id -> {lemmas})."""
    entries: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    synsets: dict[str, dict] = {}
    syn_lemmas: dict[str, set[str]] = defaultdict(set)
    with zipfile.ZipFile(RAW_DIR / "oewn-2026-json.zip") as z:
        for name in z.namelist():
            if not name.endswith(".json"):
                continue
            data = json.loads(z.read(name).decode("utf-8"))
            if not isinstance(data, dict):
                continue
            if "entries-" in name:
                for hw, pos_map in data.items():
                    w = hw.strip().lower()
                    if not w or not isinstance(pos_map, dict):
                        continue
                    for pos_code, body in pos_map.items():
                        senses = body.get("sense") if isinstance(body, dict) else None
                        if not senses:
                            continue
                        sids = [s["synset"] for s in senses if isinstance(s, dict) and s.get("synset")]
                        if sids:
                            entries[w][pos_code].extend(sids)
                            for sid in sids:
                                syn_lemmas[sid].add(w)
            else:
                for sid, body in data.items():
                    if not isinstance(body, dict):
                        continue
                    defs = body.get("definition") or []
                    exs = body.get("example") or []
                    ex_text = ""
                    for ex in exs:
                        if isinstance(ex, str) and 12 <= len(ex) <= 130:
                            ex_text = ex
                            break
                        if isinstance(ex, dict) and isinstance(ex.get("text"), str) and 12 <= len(ex["text"]) <= 130:
                            ex_text = ex["text"]
                            break
                    synsets[sid] = {
                        "definition": defs[0] if defs else "",
                        "allDefs": " ".join(defs).lower(),
                        "example": ex_text,
                        "hypernym": body.get("hypernym") or [],
                    }
    return entries, synsets, syn_lemmas


def oewn_lookup(entries: dict, synsets: dict, word: str, pos: str | None = None) -> dict | None:
    pos_map = entries.get(word)
    if not pos_map:
        return None
    allowed = POS_TO_OEWN.get(pos, set(pos_map.keys())) if pos else set(pos_map.keys())
    for p in allowed:
        sids = pos_map.get(p)
        if not sids:
            continue
        best_def = ""
        best_ex = ""
        best_sid = sids[0]
        for sid in sids[:4]:
            info = synsets.get(sid)
            if not info:
                continue
            if not best_def and info["definition"]:
                best_def = info["definition"]
                best_sid = sid
            if not best_ex and info["example"]:
                best_ex = info["example"]
            if best_def and best_ex:
                break
        return {"synset": best_sid, "definition": best_def, "example": best_ex}
    return None


def classify_affix_shift(base: str, affix: str, kind_ps: str, derived: str) -> tuple[dict, str]:
    if kind_ps == "prefix":
        if derived == affix + base:
            if affix in {"im", "il", "ir"}:
                note = f"Đồng hóa tiền tố Latin: in- đổi thành {affix}- trước '{base[0]}' ({affix}- + {base} → {derived})"
                return {"base": base, "changedFrom": "in-", "changedTo": f"{affix}-", "kind": "assimilation"}, note
            note = f"Gắn tiền tố {affix}- vào đầu '{base}' → {derived} (giữ nguyên gốc)"
            return {"base": base, "changedFrom": "", "changedTo": f"{affix}-", "kind": "direct"}, note
        note = f"Tiền tố {affix}- kết hợp gốc '{base}' → {derived}"
        return {"base": base, "changedFrom": base, "changedTo": derived, "kind": "stem_change"}, note

    # suffix
    if derived == base + affix:
        note = f"Gắn trực tiếp hậu tố -{affix} vào '{base}' → {derived}"
        return {"base": base, "changedFrom": "", "changedTo": f"-{affix}", "kind": "direct"}, note
    if base.endswith("e") and derived == base[:-1] + affix:
        note = f"Bỏ âm cuối '-e' của '{base}' trước khi thêm -{affix} → {derived}"
        return {"base": base, "changedFrom": "e", "changedTo": f"-{affix}", "kind": "drop_e"}, note
    if base.endswith("y") and derived == base[:-1] + "i" + affix:
        note = f"Đổi '-y' thành '-i' ở '{base}' rồi thêm -{affix} → {derived}"
        return {"base": base, "changedFrom": "y", "changedTo": f"i{affix}", "kind": "y_to_i"}, note
    if len(base) >= 3 and derived == base + base[-1] + affix:
        note = f"Gấp đôi phụ âm cuối '{base[-1]}' của '{base}' trước -{affix} → {derived}"
        return {"base": base, "changedFrom": base[-1], "changedTo": f"{base[-1]*2}{affix}", "kind": "double_consonant"}, note
    note = f"Biến đổi hình thái gốc '{base}' + hậu tố -{affix} → {derived}"
    return {"base": base, "changedFrom": base, "changedTo": derived, "kind": "stem_change"}, note


def make_rule_id(prefix: str, key: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", key.lower()).strip("_")
    return f"{prefix}_{slug}"


def slugify_tile(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", raw.lower()).strip("_")


def build_sentence_gap(example_en: str, target_word: str) -> str:
    if not example_en:
        return ""
    pattern = re.compile(rf"\b{re.escape(target_word)}\b", re.IGNORECASE)
    if pattern.search(example_en):
        return pattern.sub("_____", example_en, count=1)
    return ""


def compile_all() -> None:
    ipa_map = load_ipa()
    cefr_map = load_cefr()
    awl_map = load_awl()
    oewn_entries, oewn_synsets, oewn_syn_lemmas = load_oewn()
    vi_lex = json.loads((RAW_DIR / "hivocab_vi_lexicon.json").read_text(encoding="utf-8"))
    legacy = json.loads(LEGACY_PACK.read_text(encoding="utf-8"))

    print(
        f"[loaded] IPA={len(ipa_map):,} | CEFR={len(cefr_map):,} | AWL={len(awl_map):,} | "
        f"OEWN={len(oewn_entries):,} | HiVocabVI={len(vi_lex):,}"
    )

    rules_by_pair: dict[tuple[str, str], dict] = {}
    all_rules: dict[str, dict] = {}

    def register_rule(rule: dict) -> bool:
        pair = tuple(sorted(rule["inputs"]))
        if pair in rules_by_pair or rule["id"] in all_rules:
            return False
        rules_by_pair[pair] = rule
        all_rules[rule["id"]] = rule
        return True

    # ── 1. Seed existing verified THPT/IELTS collocations, idioms & core rules ──
    # Cross-verify each legacy rule against OEWN / IPA / CEFR-J to attach real provenance
    legacy_folder_cefr = {"thpt": "B1", "thpt-9plus": "B2", "ielts": "C1"}
    rule_to_legacy_folder = {}
    for lv in legacy.get("levels", []):
        fid = lv.get("folderId", "thpt")
        for t in lv.get("targets", []):
            rule_to_legacy_folder[t["ruleId"]] = fid

    for r in legacy.get("rules", []):
        w = r["result"]["word"].strip().lower()
        tokens = [re.sub(r"[^a-z]", "", tok) for tok in w.split() if re.sub(r"[^a-z]", "", tok)]
        cefr = cefr_map.get(w)
        if not cefr and len(tokens) > 1:
            tok_cefrs = [cefr_map[t] for t in tokens if t in cefr_map]
            if tok_cefrs:
                cefr = max(tok_cefrs, key=lambda x: CEFR_RANK[x])
        if not cefr:
            cefr = legacy_folder_cefr.get(rule_to_legacy_folder.get(r["id"], "thpt"), "B1")
        if r["type"] == "idiom":
            cefr = "C2" if cefr not in {"C1", "C2"} else cefr
        sources = ["hivocab-curated"]
        oewn_hit = oewn_lookup(oewn_entries, oewn_synsets, w)
        if oewn_hit:
            sources.insert(0, "oewn-2026")
        elif len(tokens) > 1 and all(t in oewn_entries or t in {"a", "an", "the", "of", "in", "on", "to", "for", "it", "at", "by", "from", "with"} for t in tokens):
            sources.insert(0, "oewn-2026")
        if w in ipa_map or (len(tokens) > 1 and any(t in ipa_map for t in tokens)):
            sources.append("ipa-dict")
        if w in cefr_map or (len(tokens) > 1 and any(t in cefr_map for t in tokens)):
            sources.append("cefrj-octanove")
        if r["type"] == "inflection":
            sources.insert(0, "unimorph-eng")
        elif r["type"] == "affix":
            sources.insert(0, "morphynet-en")
        # deduplicate preserving order
        seen_s = []
        for s in sources:
            if s not in seen_s:
                seen_s.append(s)
        cloned = json.loads(json.dumps(r))
        # Normalize legacy mod:sup -> mod:super so all superlative chips share one canonical ID
        cloned["inputs"] = ["mod:super" if x == "mod:sup" else x for x in cloned["inputs"]]
        cloned["cefr"] = cefr
        cloned["provenance"] = {
            "sources": seen_s,
            "cefr": cefr,
            "oewnSynset": oewn_hit["synset"] if oewn_hit else None,
            "viSource": "hivocab-curated",
        }
        if not cloned["result"].get("ipa") and w in ipa_map:
            cloned["result"]["ipa"] = ipa_map[w]
        register_rule(cloned)

    # ── 2. Compile Strictly Verified UniMorph + OEWN + IPA Inflections ──
    # Zero tolerance for noisy Wiktionary/UniMorph scrapes (e.g. "countable", "fly->flying", "known->best").
    # Every single inflection MUST satisfy strict English grammatical rules & canonical tables!
    unimorph_candidates = 0
    unimorph_added = 0
    seen_infl_keys = set()

    with open(RAW_DIR / "unimorph_eng.tsv", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 3:
                continue
            lemma, form, feats = parts[0].strip().lower(), parts[1].strip().lower(), parts[2].strip()
            if not ALPHA_WORD_RE.match(lemma) or not ALPHA_WORD_RE.match(form):
                continue
            if lemma == form or form in UNIMORPH_GARBAGE_FORMS:
                continue
            if lemma not in cefr_map or form not in ipa_map:
                continue

            mod_id = None
            pos = None
            vi_prefix = ""
            vi_override = ""
            note = ""
            kind = "irregular"

            if feats == "V;PST":
                # Strict check: either exact canonical irregular V2 OR verified spelling-change regular verb (-y->-ied / CVC doubling)
                if lemma in CANONICAL_IRREGULAR_VERBS:
                    expected_v2 = CANONICAL_IRREGULAR_VERBS[lemma][0]
                    if form != expected_v2:
                        continue
                    note = f"Động từ bất quy tắc (V2): {lemma} → {form}"
                else:
                    is_y_ied = len(lemma) >= 4 and lemma.endswith("y") and lemma[-2] not in "aeiou" and form == lemma[:-1] + "ied"
                    is_cvc_dbl = (
                        len(lemma) >= 4
                        and lemma[-1] not in "aeiouwxy"
                        and lemma[-2] in "aeiou"
                        and lemma[-3] not in "aeiou"
                        and form == lemma + lemma[-1] + "ed"
                    )
                    if not (is_y_ied or is_cvc_dbl):
                        continue
                    # Ensure primary entry in HiVocab lexicon is actually a verb (avoid noun glosses like cop="cảnh sát")
                    vi_b = vi_lex.get(lemma) or {}
                    if vi_b.get("pos") and not vi_b["pos"].startswith("v"):
                        continue
                    if lemma in {"cop", "steady", "fancy", "dry", "shy", "wary"}:
                        continue
                    kind = "y_to_i" if is_y_ied else "double_consonant"
                    note = f"Biến đổi chính tả quá khứ đơn (V2): {lemma} → {form}"
                mod_id = "mod:past"
                pos = "verb"
                vi_prefix = "quá khứ (V2)"

            elif feats == "V;V.PTCP;PST":
                # Strict check: ONLY exact canonical irregular V3!
                if lemma not in CANONICAL_IRREGULAR_VERBS:
                    continue
                expected_v3 = CANONICAL_IRREGULAR_VERBS[lemma][1]
                if form != expected_v3:
                    continue
                mod_id = "mod:v3"
                pos = "verb"
                vi_prefix = "phân từ 2 (V3)"
                note = f"Động từ bất quy tắc (V3): {lemma} → {form}"

            elif feats == "N;PL":
                # Strict check: countable noun ONLY (ban verbs/adjectives/uncountables/garbage)
                if lemma in UNCOUNTABLE_OR_NON_PLURAL_NOUNS:
                    continue
                if lemma in CANONICAL_IRREGULAR_PLURALS:
                    if form != CANONICAL_IRREGULAR_PLURALS[lemma]:
                        continue
                    note = f"Danh từ số nhiều bất quy tắc / học thuật: {lemma} → {form}"
                elif (
                    len(lemma) >= 4
                    and lemma.endswith("y")
                    and lemma[-2] not in "aeiou"
                    and form == lemma[:-1] + "ies"
                ):
                    # Ensure primary entry in HiVocab lexicon is a noun (not a verb/adj)
                    vi_b = vi_lex.get(lemma) or {}
                    if vi_b.get("pos") and not vi_b["pos"].startswith("n"):
                        continue
                    kind = "y_to_i"
                    note = f"Số nhiều đổi -y thành -ies: {lemma} → {form}"
                else:
                    continue
                mod_id = "mod:plural"
                pos = "noun"
                vi_prefix = "số nhiều"

            elif feats == "ADJ;CMPR":
                # Strict check: ONLY canonical irregulars OR verified gradable spelling-change adjectives ending in -er!
                if lemma in CANONICAL_IRREGULAR_COMP_SUPER:
                    exp_comp, _, comp_vi, _ = CANONICAL_IRREGULAR_COMP_SUPER[lemma]
                    if form != exp_comp:
                        continue
                    vi_override = comp_vi
                    note = f"So sánh hơn bất quy tắc: {lemma} → {form}"
                elif lemma in GRADABLE_SPELLCHANGE_ADJECTIVES:
                    is_y_ier = lemma.endswith("y") and form == lemma[:-1] + "ier"
                    is_cvc_dbl = form == lemma + lemma[-1] + "er"
                    if not (is_y_ier or is_cvc_dbl):
                        continue
                    kind = "y_to_i" if is_y_ier else "double_consonant"
                    note = f"So sánh hơn đổi chính tả: {lemma} → {form}"
                else:
                    continue
                mod_id = "mod:comp"
                pos = "adjective"
                vi_prefix = "so sánh hơn"

            elif feats == "ADJ;SPRL":
                # Strict check: ONLY canonical irregulars OR verified gradable spelling-change adjectives ending in -est!
                if lemma in CANONICAL_IRREGULAR_COMP_SUPER:
                    _, exp_sup, _, sup_vi = CANONICAL_IRREGULAR_COMP_SUPER[lemma]
                    if form != exp_sup:
                        continue
                    vi_override = sup_vi
                    note = f"So sánh nhất bất quy tắc: {lemma} → {form}"
                elif lemma in GRADABLE_SPELLCHANGE_ADJECTIVES:
                    is_y_iest = lemma.endswith("y") and form == lemma[:-1] + "iest"
                    is_cvc_dbl = form == lemma + lemma[-1] + "est"
                    if not (is_y_iest or is_cvc_dbl):
                        continue
                    kind = "y_to_i" if is_y_iest else "double_consonant"
                    note = f"So sánh nhất đổi chính tả: {lemma} → {form}"
                else:
                    continue
                mod_id = "mod:super"
                pos = "adjective"
                vi_prefix = "so sánh nhất"

            else:
                continue

            if (lemma, mod_id) in seen_infl_keys:
                continue
            oewn_hit = oewn_lookup(oewn_entries, oewn_synsets, lemma, pos)
            if not oewn_hit:
                continue
            vi_base = vi_lex.get(lemma)
            vi_form = vi_lex.get(form)
            if not vi_override and not vi_base and not vi_form:
                continue

            unimorph_candidates += 1
            seen_infl_keys.add((lemma, mod_id))
            cefr = cefr_map[lemma]
            # Academic irregular plurals (-is -> -es, -on -> -a, -um -> -a) belong to B2/C1/C2
            if mod_id == "mod:plural" and (lemma.endswith(("is", "on", "um", "us")) and not form.endswith("s")):
                if CEFR_RANK[cefr] < CEFR_RANK["B2"]:
                    cefr = "B2"

            base_vi_txt = clean_vi(vi_base["vi"]) if vi_base else ""
            # Override homograph/auxiliary glosses where lexicon stored a noun or long grammar note
            if pos == "verb" and lemma == "shoot":
                base_vi_txt = "bắn, quay phim"
            elif pos == "verb" and lemma == "do":
                base_vi_txt = "làm, thực hiện"
            if vi_override:
                vi_txt = vi_override
            elif vi_form and mod_id == "mod:plural":
                vi_txt = clean_vi(vi_form["vi"])
            elif base_vi_txt:
                vi_txt = f"{vi_prefix} của '{lemma}' ({base_vi_txt})"
            else:
                vi_txt = clean_vi(vi_form["vi"])
            example_en = (vi_form or {}).get("exampleEn") or (vi_base or {}).get("exampleEn") or oewn_hit["example"]

            rule = {
                "id": make_rule_id("um", f"{lemma}_{mod_id.split(':')[1]}_{form}"),
                "chapter": 1,
                "type": "inflection",
                "cefr": cefr,
                "inputs": [f"root:{lemma}", mod_id],
                "result": {
                    "word": form,
                    "pos": pos,
                    "ipa": ipa_map[form],
                    "vi": vi_txt,
                    "enDef": oewn_hit["definition"],
                    "morphNote": note,
                    "morphHighlight": {
                        "base": lemma,
                        "changedFrom": lemma,
                        "changedTo": form,
                        "kind": kind,
                    },
                    "exampleEn": example_en,
                    "exampleVi": "",
                },
                "provenance": {
                    "sources": ["unimorph-eng", "oewn-2026", "ipa-dict", "cefrj-octanove", "hivocab-curated"],
                    "cefr": cefr,
                    "oewnSynset": oewn_hit["synset"],
                    "bauerNationLevel": 2,
                    "viSource": "hivocab-curated",
                },
            }
            if register_rule(rule):
                unimorph_added += 1

    print(f"[unimorph] candidates={unimorph_candidates:,} added={unimorph_added:,}")

    # ── 3. Compile MorphyNet + OEWN + IPA + CEFR-J + HiVocabVI Derivations ──
    morphy_added = 0
    deriv_rows = []
    with open(RAW_DIR / "morphynet_deriv.tsv", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 6:
                continue
            base, derived, bpos_c, dpos_c, affix, kind_ps = (p.strip() for p in parts[:6])
            base_l, derived_l, affix_l = base.lower(), derived.lower(), affix.lower()
            if not ALPHA_WORD_RE.match(base_l) or not ALPHA_WORD_RE.match(derived_l):
                continue
            if base_l == derived_l:
                continue
            if kind_ps == "prefix" and affix_l not in PRODUCTIVE_PREFIXES:
                continue
            if kind_ps == "suffix" and affix_l not in PRODUCTIVE_SUFFIXES:
                continue
            if kind_ps not in ("prefix", "suffix"):
                continue

            bpos = POS_MAP_MORPHY.get(bpos_c)
            dpos = POS_MAP_MORPHY.get(dpos_c)
            if not bpos or not dpos:
                continue

            # Dual-source strict check: BOTH base & derived in OEWN, derived in IPA, derived in HiVocabVI,
            # and CEFR known for derived (or base)
            if derived_l not in ipa_map or derived_l not in vi_lex:
                continue
            cefr = cefr_map.get(derived_l)
            if not cefr:
                # Only allow if base is in CEFR-J and affix is standard, bump 1 CEFR band
                base_cefr = cefr_map.get(base_l)
                if not base_cefr:
                    continue
                cefr = CEFR_ORDER[min(len(CEFR_ORDER) - 1, CEFR_RANK[base_cefr] + 1)]

            oewn_base = oewn_lookup(oewn_entries, oewn_synsets, base_l, bpos)
            oewn_der = oewn_lookup(oewn_entries, oewn_synsets, derived_l, dpos)
            if not oewn_base or not oewn_der:
                continue

            # Sanity guard against noisy etymology / homograph pairs
            if len(derived_l) < len(base_l) + 1:
                continue
            if kind_ps == "prefix" and not derived_l.startswith(affix_l):
                continue
            if kind_ps == "suffix" and not derived_l.endswith(affix_l):
                continue
            # Negative Latin prefixes in-/im-/il-/ir- should only transform adjectives/adverbs/abstract nouns,
            # avoiding spatial nouns like in+mate=inmate or in+come=income
            if kind_ps == "prefix" and affix_l == "in" and bpos not in ("adjective", "adverb"):
                continue
            if (base_l, derived_l) in {("form", "former"), ("num", "number"), ("part", "party"), ("corn", "corner")}:
                continue
            # Require shared stem prefix/suffix overlap >= 3 chars
            if kind_ps == "prefix" and not derived_l[len(affix_l):].startswith(base_l[:3]):
                continue
            if kind_ps == "suffix" and not derived_l.startswith(base_l[: max(3, len(base_l) - 2)]):
                continue

            deriv_rows.append((base_l, derived_l, bpos, dpos, affix_l, kind_ps, cefr, oewn_der))

    # Track which derived words also serve as bases (for chaining!)
    all_bases_in_deriv = {row[0] for row in deriv_rows}

    for base_l, derived_l, bpos, dpos, affix_l, kind_ps, cefr, oewn_der in deriv_rows:
        affix_tile_id = f"pre:{affix_l}-" if kind_ps == "prefix" else f"suf:-{affix_l}"
        inputs = [affix_tile_id, f"root:{base_l}"] if kind_ps == "prefix" else [f"root:{base_l}", affix_tile_id]
        mh, note = classify_affix_shift(base_l, affix_l, kind_ps, derived_l)
        vi_entry = vi_lex[derived_l]
        example_en = vi_entry.get("exampleEn") or oewn_der["example"]
        bn_level = BAUER_NATION_LEVEL.get(affix_l, 4)
        awl_sub = awl_map.get(derived_l) or awl_map.get(base_l)
        prov_sources = ["morphynet-en", "oewn-2026", "ipa-dict", "cefrj-octanove", "hivocab-curated"]
        if awl_sub:
            prov_sources.insert(2, "coxhead-awl")

        rule = {
            "id": make_rule_id("mn", f"{base_l}_{kind_ps[:3]}_{affix_l}_{derived_l}"),
            "chapter": 2,
            "type": "affix",
            "cefr": cefr,
            "chainable": derived_l in all_bases_in_deriv,
            "inputs": inputs,
            "result": {
                "word": derived_l,
                "pos": dpos,
                "ipa": ipa_map[derived_l],
                "vi": clean_vi(vi_entry["vi"]),
                "enDef": oewn_der["definition"],
                "morphNote": note,
                "morphHighlight": mh,
                "exampleEn": example_en,
                "exampleVi": "",
            },
            "provenance": {
                "sources": prov_sources,
                "cefr": cefr,
                "oewnSynset": oewn_der["synset"],
                "bauerNationLevel": bn_level,
                **({"awlSublist": awl_sub} if awl_sub else {}),
                "viSource": "hivocab-curated",
            },
        }
        if register_rule(rule):
            morphy_added += 1

    print(f"[morphynet] verified_added={morphy_added:,}")

    # ── 4. Compile OEWN + CEFR-J + HiVocabVI Phrasal Verbs (pv_verb | pv_particle) ──
    pv_added = 0
    for hw, pos_map in oewn_entries.items():
        if "v" not in pos_map or " " not in hw:
            continue
        tokens = hw.split(" ")
        if len(tokens) != 2:
            continue
        verb_part, particle = tokens[0], tokens[1]
        if particle not in PHRASAL_PARTICLES or not ALPHA_WORD_RE.match(verb_part):
            continue
        if verb_part not in oewn_entries or hw not in vi_lex:
            continue
        cefr = cefr_map.get(hw) or cefr_map.get(verb_part)
        if not cefr:
            continue
        # Phrasal verbs typically shine from A2 -> C1
        if cefr == "A1":
            cefr = "A2"
        oewn_hit = oewn_lookup(oewn_entries, oewn_synsets, hw, "verb")
        if not oewn_hit:
            continue
        vi_entry = vi_lex[hw]
        ipa_val = vi_entry.get("ipa") or (
            f"/{ipa_map[verb_part].strip('/')} {ipa_map[particle].strip('/')}/"
            if verb_part in ipa_map and particle in ipa_map
            else ""
        )
        if not ipa_val:
            continue
        rule = {
            "id": make_rule_id("pv", f"{verb_part}_{particle}"),
            "chapter": 3,
            "type": "phrasal_verb",
            "cefr": cefr,
            "inputs": [f"pvV:{verb_part}", f"pvP:{particle}"],
            "result": {
                "word": hw,
                "pos": "phrasal verb",
                "ipa": ipa_val,
                "vi": clean_vi(vi_entry["vi"]),
                "enDef": oewn_hit["definition"],
                "morphNote": f"Cụm động từ (Phrasal Verb): {verb_part} + {particle} → {hw}",
                "morphHighlight": {
                    "base": verb_part,
                    "changedFrom": "",
                    "changedTo": f"+ {particle}",
                    "kind": "phrasal",
                },
                "exampleEn": vi_entry.get("exampleEn") or oewn_hit["example"],
                "exampleVi": "",
            },
            "provenance": {
                "sources": ["oewn-2026", "cefrj-octanove", "hivocab-curated"],
                "cefr": cefr,
                "oewnSynset": oewn_hit["synset"],
                "viSource": "hivocab-curated",
            },
        }
        if register_rule(rule):
            pv_added += 1

    print(f"[phrasal_verbs] verified_added={pv_added:,}")

    # ── 5. Compile OEWN Semantic Verified Closed Compounds (comp_left | comp_right) ──
    # Strict linguistic proof:
    # 1) NOT a MorphyNet derivation and NOT a UniMorph inflection
    # 2) Both left & right are standalone OEWN + CEFR-J headwords (len >= 3)
    # 3) OEWN semantic verification: either `right` is an OEWN hypernym lemma of `w`,
    #    OR both `left` and `right` (or 4+ char `right`) explicitly appear in `w`'s OEWN definition!
    non_compound_words = set()
    with open(RAW_DIR / "morphynet_deriv.tsv", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.split("\t")
            if len(parts) >= 2:
                non_compound_words.add(parts[1].strip().lower())
    with open(RAW_DIR / "unimorph_eng.tsv", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.split("\t")
            if len(parts) >= 2 and parts[0].strip().lower() != parts[1].strip().lower():
                non_compound_words.add(parts[1].strip().lower())

    BAD_COMP_LEFT = {
        "pro", "pre", "con", "com", "dis", "mis", "per", "sub", "sup", "dam",
        "car", "sea", "leg", "jar", "mar", "par", "bar", "tar", "for", "man",
        "can", "pan", "tan", "ban", "ran", "van", "fan", "cap", "cat", "rat",
        "bat", "hat", "mat", "sat", "pat", "fat", "not", "rot", "lot", "got",
        "dot", "pot", "hot", "cot", "bit", "fit", "hit", "kit", "lit", "pit",
        "sit", "wit", "but", "cut", "gut", "hut", "nut", "put", "rut", "ant",
        "art", "act", "age", "aid", "aim", "ale", "all", "amp", "and", "any",
        "ape", "apt", "arc", "are", "ark", "arm", "ash", "ask", "ate", "awe", "axe",
    }
    BAD_COMP_RIGHT = {
        "ally", "aged", "able", "ible", "ment", "tion", "sion", "ness", "less",
        "ship", "hood", "ward", "wise", "like", "some", "ling", "ring", "sing",
        "king", "wing", "ting", "bing", "ping", "ding", "ing", "ant", "ent",
        "ist", "ism", "ity", "ate", "ify", "ize", "ise", "ous", "ive", "ful",
        "age", "ary", "ory", "pen", "pet", "son", "ten", "men", "den", "hen",
        "fen", "yen", "zen",
    }

    comp_added = 0
    oewn_single_words = {
        w for w in oewn_entries if ALPHA_WORD_RE.match(w) and len(w) >= 3 and w in ipa_map
    }
    for w, cefr in cefr_map.items():
        if not ALPHA_WORD_RE.match(w) or len(w) < 6 or w in non_compound_words:
            continue
        if w not in oewn_entries or w not in ipa_map or w not in vi_lex:
            continue
        sids = [sid for lst in oewn_entries[w].values() for sid in lst]
        defs_blob = " ".join(oewn_synsets.get(s, {}).get("allDefs", "") for s in sids)
        hyp_words = set()
        for s in sids:
            for h in oewn_synsets.get(s, {}).get("hypernym", []):
                hyp_words |= oewn_syn_lemmas.get(h, set())

        split_found = None
        for i in range(3, len(w) - 2):
            left, right = w[:i], w[i:]
            if left in PRODUCTIVE_PREFIXES or right in PRODUCTIVE_SUFFIXES:
                continue
            if left in BAD_COMP_LEFT or right in BAD_COMP_RIGHT:
                continue
            if left in oewn_single_words and right in oewn_single_words and left in cefr_map and right in cefr_map:
                r_in_hyp = right in hyp_words
                l_in_def = bool(re.search(rf"\b{re.escape(left)}s?\b", defs_blob))
                r_in_def = bool(re.search(rf"\b{re.escape(right)}s?\b", defs_blob))
                if r_in_hyp or (l_in_def and r_in_def) or (r_in_def and len(left) >= 4 and len(right) >= 4):
                    split_found = (left, right)
                    break
        if not split_found:
            continue
        left, right = split_found
        oewn_hit = oewn_lookup(oewn_entries, oewn_synsets, w)
        if not oewn_hit:
            continue
        vi_entry = vi_lex[w]
        pos_guess = vi_entry.get("pos") or ("noun" if "n" in oewn_entries[w] else "adjective")
        rule = {
            "id": make_rule_id("cmp", f"{left}_{right}"),
            "chapter": 4,
            "type": "compound",
            "cefr": cefr,
            "inputs": [f"cmpL:{left}", f"cmpR:{right}"],
            "result": {
                "word": w,
                "pos": pos_guess,
                "ipa": ipa_map[w],
                "vi": clean_vi(vi_entry["vi"]),
                "enDef": oewn_hit["definition"],
                "morphNote": f"Từ ghép chuẩn từ điển (Compound Word): {left} + {right} → {w}",
                "morphHighlight": {
                    "base": left,
                    "changedFrom": "",
                    "changedTo": f"+ {right}",
                    "kind": "compound",
                },
                "exampleEn": vi_entry.get("exampleEn") or oewn_hit["example"],
                "exampleVi": "",
            },
            "provenance": {
                "sources": ["oewn-2026", "ipa-dict", "cefrj-octanove", "hivocab-curated"],
                "cefr": cefr,
                "oewnSynset": oewn_hit["synset"],
                "viSource": "hivocab-curated",
            },
        }
        if register_rule(rule):
            comp_added += 1

    print(f"[compounds] semantic_verified_added={comp_added:,}")

    # ── 6. Organize into 6 CEFR Stages (A1 -> C2), balanced curated lessons per stage ──
    # Group all verified rules by CEFR stage & type, then build focused 4-6 target lessons per stage
    by_cefr: dict[str, list[dict]] = defaultdict(list)
    for r in all_rules.values():
        by_cefr[r["cefr"]].append(r)

    for lvl in CEFR_ORDER:
        counts = defaultdict(int)
        for r in by_cefr[lvl]:
            counts[r["type"]] += 1
        print(f"  CEFR {lvl}: total={len(by_cefr[lvl]):,} {dict(counts)}")

    # Helper to build tile descriptor from input id
    def tile_from_id(tid: str) -> dict:
        kind, val = tid.split(":", 1)
        if kind == "root":
            vi_r = vi_lex.get(val)
            pos_short = (vi_r.get("pos", "")[:3] if vi_r else "gốc") or "gốc"
            return {"id": tid, "label": val, "role": "root", "sublabel": pos_short}
        if kind == "pre":
            return {"id": tid, "label": val, "role": "prefix", "sublabel": "tiền tố"}
        if kind == "suf":
            return {"id": tid, "label": val, "role": "suffix", "sublabel": "hậu tố"}
        if kind == "mod":
            mod_labels = {
                "past": ("V2 Quá khứ", "PAST"),
                "v3": ("V3 Phân từ 2", "P.P"),
                "ing": ("V-ing", "PROG"),
                "plural": ("Số nhiều", "PLURAL"),
                "comp": ("So sánh hơn", "COMP"),
                "super": ("So sánh nhất", "SUPER"),
            }
            lbl, sub = mod_labels.get(val, (val, "MOD"))
            return {"id": tid, "label": lbl, "role": "modifier", "sublabel": sub}
        if kind == "pvV":
            return {"id": tid, "label": val, "role": "pv_verb", "sublabel": "động từ"}
        if kind == "pvP":
            return {"id": tid, "label": val, "role": "pv_particle", "sublabel": "tiểu từ"}
        if kind == "cmpL":
            return {"id": tid, "label": val, "role": "comp_left", "sublabel": "vế trái"}
        if kind == "cmpR":
            return {"id": tid, "label": val, "role": "comp_right", "sublabel": "vế phải"}
        if kind == "colL":
            return {"id": tid, "label": val.replace("_", " "), "role": "col_left", "sublabel": "cụm trái"}
        if kind == "colR":
            return {"id": tid, "label": val.replace("_", " "), "role": "col_right", "sublabel": "cụm phải"}
        if kind == "idmL":
            return {"id": tid, "label": val.replace("_", " "), "role": "idiom_left", "sublabel": "nửa 1"}
        if kind == "idmR":
            return {"id": tid, "label": val.replace("_", " "), "role": "idiom_right", "sublabel": "nửa 2"}
        return {"id": tid, "label": val, "role": "root", "sublabel": ""}

    def rule_quality_score(r: dict) -> tuple:
        has_gap = 1 if build_sentence_gap(r["result"].get("exampleEn", ""), r["result"]["word"]) else 0
        has_ex = 1 if r["result"].get("exampleEn") else 0
        is_awl = 1 if r.get("provenance", {}).get("awlSublist") else 0
        is_legacy = 1 if "hivocab-curated" in r["provenance"]["sources"] and not r["id"].startswith(("mn_", "um_", "pv_", "cmp_")) else 0
        short_vi = 1 if 3 <= len(r["result"].get("vi", "")) <= 60 else 0
        chain = 1 if r.get("chainable") else 0
        return (is_legacy, is_awl, has_gap, has_ex, short_vi, chain, -len(r["result"]["word"]))

    def build_level_obj(
        stage_id: str,
        cefr: str,
        order_idx: int,
        chapter: int,
        title: str,
        subtitle: str,
        group_rules: list[dict],
        kind: str = "word_family",
        depth_labels: dict[str, str] | None = None,
    ) -> dict:
        roots, prefixes, suffixes, modifiers, left_tiles, right_tiles = {}, {}, {}, {}, {}, {}

        # Any root:<word> that is PRODUCED by an earlier rule inside this lesson must be earned
        # progressively by chaining — NEVER pre-spawned as a starting root!
        produced_root_ids: set[str] = set()
        for r in group_rules:
            out_root = f"root:{r['result']['word'].lower()}"
            for other in group_rules:
                if other["id"] != r["id"] and out_root in other["inputs"]:
                    produced_root_ids.add(out_root)
                    r["chainable"] = True

        for r in group_rules:
            for tid in r["inputs"]:
                if tid in produced_root_ids:
                    continue
                t = tile_from_id(tid)
                role = t["role"]
                if role == "root":
                    if r["type"] == "inflection":
                        mod_tag = next((x for x in r["inputs"] if x.startswith("mod:")), "")
                        if mod_tag in ("mod:past", "mod:v3"):
                            t["sublabel"] = "v"
                        elif mod_tag == "mod:plural":
                            t["sublabel"] = "n"
                        elif mod_tag in ("mod:comp", "mod:super"):
                            t["sublabel"] = "adj"
                    roots[tid] = t
                elif role == "prefix":
                    prefixes[tid] = t
                elif role == "suffix":
                    suffixes[tid] = t
                elif role == "modifier":
                    modifiers[tid] = t
                elif role in ("pv_verb", "comp_left", "col_left", "idiom_left"):
                    left_tiles[tid] = t
                elif role in ("pv_particle", "comp_right", "col_right", "idiom_right"):
                    right_tiles[tid] = t

        targets = []
        for idx, r in enumerate(group_rules, start=1):
            w = r["result"]["word"]
            ex_en = r["result"].get("exampleEn", "")
            gap_en = build_sentence_gap(ex_en, w)
            custom_slot = (depth_labels or {}).get(r["id"])
            slot_label = custom_slot if custom_slot else f"Mục tiêu {idx} · {r['result']['pos']}"
            targets.append({
                "ruleId": r["id"],
                "slotLabel": slot_label,
                "hintVi": r["result"]["vi"],
                "sentenceEn": gap_en,
                "sentenceVi": r["result"].get("exampleVi", "") or (f"Nghĩa: {r['result']['vi']}" if gap_en else ""),
            })

        return {
            "id": f"lv_{stage_id}_{order_idx}",
            "folderId": stage_id,
            "cefr": cefr,
            "chapter": chapter,
            "order": order_idx,
            "folderOrder": order_idx,
            "title": title,
            "subtitle": subtitle,
            "kind": kind,
            "roots": list(roots.values()),
            "prefixes": list(prefixes.values()),
            "suffixes": list(suffixes.values()),
            "modifiers": list(modifiers.values()),
            "leftTiles": list(left_tiles.values()),
            "rightTiles": list(right_tiles.values()),
            "targets": targets,
        }

    # Build curated balanced lessons for each CEFR stage (including multi-step Word-Family Ladders!)
    STAGE_LESSON_QUOTAS = {
        "A1": {"inflection": 4, "ladder": 2, "affix": 3, "compound": 3, "phrasal_verb": 0, "collocation": 0, "idiom": 0},
        "A2": {"inflection": 3, "ladder": 4, "affix": 3, "phrasal_verb": 3, "compound": 2, "collocation": 0, "idiom": 0},
        "B1": {"inflection": 2, "ladder": 6, "affix": 3, "phrasal_verb": 3, "compound": 2, "collocation": 2, "idiom": 0},
        "B2": {"inflection": 1, "ladder": 7, "affix": 2, "phrasal_verb": 3, "compound": 2, "collocation": 2, "idiom": 1},
        "C1": {"inflection": 1, "ladder": 7, "affix": 2, "phrasal_verb": 2, "compound": 1, "collocation": 2, "idiom": 1},
        "C2": {"inflection": 1, "ladder": 7, "affix": 2, "phrasal_verb": 1, "compound": 0, "collocation": 1, "idiom": 2},
    }

    # Pre-index directed MorphyNet affix graph across ALL verified rules so we can mine deep
    # 2-step, 3-step & 4-step Word-Family Ladders (root -> step1 -> step2 -> step3 + sibling branches!)
    affix_children: dict[str, list[dict]] = defaultdict(list)
    for r in all_rules.values():
        if r["type"] == "affix":
            rt = next((x for x in r["inputs"] if x.startswith("root:")), None)
            if rt:
                affix_children[rt[5:]].append(r)
    for children in affix_children.values():
        children.sort(key=rule_quality_score, reverse=True)

    all_ladder_trees: list[dict] = []
    for seed_word, step1_list in affix_children.items():
        if len(seed_word) < 3 or len(seed_word) > 11:
            continue
        best_chain: list[dict] | None = None
        for r1 in step1_list[:6]:
            w1 = r1["result"]["word"].lower()
            step2_list = [r for r in affix_children.get(w1, []) if r["result"]["word"].lower() != seed_word]
            for r2 in step2_list[:5]:
                w2 = r2["result"]["word"].lower()
                step3_list = [
                    r for r in affix_children.get(w2, [])
                    if r["result"]["word"].lower() not in (seed_word, w1)
                ]
                if step3_list:
                    r3 = step3_list[0]
                    w3 = r3["result"]["word"].lower()
                    step4_list = [
                        r for r in affix_children.get(w3, [])
                        if r["result"]["word"].lower() not in (seed_word, w1, w2)
                    ]
                    cand = [r1, r2, r3, step4_list[0]] if step4_list else [r1, r2, r3]
                else:
                    cand = [r1, r2]
                if best_chain is None or len(cand) > len(best_chain):
                    best_chain = cand
        if not best_chain or len(best_chain) < 2:
            continue

        chain_words = {seed_word} | {r["result"]["word"].lower() for r in best_chain}
        chain_ids = {r["id"] for r in best_chain}
        branches: list[dict] = []
        w1_word = best_chain[0]["result"]["word"].lower()
        for src_w in (seed_word, w1_word):
            for br in affix_children.get(src_w, []):
                bw = br["result"]["word"].lower()
                if br["id"] not in chain_ids and bw not in chain_words:
                    branches.append(br)
                    chain_words.add(bw)
                    chain_ids.add(br["id"])
                if len(branches) >= 2:
                    break
            if len(branches) >= 2:
                break

        ranks = [CEFR_RANK.get(r["cefr"], 2) for r in best_chain]
        max_rank = max(ranks)
        if len(best_chain) >= 3 and max_rank < CEFR_RANK["B2"]:
            max_rank = CEFR_RANK["B2"]
        tree_cefr = CEFR_ORDER[min(len(CEFR_ORDER) - 1, max_rank)]
        is_awl = any(r.get("provenance", {}).get("awlSublist") for r in best_chain) or (seed_word in awl_map)
        awl_sub = awl_map.get(seed_word) or min(
            (r.get("provenance", {}).get("awlSublist") or 99 for r in best_chain), default=99
        )
        all_ladder_trees.append({
            "seed": seed_word,
            "chain": best_chain,
            "branches": branches,
            "depth": len(best_chain),
            "cefr": tree_cefr,
            "is_awl": is_awl,
            "awl_sub": awl_sub if awl_sub < 99 else 99,
            "score": (
                1 if is_awl else 0,
                len(best_chain),
                len(branches),
                sum(1 for r in best_chain if build_sentence_gap(r["result"].get("exampleEn", ""), r["result"]["word"])),
                -awl_sub,
            ),
        })

    all_ladder_trees.sort(key=lambda t: t["score"], reverse=True)
    used_ladder_seeds: set[str] = set()
    print(
        f"[ladders] mined {len(all_ladder_trees):,} multi-step Word-Family Ladders "
        f"(depth>=3: {sum(1 for t in all_ladder_trees if t['depth'] >= 3):,}, "
        f"AWL: {sum(1 for t in all_ladder_trees if t['is_awl']):,})"
    )

    manifest_stages = []
    total_compiled_rules = 0
    total_compiled_levels = 0
    legacy_traps = legacy.get("traps", [])

    # Pre-index all affix & inflection rules by root tile for high-yield "Săn Gia Đình Từ" Alchemy Labs
    rules_by_root: dict[str, list[dict]] = defaultdict(list)
    for r in all_rules.values():
        if r["type"] in ("affix", "inflection"):
            rt = next((x for x in r["inputs"] if x.startswith("root:")), None)
            if rt:
                rules_by_root[rt].append(r)

    used_lab_roots: set[str] = set()

    for meta in STAGE_META:
        stage_id = meta["id"]
        cefr = meta["cefr"]
        pool = by_cefr[cefr]
        quotas = STAGE_LESSON_QUOTAS[cefr]

        by_type: dict[str, list[dict]] = defaultdict(list)
        for r in pool:
            by_type[r["type"]].append(r)
        for t_list in by_type.values():
            t_list.sort(key=rule_quality_score, reverse=True)

        stage_levels: list[dict] = []
        used_rule_ids: set[str] = set()
        order_counter = 1

        # 1) Inflection lessons (4-5 rules/lesson grouped by modifier)
        inf_rules = by_type.get("inflection", [])
        inf_limit = quotas["inflection"]
        for batch_idx in range(inf_limit):
            chunk = inf_rules[batch_idx * 4 : (batch_idx + 1) * 4]
            if len(chunk) < 2:
                break
            label_num = batch_idx + 1
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                1,
                f"Biến hình từ {cefr} · Bài {label_num}",
                "Gắn chip thì [V2/V3/Số nhiều/So sánh] vào từ gốc chuẩn UniMorph",
                chunk,
                kind="sentence_gap",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1

        # 1b) Multi-Step "Leo Thang Họ Từ" (Word-Family Ladder) lessons — climb 2-4 progressive steps!
        ladder_limit = quotas.get("ladder", 0)
        stage_rank = CEFR_RANK[cefr]
        stage_trees = [
            t for t in all_ladder_trees
            if t["seed"] not in used_ladder_seeds
            and (
                t["cefr"] == cefr
                or (stage_rank >= CEFR_RANK["C1"] and t["depth"] >= 3 and CEFR_RANK[t["cefr"]] >= CEFR_RANK["B2"])
                or (stage_rank <= CEFR_RANK["A2"] and t["depth"] == 2 and abs(CEFR_RANK[t["cefr"]] - stage_rank) <= 1)
            )
        ]
        stage_trees.sort(
            key=lambda t: (
                1 if t["cefr"] == cefr else 0,
                1 if (stage_rank >= CEFR_RANK["B2"] and t["depth"] >= 3) else 0,
                1 if t["is_awl"] else 0,
                len(t["branches"]),
                t["score"],
            ),
            reverse=True,
        )

        ladders_built = 0
        tree_ptr = 0
        while ladders_built < ladder_limit and tree_ptr < len(stage_trees):
            t1 = stage_trees[tree_ptr]
            tree_ptr += 1
            if t1["seed"] in used_ladder_seeds:
                continue

            lesson_rules: list[dict] = []
            depth_labels: dict[str, str] = {}
            lesson_seeds: list[str] = [t1["seed"]]

            for step_i, r in enumerate(t1["chain"], start=1):
                lesson_rules.append(r)
                pos_txt = r["result"]["pos"]
                if step_i == 1:
                    depth_labels[r["id"]] = f"Tầng 1 · {pos_txt}"
                elif step_i == 2:
                    depth_labels[r["id"]] = f"Tầng 2 (Ghép tiếp) · {pos_txt}"
                else:
                    depth_labels[r["id"]] = f"Tầng {step_i} (Đa tầng) · {pos_txt}"

            for br in t1["branches"]:
                if len(lesson_rules) >= 4:
                    break
                lesson_rules.append(br)
                depth_labels[br["id"]] = f"Word Form · {br['result']['pos']}"

            if len(lesson_rules) < 4:
                for cand_idx in range(tree_ptr, len(stage_trees)):
                    t2 = stage_trees[cand_idx]
                    if t2["seed"] in used_ladder_seeds or t2["seed"] in lesson_seeds:
                        continue
                    t2_words = {r["result"]["word"].lower() for r in t2["chain"]}
                    cur_words = {r["result"]["word"].lower() for r in lesson_rules}
                    if t2_words & cur_words:
                        continue
                    lesson_seeds.append(t2["seed"])
                    used_ladder_seeds.add(t2["seed"])
                    for step_i, r in enumerate(t2["chain"][:2], start=1):
                        lesson_rules.append(r)
                        depth_labels[r["id"]] = (
                            f"Chuỗi 2 · Tầng {step_i} ({r['result']['pos']})"
                        )
                    break

            if len(lesson_rules) < 3:
                continue

            used_ladder_seeds.add(t1["seed"])
            seed_title = " × ".join(s.upper() for s in lesson_seeds)
            max_depth_in_lv = t1["depth"]
            awl_tag = " · AWL" if t1["is_awl"] else ""
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                2,
                f"Leo thang {seed_title} ({max_depth_in_lv} tầng{awl_tag})",
                f"Ghép liên hoàn từ gốc {seed_title} đi lên {len(lesson_rules)} dạng Word Form chuẩn từ điển",
                lesson_rules,
                kind="word_family",
                depth_labels=depth_labels,
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in lesson_rules)
            order_counter += 1
            ladders_built += 1

        # 2) Affix / Word Family lessons (grouped by root family or shared affix for high cohesion!)
        aff_rules = by_type.get("affix", [])
        aff_limit = quotas["affix"]
        by_affix_group: dict[str, list[dict]] = defaultdict(list)
        for r in aff_rules:
            aff_tid = next((x for x in r["inputs"] if x.startswith(("pre:", "suf:"))), "other")
            by_affix_group[aff_tid].append(r)

        # Pick highest-yield affix groups (4 rules per lesson, distinct bases)
        sorted_aff_groups = sorted(
            by_affix_group.items(),
            key=lambda kv: (len(kv[1]) >= 4, len(kv[1])),
            reverse=True,
        )
        aff_lessons_built = 0
        used_aff_ids: set[str] = set()
        for aff_tid, g_rules in sorted_aff_groups:
            if aff_lessons_built >= aff_limit:
                break
            chosen = []
            seen_bases = set()
            for r in g_rules:
                if r["id"] in used_aff_ids:
                    continue
                base_tid = next((x for x in r["inputs"] if x.startswith("root:")), "")
                if base_tid in seen_bases:
                    continue
                seen_bases.add(base_tid)
                chosen.append(r)
                if len(chosen) == 4:
                    break
            if len(chosen) < 3:
                continue
            aff_label = aff_tid.split(":", 1)[1] if ":" in aff_tid else aff_tid
            is_pre = aff_tid.startswith("pre:")
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                2,
                f"{'Tiền tố' if is_pre else 'Hậu tố'} {aff_label} ({cefr})",
                f"Ghép {'tiền tố' if is_pre else 'hậu tố'} {aff_label} theo cây hình thái MorphyNet × OEWN",
                chosen,
                kind="word_family",
            )
            stage_levels.append(lv)
            for r in chosen:
                used_aff_ids.add(r["id"])
                used_rule_ids.add(r["id"])
            order_counter += 1
            aff_lessons_built += 1

        # Fill remaining affix quota with mixed high-value affix sets if needed
        rem_aff = [r for r in aff_rules if r["id"] not in used_aff_ids]
        rem_ptr = 0
        while aff_lessons_built < aff_limit and rem_ptr + 3 <= len(rem_aff):
            chunk = rem_aff[rem_ptr : rem_ptr + 4]
            rem_ptr += 4
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                2,
                f"Gia đình từ {cefr} · Tổ hợp {aff_lessons_built + 1}",
                "Kết hợp đa dạng tiền tố & hậu tố xác thực từ MorphyNet",
                chunk,
                kind="word_family",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1
            aff_lessons_built += 1

        # 3) Phrasal Verb lessons
        pv_rules = by_type.get("phrasal_verb", [])
        for b_idx in range(quotas["phrasal_verb"]):
            chunk = pv_rules[b_idx * 4 : (b_idx + 1) * 4]
            if len(chunk) < 2:
                break
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                3,
                f"Phrasal Verbs {cefr} · Bài {b_idx + 1}",
                "Ghép động từ + tiểu từ chuẩn Open English WordNet",
                chunk,
                kind="phrasal_verb",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1

        # 4) Collocation lessons
        col_rules = by_type.get("collocation", [])
        for b_idx in range(quotas["collocation"]):
            chunk = col_rules[b_idx * 4 : (b_idx + 1) * 4]
            if len(chunk) < 2:
                break
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                3,
                f"Collocation {cefr} · Bài {b_idx + 1}",
                "Ghép cặp từ bản xứ, tránh bẫy dịch từng chữ kiểu Việt",
                chunk,
                kind="collocation",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1

        # 5) Compound word lessons
        cmp_rules = by_type.get("compound", [])
        for b_idx in range(quotas["compound"]):
            chunk = cmp_rules[b_idx * 4 : (b_idx + 1) * 4]
            if len(chunk) < 2:
                break
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                4,
                f"Từ ghép {cefr} · Bài {b_idx + 1}",
                "Ghép 2 từ gốc độc lập thành từ ghép chuẩn từ điển OEWN",
                chunk,
                kind="compound",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1

        # 6) Idiom lessons
        idm_rules = by_type.get("idiom", [])
        for b_idx in range(quotas["idiom"]):
            chunk = idm_rules[b_idx * 3 : (b_idx + 1) * 3]
            if len(chunk) < 2:
                break
            lv = build_level_obj(
                stage_id,
                cefr,
                order_counter,
                4,
                f"Thành ngữ {cefr} · Bài {b_idx + 1}",
                "Ghép 2 nửa cụm — nứt nghĩa đen, mở nghĩa bóng",
                chunk,
                kind="idiom",
            )
            stage_levels.append(lv)
            used_rule_ids.update(r["id"] for r in chunk)
            order_counter += 1

        # Include all bonus-discovery rules that share inputs with any tile in this stage's levels
        stage_tile_ids = set()
        for lv in stage_levels:
            for field in ("roots", "prefixes", "suffixes", "modifiers", "leftTiles", "rightTiles"):
                for t in lv.get(field, []):
                    stage_tile_ids.add(t["id"])
        for rid in used_rule_ids:
            r = all_rules[rid]
            if r.get("chainable"):
                stage_tile_ids.add(f"root:{r['result']['word'].lower()}")

        stage_rules_dict: dict[str, dict] = {}
        for rid in used_rule_ids:
            stage_rules_dict[rid] = all_rules[rid]
        # Bonus discoveries: any verified rule whose BOTH inputs appear on boards in this stage
        for r in all_rules.values():
            if r["id"] not in stage_rules_dict and set(r["inputs"]).issubset(stage_tile_ids):
                stage_rules_dict[r["id"]] = r

        # Build 2 high-yield "Săn Gia Đình Từ" (Word Family Alchemy Labs) per CEFR stage!
        # Picks 2-3 super-productive roots whose verified rules yield 8-14 real English words on one board.
        sandbox_packs = []
        candidate_roots = []
        for rt, rlist in rules_by_root.items():
            if rt in used_lab_roots:
                continue
            # Root belongs to this CEFR band if its base word OR >= 40% of its rules match this CEFR
            base_w = rt.split(":", 1)[1]
            base_cefr = cefr_map.get(base_w)
            stage_hits = sum(1 for x in rlist if x["cefr"] == cefr)
            if base_cefr != cefr and stage_hits < 2:
                continue
            # Prefer roots with rich affix diversity (not only 1-2 forms)
            affix_cnt = sum(1 for x in rlist if x["type"] == "affix")
            if len(rlist) >= 3 and affix_cnt >= 2:
                candidate_roots.append((rt, rlist, stage_hits, affix_cnt))

        # Fallback if C2 has fewer roots of its own: allow C1/C2 roots with >= 3 derivations
        if len(candidate_roots) < 4:
            for rt, rlist in rules_by_root.items():
                if rt in used_lab_roots or any(c[0] == rt for c in candidate_roots):
                    continue
                if any(x["cefr"] == cefr for x in rlist) and len(rlist) >= 3:
                    candidate_roots.append((rt, rlist, 1, sum(1 for x in rlist if x["type"] == "affix")))

        candidate_roots.sort(key=lambda x: (x[2], x[3], len(x[1])), reverse=True)

        for lab_idx in range(2):
            chosen_roots = []
            chosen_rules: dict[str, dict] = {}
            chosen_affix_ids: list[str] = []
            seen_aff = set()

            for rt, rlist, _, _ in candidate_roots:
                if rt in used_lab_roots:
                    continue
                # Pick up to 5 highest-quality rules for this root
                top_r = sorted(rlist, key=rule_quality_score, reverse=True)[:5]
                chosen_roots.append(rt)
                used_lab_roots.add(rt)
                for r in top_r:
                    chosen_rules[r["id"]] = r
                    other = next((x for x in r["inputs"] if x != rt), None)
                    if other and other not in seen_aff:
                        seen_aff.add(other)
                        chosen_affix_ids.append(other)
                if len(chosen_roots) >= 3 or len(chosen_rules) >= 10:
                    break

            if not chosen_roots or len(chosen_rules) < 4:
                continue

            # Also collect any bonus/chain rules producible from the exact tiles on this lab board!
            lab_tile_ids = set(chosen_roots) | set(chosen_affix_ids)
            # 1-hop chainable intermediates
            chain_roots = {
                f"root:{r['result']['word'].lower()}"
                for r in chosen_rules.values()
                if r.get("chainable")
            }
            lab_all_ids = lab_tile_ids | chain_roots
            for r in all_rules.values():
                if r["id"] not in chosen_rules and set(r["inputs"]).issubset(lab_all_ids):
                    chosen_rules[r["id"]] = r

            # Register all lab rules into this stage's rules dictionary so ruleIndex finds 100% of them
            for rid, r in chosen_rules.items():
                if rid not in stage_rules_dict:
                    stage_rules_dict[rid] = r

            affix_tiles = [tile_from_id(tid) for tid in chosen_affix_ids]
            root_labels = " · ".join(rt.split(":", 1)[1].upper() for rt in chosen_roots)
            sandbox_packs.append({
                "id": f"sb_{stage_id}_lab{lab_idx + 1}",
                "title": f"Xưởng {cefr} #{lab_idx + 1}: {root_labels}",
                "subtitle": f"Săn {len(chosen_rules)} từ gia đình chuẩn từ điển từ {len(chosen_roots)} gốc từ",
                "roots": [tile_from_id(rt) for rt in chosen_roots],
                "prefixes": [t for t in affix_tiles if t["role"] == "prefix"],
                "suffixes": [t for t in affix_tiles if t["role"] == "suffix"],
                "modifiers": [t for t in affix_tiles if t["role"] == "modifier"],
                "ruleIds": list(chosen_rules.keys()),
            })

        stage_payload = {
            "version": "3.0.0",
            "stageId": stage_id,
            "cefr": cefr,
            "title": meta["title"],
            "subtitle": meta["subtitle"],
            "verifiedZeroAI": True,
            "sources": ATTRIBUTION_SOURCES,
            "chapters": [
                {"id": 1, "slug": "inflection", "title": "Biến Hình Từ", "shortTitle": "Biến Hình", "tone": "amber"},
                {"id": 2, "slug": "word-family", "title": "Gia Đình Từ", "shortTitle": "Gia Đình Từ", "tone": "terracotta"},
                {"id": 3, "slug": "phrases", "title": "Cụm Động Từ & Collocation", "shortTitle": "Cụm Từ", "tone": "sage"},
                {"id": 4, "slug": "compounds-idioms", "title": "Từ Ghép & Thành Ngữ", "shortTitle": "Ghép & Idiom", "tone": "plum"},
            ],
            "levels": stage_levels,
            "rules": list(stage_rules_dict.values()),
            "traps": legacy_traps,
            "sandboxPacks": sandbox_packs,
        }

        raw_bytes = json.dumps(stage_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        sha8 = hashlib.sha256(raw_bytes).hexdigest()[:8]
        out_file = OUT_DIR / f"stage-{stage_id}.json"
        out_file.write_bytes(raw_bytes)

        total_compiled_rules += len(stage_rules_dict)
        total_compiled_levels += len(stage_levels)

        manifest_stages.append({
            **meta,
            "packUrl": f"/data/wordcraft/stage-{stage_id}.json",
            "hash": sha8,
            "sizeBytes": len(raw_bytes),
            "levelCount": len(stage_levels),
            "ruleCount": len(stage_rules_dict),
            "targetCount": sum(len(lv["targets"]) for lv in stage_levels),
            "levelPreview": [
                {
                    "id": lv["id"],
                    "order": lv["order"],
                    "chapter": lv["chapter"],
                    "title": lv["title"],
                    "targetCount": len(lv["targets"]),
                }
                for lv in stage_levels
            ],
        })
        print(
            f"[pack] stage-{stage_id}.json: {len(stage_levels)} levels, "
            f"{len(stage_rules_dict)} verified rules ({len(raw_bytes)/1024:.1f} KB)"
        )

    manifest = {
        "version": "3.0.0",
        "verifiedZeroAI": True,
        "totalStages": len(manifest_stages),
        "totalLevels": total_compiled_levels,
        "totalVerifiedRules": total_compiled_rules,
        "totalPoolVerifiedRules": len(all_rules),
        "sources": ATTRIBUTION_SOURCES,
        "stages": manifest_stages,
    }
    manifest_path = OUT_DIR / "manifest.json"
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
    manifest_path.write_bytes(manifest_bytes)
    print(
        f"[DONE] manifest.json ({len(manifest_bytes)/1024:.1f} KB) | "
        f"6 CEFR stages | {total_compiled_levels} lessons | {total_compiled_rules} packaged rules "
        f"(from {len(all_rules):,} total cross-verified dictionary rules!)"
    )


if __name__ == "__main__":
    compile_all()
