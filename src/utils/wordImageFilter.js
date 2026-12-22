// src/utils/wordImageFilter.js
// Smart concrete-word filter & Pixabay query sanitizer shared by client, Pages Function, and backfill script.

const NON_VISUAL_POS_RE = /\b(prep|preposition|conj|conjunction|pron|pronoun|det|determiner|art|article|interj|interjection|aux|auxiliary|modal|adv|adverb|linking|prefix|suffix)\b/i;

const FUNCTION_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet', 'for', 'of', 'in', 'on', 'at', 'to', 'by',
  'from', 'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above',
  'below', 'under', 'over', 'again', 'further', 'then', 'once', 'here', 'there', 'when', 'where', 'why',
  'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'not', 'only',
  'own', 'same', 'than', 'too', 'very', 'can', 'will', 'just', 'should', 'could', 'would', 'may', 'might',
  'must', 'shall', 'ought', 'need', 'dare', 'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'having', 'doing', 'i', 'me', 'my', 'myself', 'we', 'our',
  'ours', 'ourselves', 'you', 'your', 'yours', 'yourself', 'yourselves', 'he', 'him', 'his', 'himself',
  'she', 'her', 'hers', 'herself', 'it', 'its', 'itself', 'they', 'them', 'their', 'theirs', 'themselves',
  'what', 'which', 'who', 'whom', 'whose', 'this', 'that', 'these', 'those', 'if', 'else', 'because',
  'as', 'until', 'while', 'although', 'though', 'even', 'unless', 'since', 'whereas', 'whereby', 'whether',
  'however', 'moreover', 'furthermore', 'nevertheless', 'nonetheless', 'therefore', 'thus', 'hence',
  'consequently', 'accordingly', 'meanwhile', 'otherwise', 'instead', 'besides', 'indeed', 'anyhow',
  'anyway', 'almost', 'already', 'also', 'always', 'never', 'ever', 'often', 'seldom', 'rarely', 'sometimes',
  'usually', 'perhaps', 'maybe', 'probably', 'possibly', 'certainly', 'definitely', 'surely', 'truly',
  'really', 'quite', 'rather', 'somewhat', 'enough', 'neither', 'either', 'none', 'nothing', 'nobody',
  'nowhere', 'someone', 'somebody', 'something', 'somewhere', 'anyone', 'anybody', 'anything', 'anywhere',
  'everyone', 'everybody', 'everything', 'everywhere', 'many', 'much', 'several', 'various', 'certain',
  'despite', 'throughout', 'towards', 'toward', 'upon', 'onto', 'within', 'without', 'along', 'among',
  'amongst', 'around', 'beside', 'beyond', 'except', 'inside', 'outside', 'past', 'per', 'plus', 'regarding',
  'concerning', 'via', 'versus', 'worth', 'unlike', 'near', 'next', 'off', 'out', 'up', 'down', 'away',
  'back', 'still', 'yet', 'soon', 'now', 'ago', 'elsewhere', 'forward', 'backward', 'abroad', 'apart',
  'ahead', 'alongside', 'altogether', 'anytime', 'anywhere', 'beforehand', 'hereafter', 'thereby',
  'therein', 'thereof', 'thereto', 'wherein', 'whereof', 'whichever', 'whoever', 'whomever', 'whatever',
  'whenever', 'wherever', 'whereas', 'albeit', 'lest', 'provided', 'assuming', 'supposing', 'notwithstanding',
  'abstract', 'concept', 'theory', 'principle', 'aspect', 'factor', 'element', 'feature', 'quality',
  'quantity', 'extent', 'degree', 'manner', 'means', 'method', 'way', 'reason', 'cause', 'effect', 'result',
  'purpose', 'aim', 'goal', 'sense', 'meaning', 'value', 'worth', 'status', 'state', 'condition', 'situation',
  'circumstance', 'context', 'issue', 'matter', 'affair', 'case', 'instance', 'example', 'type', 'kind',
  'sort', 'category', 'form', 'version', 'option', 'choice', 'alternative', 'possibility', 'probability',
  'likelihood', 'chance', 'opportunity', 'potential', 'tendency', 'trend', 'pattern', 'process', 'procedure',
  'system', 'structure', 'framework', 'basis', 'foundation', 'criterion', 'criteria', 'standard', 'norm',
  'rule', 'regulation', 'policy', 'strategy', 'approach', 'perspective', 'viewpoint', 'attitude', 'opinion',
  'belief', 'assumption', 'hypothesis', 'notion', 'idea', 'thought', 'mind', 'memory', 'attention', 'focus',
  'effort', 'attempt', 'ability', 'capability', 'capacity', 'skill', 'talent', 'experience', 'knowledge',
  'wisdom', 'intelligence', 'awareness', 'consciousness', 'perception', 'impression', 'feeling', 'emotion',
  'mood', 'desire', 'wish', 'hope', 'fear', 'doubt', 'trust', 'faith', 'luck', 'fate', 'destiny', 'truth',
  'fact', 'reality', 'illusion', 'mystery', 'secret', 'rumor', 'rumour', 'advantage', 'disadvantage',
  'benefit', 'drawback', 'merit', 'flaw', 'defect', 'fault', 'mistake', 'error', 'problem', 'difficulty',
  'trouble', 'challenge', 'obstacle', 'barrier', 'crisis', 'dilemma', 'conflict', 'dispute', 'controversy',
  'debate', 'argument', 'discussion', 'conversation', 'dialogue', 'speech', 'remark', 'comment', 'statement',
  'claim', 'proposal', 'suggestion', 'recommendation', 'advice', 'tip', 'clue', 'hint', 'evidence', 'proof',
  'confirm', 'deny', 'refuse', 'reject', 'accept', 'agree', 'disagree', 'approve', 'disapprove', 'allow',
  'permit', 'forbid', 'prohibit', 'prevent', 'avoid', 'escape', 'ensure', 'guarantee', 'require', 'demand',
  'insist', 'request', 'suggest', 'recommend', 'propose', 'advise', 'persuade', 'convince', 'encourage',
  'discourage', 'remind', 'warn', 'inform', 'notify', 'mention', 'refer', 'relate', 'belong', 'consist',
  'contain', 'include', 'involve', 'comprise', 'exist', 'occur', 'happen', 'appear', 'seem', 'become',
  'remain', 'stay', 'continue', 'last', 'endure', 'persist', 'cease', 'quit', 'stop', 'begin', 'start',
  'commence', 'resume', 'proceed', 'advance', 'progress', 'develop', 'evolve', 'emerge', 'arise', 'result',
  'lead', 'cause', 'enable', 'allow', 'force', 'compel', 'oblige', 'tend', 'intend', 'mean', 'expect',
  'anticipate', 'predict', 'assume', 'suppose', 'presume', 'suspect', 'doubt', 'wonder', 'realize',
  'recognise', 'recognize', 'notice', 'observe', 'perceive', 'understand', 'comprehend', 'grasp', 'know',
  'remember', 'recall', 'forget', 'believe', 'think', 'consider', 'regard', 'view', 'judge', 'evaluate',
  'assess', 'estimate', 'appreciate', 'value', 'respect', 'admire', 'prefer', 'deserve', 'merit', 'lack',
  'need', 'require', 'depend', 'rely', 'matter', 'differ', 'vary', 'compare', 'contrast', 'distinguish',
  'determine', 'decide', 'choose', 'select', 'opt', 'resolve', 'settle', 'confirm', 'verify', 'prove',
  'demonstrate', 'indicate', 'imply', 'suggest', 'reveal', 'reflect', 'represent', 'symbolize', 'signify',
]);

