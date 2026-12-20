let requestId       = 0;
let currentResult   = null;
let topicsReady     = false;
let isLoggedIn      = false;
let currentAudioEl  = null;
let currentAudioUrl = null;
let _loginPollTimer = null;
let activePort      = null;
let activeLookupSeq = 0;

const MAX_INPUT_LEN       = 1200;
const FAB_PREF_KEY        = 'hivocab_fab_enabled';
const HISTORY_STORAGE_KEY = 'hivocab_lookup_history_v1';
const VIETNAMESE_RE       = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const loginCard         = document.getElementById('loginCard');
const mainContent       = document.getElementById('mainContent');
const backFromLoginBtn  = document.getElementById('backFromLoginBtn');
const googleLoginBtn    = document.getElementById('googleLoginBtn');
const openWebLoginBtn   = document.getElementById('openWebLoginBtn');
const checkAuthAgainBtn = document.getElementById('checkAuthAgainBtn');
const loginStatus       = document.getElementById('loginStatus');
const logoutButton      = document.getElementById('logoutButton');
const fabToggle         = document.getElementById('fabToggle');

const termInput         = document.getElementById('termInput');
const searchForm        = document.getElementById('searchForm');
const lookupButton      = document.getElementById('lookupButton');
const resultCard        = document.getElementById('resultCard');
const wordText          = document.getElementById('wordText');
const phoneticText      = document.getElementById('phoneticText');
const meaningText       = document.getElementById('meaningText');
const sensesBox         = document.getElementById('sensesBox');
const exampleText       = document.getElementById('exampleText');
const sourcePill        = document.getElementById('sourcePill');
const audioBtn          = document.getElementById('audioBtn');
const copyBtn           = document.getElementById('copyBtn');
const openSaveModalBtn  = document.getElementById('openSaveModalBtn');
const saveBtnLabel      = document.getElementById('saveBtnLabel');
const statusText        = document.getElementById('statusText');
const authStatus        = document.getElementById('authStatus');
const emptyMascotState  = document.getElementById('emptyMascotState');
const historyPanel      = document.getElementById('historyPanel');
const historyCount      = document.getElementById('historyCount');
const clearHistoryBtn   = document.getElementById('clearHistoryBtn');
const historyFilters    = document.getElementById('historyFilters');
const historyList       = document.getElementById('historyList');
const resultTopBar      = document.getElementById('resultTopBar');
const backToHistoryBtn  = document.getElementById('backToHistoryBtn');
const backHistoryCount  = document.getElementById('backHistoryCount');

const saveModal         = document.getElementById('saveModal');
const modalBackBtn      = document.getElementById('modalBackBtn');
const modalBackLabel    = document.getElementById('modalBackLabel');
const modalRefreshBtn   = document.getElementById('modalRefreshBtn');
const modalCloseBtn     = document.getElementById('modalCloseBtn');
const modalTitle        = document.getElementById('modalTitle');
const modalSubtitle     = document.getElementById('modalSubtitle');
const folderStepView    = document.getElementById('folderStepView');
const topicStepView     = document.getElementById('topicStepView');
const testStepView      = document.getElementById('testStepView');
const passageStepView   = document.getElementById('passageStepView');
const modalFolderList   = document.getElementById('modalFolderList');
const popupToggleCreate = document.getElementById('popupToggleCreateBtn');
const popupCreateForm   = document.getElementById('popupCreateForm');
const popupNewFolder    = document.getElementById('popupNewFolder');
const popupNewTopic     = document.getElementById('popupNewTopic');
const popupCreateSubmit = document.getElementById('popupCreateSubmit');
const popupCreateCancel = document.getElementById('popupCreateCancel');
const modalTopicList    = document.getElementById('modalTopicList');
const modalTestList     = document.getElementById('modalTestList');
const modalPassageList  = document.getElementById('modalPassageList');
const modalStatus       = document.getElementById('modalStatus');

let _allTopics       = [];
let _foldersMap      = {};
let _currentFolder   = null;
let _currentTopic    = null;
let _topicTestsCache = new Map();
let _topicsLoadedAt  = 0;
let _historyItems    = [];
let _historyFilter   = 'all';

const lookupCache = new Map();

