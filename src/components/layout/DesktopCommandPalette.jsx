// src/components/layout/DesktopCommandPalette.jsx
// Productivity Command Palette (Ctrl+K / ⌘K) — Quick Jump & Instant Dictionary Lookup
// Built on native <CrayonDialog> top-layer · Cozy Crayon 60/30/10
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Home,
  Folder,
  BookMarked,
  Map,
  BookOpenText,
  Mic,
  Gamepad2,
  Globe,
  User,
  ArrowRight,
  CornerDownLeft,
} from 'lucide-react';
import { useRoute } from '../../router/RouteContext.jsx';
import { CrayonDialog } from '../ui/crayon/index.jsx';

const QUICK_ROUTES = [
  { id: 'dashboard', label: 'Trang chủ', sub: 'Tổng quan FSRS-6 & nhiệm vụ hôm nay', icon: Home, group: 'Điều hướng' },
  { id: 'topics', label: 'Chủ đề từ vựng', sub: 'Học theo chủ đề & bài học', icon: Folder, group: 'Điều hướng' },
  { id: 'vocabulary', label: 'Sổ từ cá nhân', sub: 'Quản lý toàn bộ từ đã lưu', icon: BookMarked, group: 'Điều hướng' },
  { id: 'exercises', label: 'Lộ trình THPT 9+', sub: '48 đề thi thử & 29 chuyên đề', icon: Map, group: 'Phòng luyện tập' },
  { id: 'bilingual-reading', label: 'Đọc song ngữ IELTS', sub: 'Báo & bài đọc Cambridge', icon: BookOpenText, group: 'Phòng luyện tập' },
  { id: 'studio', label: 'Shadowing & Dictation', sub: 'Video song ngữ & chấm phát âm AI', icon: Mic, group: 'Phòng luyện tập' },
  { id: 'arena', label: 'Vocab Battle', sub: 'PvP & game phản xạ từ vựng', icon: Gamepad2, group: 'Phòng luyện tập' },
  { id: 'dictionary', label: 'Tra cứu từ điển', sub: 'Anh–Việt, IPA & ví dụ chuẩn', icon: Search, group: 'Công cụ' },
  { id: 'library', label: 'Thư viện cộng đồng', sub: 'Khám phá bộ từ chia sẻ', icon: Globe, group: 'Công cụ' },
  { id: 'profile', label: 'Hồ sơ & Cài đặt', sub: 'Nhịp độ FSRS-6, gói thành viên & thẻ học tập', icon: User, group: 'Công cụ' },
];

export function DesktopCommandPalette() {
  const { navigateTo } = useRoute();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onOpenEvent = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('hi:open-command-palette', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hi:open-command-palette', onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const trimmed = query.trim();

  const items = useMemo(() => {
    const lower = trimmed.toLowerCase();
    const matched = lower
      ? QUICK_ROUTES.filter(
          (r) => r.label.toLowerCase().includes(lower) || r.sub.toLowerCase().includes(lower) || r.id.includes(lower)
        )
      : QUICK_ROUTES;

    const list = matched.map((r) => ({ ...r, type: 'route' }));
    if (trimmed.length > 0) {
      list.unshift({
        id: `dict:${trimmed}`,
        type: 'dict',
        word: trimmed,
        label: `Tra từ điển: "${trimmed}"`,
        sub: 'Mở nghĩa Anh–Việt, IPA và ví dụ tức thì',
        icon: Search,
      });
    }
    return list;
  }, [trimmed]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  const executeItem = (item) => {
    if (!item) return;
    setOpen(false);
    if (item.type === 'dict') {
      if (typeof window !== 'undefined') {
        window._pendingDictionaryQuery = item.word;
        window.dispatchEvent(new CustomEvent('hivocab:dict-lookup', { detail: { word: item.word } }));
      }
      navigateTo('dictionary');
      return;
    }
    if (item.id === 'bilingual-reading' && typeof window !== 'undefined') {
      window._bilingualEntryOrigin = 'hub';
      window._currentPassageId = null;
      window.dispatchEvent(new CustomEvent('hi:bilingual-open-hub'));
    }
    navigateTo(item.id);
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(items[activeIndex] || items[0]);
    }
  };

  return (
    <CrayonDialog
      open={open}
      onClose={() => setOpen(false)}
      sheetOnMobile={false}
      ariaLabel="Tra nhanh và điều hướng"
      className="max-w-lg p-0"
    >
      <div className="bg-[#FFFDF9] flex flex-col">
        {/* Search Input Row */}
        <div className="px-4 py-3 border-b border-[#E3D7C5] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#4D6B53] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Nhập từ cần tra hoặc tên phòng học..."
            className="flex-1 bg-transparent border-none text-[15px] font-bold text-[#382E2B] placeholder:text-[#8E8176] focus:outline-none"
          />
          <kbd className="px-2 py-0.5 rounded-md bg-[#FAF5EB] border border-[#E3D7C5] text-[11px] font-mono font-bold text-[#6E6259]">
            Esc
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => executeItem(item)}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-[#E8F1E8] text-[#382E2B]' : 'hover:bg-[#FAF5EB] text-[#382E2B]'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    item.type === 'dict'
                      ? 'bg-[#FBECE7] text-[#D95D39]'
                      : isSelected
                      ? 'bg-[#4D6B53] text-white'
                      : 'bg-[#FAF5EB] text-[#6E6259] border border-[#E3D7C5]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-bold truncate leading-snug">{item.label}</div>
                  <div className="text-[12px] font-semibold text-[#6E6259] truncate">{item.sub}</div>
                </div>
                {isSelected ? (
                  <CornerDownLeft className="w-4 h-4 text-[#4D6B53] shrink-0" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-[#A5988C] shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Quiet Keyboard Footer */}
        <div className="px-4 py-2 bg-[#FAF5EB] border-t border-[#E3D7C5] flex items-center justify-between text-[11px] font-semibold text-[#6E6259]">
          <span>Dùng ↑ ↓ để chọn · Enter để mở</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </CrayonDialog>
  );
}

export default DesktopCommandPalette;
