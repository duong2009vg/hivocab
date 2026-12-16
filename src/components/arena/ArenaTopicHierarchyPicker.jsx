// src/components/arena/ArenaTopicHierarchyPicker.jsx
// Extension-style 3-layer hierarchical vocabulary picker (Folder -> Topic -> Test for Cam & IELTS Actual Tests).
// - allowPrivate=false (Quick Match 1v1): strictly shows public built-in folders & topics only.
// - allowPrivate=true  (Private Room / Single): shows user's own private folders/topics + public folders/topics.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Folder, BookOpen, FileText, Sparkles, X, Check } from 'lucide-react';
import { fetchArenaTopicTests } from '../../services/battleService.js';

export function formatArenaFolderLabel(category) {
  if (category === 'Common Words') return '60 Common Words';
  if (category === 'IELTS Actual Tests') return 'IELTS Actual Tests (Vol)';
  return category || 'Khác';
}

export function isTestStructuredTopic(topic) {
  if (!topic) return false;
  const cat = String(topic.category || '').trim().toLowerCase();
  const name = String(topic.name || '').trim().toLowerCase();
  return (
    cat === 'cam' ||
    cat.includes('cambridge') ||
    cat === 'ielts actual tests' ||
    cat.includes('actual') ||
    /^cam\s*\d+/i.test(name) ||
    /\bvol\s*\d+/i.test(name)
  );
}