// ── Message helper ────────────────────────────────────────────────────────
function send(type, payload = {}) {
  return new Promise(resolve => {
    const id = `popup-${Date.now()}-${++requestId}`;
    try {
      chrome.runtime.sendMessage({ type, requestId: id, payload }, res => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res);
      });
    } catch (err) {
      resolve({ ok: false, error: err?.message || 'Extension error' });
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

function setStatus(message = '', tone = '') {
  statusText.textContent = message;
  statusText.className = `status-text${tone ? ` is-${tone}` : ''}`;
}

function setBusy(isBusy) {
  lookupButton.disabled = isBusy;
  lookupButton.textContent = isBusy ? '...' : 'Tra';
}

function esc(value) {
  return String(value || '').replace(/[&<>"']/g, c => (
    { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'": '&#39;' }[c]
  ));
}

function classifyQuick(rawText) {
  const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, MAX_INPUT_LEN);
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

function sourceLabel(src, fromCache) {
  if (fromCache) return '⚡ Cache';
  if (src === 'database') return 'Từ điển 70k';
  if (src === 'groq' || src === 'deepseek_ai' || src === 'ckey_deepseek' || src === 'ai' || src === 'cloudflare_kv') return '✨ AI';
  if (src === 'deepl') return 'DeepL';
  if (src === 'google') return 'Dịch nhanh';
  if (src === 'mymemory') return 'Dự phòng';
  return 'EN';
}

function isEnglishExample(value) {
  const text = String(value || '').trim();
  if (!text || !/[a-z]/i.test(text)) return false;
  if (VIETNAMESE_RE.test(text)) return false;
  if (/\b(và|là|của|cho|trong|một|những|các|được|không|với|khi|từ|người|này|đó)\b/i.test(text)) return false;
  return true;
}

// ── Audio ─────────────────────────────────────────────────────────────────
function speakWord(word, audioEl, audioUrl, lang = 'en-US') {
  if (!word) return;
  audioBtn.classList.add('playing');
  setTimeout(() => audioBtn.classList.remove('playing'), 1200);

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

async function generateExample(term, isPhrase) {
  try {
    const res = await send('generate-example', { term, isPhrase: !!isPhrase });
    return (res?.ok && res?.sentence) ? res.sentence : null;
  } catch (_) {
    return null;
  }
}

function attachAudio(data) {
  if (!data || !data.audioUrl || data.audioEl) return data;
  try {
    const audio = new Audio(data.audioUrl);
    audio.preload = 'auto';
    data.audioEl = audio;
  } catch (_) {}
  return data;
}

// ── Render Result (handles both Word & Sentence cleanly!) ─────────────────
function renderResult(result, isFinal = false) {
  currentResult   = result;
  currentAudioEl  = result.audioEl  || null;
  currentAudioUrl = result.audioUrl || null;

  const isSentence = result.mode === 'sentence';
  resultCard.classList.remove('is-empty');
  resultCard.classList.toggle('is-sentence', isSentence);

  if (sourcePill) {
    sourcePill.textContent = sourceLabel(result.source, result.fromCache);
  }

  if (isSentence) {
    wordText.textContent     = result.targetLang === 'en' ? 'Dịch Việt → Anh' : 'Dịch câu nhanh';
    phoneticText.textContent = result.word;
    meaningText.textContent  = result.meaning || (isFinal ? 'Không dịch được đoạn này.' : 'Đang dịch...');
    if (sensesBox) sensesBox.innerHTML = '';
    exampleText.style.display = 'none';
    audioBtn.style.display = 'flex';
    if (copyBtn) copyBtn.style.display = result.meaning ? 'flex' : 'none';
  } else {
    wordText.textContent = result.word;
    const metaParts = [];
    if (result.pos) metaParts.push(`[${result.pos}]`);
    if (result.cefr) metaParts.push(result.cefr);
    if (result.phonetic) metaParts.push(result.phonetic);
    phoneticText.textContent = metaParts.join(' · ');
    meaningText.textContent  = result.meaning || (isFinal ? 'Không tìm thấy nghĩa.' : 'Đang tra nghĩa...');

    if (sensesBox) {
      const senses = Array.isArray(result.senses) ? result.senses : [];
      sensesBox.innerHTML = senses
        .slice(0, 3)
        .map(s => `<div class="sense-row"><span class="sense-pos">${esc(s.pos)}</span>${esc((s.terms || []).join(', '))}</div>`)
        .join('');
    }

    if (result.example && isEnglishExample(result.example)) {
      exampleText.style.display = 'block';
      exampleText.innerHTML = `${esc(result.example)}${result.exampleVi ? `<br><span style="font-style:normal;color:#6E6259;font-size:11px">${esc(result.exampleVi)}</span>` : ''}`;
    } else if (isFinal && result.meaning && !result.hasRealExample && isLoggedIn) {
      exampleText.style.display = 'block';
      exampleText.textContent = 'Đang tạo câu ví dụ...';
    } else {
      exampleText.style.display = 'none';
    }

    audioBtn.style.display = result.word ? 'flex' : 'none';
    if (copyBtn) copyBtn.style.display = result.meaning ? 'flex' : 'none';
  }

  updateSaveState();
}

function updateSaveState() {
  if (!openSaveModalBtn) return;
  const canSave = Boolean(currentResult?.meaning && String(currentResult.word || '').length <= 80);
  if (!isLoggedIn) {
    openSaveModalBtn.disabled = false;
    if (saveBtnLabel) saveBtnLabel.textContent = 'Đăng nhập để lưu từ';
  } else {
    openSaveModalBtn.disabled = !canSave;
    if (saveBtnLabel) {
      saveBtnLabel.textContent = currentResult?.mode === 'sentence' && !canSave
        ? 'Câu dài — Hãy dùng nút Sao chép'
        : 'Lưu từ này vào app';
    }
  }
}

// ── Auth & Topics (never blocks fast lookup!) ─────────────────────────────
function showLoginScreen() {
  mainContent.style.display = 'none';
  loginCard.style.display = 'flex';
}

function showMainScreen() {
  loginCard.style.display = 'none';
  mainContent.style.display = 'block';
  updateSaveState();
}

async function checkAuthBackground() {
  const authRes = await send('check-auth');
  isLoggedIn = Boolean(authRes?.ok && authRes?.loggedIn);
  if (isLoggedIn) {
    logoutButton.style.display = 'flex';
    if (authStatus) authStatus.textContent = 'Đã đăng nhập';
    showMainScreen();
    loadTopics().catch(() => {});
  } else {
    logoutButton.style.display = 'none';
    if (authStatus) authStatus.textContent = 'Chưa đăng nhập · Vẫn tra được';
    updateSaveState();
  }
}

async function loadTopics() {
  topicsReady = false;
  const response = await send('get-app-topics');
  if (!response?.ok) {
    topicsReady = false;
    if ((response?.error || '').includes('đăng nhập')) {
      isLoggedIn = false;
      logoutButton.style.display = 'none';
      if (authStatus) authStatus.textContent = 'Chưa đăng nhập · Vẫn tra được';
      updateSaveState();
    }
    return;
  }

  _allTopics = response.data || [];
  _foldersMap = {};
  _allTopics.forEach(t => {
    const folder = (t.category || 'Từ vựng của tôi').trim();
    if (!_foldersMap[folder]) _foldersMap[folder] = [];
    _foldersMap[folder].push(t);
  });

  _topicsLoadedAt = Date.now();
  topicsReady = true;
  if (authStatus) authStatus.textContent = 'Đã đăng nhập';
  updateSaveState();
}

// ── Pop-up Modal: Folder -> Topic -> Test -> Passage ──────────────────────
async function openSaveModal() {
  if (!isLoggedIn) {
    showLoginScreen();
    return;
  }
  if (!currentResult?.meaning) return;
  const isStale = Date.now() - _topicsLoadedAt > 30000;
  if (!topicsReady || isStale) {
    setStatus('Đang tải danh sách thư mục...', '');
    await loadTopics();
    if (!topicsReady) {
      setStatus('Chưa tải được chủ đề. Vui lòng thử lại.', 'error');
      return;
    }
    setStatus('', '');
  }
  saveModal.style.display = 'flex';
  renderFolderStep();
}

function closeSaveModal() {
  saveModal.style.display = 'none';
  modalStatus.style.display = 'none';
}

let _currentStep = 'folder';

function handleModalBack() {
  if (_currentStep === 'passage') {
    const tests = _topicTestsCache.get(_currentTopic?.id) || [];
    renderTestStep(_currentTopic, tests);
  } else if (_currentStep === 'test') {
    selectFolder(_currentFolder);
  } else {
    renderFolderStep();
  }
}

function openPopupCreateForm(prefillFolder = '') {
  if (!popupCreateForm) return;
  popupCreateForm.style.display = 'grid';
  if (popupToggleCreate) popupToggleCreate.style.display = 'none';
  if (popupNewFolder && !popupNewFolder.value) popupNewFolder.value = prefillFolder || 'Từ vựng của tôi';
  if (popupNewTopic) popupNewTopic.focus();
}

function closePopupCreateForm() {
  if (!popupCreateForm) return;
  popupCreateForm.style.display = 'none';
  if (popupToggleCreate) popupToggleCreate.style.display = 'flex';
}

popupToggleCreate?.addEventListener('click', () => openPopupCreateForm(_currentFolder || ''));
popupCreateCancel?.addEventListener('click', () => closePopupCreateForm());
popupCreateSubmit?.addEventListener('click', async () => {
  const category = String(popupNewFolder?.value || '').trim() || 'Từ vựng của tôi';
  const name = String(popupNewTopic?.value || '').trim();
  if (!name) {
    modalStatus.style.display = 'block';
    modalStatus.style.color = 'var(--danger)';
    modalStatus.textContent = 'Vui lòng nhập tên chủ đề mới.';
    popupNewTopic?.focus();
    return;
  }
  popupCreateSubmit.disabled = true;
  popupCreateSubmit.textContent = 'Đang tạo...';
  modalStatus.style.display = 'block';
  modalStatus.style.color = 'var(--primary)';
  modalStatus.textContent = 'Đang tạo chủ đề cá nhân...';
  const res = await send('create-app-topic', { name, category });
  popupCreateSubmit.disabled = false;
  popupCreateSubmit.textContent = 'Tạo & Chọn';
  if (!res?.ok || !res.topic) {
    modalStatus.style.color = 'var(--danger)';
    modalStatus.textContent = res?.error || 'Không tạo được chủ đề mới.';
    return;
  }
  if (popupNewTopic) popupNewTopic.value = '';
  await loadTopics().catch(() => {});
  closePopupCreateForm();
  modalStatus.style.display = 'none';
  selectTopic({ id: res.topic.id, name: res.topic.name });
});

function renderFolderStep() {
  _currentStep = 'folder';
  _currentFolder = null;
  _currentTopic = null;

  modalBackBtn.style.display    = 'none';
  modalTitle.textContent        = 'Thư mục của bạn';
  modalSubtitle.textContent     = currentResult?.word ? `Lưu từ: "${currentResult.word}"` : 'Lưu vào bộ từ vựng cá nhân';
  folderStepView.style.display  = 'block';
  topicStepView.style.display   = 'none';
  testStepView.style.display    = 'none';
  passageStepView.style.display = 'none';
  modalStatus.style.display     = 'none';
  closePopupCreateForm();

  const folderNames = Object.keys(_foldersMap).sort((a, b) => a.localeCompare(b, 'vi'));

  if (!folderNames.length) {
    modalFolderList.innerHTML = `
      <div class="popup-empty-topics">
        <strong>Bạn chưa có thư mục/chủ đề riêng nào</strong>
        Bộ từ gốc của app được bảo vệ không cho chỉnh sửa trực tiếp. Hãy bấm nút bên dưới để tạo chủ đề của riêng bạn nhé!
      </div>`;
    return;
  }

  modalFolderList.innerHTML = folderNames.map(f => `
    <button type="button" class="picker-item" data-folder="${esc(f)}">
      <div class="picker-item-left">
        <span class="picker-icon">📁</span>
        <span class="picker-name">${esc(f)}</span>
      </div>
      <span class="picker-badge">${_foldersMap[f].length} chủ đề ›</span>
    </button>
  `).join('');

  modalFolderList.querySelectorAll('.picker-item').forEach(btn => {
    btn.onclick = () => selectFolder(btn.dataset.folder);
  });
}

function selectFolder(folderName) {
  _currentStep = 'topic';
  _currentFolder = folderName;
  _currentTopic = null;

  modalBackBtn.style.display    = 'inline-flex';
  if (modalBackLabel) modalBackLabel.textContent = 'Thư mục';
  modalTitle.textContent        = folderName;
  modalSubtitle.textContent     = 'Chọn chủ đề';
  folderStepView.style.display  = 'none';
  topicStepView.style.display   = 'block';
  testStepView.style.display    = 'none';
  passageStepView.style.display = 'none';
  modalStatus.style.display     = 'none';

  const topicsInFolder = _foldersMap[folderName] || [];
  if (!topicsInFolder.length) {
    modalTopicList.innerHTML = '<p class="status-text">Thư mục này chưa có chủ đề</p>';
    return;
  }

  modalTopicList.innerHTML = topicsInFolder.map(t => `
    <button type="button" class="picker-item" data-topic-id="${esc(t.id)}" data-topic-name="${esc(t.name)}">
      <div class="picker-item-left">
        <span class="picker-icon">📖</span>
        <span class="picker-name">${esc(t.name)}</span>
      </div>
      <span class="picker-badge">Chọn ›</span>
    </button>
  `).join('');

  modalTopicList.querySelectorAll('.picker-item').forEach(btn => {
    btn.onclick = () => selectTopic({ id: btn.dataset.topicId, name: btn.dataset.topicName });
  });
}

async function selectTopic(topic) {
  _currentTopic = topic;
  modalStatus.style.display = 'block';
  modalStatus.style.color   = 'var(--primary)';
  modalStatus.textContent   = 'Đang kiểm tra cấu trúc đề thi...';

  const topicBtns = modalTopicList.querySelectorAll('.picker-item');
  topicBtns.forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.6'; });

  let tests = _topicTestsCache.get(topic.id);
  if (tests === undefined) {
    try {
      const res = await send('get-topic-tests', { topicId: topic.id });
      tests = (res?.ok && res.data?.hasTests) ? (res.data.tests || []) : [];
    } catch (_) {
      tests = [];
    }
    _topicTestsCache.set(topic.id, tests);
  }

  topicBtns.forEach(b => { b.style.pointerEvents = ''; b.style.opacity = ''; });
  modalStatus.style.display = 'none';

  if (tests && tests.length > 0) renderTestStep(topic, tests);
  else saveWordToTopic(topic.id, topic.name, null);
}

function renderTestStep(topic, tests) {
  _currentStep = 'test';
  modalBackBtn.style.display    = 'inline-flex';
  if (modalBackLabel) modalBackLabel.textContent = 'Chủ đề';
  modalTitle.textContent        = topic.name;
  modalSubtitle.textContent     = 'Chọn bài Test';
  folderStepView.style.display  = 'none';
  topicStepView.style.display   = 'none';
  testStepView.style.display    = 'block';
  passageStepView.style.display = 'none';
  modalStatus.style.display     = 'none';

  modalTestList.innerHTML = tests.map(t => `
    <button type="button" class="picker-item" data-test-id="${esc(t.id)}">
      <div class="picker-item-left">
        <span class="picker-icon">📝</span>
        <span class="picker-name">${esc(t.name)}</span>
      </div>
      <span class="picker-badge">${(t.passages || []).length} passage ›</span>
    </button>
  `).join('');

  modalTestList.querySelectorAll('.picker-item').forEach(btn => {
    const test = tests.find(t => t.id === btn.dataset.testId);
    btn.onclick = () => renderPassageStep(test);
  });
}

function renderPassageStep(test) {
  if (!test) return;
  _currentStep = 'passage';
  modalBackBtn.style.display    = 'inline-flex';
  if (modalBackLabel) modalBackLabel.textContent = 'Test';
  modalTitle.textContent        = `${_currentTopic.name} · ${test.name}`;
  modalSubtitle.textContent     = 'Chọn passage để lưu từ';
  folderStepView.style.display  = 'none';
  topicStepView.style.display   = 'none';
  testStepView.style.display    = 'none';
  passageStepView.style.display = 'block';
  modalStatus.style.display     = 'none';

  const passages = test.passages || [];
  if (!passages.length) {
    modalPassageList.innerHTML = '<p class="status-text">Bài test này chưa có passage nào</p>';
    return;
  }

  modalPassageList.innerHTML = passages.map(p => `
    <button type="button" class="picker-item" data-passage-id="${esc(p.id)}" data-passage-title="${esc(p.title)}">
      <div class="picker-item-left">
        <span class="picker-icon">📄</span>
        <span class="picker-name">${esc(p.title || `Passage ${p.passageNumber}`)}</span>
      </div>
      <span class="picker-save-badge">+ Lưu</span>
    </button>
  `).join('');

  modalPassageList.querySelectorAll('.picker-item').forEach(btn => {
    btn.onclick = () => saveWordToTopic(
      _currentTopic.id,
      _currentTopic.name,
      btn.dataset.passageId,
      btn.dataset.passageTitle,
      test.name
    );
  });
}

async function saveWordToTopic(topicId, topicName, passageId = null, passageTitle = null, testName = null) {
  if (!currentResult || !topicId) return;
  const targetLabel = passageTitle ? `${topicName} · ${testName} · ${passageTitle}` : topicName;

  modalStatus.style.display = 'block';
  modalStatus.style.color   = 'var(--primary)';
  modalStatus.textContent   = `Đang lưu vào "${targetLabel}"...`;

  const allBtns = saveModal.querySelectorAll('.picker-item');
  allBtns.forEach(b => { b.style.pointerEvents = 'none'; b.style.opacity = '0.6'; });

  const payload = {
    topicId,
    word:            currentResult.word,
    phonetic:        currentResult.phonetic || '',
    meaning:         currentResult.meaning,
    exampleSentence: currentResult.example || '',
  };
  if (passageId) payload.passageId = passageId;

  const response = await send('add-to-app', payload);
  if (response?.ok) {
    showPopupSuccessAnimation(currentResult.word, targetLabel, () => window.close());
  } else {
    allBtns.forEach(b => { b.style.pointerEvents = ''; b.style.opacity = ''; });
    modalStatus.style.color = 'var(--danger)';
    modalStatus.textContent = response?.error || 'Không lưu được từ.';
  }
}

function showPopupSuccessAnimation(word, topicName, onDone) {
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
      <span class="hiv-success-hint">Đang đóng extension...</span>
    </div>
  `;
  document.body.appendChild(overlay);
  setTimeout(() => {
    overlay.style.transition = 'opacity 0.25s ease-out';
    overlay.style.opacity = '0';
    setTimeout(() => { if (onDone) onDone(); }, 250);
  }, 1200);
}

// ── Lookup History UI ─────────────────────────────────────────────────────
function formatRelativeTime(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts || 0)) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}p`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}g`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}n`;
  return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function getFilteredHistory() {
  if (_historyFilter === 'selection') {
    return _historyItems.filter(item => item.origin === 'selection');
  }
  if (_historyFilter === 'popup') {
    return _historyItems.filter(item => item.origin !== 'selection');
  }
  return _historyItems;
}

function renderHistoryList() {
  if (!historyList || !historyCount) return;
  const total = _historyItems.length;
  historyCount.textContent = String(total);
  if (backHistoryCount) backHistoryCount.textContent = String(total);
  if (resultTopBar) {
    resultTopBar.style.display = total > 0 ? 'flex' : 'none';
  }
  if (clearHistoryBtn) {
    clearHistoryBtn.style.display = total > 0 ? 'inline-flex' : 'none';
  }

  // When idle (no active lookup), show history list if any exist, otherwise show mascot empty state
  if (emptyMascotState && historyPanel) {
    emptyMascotState.style.display = total > 0 ? 'none' : 'grid';
    historyPanel.style.display = total > 0 ? 'grid' : 'none';
  }

  if (total === 0) {
    historyList.innerHTML = '';
    return;
  }

  const filtered = getFilteredHistory();
  if (!filtered.length) {
    const emptyMsg = _historyFilter === 'selection'
      ? 'Chưa có từ nào được bôi đen tra trên web.'
      : 'Chưa có từ nào được tra trực tiếp trong popup.';
    historyList.innerHTML = `<div class="history-empty">${esc(emptyMsg)}</div>`;
    return;
  }

  const activeWord = String(currentResult?.word || '').trim().toLowerCase();
  const activeMode = currentResult?.mode === 'sentence' ? 'sentence' : 'word';

  historyList.innerHTML = filtered.map(item => {
    const isActive = Boolean(activeWord && item.word.toLowerCase() === activeWord && (item.mode || 'word') === activeMode);
    const originClass = item.origin === 'selection' ? 'is-selection' : 'is-popup';
    const originText = item.origin === 'selection' ? 'Bôi đen' : 'Popup';
    const sentenceTag = item.mode === 'sentence' ? '<span class="history-origin-badge is-sentence">Câu</span>' : '';
    const timeLabel = formatRelativeTime(item.timestamp);

    return `
      <div class="history-item${isActive ? ' is-active' : ''}" role="button" tabindex="0" data-history-id="${esc(item.id)}" data-history-word="${esc(item.word)}">
        <div class="history-item-main">
          <div class="history-item-top">
            <span class="history-item-word">${esc(item.word)}</span>
            <span class="history-origin-badge ${originClass}">${originText}</span>
            ${sentenceTag}
          </div>
          <div class="history-item-meaning">${esc(item.meaning)}</div>
        </div>
        <div class="history-item-meta">
          <span class="history-item-time">${esc(timeLabel)}</span>
          <button type="button" class="history-remove-btn" data-remove-id="${esc(item.id)}" title="Xóa khỏi lịch sử" aria-label="Xóa ${esc(item.word)} khỏi lịch sử">×</button>
        </div>
      </div>
    `;
  }).join('');
}

function showHistoryView() {
  abortActiveLookup();
  setBusy(false);
  currentResult = null;
  currentAudioEl = null;
  currentAudioUrl = null;
  resultCard.classList.add('is-empty');
  resultCard.classList.remove('is-sentence');
  setStatus('', '');
  updateSaveState();
  renderHistoryList();
}

function upsertHistoryLocally(data, origin = 'popup') {
  const word = String(data?.word || '').trim().replace(/\s+/g, ' ').slice(0, 240);
  const meaning = String(data?.meaning || '').trim().replace(/\s+/g, ' ').slice(0, 240);
  if (!word || !meaning) return;
  const mode = data?.mode === 'sentence' ? 'sentence' : 'word';
  const wordKey = word.toLowerCase();
  const id = `${mode}:${wordKey}`;
  const existing = _historyItems.find(item => item.id === id || (item.mode === mode && item.word.toLowerCase() === wordKey)) || null;
  const resolvedOrigin = origin === 'history'
    ? (existing?.origin === 'selection' ? 'selection' : 'popup')
    : (origin === 'selection' ? 'selection' : 'popup');

  const entry = {
    id,
    word,
    meaning,
    phonetic: String(data?.phonetic || existing?.phonetic || '').trim().slice(0, 80),
    pos: String(data?.pos || existing?.pos || '').trim().slice(0, 40),
    mode,
    origin: resolvedOrigin,
    source: String(data?.source || existing?.source || '').trim().slice(0, 40),
    targetLang: data?.targetLang === 'en' ? 'en' : 'vi',
    timestamp: Date.now(),
  };

  _historyItems = [
    entry,
    ..._historyItems.filter(item => item.id !== id && !(item.mode === mode && item.word.toLowerCase() === wordKey)),
  ].slice(0, 60);

  renderHistoryList();
  chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: _historyItems }).catch(() => {});
}

async function loadLookupHistory() {
  try {
    const stored = await chrome.storage.local.get(HISTORY_STORAGE_KEY);
    const list = stored?.[HISTORY_STORAGE_KEY];
    if (Array.isArray(list)) {
      _historyItems = list.filter(item => item && typeof item.word === 'string' && item.word.trim() && typeof item.meaning === 'string' && item.meaning.trim());
      renderHistoryList();
      return;
    }
  } catch (_) {}

  try {
    const res = await send('get-lookup-history');
    if (res?.ok && Array.isArray(res.items)) {
      _historyItems = res.items;
    }
  } catch (_) {
    _historyItems = [];
  }
  renderHistoryList();
}

// ── Streaming Lookup in Popup ─────────────────────────────────────────────
async function loadSelectedText() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) return;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => String(window.getSelection()?.toString() || '').trim().replace(/\s+/g, ' ')
    });
    if (result && result.length <= MAX_INPUT_LEN) {
      termInput.value = result;
      runLookup(result, { origin: 'selection' });
    }
  } catch (_) {}
}

