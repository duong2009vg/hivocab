(() => {
  const APP_URL          = 'https://hivocab.site';
  const MAX_SELECT_LEN   = 1200;
  const FAB_PREF_KEY     = 'hivocab_fab_enabled';
  const VIETNAMESE_RE    = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
  const IS_TOP_FRAME     = (() => { try { return window === window.top; } catch (_) { return false; } })();

  let fab              = null;
  let panel            = null;
  let current          = null;
  let requestId        = 0;
  let activePort       = null;
  let activeLookupSeq  = 0;
  let fabEnabled       = true;
  let lastFabAt        = 0;
  let lastFabScrollY   = 0;
  let lastPointerX     = 0;
  let lastPointerY     = 0;
  let selChangeTimer   = null;

  const lookupCache = new Map();

  // Load floating FAB preference
  try {
    chrome.storage.local.get(FAB_PREF_KEY, (data) => {
      if (typeof data?.[FAB_PREF_KEY] === 'boolean') fabEnabled = data[FAB_PREF_KEY];
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes?.[FAB_PREF_KEY]) {
        fabEnabled = Boolean(changes[FAB_PREF_KEY].newValue);
        if (!fabEnabled) removeFab();
      }
    });
  } catch (_) {}

  const host = document.createElement('div');
  host.id = 'hi-vocab-clipper-root';
  const shadow = host.attachShadow({ mode: 'closed' });
  const root = document.createElement('div');
  root.className = 'hi-vocab-shadow-mount';
  shadow.appendChild(root);

  function ensureRoot() {
    const targetParent = document.documentElement || document.body;
    if (targetParent && !host.isConnected) {
      targetParent.appendChild(host);
    }
  }
  ensureRoot();

  // Load extension stylesheet into Shadow DOM so website CSS can never hide or break the FAB/panel
  (async () => {
    try {
      const cssRes = await fetch(chrome.runtime.getURL('content.css'));
      if (cssRes.ok) {
        const styleEl = document.createElement('style');
        styleEl.textContent = await cssRes.text();
        shadow.prepend(styleEl);
        return;
      }
    } catch (_) {}
    const linkEl = document.createElement('link');
    linkEl.rel = 'stylesheet';
    linkEl.href = chrome.runtime.getURL('content.css');
    shadow.prepend(linkEl);
  })();

  function isInsideClipper(event) {
    if (!event) return false;
    try {
      if (typeof event.composedPath === 'function' && event.composedPath().includes(host)) return true;
    } catch (_) {}
    return Boolean(event.target && (host.contains(event.target) || shadow.contains(event.target)));
  }

  // ── Auth sync ─────────────────────────────────────────────────────────────
  function isHiVocabHost() {
    const p = window.location.protocol;
    const h = window.location.hostname.toLowerCase();
    return p === 'https:' && (h === 'hivocab.site' || h.endsWith('.hivocab.site'));
  }

  let _lastSentToken = null;

  function syncAuthToken(directSession = null) {
    try {
      let session = directSession;
      if (!session) {
        const sbKey = 'sb-swehdtrqjyklmsefkjdf-auth-token';
        const raw   = localStorage.getItem(sbKey);
        const parsed = raw ? JSON.parse(raw) : null;
        session = parsed?.access_token ? {
          access_token:  parsed.access_token,
          refresh_token: parsed.refresh_token || null,
          expires_at:    parsed.expires_at    || null,
        } : null;
      }

      const currentToken = session?.access_token || null;
      if (currentToken !== _lastSentToken) {
        _lastSentToken = currentToken;
        chrome.runtime.sendMessage({ type: 'store-auth-token', session }, () => {
          void chrome.runtime.lastError;
        });
      }
    } catch (_) {}
  }

  if (IS_TOP_FRAME && isHiVocabHost()) {
    syncAuthToken();
    const _tokenInterval = setInterval(() => syncAuthToken(), 1500);
    window.addEventListener('beforeunload', () => clearInterval(_tokenInterval));

    window.addEventListener('storage', e => {
      if (e.key?.startsWith('sb-') && e.key?.endsWith('-auth-token')) syncAuthToken();
    });

    window.addEventListener('message', e => {
      if (e.source !== window || e.origin !== window.location.origin || e.origin === 'null') return;
      if (e.data?.source === 'hi-vocab-app' && e.data?.action === 'auth-state-change') {
        syncAuthToken(e.data.session);
      }
      if (e.data?.source === 'hi-vocab-app' && e.data?.action === 'topics-updated') {
        invalidateTopicsCache();
        send('topics-updated').catch(() => {});
      }
    });

    window.addEventListener('hi:topics-updated', () => {
      invalidateTopicsCache();
      send('topics-updated').catch(() => {});
    });
  }

  // ── Utility ───────────────────────────────────────────────────────────────
  function send(type, payload = {}) {
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage(
          { type, requestId: `clip-${Date.now()}-${++requestId}`, payload },
          res => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(res);
          }
        );
      } catch (err) {
        resolve({ ok: false, error: err?.message || 'Extension disconnected' });
      }
    });
  }

  function abortActiveLookup() {
    activeLookupSeq += 1;
    if (activePort) {
      try { activePort.disconnect(); } catch (_) {}
      activePort = null;
    }
  }

  function removeFab()  { fab?.remove();   fab   = null; }
  function closePanel() { abortActiveLookup(); panel?.remove(); panel = null; }
  function esc(v) {
    return String(v || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function classifyQuick(rawText) {
    const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, MAX_SELECT_LEN);
    const words = text.split(/\s+/).filter(Boolean);
    const isVietnamese = VIETNAMESE_RE.test(text);
    const hasSentencePunct = /[.!?;:,\n()[\]""«»]/.test(text);
    const isSentence =
      isVietnamese ||
      words.length >= 4 ||
      text.length > 42 ||
      (hasSentencePunct && (words.length >= 2 || text.length > 22));
    return { mode: isSentence ? 'sentence' : 'word', text, isVietnamese };
  }

  function isEnglishExample(value) {
    const t = String(value || '').trim();
    if (!t || !/[a-z]/i.test(t)) return false;
    if (VIETNAMESE_RE.test(t)) return false;
    if (/\b(và|là|của|cho|trong|một|những|các|được|không|với|khi|từ|người|này|đó)\b/i.test(t)) return false;
    return true;
  }

  function sourceLabel(src, fromCache) {
    if (fromCache) return '⚡ Đã lưu đệm';
    if (src === 'database') return 'Từ điển 70k';
    if (src === 'groq' || src === 'deepseek_ai' || src === 'ckey_deepseek' || src === 'ai' || src === 'cloudflare_kv') return '✨ AI';
    if (src === 'deepl') return 'DeepL';
    if (src === 'google') return 'Dịch nhanh';
    if (src === 'mymemory') return 'Dự phòng';
    return '';
  }

  // ── Audio ─────────────────────────────────────────────────────────────────
  function speakWord(word, audioEl, audioUrl, lang = 'en-US') {
    if (!word) return;
    if (audioEl && lang === 'en-US') {
      audioEl.currentTime = 0;
      audioEl.play().catch(() => speakTTS(word, lang));
      return;
    }
    if (audioUrl && lang === 'en-US') {
      new Audio(audioUrl).play().catch(() => speakTTS(word, lang));
      return;
    }
    speakTTS(word, lang);
  }

  function speakTTS(text, lang = 'en-US') {
    if (!window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 400));
    utter.lang  = lang;
    utter.rate  = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const prefix = lang.slice(0, 2);
    const voice  = voices.find(v => v.lang === lang && !v.localService)
                || voices.find(v => v.lang === lang)
                || voices.find(v => v.lang.startsWith(prefix));
    if (voice) utter.voice = voice;
    window.speechSynthesis.speak(utter);
  }

  // ── Load topics & folders map ─────────────────────────────────────────────
  let cachedTopics     = null;
  let cachedFoldersMap = null;
  let cachedTopicsTime = 0;
  const TOPICS_CACHE_TTL = 30000;

  function invalidateTopicsCache() {
    cachedTopics     = null;
    cachedFoldersMap = null;
    cachedTopicsTime = 0;
  }

  async function getTopicsData(force = false) {
    const isFresh = cachedTopics && cachedFoldersMap && (Date.now() - cachedTopicsTime < TOPICS_CACHE_TTL);
    if (!force && isFresh) {
      return { topics: cachedTopics, foldersMap: cachedFoldersMap };
    }
    const response = await send('get-app-topics');
    if (!response?.ok) {
      throw new Error(response?.error || 'Chưa đăng nhập. Vui lòng đăng nhập để lưu từ.');
    }
    const topics = response.data || [];
    const foldersMap = {};
    topics.forEach(t => {
      const folder = (t.category || 'Từ vựng của tôi').trim();
      if (!foldersMap[folder]) foldersMap[folder] = [];
      foldersMap[folder].push(t);
    });
    cachedTopics     = topics;
    cachedFoldersMap = foldersMap;
    cachedTopicsTime = Date.now();
    return { topics, foldersMap };
  }

  async function generateExample(term, isPhrase) {
    try {
      const res = await send('generate-example', { term, isPhrase: !!isPhrase });
      return (res?.ok && res?.sentence) ? res.sentence : null;
    } catch (_) {
      return null;
    }
  }

  // ── Progressive Streaming Lookup over Port (350-600ms first paint!) ───────
  function attachAudioEl(data) {
    if (!data || !data.audioUrl || data.audioEl) return data;
    try {
      const audio = new Audio(data.audioUrl);
      audio.preload = 'auto';
      data.audioEl = audio;
    } catch (_) {}
    return data;
  }

  function startStreamingLookup(term, seq, onPartial, onDone) {
    if (activePort) {
      try { activePort.disconnect(); } catch (_) {}
      activePort = null;
    }

    let port = null;
    try {
      port = chrome.runtime.connect({ name: 'lookup-stream' });
    } catch (_) {
      // Fallback to one-shot message if port connect fails
      send('lookup-word', { term, origin: 'selection' }).then((res) => {
        if (seq !== activeLookupSeq) return;
        onDone(res?.data || null, res?.error);
      });
      return;
    }

    activePort = port;
    const reqId = `stream-${Date.now()}-${++requestId}`;
    let finished = false;

    port.onMessage.addListener((msg) => {
      if (seq !== activeLookupSeq || msg?.requestId !== reqId) return;
      if (msg.type === 'partial' && msg.data) {
        onPartial(attachAudioEl(msg.data));
      } else if (msg.type === 'done') {
        finished = true;
        try { port.disconnect(); } catch (_) {}
        if (activePort === port) activePort = null;
        onDone(msg.data ? attachAudioEl(msg.data) : null, msg.error);
      }
    });

    port.onDisconnect.addListener(() => {
      if (activePort === port) activePort = null;
      if (!finished && seq === activeLookupSeq) {
        // One-shot fallback if SW restarted mid-stream
        send('lookup-word', { term, origin: 'selection' }).then((res) => {
          if (seq !== activeLookupSeq) return;
          onDone(res?.data || null, res?.error);
        });
      }
    });

    try {
      port.postMessage({ type: 'start-lookup', requestId: reqId, term, origin: 'selection' });
    } catch (_) {
      try { port.disconnect(); } catch (__) {}
      activePort = null;
    }
  }

  // ── Smart Viewport Placement ──────────────────────────────────────────────
  function positionPanel(rect, isSentence) {
    if (!panel) return;
    const panelW = isSentence ? 376 : 336;
    const panelH = Math.min(panel.offsetHeight || (isSentence ? 280 : 250), isSentence ? 460 : 430);
    const left = Math.min(Math.max(10, rect.left), Math.max(10, window.innerWidth - panelW - 10));
    let top = rect.bottom + 12;
    if (top + panelH > window.innerHeight - 10) {
      const aboveTop = rect.top - panelH - 12;
      top = aboveTop >= 10 ? aboveTop : Math.max(10, window.innerHeight - panelH - 10);
    }
    panel.style.left = `${left}px`;
    panel.style.top  = `${top}px`;
  }

  // ── Hiện panel ─────────────────────────────────────────────────────────────
  function showPanel(rect, data, isLoading = false) {
    panel?.remove();
    panel = null;
    current = data;
    const isSentence = data.mode === 'sentence';

    panel = document.createElement('div');
    panel.className = `hi-vocab-panel${isSentence ? ' is-sentence' : ''}`;

    const badgeText = sourceLabel(data.source, data.fromCache);
    const canSaveSentence = isSentence && String(data.word || '').length <= 80;

    if (isSentence) {
      const headingLabel = data.targetLang === 'en' ? 'Dịch Việt → Anh' : 'Dịch câu nhanh';
      panel.innerHTML = `
        <div class="hi-vocab-panel-header">
          <div class="hi-vocab-header-left">
            <h3 id="hiv-word" style="font-size:15px">${esc(headingLabel)}</h3>
            <div class="hi-vocab-meta-row">
              <span id="hiv-source" class="hi-vocab-source-pill" style="${badgeText ? '' : 'display:none'}">${esc(badgeText)}</span>
            </div>
          </div>
          <div class="hi-vocab-header-right">
            <button id="hiv-audio" class="hi-vocab-audio-btn" title="Nghe đọc">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>
              </svg>
            </button>
            <button id="hiv-close" class="hi-vocab-panel-close" title="Đóng">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="hi-vocab-body-scroll">
          <div id="hiv-orig" class="hi-vocab-sentence-orig">${esc(data.word)}</div>
          <div id="hiv-meaning" class="hi-vocab-sentence-trans${isLoading && !data.meaning ? ' hi-vocab-loading-pulse' : ''}">${esc(data.meaning || 'Đang dịch...')}</div>
        </div>
        <div class="hi-vocab-actions">
          <button id="hiv-copy" class="hi-vocab-copy-btn" type="button" ${data.meaning ? '' : 'disabled'}>Sao chép bản dịch</button>
          ${canSaveSentence ? `<button id="hiv-open-save" class="hi-vocab-add" type="button" ${data.meaning ? '' : 'disabled'}>Lưu vào app</button>` : ''}
        </div>
        <div id="hiv-status" class="hi-vocab-status"></div>
        ${buildSaveModalMarkup()}
      `;
    } else {
      panel.innerHTML = `
        <div class="hi-vocab-panel-header">
          <div class="hi-vocab-header-left">
            <h3 id="hiv-word">${esc(data.word)}</h3>
            <div class="hi-vocab-meta-row">
              <span id="hiv-pos" class="hi-vocab-pos-pill" style="${data.pos ? '' : 'display:none'}">${esc(data.pos || '')}${data.cefr ? ` · ${esc(data.cefr)}` : ''}</span>
              <span id="hiv-phonetic" class="hi-vocab-muted">${esc(data.phonetic || '')}</span>
              <span id="hiv-source" class="hi-vocab-source-pill" style="${badgeText ? '' : 'display:none'}">${esc(badgeText)}</span>
            </div>
          </div>
          <div class="hi-vocab-header-right">
            <button id="hiv-audio" class="hi-vocab-audio-btn" title="Nghe phát âm">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>
              </svg>
            </button>
            <button id="hiv-close" class="hi-vocab-panel-close" title="Đóng">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="hi-vocab-body-scroll">
          <div id="hiv-meaning" class="hi-vocab-meaning${isLoading && !data.meaning ? ' hi-vocab-loading-pulse' : ''}">${esc(data.meaning || 'Đang tra nghĩa...')}</div>
          <div id="hiv-senses" class="hi-vocab-senses"></div>
          <div id="hiv-example" class="hi-vocab-example" style="${data.example ? '' : 'display:none'}">${esc(data.example || '')}</div>
        </div>
        <div class="hi-vocab-actions">
          <button id="hiv-open-save" class="hi-vocab-add" type="button" ${data.meaning ? '' : 'disabled'}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            Lưu từ vào app
          </button>
        </div>
        <div id="hiv-status" class="hi-vocab-status"></div>
        ${buildSaveModalMarkup()}
      `;
    }

    root.appendChild(panel);
    ensureRoot();
    positionPanel(rect, isSentence);
    renderSenses(data);

    const audioBtn    = panel.querySelector('#hiv-audio');
    const closeBtn    = panel.querySelector('#hiv-close');
    const copyBtn     = panel.querySelector('#hiv-copy');
    const openSaveBtn = panel.querySelector('#hiv-open-save');

    audioBtn.onclick = () => {
      if (!current) return;
      if (current.mode === 'sentence' && current.targetLang === 'en' && current.meaning) {
        speakWord(current.meaning, null, null, 'en-US');
      } else {
        speakWord(current.word, current.audioEl, current.audioUrl, 'en-US');
      }
    };
    closeBtn.onclick = () => closePanel();

    if (copyBtn) {
      copyBtn.onclick = async () => {
        if (!current?.meaning) return;
        try {
          await navigator.clipboard.writeText(current.meaning);
          copyBtn.textContent = 'Đã chép ✓';
          setTimeout(() => { if (copyBtn) copyBtn.textContent = 'Sao chép bản dịch'; }, 1500);
        } catch (_) {}
      };
    }

    wireSaveModal(panel, openSaveBtn);
  }

  function buildSaveModalMarkup() {
    return `
      <div id="hiv-modal" class="hi-vocab-modal" style="display:none">
        <div class="hi-vocab-modal-header">
          <button id="hiv-modal-back" class="hi-vocab-modal-back" type="button" style="display:none" title="Quay lại">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            <span id="hiv-modal-back-label">Thư mục</span>
          </button>
          <div class="hi-vocab-modal-title-wrap">
            <div id="hiv-modal-title" class="hi-vocab-modal-title">Chọn thư mục</div>
            <div id="hiv-modal-subtitle" class="hi-vocab-modal-subtitle">Lưu vào bộ từ vựng</div>
          </div>
          <button id="hiv-modal-refresh" class="hi-vocab-modal-refresh" type="button" title="Làm mới danh sách chủ đề">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"/>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
            </svg>
          </button>
          <button id="hiv-modal-close" class="hi-vocab-modal-close" type="button" title="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="hi-vocab-modal-body">
          <div id="hiv-step-folders">
            <div class="hi-vocab-step-hint">Thư mục của bạn (chỉ lưu vào chủ đề bạn tạo):</div>
            <div id="hiv-folder-list" class="hi-vocab-picker-list"></div>
            <button id="hiv-toggle-create" class="hi-vocab-create-toggle" type="button" style="display:none">+ Tạo thư mục / chủ đề mới</button>
            <div id="hiv-create-form" class="hi-vocab-create-form" style="display:none">
              <input id="hiv-new-folder" type="text" maxlength="60" placeholder="Tên thư mục (mặc định: Từ vựng của tôi)" />
              <input id="hiv-new-topic" type="text" maxlength="80" placeholder="Tên chủ đề mới (vd: Từ vựng đọc báo)" />
              <div class="hi-vocab-create-actions">
                <button id="hiv-create-cancel" class="hi-vocab-create-cancel" type="button">Hủy</button>
                <button id="hiv-create-submit" class="hi-vocab-create-submit" type="button">Tạo &amp; Chọn</button>
              </div>
            </div>
          </div>
          <div id="hiv-step-topics" style="display:none">
            <div class="hi-vocab-step-hint" id="hiv-topic-step-hint">Chọn chủ đề:</div>
            <div id="hiv-topic-list" class="hi-vocab-picker-list"></div>
          </div>
          <div id="hiv-step-tests" style="display:none">
            <div class="hi-vocab-step-hint" id="hiv-test-step-hint">Chọn bài test:</div>
            <div id="hiv-test-list" class="hi-vocab-picker-list"></div>
          </div>
          <div id="hiv-step-passages" style="display:none">
            <div class="hi-vocab-step-hint" id="hiv-passage-step-hint">Chọn passage để lưu từ:</div>
            <div id="hiv-passage-list" class="hi-vocab-picker-list"></div>
          </div>
        </div>
        <div id="hiv-modal-status" class="hi-vocab-modal-status" style="display:none"></div>
      </div>`;
  }

  function wireSaveModal(panelEl, openSaveBtn) {
    if (!openSaveBtn) return;
    const modalEl         = panelEl.querySelector('#hiv-modal');
    const modalBackBtn    = panelEl.querySelector('#hiv-modal-back');
    const modalBackLabel  = panelEl.querySelector('#hiv-modal-back-label');
    const modalRefreshBtn = panelEl.querySelector('#hiv-modal-refresh');
    const modalCloseBtn   = panelEl.querySelector('#hiv-modal-close');
    const modalTitle      = panelEl.querySelector('#hiv-modal-title');
    const modalSubtitle   = panelEl.querySelector('#hiv-modal-subtitle');
    const stepFolders     = panelEl.querySelector('#hiv-step-folders');
    const stepTopics      = panelEl.querySelector('#hiv-step-topics');
    const stepTests       = panelEl.querySelector('#hiv-step-tests');
    const stepPassages    = panelEl.querySelector('#hiv-step-passages');
    const folderListEl    = panelEl.querySelector('#hiv-folder-list');
    const toggleCreateBtn = panelEl.querySelector('#hiv-toggle-create');
    const createFormEl    = panelEl.querySelector('#hiv-create-form');
    const newFolderInput  = panelEl.querySelector('#hiv-new-folder');
    const newTopicInput   = panelEl.querySelector('#hiv-new-topic');
    const createSubmitBtn = panelEl.querySelector('#hiv-create-submit');
    const createCancelBtn = panelEl.querySelector('#hiv-create-cancel');
    const topicListEl     = panelEl.querySelector('#hiv-topic-list');
    const testListEl      = panelEl.querySelector('#hiv-test-list');
    const passageListEl   = panelEl.querySelector('#hiv-passage-list');
    const modalStatus     = panelEl.querySelector('#hiv-modal-status');

    let currentStep       = 'folder';
    let currentFolder     = null;
    let currentTopic      = null;
    const topicTestsCache = new Map();

    // Prefetch topics in background if user already logged in
    getTopicsData().catch(() => {});

    modalCloseBtn.onclick = () => {
      modalEl.style.display = 'none';
      modalStatus.style.display = 'none';
    };

    if (modalRefreshBtn) {
      modalRefreshBtn.onclick = async () => {
        modalRefreshBtn.classList.add('is-refreshing');
        invalidateTopicsCache();
        try {
          await getTopicsData(true);
          if (currentStep === 'topic' && currentFolder) selectFolder(currentFolder);
          else renderFolderStep();
        } catch (err) {
          modalStatus.style.display = 'block';
          modalStatus.style.color = '#BF4D2C';
          modalStatus.textContent = err?.message || 'Không thể làm mới danh sách.';
        } finally {
          setTimeout(() => modalRefreshBtn.classList.remove('is-refreshing'), 400);
        }
      };
    }

    modalBackBtn.onclick = () => {
      if (currentStep === 'passage') {
        const tests = topicTestsCache.get(currentTopic?.id) || [];
        renderTestStep(currentTopic, tests);
      } else if (currentStep === 'test') {
        selectFolder(currentFolder);
      } else {
        renderFolderStep();
      }
    };

    function openCreateForm(prefillFolder = '') {
      if (!createFormEl) return;
      createFormEl.style.display = 'grid';
      if (toggleCreateBtn) toggleCreateBtn.style.display = 'none';
      if (newFolderInput && !newFolderInput.value) newFolderInput.value = prefillFolder || 'Từ vựng của tôi';
      if (newTopicInput) newTopicInput.focus();
    }

    function closeCreateForm() {
      if (!createFormEl) return;
      createFormEl.style.display = 'none';
      if (toggleCreateBtn && cachedFoldersMap) toggleCreateBtn.style.display = 'flex';
    }

    if (toggleCreateBtn) toggleCreateBtn.onclick = () => openCreateForm(currentFolder || '');
    if (createCancelBtn) createCancelBtn.onclick = () => closeCreateForm();
    if (createSubmitBtn) {
      createSubmitBtn.onclick = async () => {
        const category = String(newFolderInput?.value || '').trim() || 'Từ vựng của tôi';
        const name = String(newTopicInput?.value || '').trim();
        if (!name) {
          modalStatus.style.display = 'block';
          modalStatus.style.color = '#BF4D2C';
          modalStatus.textContent = 'Vui lòng nhập tên chủ đề mới.';
          newTopicInput?.focus();
          return;
        }
        createSubmitBtn.disabled = true;
        createSubmitBtn.textContent = 'Đang tạo...';
        modalStatus.style.display = 'block';
        modalStatus.style.color = '#4D6B53';
        modalStatus.textContent = 'Đang tạo chủ đề cá nhân...';
        const res = await send('create-app-topic', { name, category });
        createSubmitBtn.disabled = false;
        createSubmitBtn.textContent = 'Tạo & Chọn';
        if (!res?.ok || !res.topic) {
          modalStatus.style.color = '#BF4D2C';
          modalStatus.textContent = res?.error || 'Không tạo được chủ đề mới.';
          return;
        }
        if (newTopicInput) newTopicInput.value = '';
        invalidateTopicsCache();
        await getTopicsData(true).catch(() => {});
        closeCreateForm();
        modalStatus.style.display = 'none';
        selectTopic({ id: res.topic.id, name: res.topic.name });
      };
    }

    function renderFolderStep() {
      currentStep = 'folder';
      currentFolder = null;
      currentTopic = null;

      modalBackBtn.style.display = 'none';
      modalTitle.textContent     = 'Thư mục của bạn';
      modalSubtitle.textContent  = current?.word ? `Lưu từ: "${current.word}"` : 'Lưu vào bộ từ vựng cá nhân';
      stepFolders.style.display  = 'block';
      stepTopics.style.display   = 'none';
      stepTests.style.display    = 'none';
      stepPassages.style.display = 'none';
      modalStatus.style.display  = 'none';
      closeCreateForm();

      if (!cachedFoldersMap) {
        if (toggleCreateBtn) toggleCreateBtn.style.display = 'none';
        folderListEl.innerHTML = '<div class="hi-vocab-loading">Đang tải thư mục của bạn...</div>';
        getTopicsData().then(() => renderFolderStep()).catch(err => {
          folderListEl.innerHTML = `<div class="hi-vocab-error">${esc(err.message)}</div>`;
          if (err.message.includes('đăng nhập')) {
            folderListEl.innerHTML += `<div style="margin-top:8px;text-align:center"><a href="${APP_URL}/#login" target="_blank" style="color:#D95D39;font-weight:800;text-decoration:underline">Mở HiVocab để đăng nhập</a></div>`;
          }
        });
        return;
      }

      if (toggleCreateBtn) toggleCreateBtn.style.display = 'flex';
      const folderNames = Object.keys(cachedFoldersMap).sort((a, b) => a.localeCompare(b, 'vi'));

      if (!folderNames.length) {
        folderListEl.innerHTML = `
          <div class="hi-vocab-empty-topics">
            <strong>Bạn chưa có thư mục/chủ đề riêng nào</strong>
            Bộ từ gốc của app được bảo vệ không cho chỉnh sửa trực tiếp. Hãy tạo chủ đề của riêng bạn để bắt đầu lưu từ nhé!
          </div>`;
        return;
      }

      folderListEl.innerHTML = folderNames.map(f => `
        <button type="button" class="hi-vocab-picker-item" data-folder="${esc(f)}">
          <div class="hi-vocab-picker-left">
            <span class="hi-vocab-picker-icon">📁</span>
            <span class="hi-vocab-picker-name">${esc(f)}</span>
          </div>
          <span class="hi-vocab-picker-badge">${cachedFoldersMap[f].length} chủ đề ›</span>
        </button>
      `).join('');

      folderListEl.querySelectorAll('.hi-vocab-picker-item').forEach(btn => {
        btn.onclick = () => selectFolder(btn.dataset.folder);
      });
    }

    function selectFolder(folderName) {
      currentStep = 'topic';
      currentFolder = folderName;
      currentTopic = null;

      modalBackBtn.style.display = 'inline-flex';
      if (modalBackLabel) modalBackLabel.textContent = 'Thư mục';
      modalTitle.textContent     = folderName;
      modalSubtitle.textContent  = 'Chọn chủ đề';
      stepFolders.style.display  = 'none';
      stepTopics.style.display   = 'block';
      stepTests.style.display    = 'none';
      stepPassages.style.display = 'none';
      modalStatus.style.display  = 'none';

      const topicsInFolder = cachedFoldersMap?.[folderName] || [];
      if (!topicsInFolder.length) {
        topicListEl.innerHTML = '<div class="hi-vocab-loading">Thư mục này chưa có chủ đề</div>';
        return;
      }

      topicListEl.innerHTML = topicsInFolder.map((t, idx) => `
        <button type="button" class="hi-vocab-picker-item" data-topic-idx="${idx}">
          <div class="hi-vocab-picker-left">
            <span class="hi-vocab-picker-icon">📖</span>
            <span class="hi-vocab-picker-name">${esc(t.name)}</span>
          </div>
          <span class="hi-vocab-picker-badge">Chọn ›</span>
        </button>
      `).join('');

      topicListEl.querySelectorAll('.hi-vocab-picker-item').forEach((btn, idx) => {
        const topicObj = topicsInFolder[idx];
        btn.onclick = () => { if (topicObj) selectTopic({ id: topicObj.id, name: topicObj.name }); };
      });
    }

    async function selectTopic(topic) {
      currentTopic = topic;
      modalStatus.style.display = 'block';
      modalStatus.style.color   = '#4D6B53';
      modalStatus.textContent   = 'Đang kiểm tra cấu trúc đề thi...';

      const topicBtns = topicListEl.querySelectorAll('.hi-vocab-picker-item');
      topicBtns.forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.6'; });

      let tests = topicTestsCache.get(topic.id);
      if (tests === undefined) {
        try {
          const res = await send('get-topic-tests', { topicId: topic.id });
          tests = (res?.ok && res.data?.hasTests) ? (res.data.tests || []) : [];
        } catch (_) {
          tests = [];
        }
        topicTestsCache.set(topic.id, tests);
      }

      topicBtns.forEach(b => { b.style.pointerEvents = ''; b.style.opacity = ''; });
      modalStatus.style.display = 'none';

      if (tests && tests.length > 0) renderTestStep(topic, tests);
      else saveWordToTopic(topic.id, topic.name, null);
    }

    function renderTestStep(topic, tests) {
      currentStep = 'test';
      modalBackBtn.style.display = 'inline-flex';
      if (modalBackLabel) modalBackLabel.textContent = 'Chủ đề';
      modalTitle.textContent     = topic.name;
      modalSubtitle.textContent  = 'Chọn bài Test';
      stepFolders.style.display  = 'none';
      stepTopics.style.display   = 'none';
      stepTests.style.display    = 'block';
      stepPassages.style.display = 'none';
      modalStatus.style.display  = 'none';

      testListEl.innerHTML = tests.map((t, idx) => `
        <button type="button" class="hi-vocab-picker-item" data-test-idx="${idx}">
          <div class="hi-vocab-picker-left">
            <span class="hi-vocab-picker-icon">📝</span>
            <span class="hi-vocab-picker-name">${esc(t.name)}</span>
          </div>
          <span class="hi-vocab-picker-badge">${(t.passages || []).length} passage ›</span>
        </button>
      `).join('');

      testListEl.querySelectorAll('.hi-vocab-picker-item').forEach((btn, idx) => {
        btn.onclick = () => renderPassageStep(tests[idx]);
      });
    }

    function renderPassageStep(test) {
      if (!test) return;
      currentStep = 'passage';
      modalBackBtn.style.display = 'inline-flex';
      if (modalBackLabel) modalBackLabel.textContent = 'Test';
      modalTitle.textContent     = `${currentTopic.name} · ${test.name}`;
      modalSubtitle.textContent  = 'Chọn passage để lưu từ';
      stepFolders.style.display  = 'none';
      stepTopics.style.display   = 'none';
      stepTests.style.display    = 'none';
      stepPassages.style.display = 'block';
      modalStatus.style.display  = 'none';

      const passages = test.passages || [];
      if (!passages.length) {
        passageListEl.innerHTML = '<div class="hi-vocab-loading">Bài test này chưa có passage nào</div>';
        return;
      }

      passageListEl.innerHTML = passages.map((p, idx) => `
        <button type="button" class="hi-vocab-picker-item" data-passage-idx="${idx}">
          <div class="hi-vocab-picker-left">
            <span class="hi-vocab-picker-icon">📄</span>
            <span class="hi-vocab-picker-name">${esc(p.title || `Passage ${p.passageNumber}`)}</span>
          </div>
          <span class="hi-vocab-save-badge">+ Lưu</span>
        </button>
      `).join('');

      passageListEl.querySelectorAll('.hi-vocab-picker-item').forEach((btn, idx) => {
        const p = passages[idx];
        btn.onclick = () => {
          if (p) saveWordToTopic(currentTopic.id, currentTopic.name, p.id, p.title || `Passage ${p.passageNumber}`, test.name);
        };
      });
    }

    async function saveWordToTopic(topicId, topicName, passageId = null, passageTitle = null, testName = null) {
      if (!current || !topicId) return;
      const targetLabel = passageTitle ? `${topicName} · ${testName} · ${passageTitle}` : topicName;
      modalStatus.style.display = 'block';
      modalStatus.style.color   = '#4D6B53';
      modalStatus.textContent   = `Đang lưu vào "${targetLabel}"...`;

      const allBtns = modalEl.querySelectorAll('.hi-vocab-picker-item');
      allBtns.forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.6'; });

      const payload = {
        topicId,
        word:            current.word,
        phonetic:        current.phonetic || '',
        meaning:         current.meaning,
        exampleSentence: current.example || '',
      };
      if (passageId) payload.passageId = passageId;

      const response = await send('add-to-app', payload);
      if (response?.ok) {
        showSuccessAnimation(current.word, targetLabel, () => closePanel());
      } else {
        allBtns.forEach(b => { b.style.pointerEvents = ''; b.style.opacity = ''; });
        modalStatus.style.color = '#BF4D2C';
        modalStatus.textContent = response?.error || 'Không lưu được từ.';
      }
    }

    openSaveBtn.onclick = () => {
      if (!current?.meaning) return;
      modalEl.style.display = 'flex';
      if (Date.now() - cachedTopicsTime > TOPICS_CACHE_TTL) invalidateTopicsCache();
      renderFolderStep();
    };
  }

  function renderSenses(result) {
    if (!panel || result?.mode === 'sentence') return;
    const sensesEl = panel.querySelector('#hiv-senses');
    if (!sensesEl) return;
    const senses = Array.isArray(result.senses) ? result.senses : [];
    if (!senses.length) {
      sensesEl.innerHTML = '';
      return;
    }
    sensesEl.innerHTML = senses
      .slice(0, 3)
      .map((s) => `<div class="hi-vocab-sense-row"><span class="hi-vocab-sense-pos">${esc(s.pos)}</span>${esc((s.terms || []).join(', '))}</div>`)
      .join('');
  }

  function updatePanel(result, isFinal = false) {
    if (!panel || !result) return;
    const wordEl      = panel.querySelector('#hiv-word');
    const posEl       = panel.querySelector('#hiv-pos');
    const phoneticEl  = panel.querySelector('#hiv-phonetic');
    const sourceEl    = panel.querySelector('#hiv-source');
    const meaningEl   = panel.querySelector('#hiv-meaning');
    const exampleEl   = panel.querySelector('#hiv-example');
    const openSaveBtn = panel.querySelector('#hiv-open-save');
    const copyBtn     = panel.querySelector('#hiv-copy');

    const badge = sourceLabel(result.source, result.fromCache);
    if (sourceEl) {
      sourceEl.textContent = badge;
      sourceEl.style.display = badge ? 'inline-block' : 'none';
    }

    if (result.mode === 'sentence') {
      if (wordEl) wordEl.textContent = result.targetLang === 'en' ? 'Dịch Việt → Anh' : 'Dịch câu nhanh';
      if (meaningEl) {
        meaningEl.classList.remove('hi-vocab-loading-pulse');
        meaningEl.textContent = result.meaning || (isFinal ? 'Không dịch được đoạn này. Vui lòng thử lại.' : 'Đang dịch...');
      }
      if (copyBtn && result.meaning) copyBtn.disabled = false;
      if (openSaveBtn && result.meaning) openSaveBtn.disabled = false;
      return;
    }

    if (wordEl && result.word) wordEl.textContent = result.word;
    if (posEl) {
      const posTxt = `${result.pos || ''}${result.cefr ? (result.pos ? ` · ${result.cefr}` : result.cefr) : ''}`;
      posEl.textContent = posTxt;
      posEl.style.display = posTxt ? 'inline-block' : 'none';
    }
    if (phoneticEl) phoneticEl.textContent = result.phonetic || '';

    if (meaningEl) {
      if (result.meaning) {
        meaningEl.classList.remove('hi-vocab-loading-pulse');
        meaningEl.textContent = result.meaning;
      } else if (isFinal) {
        meaningEl.classList.remove('hi-vocab-loading-pulse');
        meaningEl.textContent = 'Không tìm thấy nghĩa cho từ này.';
      }
    }

    renderSenses(result);

    if (exampleEl) {
      if (result.example && isEnglishExample(result.example)) {
        exampleEl.style.display = 'block';
        exampleEl.innerHTML = `${esc(result.example)}${result.exampleVi ? `<span class="hi-vocab-example-vi">${esc(result.exampleVi)}</span>` : ''}`;
      } else if (isFinal && result.meaning && !result.hasRealExample) {
        exampleEl.style.display = 'block';
        exampleEl.textContent = 'Đang tạo câu ví dụ...';
      }
    }

    if (openSaveBtn && result.meaning) openSaveBtn.disabled = false;
  }

  function applyGeneratedExample(cacheKey, seq, sentence) {
    if (!sentence || seq !== activeLookupSeq) return;
    const cached = lookupCache.get(cacheKey);
    if (cached) { cached.example = sentence; cached.hasRealExample = true; }
    if (current) { current.example = sentence; current.hasRealExample = true; }
    if (panel) {
      const exEl = panel.querySelector('#hiv-example');
      if (exEl) {
        exEl.style.display = 'block';
        exEl.textContent = sentence;
      }
    }
  }

  // ── Smart Selection & Floating FAB Detection ──────────────────────────────
  function isEditablePassword() {
    const el = document.activeElement;
    return el && el.tagName === 'INPUT' && String(el.type || '').toLowerCase() === 'password';
  }

  function getSelectedTextAndRect(pointerEvt = null) {
    if (isEditablePassword()) return null;

    // 1. Standard DOM Selection
    const sel = window.getSelection ? window.getSelection() : null;
    const rawFromSel = String(sel?.toString() || '').trim().replace(/\s+/g, ' ');
    if (rawFromSel && rawFromSel.length <= MAX_SELECT_LEN && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      let rect = range.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) {
        const rects = range.getClientRects ? range.getClientRects() : null;
        if (rects && rects.length > 0) rect = rects[rects.length - 1];
      }
      if (!rect || (!rect.width && !rect.height)) {
        const px = pointerEvt?.clientX ?? lastPointerX;
        const py = pointerEvt?.clientY ?? lastPointerY;
        if (px || py) rect = { left: px, right: px, top: py, bottom: py, width: 1, height: 1 };
      }
      if (rect && (rect.width || rect.height)) {
        return { rawSel: rawFromSel, rect };
      }
    }

    // 2. Fallback: selection inside <input> or <textarea>
    const el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|url|email|tel|)$/i.test(el.type || 'text')))) {
      const start = typeof el.selectionStart === 'number' ? el.selectionStart : 0;
      const end   = typeof el.selectionEnd === 'number' ? el.selectionEnd : 0;
      if (end > start) {
        const val = String(el.value || '').slice(start, end).trim().replace(/\s+/g, ' ');
        if (val && val.length <= MAX_SELECT_LEN) {
          const elRect = el.getBoundingClientRect();
          const px = (pointerEvt?.clientX ?? lastPointerX) || elRect.right;
          const py = (pointerEvt?.clientY ?? lastPointerY) || elRect.bottom;
          return {
            rawSel: val,
            rect: { left: px - 12, right: px, top: py - 16, bottom: py, width: 12, height: 16 },
          };
        }
      }
    }
    return null;
  }

  function showFabForSelection(pointerEvt = null) {
    if (!fabEnabled) return;
    if (!IS_TOP_FRAME && (window.innerWidth < 220 || window.innerHeight < 140)) return;
    if (pointerEvt && isInsideClipper(pointerEvt)) return;

    const hit = getSelectedTextAndRect(pointerEvt);
    if (!hit) { removeFab(); return; }

    const { rawSel, rect } = hit;
    const info = classifyQuick(rawSel);
    ensureRoot();
    removeFab();

    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'hi-vocab-fab';
    fab.title     = info.mode === 'sentence' ? 'Dịch câu nhanh (HiVocab)' : 'Tra & lưu từ (HiVocab)';

    const img = document.createElement('img');
    img.src = chrome.runtime.getURL('mascot.webp');
    img.alt = 'Hi';
    img.onerror = () => {
      img.remove();
      const span = document.createElement('span');
      span.className = 'hi-vocab-fab-fallback';
      span.textContent = 'Hi';
      fab?.appendChild(span);
    };
    fab.appendChild(img);

    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const anchorRight = Number.isFinite(rect.right) && rect.right > 0 ? rect.right : (pointerEvt?.clientX ?? lastPointerX);
    const anchorBottom = Number.isFinite(rect.bottom) && rect.bottom > 0 ? rect.bottom : (pointerEvt?.clientY ?? lastPointerY);
    fab.style.left = `${Math.min(Math.max(8, anchorRight - 14), Math.max(8, vw - 52))}px`;
    fab.style.top  = `${Math.min(Math.max(8, anchorBottom + 8), Math.max(8, vh - 52))}px`;

    lastFabAt = Date.now();
    lastFabScrollY = window.scrollY || 0;
    root.appendChild(fab);

    fab.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });

    fab.onclick = (e) => {
      if (!e.isTrusted) return;
      e.stopPropagation();
      const term = info.text;
      const cacheKey = `${info.mode}:${term.toLowerCase()}`;
      removeFab();

      // Local tab RAM cache hit -> 0ms instant!
      if (lookupCache.has(cacheKey)) {
        abortActiveLookup();
        const cachedData = lookupCache.get(cacheKey);
        showPanel(rect, { ...cachedData, fromCache: true }, false);
        send('record-lookup-history', { data: cachedData, origin: 'selection' }).catch(() => {});
        return;
      }

      abortActiveLookup();
      const mySeq = activeLookupSeq;

      // Show panel IMMEDIATELY with skeleton placeholder
      const placeholder = {
        mode: info.mode,
        word: term,
        phonetic: '',
        pos: '',
        meaning: '',
        senses: [],
        example: '',
        audioUrl: null,
        audioEl: null,
        hasRealExample: false,
        isPhrase: term.includes(' '),
        source: '',
        targetLang: info.isVietnamese ? 'en' : 'vi',
      };
      showPanel(rect, placeholder, true);

      // Stream partial updates live (~350-550ms first paint!)
      startStreamingLookup(
        term,
        mySeq,
        (partialData) => {
          if (mySeq !== activeLookupSeq) return;
          current = { ...current, ...partialData };
          updatePanel(current, false);
          positionPanel(rect, current.mode === 'sentence');
        },
        (finalData) => {
          if (mySeq !== activeLookupSeq) return;
          if (finalData) {
            current = { ...current, ...finalData };
            if (current.meaning) lookupCache.set(cacheKey, current);
          }
          updatePanel(current, true);
          positionPanel(rect, current.mode === 'sentence');

          // Only generate example sentence for WORD mode (never for sentences!)
          if (current.mode === 'word' && current.meaning && !current.hasRealExample) {
            generateExample(current.word, current.isPhrase).then(sentence => {
              if (mySeq !== activeLookupSeq) return;
              if (sentence) {
                applyGeneratedExample(cacheKey, mySeq, sentence);
              } else if (panel) {
                const exEl = panel.querySelector('#hiv-example');
                if (exEl && exEl.textContent === 'Đang tạo câu ví dụ...') {
                  exEl.style.display = 'none';
                }
              }
            });
          }
        }
      );
    };
  }

  let lastTrustedInputAt = 0;

  // Capture-phase mouseup so sites calling stopPropagation() never block the FAB!
  window.addEventListener('mouseup', event => {
    if (!event.isTrusted) return;
    lastTrustedInputAt = Date.now();
    lastPointerX = event.clientX || 0;
    lastPointerY = event.clientY || 0;
    if (!fabEnabled || isInsideClipper(event)) return;
    clearTimeout(selChangeTimer);
    setTimeout(() => {
      if (!panel) showFabForSelection(event);
    }, 15);
  }, true);

  // Keyboard selection (Shift+Arrow, Ctrl+A) or fallback when mouseup is swallowed outside window
  window.addEventListener('keyup', event => {
    if (!event.isTrusted) return;
    lastTrustedInputAt = Date.now();
    if (!fabEnabled || panel || isInsideClipper(event)) return;
    if (event.shiftKey || event.key === 'Shift') {
      setTimeout(() => {
        if (!panel) showFabForSelection(null);
      }, 20);
    }
  }, true);

  document.addEventListener('selectionchange', () => {
    if (!fabEnabled || panel) return;
    if (Date.now() - lastTrustedInputAt > 500) return;
    clearTimeout(selChangeTimer);
    selChangeTimer = setTimeout(() => {
      if (!panel && !fab) showFabForSelection(null);
    }, 180);
  });

  // ── Success Animation ───────────────────────────────────────────────────
  function showSuccessAnimation(word, topicName, onDone) {
    if (!panel) { if (onDone) onDone(); return; }
    const overlay = document.createElement('div');
    overlay.className = 'hiv-success-overlay';
    overlay.innerHTML = `
      <div class="hiv-success-card">
        <div class="hiv-checkmark-wrap">
          <svg class="hiv-checkmark-svg" viewBox="0 0 52 52">
            <circle class="hiv-checkmark-circle" cx="26" cy="26" r="23" fill="none"/>
            <path class="hiv-checkmark-check" fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8"/>
          </svg>
        </div>
        <h3 class="hiv-success-title">Đã lưu từ thành công!</h3>
        <p class="hiv-success-detail">
          <span class="hiv-success-word">${esc(word)}</span>
          <span class="hiv-success-arrow">➔</span>
          <span class="hiv-success-topic">${esc(topicName)}</span>
        </p>
        <span class="hiv-success-hint">Đang đóng...</span>
      </div>
    `;
    panel.appendChild(overlay);

    setTimeout(() => {
      overlay.style.transition = 'opacity 0.25s ease-out';
      overlay.style.opacity = '0';
      setTimeout(() => { if (onDone) onDone(); }, 250);
    }, 1250);
  }

  window.addEventListener('mousedown', event => {
    if (isInsideClipper(event)) return;
    if (fab) removeFab();
    if (panel) closePanel();
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel) closePanel();
  }, true);
  window.addEventListener('scroll', event => {
    if (!fab || isInsideClipper(event)) return;
    if (Date.now() - lastFabAt < 260) return;
    if (event.target === document || event.target === document.documentElement || event.target === document.body) {
      if (Math.abs((window.scrollY || 0) - lastFabScrollY) < 14) return;
    }
    removeFab();
  }, true);

  // ── Listener cho web app ─────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender?.id && sender.id !== chrome.runtime.id) return;
    if (message?.type === 'topics-updated') {
      invalidateTopicsCache();
      return;
    }
    if (message?.type !== 'HI_EXTENSION_PAGE_REQUEST') return;
    if (!isHiVocabHost()) return;
    const targetOrigin = window.location.origin;
    if (!targetOrigin || targetOrigin === 'null') {
      sendResponse({ ok: false, error: 'Blocked opaque origin.' });
      return;
    }
    window.postMessage({ source: 'hi-vocab-extension', requestId: message.requestId, action: message.action, payload: message.payload }, targetOrigin);
    const handler = event => {
      if (event.source !== window || event.origin !== targetOrigin || event.data?.source !== 'hi-vocab-app' || event.data.requestId !== message.requestId) return;
      clearTimeout(timeout);
      window.removeEventListener('message', handler);
      sendResponse({ ok: event.data.ok, data: event.data.data, error: event.data.error });
    };
    const timeout = setTimeout(() => {
      window.removeEventListener('message', handler);
      sendResponse({ ok: false, error: 'App chưa sẵn sàng. Hãy thử lại sau vài giây.' });
    }, 12000);
    window.addEventListener('message', handler);
    return true;
  });
})();