export default function ArenaTopicHierarchyPicker({
  topics = [],
  allowPrivate = false,
  value = { mode: 'auto', folder: '', topicId: '', topicName: '', testId: '', testName: '' },
  onChange,
}) {
  const [step, setStep] = useState('folder'); // 'folder' | 'topic' | 'test'
  const [activeFolder, setActiveFolder] = useState('');
  const [activeTopic, setActiveTopic] = useState(null);
  const [topicTests, setTopicTests] = useState([]);
  const [loadingTests, setLoadingTests] = useState(false);

  // Filter strictly to public topics when allowPrivate is false (Quick Match 1v1)
  const scopedTopics = useMemo(() => {
    const list = Array.isArray(topics) ? topics : [];
    return allowPrivate ? list : list.filter((t) => t.isPublic === true);
  }, [topics, allowPrivate]);

  const folders = useMemo(() => {
    const map = new Map();
    for (const t of scopedTopics) {
      const key = String(t.category || (t.isMine && !t.isPublic ? 'Từ vựng của tôi' : 'Khác')).trim() || 'Khác';
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: formatArenaFolderLabel(key),
          topics: [],
          hasPrivate: false,
          privateCount: 0,
        });
      }
      const entry = map.get(key);
      entry.topics.push(t);
      if (!t.isPublic) {
        entry.hasPrivate = true;
        entry.privateCount += 1;
      }
    }
    const arr = Array.from(map.values()).map((f) => ({
      ...f,
      count: f.topics.length,
      topics: [...f.topics].sort((a, b) => {
        if (Boolean(!a.isPublic) !== Boolean(!b.isPublic)) return a.isPublic ? 1 : -1;
        return String(a.name || '').localeCompare(String(b.name || ''), 'vi', { numeric: true });
      }),
    }));

    return arr.sort((a, b) => {
      if (allowPrivate && a.hasPrivate !== b.hasPrivate) return a.hasPrivate ? -1 : 1;
      return b.count - a.count || a.label.localeCompare(b.label, 'vi');
    });
  }, [scopedTopics, allowPrivate]);

  // Reset drill-down if modal scope changes (e.g., switching between Quick Match and Private Room)
  useEffect(() => {
    setStep('folder');
    setActiveFolder('');
    setActiveTopic(null);
    setTopicTests([]);
    setLoadingTests(false);
  }, [allowPrivate]);

  const activeFolderObj = useMemo(
    () => folders.find((f) => f.key === activeFolder) || null,
    [folders, activeFolder]
  );

  const handleResetAuto = () => {
    onChange?.({
      mode: 'auto',
      folder: '',
      topicId: '',
      topicName: '',
      testId: '',
      testName: '',
    });
    setStep('folder');
    setActiveFolder('');
    setActiveTopic(null);
    setTopicTests([]);
  };

  const handleOpenFolder = (folderKey) => {
    setActiveFolder(folderKey);
    setActiveTopic(null);
    setTopicTests([]);
    setStep('topic');
  };

  const handleSelectWholeFolder = () => {
    if (!activeFolderObj) return;
    onChange?.({
      mode: 'folder',
      folder: activeFolderObj.key,
      topicId: '',
      topicName: '',
      testId: '',
      testName: '',
    });
  };

  const handleClickTopic = async (topic) => {
    if (!topic) return;
    if (isTestStructuredTopic(topic)) {
      setActiveTopic(topic);
      setLoadingTests(true);
      try {
        const tests = await fetchArenaTopicTests(topic.id);
        setLoadingTests(false);
        if (Array.isArray(tests) && tests.length > 0) {
          setTopicTests(tests);
          setStep('test');
          return;
        }
      } catch (_) {
        setLoadingTests(false);
      }
    }
    onChange?.({
      mode: 'topic',
      folder: activeFolder || topic.category || '',
      topicId: topic.id,
      topicName: topic.name,
      testId: '',
      testName: '',
    });
  };

  const handleSelectWholeTopic = () => {
    if (!activeTopic) return;
    onChange?.({
      mode: 'topic',
      folder: activeFolder || activeTopic.category || '',
      topicId: activeTopic.id,
      topicName: activeTopic.name,
      testId: '',
      testName: '',
    });
  };

  const handleSelectTest = (test) => {
    if (!activeTopic || !test) return;
    onChange?.({
      mode: 'topic',
      folder: activeFolder || activeTopic.category || '',
      topicId: activeTopic.id,
      topicName: activeTopic.name,
      testId: test.id,
      testName: test.name,
    });
  };

  const handleBack = () => {
    if (step === 'test') {
      setStep('topic');
      setActiveTopic(null);
      setTopicTests([]);
    } else {
      setStep('folder');
      setActiveFolder('');
    }
  };

  const selectionSummary = useMemo(() => {
    if (value?.mode === 'folder' && value.folder) {
      return `📁 ${formatArenaFolderLabel(value.folder)} · Ngẫu nhiên chủ đề`;
    }
    if (value?.mode === 'topic' && value.topicId) {
      const folderPrefix = value.folder ? `${formatArenaFolderLabel(value.folder)} › ` : '';
      const testSuffix = value.testName ? ` › ${value.testName}` : '';
      return `${folderPrefix}${value.topicName || 'Chủ đề đã chọn'}${testSuffix}`;
    }
    return allowPrivate
      ? '🎲 Tự động bốc ngẫu nhiên theo Level'
      : '🎲 Tự động bốc ngẫu nhiên theo Level (Bộ từ công khai)';
  }, [value, allowPrivate]);

  return (
    <div className="space-y-2">
      {/* Current Selection Summary Pill */}
      <div className="flex items-center justify-between gap-2 bg-[#FDF4DC] border-2 border-[#3D352E] rounded-2xl px-3 py-2">
        <div className="min-w-0 flex items-center gap-2">
          <span className="text-xs font-black text-[#3D352E] truncate">{selectionSummary}</span>
        </div>
        {value?.mode !== 'auto' && (
          <button
            type="button"
            onClick={handleResetAuto}
            title="Quay về ngẫu nhiên theo Level"
            className="px-2 py-0.5 rounded-full bg-white hover:bg-[#FAEBE1] border border-[#3D352E] text-[10px] font-black text-[#3D352E] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Mặc định</span>
          </button>
        )}
      </div>

      {/* Extension-style 3-Layer Drill-Down Box */}
      <div className="bg-white border-2 border-[#3D352E] rounded-2xl overflow-hidden">
        {/* Drill-down Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FAF5EB] border-b-2 border-[#E5D8CD]">
          <div className="flex items-center gap-1.5 min-w-0">
            {step !== 'folder' && (
              <button
                type="button"
                onClick={handleBack}
                className="px-2 py-0.5 rounded-full bg-white hover:bg-[#FDF4DC] border border-[#3D352E] text-[10px] font-black text-[#3D352E] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <span>{step === 'test' ? 'Chủ đề' : 'Thư mục'}</span>
              </button>
            )}
            <span className="text-[11px] font-black text-[#3D352E] truncate">
              {step === 'folder' && (allowPrivate ? 'Chọn Thư Mục (Cá nhân & Công khai)' : 'Chọn Thư Mục Công Khai')}
              {step === 'topic' && (activeFolderObj?.label || activeFolder)}
              {step === 'test' && `${activeTopic?.name || ''} · Chọn Test`}
            </span>
          </div>
          <span className="text-[10px] font-extrabold text-[#6E6259] shrink-0">
            {step === 'folder' && `${folders.length} thư mục`}
            {step === 'topic' && `${activeFolderObj?.count || 0} chủ đề`}
            {step === 'test' && `${topicTests.length} bài test`}
          </span>
        </div>

        {/* Drill-down Body */}
        <div className="max-h-[195px] overflow-y-auto p-2 space-y-1.5">
          {loadingTests ? (
            <div className="py-5 text-center text-xs font-bold text-[#557A46]">
              Đang tải danh sách bài Test...
            </div>
          ) : step === 'folder' ? (
            folders.length === 0 ? (
              <div className="py-4 text-center text-xs font-bold text-[#6E6259]">
                Chưa có thư mục nào khả dụng.
              </div>
            ) : (
              folders.map((f) => {
                const isSelectedFolder = value?.folder === f.key && value?.mode !== 'auto';
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => handleOpenFolder(f.key)}
                    className={`w-full px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isSelectedFolder
                        ? 'bg-[#EAF3E7] border-[#3D352E]'
                        : 'bg-[#FAF5EB]/60 hover:bg-[#FDF4DC] border-[#E5D8CD] hover:border-[#3D352E]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {f.hasPrivate ? (
                        <Sparkles className="w-3.5 h-3.5 text-[#ECA43B] shrink-0" />
                      ) : (
                        <Folder className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                      )}
                      <span className="text-xs font-extrabold text-[#3D352E] truncate">{f.label}</span>
                      {f.hasPrivate && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-[#FDF4DC] border border-[#3D352E]/30 text-[#8A5A00] shrink-0">
                          Cá nhân
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-black text-[#5E5147] inline-flex items-center gap-0.5 shrink-0">
                      <span>{f.count} chủ đề</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })
            )
          ) : step === 'topic' ? (
            <>
              {allowPrivate && activeFolderObj && (
                <button
                  type="button"
                  onClick={handleSelectWholeFolder}
                  className={`w-full px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    value?.mode === 'folder' && value?.folder === activeFolderObj.key
                      ? 'bg-[#EAF3E7] border-[#3D352E]'
                      : 'bg-[#FDF4DC]/70 hover:bg-[#FDF4DC] border-dashed border-[#3D352E]/40 hover:border-[#3D352E]'
                  }`}
                >
                  <span className="text-xs font-black text-[#3D352E]">
                    🎲 Bốc ngẫu nhiên cả thư mục này
                  </span>
                  {value?.mode === 'folder' && value?.folder === activeFolderObj.key && (
                    <Check className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                  )}
                </button>
              )}
              {(activeFolderObj?.topics || []).map((t) => {
                const isSelected = value?.mode === 'topic' && value?.topicId === t.id;
                const hasTestLayer = isTestStructuredTopic(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleClickTopic(t)}
                    className={`w-full px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF3E7] border-[#3D352E]'
                        : 'bg-white hover:bg-[#FDF4DC] border-[#E5D8CD] hover:border-[#3D352E]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {!t.isPublic ? (
                        <Sparkles className="w-3.5 h-3.5 text-[#ECA43B] shrink-0" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                      )}
                      <span className="text-xs font-extrabold text-[#3D352E] truncate">{t.name}</span>
                    </div>
                    <span className="text-[10px] font-black text-[#5E5147] inline-flex items-center gap-1 shrink-0">
                      <span>{t.wordCount || '?'} từ</span>
                      {hasTestLayer ? (
                        <ChevronRight className="w-3.5 h-3.5 text-[#557A46]" />
                      ) : isSelected ? (
                        <Check className="w-3.5 h-3.5 text-[#557A46]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSelectWholeTopic}
                className={`w-full px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                  value?.mode === 'topic' && value?.topicId === activeTopic?.id && !value?.testId
                    ? 'bg-[#EAF3E7] border-[#3D352E]'
                    : 'bg-[#FDF4DC]/70 hover:bg-[#FDF4DC] border-dashed border-[#3D352E]/40 hover:border-[#3D352E]'
                }`}
              >
                <span className="text-xs font-black text-[#3D352E]">
                  🎲 Toàn bộ {activeTopic?.name} (tất cả Test)
                </span>
                {value?.mode === 'topic' && value?.topicId === activeTopic?.id && !value?.testId && (
                  <Check className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                )}
              </button>
              {topicTests.map((test) => {
                const isSelected =
                  value?.mode === 'topic' && value?.topicId === activeTopic?.id && value?.testId === test.id;
                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={() => handleSelectTest(test)}
                    className={`w-full px-3 py-2 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#EAF3E7] border-[#3D352E]'
                        : 'bg-white hover:bg-[#FDF4DC] border-[#E5D8CD] hover:border-[#3D352E]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#557A46] shrink-0" />
                      <span className="text-xs font-extrabold text-[#3D352E] truncate">{test.name}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#557A46] shrink-0" />}
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