function runLookup(term, { origin = 'popup' } = {}) {
  const info = classifyQuick(term);
  if (!info.text) return;
  const cacheKey = `${info.mode}:${info.text.toLowerCase()}`;

  abortActiveLookup();
  const mySeq = activeLookupSeq;
  setStatus('', '');

  if (lookupCache.has(cacheKey)) {
    const cachedData = lookupCache.get(cacheKey);
    renderResult({ ...cachedData, fromCache: true }, true);
    upsertHistoryLocally(cachedData, origin);
    return;
  }

  setBusy(true);
  renderResult({
    mode: info.mode,
    word: info.text,
    phonetic: '',
    pos: '',
    meaning: '',
    senses: [],
    example: '',
    audioUrl: null,
    audioEl: null,
    hasRealExample: false,
    isPhrase: info.text.includes(' '),
    source: '',
    targetLang: info.isVietnamese ? 'en' : 'vi',
  }, false);

  let port = null;
  try {
    port = chrome.runtime.connect({ name: 'lookup-stream' });
  } catch (_) {
    send('lookup-word', { term: info.text, origin }).then((res) => {
      if (mySeq !== activeLookupSeq) return;
      setBusy(false);
      if (res?.data) {
        const d = attachAudio(res.data);
        if (d.meaning) {
          lookupCache.set(cacheKey, d);
          upsertHistoryLocally(d, origin);
        }
        renderResult(d, true);
      } else {
        setStatus(res?.error || 'Không tra được nội dung này.', 'error');
      }
    });
    return;
  }

  activePort = port;
  const reqId = `popup-stream-${Date.now()}-${++requestId}`;
  let finished = false;

  port.onMessage.addListener((msg) => {
    if (mySeq !== activeLookupSeq || msg?.requestId !== reqId) return;
    if (msg.type === 'partial' && msg.data) {
      const partialObj = attachAudio({ ...currentResult, ...msg.data });
      renderResult(partialObj, false);
      if (partialObj.meaning) upsertHistoryLocally(partialObj, origin);
    } else if (msg.type === 'done') {
      finished = true;
      setBusy(false);
      try { port.disconnect(); } catch (_) {}
      if (activePort === port) activePort = null;
      if (msg.data) {
        const finalObj = attachAudio({ ...currentResult, ...msg.data });
        if (finalObj.meaning) {
          lookupCache.set(cacheKey, finalObj);
          upsertHistoryLocally(finalObj, origin);
        }
        renderResult(finalObj, true);

        if (finalObj.mode === 'word' && finalObj.meaning && !finalObj.hasRealExample && isLoggedIn) {
          generateExample(finalObj.word, finalObj.isPhrase).then(sentence => {
            if (mySeq !== activeLookupSeq) return;
            if (sentence) {
              finalObj.example = sentence;
              finalObj.hasRealExample = true;
              lookupCache.set(cacheKey, finalObj);
              if (currentResult?.word === finalObj.word) {
                exampleText.style.display = 'block';
                exampleText.textContent = sentence;
              }
            } else if (exampleText.textContent === 'Đang tạo câu ví dụ...') {
              exampleText.style.display = 'none';
            }
          });
        }
      } else if (msg.error) {
        setStatus(msg.error, 'error');
      }
    }
  });

  port.onDisconnect.addListener(() => {
    if (activePort === port) activePort = null;
    if (!finished && mySeq === activeLookupSeq) setBusy(false);
  });

  try {
    port.postMessage({ type: 'start-lookup', requestId: reqId, term: info.text, origin });
  } catch (_) {
    setBusy(false);
  }
}

