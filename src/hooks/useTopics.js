// src/hooks/useTopics.js
// Reactive Hook for Topics & Folders management in pure React
import { useState, useEffect, useCallback, useMemo } from 'react';
import { getTopics, getCachedTopics, deleteTopic as apiDeleteTopic, renameTopic as apiRenameTopic, deleteFolderCascade, isUserPro as checkPro, isProtectedPublicFolder } from '../services/topicsService.js';
import { useRoute } from '../router/RouteContext.jsx';
import { useAuth } from '../providers/AuthProvider.jsx';

export const DEFAULT_TOPIC_CATEGORIES = [
  'Từ vựng của tôi',
  'personal',
  'Học sinh giỏi',
  '9+ THPT Quốc Gia 2027',
  'THPT/ĐGNL',
  'THPT-QG',
  'CAM',
  'IELTS Actual Tests',
  'Destination C1-C2',
  'IELTS',
  'CEFR',
  'SAT',
  'SAT 3500',
  'TOEIC',
  'Common Words',
  'general',
];

export function getCategoryIcon(category) {
  const compact = String(category || 'general').trim().toLowerCase().replace(/[\s/_-]+/g, '');
  if (compact.includes('tuvungcuatoi') || compact.includes('cuatoi')) return 'folder_special';
  if (compact.includes('actual') || compact.includes('vol')) return 'library_books';
  if (compact.includes('dest')) return 'school';
  if (compact === 'cam' || compact.includes('cambridge')) return 'menu_book';
  if (compact.includes('sat')) return 'school';
  if (compact.includes('ielts') || compact.includes('toeic')) return 'military_tech';
  if (compact.includes('cefr')) return 'workspace_premium';
  if (compact.includes('hocsinhgioi') || compact.includes('họcsinhgiỏi') || compact === 'hsg') return 'emoji_events';
  if (compact.includes('thpt')) return 'school';
  if (compact.includes('common')) return 'auto_stories';
  if (compact.includes('idiom') || compact.includes('collocation')) return 'format_quote';
  if (compact.includes('general')) return 'public';
  return 'folder';
}

function getDeletedFolders() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem('hivocab_deleted_folders') || '[]');
    if (!Array.isArray(raw)) return [];
    // Never allow protected/public system folders to stay hidden in hivocab_deleted_folders
    const filtered = raw
      .map((s) => String(s || '').trim().toLowerCase())
      .filter((key) => key && !isProtectedPublicFolder(key));
    if (filtered.length !== raw.length) {
      localStorage.setItem('hivocab_deleted_folders', JSON.stringify(filtered));
    }
    return filtered;
  } catch {
    return [];
  }
}

function getSavedUserFolders() {
  if (typeof window === 'undefined') return [];
  try {
    let folders = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
    if (!Array.isArray(folders)) folders = [];
    if (!folders.some(f => (f?.name || '').trim().toLowerCase() === 'từ vựng của tôi')) {
      folders.unshift({ name: 'Từ vựng của tôi', isExam: false });
    }
    return folders;
  } catch {
    return [{ name: 'Từ vựng của tôi', isExam: false }];
  }
}