const CONCRETE_LY_ALLOWLIST = new Set([
  'butterfly', 'dragonfly', 'firefly', 'housefly', 'fly', 'family', 'belly', 'jelly', 'lily',
  'alley', 'valley', 'trolley', 'bully', 'rally', 'holly', 'jolly', 'dolly', 'folly', 'gully',
  'italy', 'july', 'assembly', 'supply', 'reply', 'ally', 'chili', 'chilly', 'curly',
]);

const CONCRETE_ABSTRACT_SUFFIX_ALLOWLIST = new Set([
  'station', 'nation', 'ocean', 'mountain', 'fountain', 'apartment', 'monument', 'instrument',
  'document', 'ornament', 'garment', 'pavement', 'basement', 'tournament', 'potion', 'lotion',
  'carnation', 'mansion', 'television', 'explosion', 'cushion', 'fashion', 'plantation', 'canyon',
  'onion', 'lion', 'scorpion', 'pigeon', 'surgeon', 'dungeon', 'balloon', 'cartoon', 'typhoon',
  'monsoon', 'lagoon', 'cocoon', 'racoon', 'raccoon', 'spoon', 'moon', 'noon', 'salon', 'melon',
  'lemon', 'dragon', 'wagon', 'ribbon', 'button', 'cotton', 'mutton', 'skeleton', 'marathon',
  'princess', 'waitress', 'actress', 'mattress', 'fortress', 'dress', 'chess', 'compass', 'grass',
  'glass', 'class', 'brass', 'moss', 'cross', 'boss', 'business', 'fitness', 'wilderness',
  'city', 'university', 'electricity', 'gravity', 'cavity', 'community', 'celebrity', 'charity',
  'championship', 'spaceship', 'warship', 'cruise ship', 'ship', 'friendship', 'neighborhood',
  'neighbourhood', 'childhood', 'ambulance', 'entrance', 'fence', 'palace', 'necklace', 'fireplace',
  'workplace', 'surface', 'office', 'police', 'ice', 'rice', 'spice', 'juice', 'slice', 'mice',
  'dice', 'science', 'audience', 'conference', 'telescope', 'microscope', 'biology', 'geology',
  'archaeology', 'astronomy', 'equipment', 'department', 'government', 'parliament', 'restaurant',
  'elephant', 'plant', 'ant', 'giant', 'merchant', 'servant', 'peasant', 'infant', 'tenant',
  'continent', 'president', 'student', 'accident', 'incident', 'ingredient', 'continent', 'tent',
  'cement', 'dent', 'vent', 'scent', 'present', 'crescent', 'serpent', 'rodent', 'trident',
]);