// ── Event listeners ───────────────────────────────────────────────────────
searchForm.addEventListener('submit', e => {
  e.preventDefault();
  runLookup(termInput.value);
});

termInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    runLookup(termInput.value);
  }
});

openSaveModalBtn?.addEventListener('click', openSaveModal);
modalCloseBtn?.addEventListener('click', closeSaveModal);
modalBackBtn?.addEventListener('click', handleModalBack);
saveModal?.addEventListener('click', e => { if (e.target === saveModal) closeSaveModal(); });
backFromLoginBtn?.addEventListener('click', showMainScreen);

audioBtn?.addEventListener('click', () => {
  if (!currentResult) return;
  if (currentResult.mode === 'sentence' && currentResult.targetLang === 'en' && currentResult.meaning) {
    speakWord(currentResult.meaning, null, null, 'en-US');
  } else {
    speakWord(currentResult.word, currentAudioEl, currentAudioUrl, 'en-US');
  }
});

copyBtn?.addEventListener('click', async () => {
  if (!currentResult?.meaning) return;
  try {
    await navigator.clipboard.writeText(currentResult.meaning);
    setStatus('Đã sao chép bản dịch ✓', 'success');
    setTimeout(() => setStatus('', ''), 1500);
  } catch (_) {}
});

// FAB toggle preference
if (fabToggle) {
  chrome.storage.local.get(FAB_PREF_KEY, (data) => {
    fabToggle.checked = typeof data?.[FAB_PREF_KEY] === 'boolean' ? data[FAB_PREF_KEY] : true;
  });
  fabToggle.addEventListener('change', () => {
    chrome.storage.local.set({ [FAB_PREF_KEY]: Boolean(fabToggle.checked) });
  });
}