export function useTopics() {
  const [topics, setTopics] = useState(getCachedTopics);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(() => {
    const initial = getCachedTopics();
    return !initial || initial.length === 0;
  });
  const [error, setError] = useState(null);
  const [isUserPro, setIsUserPro] = useState(() => (typeof window !== 'undefined' ? Boolean(window._isUserPro) : false));
  const [searchQuery, setSearchQuery] = useState('');

  const { navigateTo } = useRoute();
  const { user } = useAuth();
  const currentUserId = user?.id || null;

  const applyTopics = useCallback((list, proStatus) => {
    const sorted = (Array.isArray(list) ? list : []).map((t) => {
      const catKey = String(t?.category || '').trim().toLowerCase();
      if (catKey === 'personal') {
        return { ...t, category: 'Từ vựng của tôi' };
      }
      return t;
    });
    sorted.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
    setTopics(sorted);
    if (proStatus !== undefined) setIsUserPro(proStatus);
    if (typeof window !== 'undefined') {
      window._allTopics = sorted;
      if (proStatus !== undefined) window._isUserPro = proStatus;
    }
  }, []);

  const fetchTopics = useCallback(async (force = false) => {
    try {
      if (!getCachedTopics().length) setLoading(true);
      setError(null);
      const [data, proStatus] = await Promise.all([
        getTopics(force),
        checkPro().catch(() => false),
      ]);
      applyTopics(data, proStatus);
    } catch (err) {
      console.error('[useTopics] Error loading topics:', err);
      if (!getCachedTopics().length) {
        setError(err?.message || 'Không thể tải danh sách chủ đề.');
      }
    } finally {
      setLoading(false);
    }
  }, [applyTopics]);

  useEffect(() => {
    // Kick off initial fetch (returns cache instantly if available, fetches fresh in background)
    fetchTopics();

    // Listen for background revalidation and mutation events. Events emitted by
    // create/add/bulk flows invalidate the topic cache, so force a fresh query.
    const onTopicsUpdated = (e) => {
      if (Array.isArray(e.detail) && e.detail.length > 0) {
        applyTopics(e.detail, undefined);
        setLoading(false);
        return;
      }
      fetchTopics(true);
    };
    const onWordsUpdated = () => fetchTopics(true);
    window.addEventListener('hi:topics-updated', onTopicsUpdated);
    window.addEventListener('hivocab:word-added', onWordsUpdated);
    window.addEventListener('hivocab:words-bulk-added', onWordsUpdated);
    window.addEventListener('hivocab:word-reviewed', onWordsUpdated);
    window.addEventListener('hivocab:study-session-completed', onWordsUpdated);
    return () => {
      window.removeEventListener('hi:topics-updated', onTopicsUpdated);
      window.removeEventListener('hivocab:word-added', onWordsUpdated);
      window.removeEventListener('hivocab:words-bulk-added', onWordsUpdated);
      window.removeEventListener('hivocab:word-reviewed', onWordsUpdated);
      window.removeEventListener('hivocab:study-session-completed', onWordsUpdated);
    };
  }, [applyTopics, fetchTopics]);

  // Build categories list
  const categories = useMemo(() => {
    const deletedFolders = getDeletedFolders();
    const seen = new Set();
    const result = [{ id: 'all', label: 'Tất cả', icon: 'apps' }];

    topics.forEach(topic => {
      const val = String(topic.category || 'general').trim() || 'general';
      const key = val.toLowerCase();
      // Never hide protected folders OR any folder containing public/system topics
      const isPublicTopic = !topic.user_id || topic.is_public === true;
      if (deletedFolders.includes(key) && !isProtectedPublicFolder(key) && !isPublicTopic) return;
      if (!seen.has(key)) {
        seen.add(key);
        result.push({ id: val, label: val, icon: getCategoryIcon(val) });
      }
    });

    getSavedUserFolders().forEach(f => {
      if (!f?.name) return;
      const key = f.name.trim().toLowerCase();
      if (deletedFolders.includes(key)) return;
      if (!seen.has(key)) {
        seen.add(key);
        result.push({ id: f.name, label: f.name, icon: f.isExam ? 'menu_book' : 'folder' });
      }
    });

    if (typeof window !== 'undefined') {
      window._topicCategories = result;
    }
    return result;
  }, [topics]);

  // Build folders list: user's personal folders ("Từ vựng của tôi", "personal", custom folders)
  // ALWAYS appear first, followed by the web's public/system folders in DEFAULT_TOPIC_CATEGORIES order.
  const folderList = useMemo(() => {
    const list = categories.filter(c => c.id !== 'all');
    const defaultOrder = DEFAULT_TOPIC_CATEGORIES.map(c => c.toLowerCase());

    const getFolderPriority = (catId) => {
      const key = String(catId || '').trim().toLowerCase();
      if (key === 'từ vựng của tôi') return 0;
      if (key === 'personal') return 1;
      if (!isProtectedPublicFolder(key)) return 2; // User-created custom folders
      return 3; // Public / system folders of the web
    };

    list.sort((a, b) => {
      const prioA = getFolderPriority(a.id);
      const prioB = getFolderPriority(b.id);
      if (prioA !== prioB) return prioA - prioB;

      const idxA = defaultOrder.indexOf(a.id.toLowerCase());
      const idxB = defaultOrder.indexOf(b.id.toLowerCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.label.localeCompare(b.label);
    });

    return list.map(cat => {
      const catTopics = topics.filter(t => String(t.category || '').trim().toLowerCase() === String(cat.id || '').trim().toLowerCase());
      const count = catTopics.length;
      const totalProgress = catTopics.reduce((sum, t) => sum + (t.progress || 0), 0);
      const avgProgress = count > 0 ? Math.round(totalProgress / count) : 0;
      const canDelete =
        Boolean(currentUserId) &&
        !isProtectedPublicFolder(cat.id) &&
        catTopics.every(
          (t) =>
            Boolean(t.user_id) &&
            String(t.user_id) === String(currentUserId) &&
            t.is_public !== true
        );
      return {
        ...cat,
        count,
        avgProgress,
        canDelete,
        topics: catTopics,
      };
    });
  }, [categories, topics, currentUserId]);

  // Filtered topics when inside a specific category or searching
  const filteredTopics = useMemo(() => {
    let result = topics;
    if (activeCategory !== 'all') {
      const activeKey = String(activeCategory || '').trim().toLowerCase();
      result = result.filter(t => String(t.category || '').trim().toLowerCase() === activeKey);
    }
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      result = result.filter(t => (t.name || '').toLowerCase().includes(query));
    }
    return result;
  }, [topics, activeCategory, searchQuery]);

  const openTopic = useCallback((topicId, topicName, category) => {
    let t = topics.find(item => item.id === topicId);
    const finalName = topicName || t?.name || '—';
    const finalCat = category || t?.category || 'general';

    if (typeof window !== 'undefined') {
      window._currentTopicId = topicId;
      window._currentTopicName = finalName;
      window._currentCategory = finalCat;
      window._currentCategoryName = finalCat;
      window._currentPassageId = null;
      window._currentPassageNumber = null;
      window._currentPassageTitle = null;
      window._currentTopicLabel = null;
      window._currentTestId = null;
      window._currentTestIndex = 0;
      window._currentLessonIndex = null;
      window._currentLessonWords = [];
      window._currentLessonWordsKey = null;
      try {
        sessionStorage.setItem('hi_current_lesson_state', JSON.stringify({
          topicId,
          topicName: finalName,
          category: finalCat,
        }));
      } catch (_) {}
    }

    navigateTo('topic-detail');
  }, [topics, navigateTo]);

  const handleRenameTopic = useCallback(async (topicId, newName) => {
    const trimmed = String(newName || '').trim();
    if (!topicId) return false;
    if (!trimmed) {
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast('Tên chủ đề không được để trống.', 'error');
      }
      return false;
    }
    try {
      await apiRenameTopic(topicId, trimmed);
      setTopics((prev) => {
        const next = prev.map((t) => (String(t.id) === String(topicId) ? { ...t, name: trimmed } : t));
        next.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
        if (typeof window !== 'undefined') {
          window._allTopics = next;
        }
        return next;
      });
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast('Đã đổi tên chủ đề thành công.', 'success');
      }
      return true;
    } catch (err) {
      console.error('[useTopics] Error renaming topic:', err);
      if (typeof window !== 'undefined' && typeof window.showHiToast === 'function') {
        window.showHiToast(err?.message || 'Không thể đổi tên chủ đề.', 'error');
      }
      return false;
    }
  }, []);

  const handleDeleteTopic = useCallback(async (topicId, _topicName, { skipConfirm = false } = {}) => {
    const targetTopic = topics.find((t) => String(t.id) === String(topicId));
    if (
      !currentUserId ||
      !targetTopic ||
      !targetTopic.user_id ||
      String(targetTopic.user_id) !== String(currentUserId) ||
      targetTopic.is_public === true
    ) {
      window.showHiToast?.('Chỉ có thể xóa chủ đề do chính bạn tạo.', 'error');
      return false;
    }
    if (!skipConfirm && !window.confirm(`Bạn có chắc chắn muốn xóa chủ đề "${targetTopic.name || 'này'}" không? Hành động này không thể hoàn tác.`)) {
      return false;
    }
    try {
      await apiDeleteTopic(topicId);
      setTopics(prev => {
        const next = prev.filter(t => t.id !== topicId);
        if (typeof window !== 'undefined') {
          window._allTopics = next;
          window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: next }));
          window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { deletedTopicId: topicId, timestamp: Date.now() } }, window.location.origin);
        }
        return next;
      });
      window.showHiToast?.('Đã xóa chủ đề thành công.', 'success');
      return true;
    } catch (err) {
      window.showHiToast?.(err?.message || 'Không thể xóa chủ đề.', 'error');
      return false;
    }
  }, [topics, currentUserId]);

  const handleDeleteFolder = useCallback(async (folderId, folderName, { skipConfirm = false } = {}) => {
    const name = folderName || folderId;
    const folderKey = String(folderId || '').trim().toLowerCase();
    const topicsInFolder = topics.filter(
      (t) => String(t.category || '').trim().toLowerCase() === folderKey
    );
    const allOwnedCustom = topicsInFolder.every(
      (t) =>
        Boolean(t.user_id) &&
        String(t.user_id) === String(currentUserId) &&
        t.is_public !== true
    );

    if (!currentUserId || isProtectedPublicFolder(folderKey) || !allOwnedCustom) {
      window.showHiToast?.('Không thể xóa thư mục công khai hoặc mặc định của hệ thống.', 'error');
      return false;
    }

    if (!skipConfirm && !window.confirm(`Bạn có chắc chắn muốn xóa thư mục "${name}" không?\nTất cả các chủ đề bạn tạo bên trong thư mục này cũng sẽ bị xóa.`)) {
      return false;
    }

    try {
      // 1. Delete all user-owned topics in this custom folder
      for (const t of topicsInFolder) {
        await apiDeleteTopic(t.id);
      }

      // 2. Clean up custom folder from Supabase + user folders list
      try {
        await deleteFolderCascade(name);
      } catch (err) {
        console.warn('[handleDeleteFolder] deleteFolderCascade:', err);
      }

      try {
        let savedFolders = JSON.parse(localStorage.getItem('hivocab_user_folders') || '[]');
        if (Array.isArray(savedFolders)) {
          savedFolders = savedFolders.filter(
            (f) => (f?.name || '').trim().toLowerCase() !== folderKey
          );
          localStorage.setItem('hivocab_user_folders', JSON.stringify(savedFolders));
        }
      } catch (_) {}

      // 3. Update local state
      const nextTopics = topics.filter(
        t => String(t.category || '').trim().toLowerCase() !== folderKey
      );
      setTopics(nextTopics);
      if (typeof window !== 'undefined') {
        window._allTopics = nextTopics;
      }

      // 4. If currently inside this folder, go back to first folder / all
      if (activeCategory.toLowerCase() === folderKey) {
        setActiveCategory('all');
      }

      // 5. Trigger update & toast
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('hi:topics-updated', { detail: nextTopics }));
        window.postMessage({ source: 'hi-vocab-app', action: 'topics-updated', detail: { deletedFolder: name, timestamp: Date.now() } }, window.location.origin);
        window.showHiToast?.(`Đã xóa thư mục "${name}" thành công!`, 'success');
      }
      return true;
    } catch (err) {
      console.error('[useTopics] Error deleting folder:', err);
      window.showHiToast?.(err?.message || 'Không thể xóa thư mục.', 'error');
      return false;
    }
  }, [topics, activeCategory, currentUserId]);

  return {
    topics,
    loading,
    error,
    categories,
    activeCategory,
    setActiveCategory,
    folderList,
    filteredTopics,
    isUserPro,
    searchQuery,
    setSearchQuery,
    openTopic,
    handleRenameTopic,
    handleDeleteTopic,
    handleDeleteFolder,
    refresh: () => fetchTopics(true),
  };
}

export default useTopics;