const ABSTRACT_SUFFIX_RE = /(ness|ity|ism|ology|ship|hood|ance|ence|tion|sion|ment|tude|logy|cracy|phobia)$/i;

const PLACEHOLDER_RE = /\b(sb|sth|somebody|something|someone|oneself|one's)\b|\.\.\.|\/|=/i;

export function cleanWordForImage(rawWord) {
  let s = String(rawWord || '').normalize('NFKC').trim();
  if (!s) return '';
  // Strip trailing/inline POS annotations like "(n)", "(v phr)", "(adj)", "[C]"
  s = s.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  // Normalize apostrophes and keep only English letters, digits, spaces, hyphens
  s = s.replace(/[\u2018\u2019]/g, "'").replace(/[^A-Za-z0-9\s'-]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  // Strip leading "to " on infinitive verbs ("to swim" -> "swim")
  s = s.replace(/^to\s+/i, '').trim();
  return s;
}

export function normalizeWordImageKey(rawWord) {
  return cleanWordForImage(rawWord).toLowerCase();
}

export function slugifyWordKey(wordKey) {
  return String(wordKey || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Determine whether an English word/phrase is concrete enough to deserve a real photo illustration.
 * Returns { visualizable, key, slug, query, reason }.
 */
export function evaluateVisualizability(rawWord, rawPos = '') {
  const raw = String(rawWord || '').trim();
  const key = normalizeWordImageKey(raw);
  const slug = slugifyWordKey(key);

  if (!key || !slug || key.length < 3) {
    return { visualizable: false, key, slug, query: '', reason: 'too_short' };
  }

  if (PLACEHOLDER_RE.test(raw)) {
    return { visualizable: false, key, slug, query: '', reason: 'idiom_placeholder' };
  }

  const posClean = String(rawPos || '').trim();
  if (posClean && NON_VISUAL_POS_RE.test(posClean)) {
    return { visualizable: false, key, slug, query: '', reason: 'non_visual_pos' };
  }

  const tokens = key.split(/\s+/).filter(Boolean);
  if (tokens.length > 3) {
    return { visualizable: false, key, slug, query: '', reason: 'too_many_words' };
  }

  if (tokens.length === 1) {
    const single = tokens[0];
    if (FUNCTION_STOPWORDS.has(single)) {
      return { visualizable: false, key, slug, query: '', reason: 'stopword_or_abstract' };
    }
    if (single.endsWith('ly') && single.length >= 5 && !CONCRETE_LY_ALLOWLIST.has(single)) {
      return { visualizable: false, key, slug, query: '', reason: 'adverb_ly' };
    }
    if (ABSTRACT_SUFFIX_RE.test(single) && !CONCRETE_ABSTRACT_SUFFIX_ALLOWLIST.has(single)) {
      return { visualizable: false, key, slug, query: '', reason: 'abstract_suffix' };
    }
  } else {
    // Multi-word phrase: reject if ALL tokens are stopwords or abstract
    const hasConcreteToken = tokens.some(
      (t) =>
        t.length >= 3 &&
        !FUNCTION_STOPWORDS.has(t) &&
        !(t.endsWith('ly') && !CONCRETE_LY_ALLOWLIST.has(t)) &&
        (!ABSTRACT_SUFFIX_RE.test(t) || CONCRETE_ABSTRACT_SUFFIX_ALLOWLIST.has(t))
    );
    if (!hasConcreteToken) {
      return { visualizable: false, key, slug, query: '', reason: 'abstract_phrase' };
    }
  }

  return {
    visualizable: true,
    key,
    slug,
    query: key.slice(0, 96),
    reason: 'concrete',
  };
}