// ── Login polling ─────────────────────────────────────────────────────────
function startLoginPolling() {
  if (_loginPollTimer) return;
  let attempts = 0;
  _loginPollTimer = setInterval(async () => {
    attempts++;
    const authRes = await send('check-auth');
    if (authRes?.loggedIn) {
      stopLoginPolling();
      loginStatus.textContent = '✓ Đăng nhập thành công!';
      setTimeout(() => checkAuthBackground(), 350);
    } else if (attempts >= 100) {
      stopLoginPolling();
      loginStatus.textContent = 'Hết thời gian chờ. Bấm "Đồng bộ ngay" sau khi đăng nhập trên web.';
    }
  }, 1500);
}

function stopLoginPolling() {
  if (_loginPollTimer) { clearInterval(_loginPollTimer); _loginPollTimer = null; }
}

async function handleOpenLogin() {
  loginStatus.textContent = 'Đang mở cửa sổ đăng nhập...';
  if (googleLoginBtn) googleLoginBtn.disabled = true;
  if (openWebLoginBtn) openWebLoginBtn.disabled = true;

  const res = await send('open-app');
  if (googleLoginBtn) googleLoginBtn.disabled = false;
  if (openWebLoginBtn) openWebLoginBtn.disabled = false;

  if (!res?.ok) {
    loginStatus.textContent = res?.error || 'Không thể mở cửa sổ đăng nhập.';
    return;
  }
  loginStatus.textContent = 'Vui lòng hoàn tất đăng nhập trên cửa sổ HiVocab vừa mở...';
  startLoginPolling();
}

googleLoginBtn?.addEventListener('click', handleOpenLogin);
openWebLoginBtn?.addEventListener('click', handleOpenLogin);

checkAuthAgainBtn?.addEventListener('click', async () => {
  loginStatus.textContent = 'Đang kiểm tra phiên đăng nhập...';
  const authRes = await send('check-auth');
  if (authRes?.ok && authRes?.loggedIn) {
    loginStatus.textContent = '✓ Đã đồng bộ thành công!';
    setTimeout(() => checkAuthBackground(), 250);
  } else {
    loginStatus.textContent = 'Chưa tìm thấy phiên đăng nhập. Vui lòng đăng nhập trên HiVocab rồi thử lại.';
  }
});

logoutButton?.addEventListener('click', async () => {
  await send('logout');
  isLoggedIn = false;
  topicsReady = false;
  logoutButton.style.display = 'none';
  if (authStatus) authStatus.textContent = 'Đã đăng xuất · Vẫn tra được';
  updateSaveState();
});

modalRefreshBtn?.addEventListener('click', async () => {
  modalRefreshBtn.classList.add('is-refreshing');
  try {
    await loadTopics();
    if (_currentStep === 'topic' && _currentFolder) selectFolder(_currentFolder);
    else renderFolderStep();
  } catch (err) {
    modalStatus.style.display = 'block';
    modalStatus.style.color = 'var(--danger)';
    modalStatus.textContent = err?.message || 'Không thể làm mới danh sách.';
  } finally {
    setTimeout(() => modalRefreshBtn.classList.remove('is-refreshing'), 400);
  }
});

chrome.runtime.onMessage.addListener(message => {
  if (message?.type === 'login-success') {
    lookupCache.clear();
    stopLoginPolling();
    checkAuthBackground();
  }
  if (message?.type === 'logout-success') {
    lookupCache.clear();
    isLoggedIn = false;
    checkAuthBackground();
  }
  if (message?.type === 'topics-updated') {
    loadTopics().catch(() => {});
  }
});

backToHistoryBtn?.addEventListener('click', () => {
  termInput.value = '';
  showHistoryView();
  termInput.focus();
});

historyFilters?.addEventListener('click', (e) => {
  const btn = e.target.closest('.history-filter-btn');
  if (!btn) return;
  const nextFilter = btn.dataset.filter || 'all';
  if (nextFilter === _historyFilter) return;
  _historyFilter = nextFilter;
  historyFilters.querySelectorAll('.history-filter-btn').forEach(el => {
    const active = el.dataset.filter === _historyFilter;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  renderHistoryList();
});

historyList?.addEventListener('click', async (e) => {
  const removeBtn = e.target.closest('.history-remove-btn');
  if (removeBtn) {
    e.stopPropagation();
    const id = removeBtn.dataset.removeId;
    if (!id) return;
    const res = await send('remove-lookup-history', { id });
    if (res?.ok && Array.isArray(res.items)) {
      _historyItems = res.items;
      renderHistoryList();
    }
    return;
  }

  const row = e.target.closest('.history-item');
  if (!row) return;
  const word = row.dataset.historyWord;
  if (!word) return;
  termInput.value = word;
  runLookup(word, { origin: 'history' });
  resultCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

historyList?.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const row = e.target.closest('.history-item');
  if (!row || e.target.closest('.history-remove-btn')) return;
  e.preventDefault();
  const word = row.dataset.historyWord;
  if (!word) return;
  termInput.value = word;
  runLookup(word, { origin: 'history' });
});

clearHistoryBtn?.addEventListener('click', async () => {
  const res = await send('clear-lookup-history');
  if (res?.ok) {
    _historyItems = [];
    renderHistoryList();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes?.[HISTORY_STORAGE_KEY]) {
    const next = changes[HISTORY_STORAGE_KEY].newValue;
    _historyItems = Array.isArray(next) ? next : [];
    renderHistoryList();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  window.speechSynthesis?.getVoices();
  checkAuthBackground();
  loadLookupHistory();
  loadSelectedText();
  termInput.focus();
});
