import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  BookOpen,
  Heart,
  Search,
  Share2,
  Download,
  Compass,
  Folder,
  MessageSquare,
  RotateCcw,
  Send,
  Globe,
  Lock,
  X,
  Volume2,
  Plus,
  Trophy,
  Flag,
  Lightbulb,
  Award,
  Flame,
  ArrowRight,
  AlertCircle,
  ChevronLeft,
  Check,
} from 'lucide-react';
import { useLibrary } from '../../hooks/useLibrary';
import { useCommunityChat } from '../../hooks/useCommunityChat';
import { CommunityChatWidget } from '../library/CommunityChatWidget';
import { useModal } from '../../context/ModalContext';
import { useRoute } from '../../router/RouteContext';
import { CrayonCard, CrayonButton, CrayonChip, CrayonInput, attachSheetSwipeDismiss } from '../ui/crayon/index.jsx';

const TRUSTED_AVATAR_HOST_SUFFIXES = [
  '.googleusercontent.com',
  '.supabase.co',
  '.r2.dev',
  '.r2.cloudflarestorage.com',
  'avatars.githubusercontent.com',
  'hivocab.site',
  '.hivocab.site',
];

function getSafeAvatarUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const ok = TRUSTED_AVATAR_HOST_SUFFIXES.some((s) =>
      s.startsWith('.') ? host.endsWith(s) : host === s
    );
    return ok ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function formatTimeAgo(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now - date) / 1000);

  if (diffInSeconds < 60) return 'Vừa xong';
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes} phút trước`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours} giờ trước`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 30) return `${diffInDays} ngày trước`;
  const diffInMonths = Math.floor(diffInDays / 30);
  if (diffInMonths < 12) return `${diffInMonths} tháng trước`;
  const diffInYears = Math.floor(diffInMonths / 12);
  return `${diffInYears} năm trước`;
}

function getInitials(name) {
  if (!name) return 'HV';
  return name.substring(0, 2).toUpperCase();
}

function isMaterialIcon(val) {
  if (!val || typeof val !== 'string') return false;
  return /^[a-z0-9_-]+$/i.test(val.trim());
}

function renderTopicIcon(icon, className = '') {
  if (!icon) return <BookOpen className={`w-4 h-4 text-[#4D6B53] inline-block shrink-0 ${className}`} />;
  const trimmed = icon.trim();
  if (isMaterialIcon(trimmed)) {
    return <BookOpen className={`w-4 h-4 text-[#4D6B53] inline-block shrink-0 ${className}`} />;
  }
  return <span className={`select-none ${className}`}>{trimmed}</span>;
}

function LoadingSpinner() {
  return (
    <div className="flex flex-col items-center justify-center p-12 gap-3">
      <div className="w-10 h-10 border-4 border-[#3D352E]/20 border-t-[#DE5D53] rounded-full animate-spin" />
      <span className="text-xs sm:text-sm font-bold text-[#786F66]">Đang nạp dữ liệu cộng đồng sáp màu...</span>
    </div>
  );
}

function ErrorState({ error, onRetry }) {
  return (
    <CrayonCard variant="elevated" padding="lg" className="flex flex-col items-center justify-center p-10 text-center">
      <AlertCircle className="w-10 h-10 text-[#DE5D53] mb-2" />
      <h3 className="text-base font-black text-[#3D352E] mb-1">Không thể tải dữ liệu thư viện</h3>
      <p className="text-xs sm:text-sm text-[#786F66] max-w-sm mb-4 font-semibold">{error}</p>
      <CrayonButton
        variant="secondary"
        size="md"
        onClick={onRetry}
        className="gap-1.5"
      >
        <RotateCcw className="w-4 h-4" />
        <span>Thử lại ngay</span>
      </CrayonButton>
    </CrayonCard>
  );
}

function EmptyState({ tab, onOpenCreate }) {
  const isMy = tab === 'my';
  const isLiked = tab === 'liked';

  return (
    <CrayonCard variant="elevated" padding="lg" className="flex flex-col items-center justify-center p-12 text-center">
      {isMy ? (
        <Folder className="w-12 h-12 text-[#DE5D53] mb-3" />
      ) : isLiked ? (
        <Heart className="w-12 h-12 text-[#DE5D53] mb-3" />
      ) : (
        <Search className="w-12 h-12 text-[#786F66] mb-3" />
      )}
      <h3 className="text-lg font-black text-[#3D352E] mb-1">
        {isMy
          ? 'Bạn chưa tạo bộ từ nào'
          : isLiked
            ? 'Chưa có bộ từ yêu thích'
            : 'Chưa có bộ từ công khai phù hợp'}
      </h3>
      <p className="text-xs sm:text-sm text-[#786F66] max-w-sm mb-5 font-semibold">
        {isMy
          ? 'Tạo các bộ từ cá nhân của bạn để học tập bằng phương pháp sáp màu và chia sẻ cùng cộng đồng.'
          : isLiked
            ? 'Khám phá các bộ từ nổi bật và bấm biểu tượng trái tim để lưu lại vào bộ sưu tập cá nhân.'
            : 'Hãy thử đổi từ khóa/hashtag hoặc trở thành người tiên phong chia sẻ bộ từ vựng của bạn lên cộng đồng nhé!'}
      </p>
      {(isMy || tab === 'feed') && (
        <CrayonButton
          variant="secondary"
          size="md"
          onClick={onOpenCreate}
          className="gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>{isMy ? 'Tạo bộ từ mới ngay' : 'Tạo & Chia sẻ bộ từ ngay'}</span>
        </CrayonButton>
      )}
    </CrayonCard>
  );
}

function LibraryBottomSheetOverlay({
  onClose,
  zClass = 'z-[60]',
  backdropClass = 'bg-black/40',
  panelClass = 'w-full max-w-2xl',
  showHandle = false,
  children,
}) {
  const sheetRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return undefined;
    return attachSheetSwipeDismiss(el, {
      onDismiss: () => closeRef.current?.(),
    });
  }, []);

  return (
    <div
      className={`fixed inset-0 ${zClass} flex items-end sm:items-center justify-center ${backdropClass} backdrop-blur-xs p-0 sm:p-4`}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        className={panelClass}
      >
        {showHandle && (
          <div
            aria-hidden="true"
            data-sheet-handle="true"
            style={{ touchAction: 'none' }}
            className="sm:hidden shrink-0 pt-2.5 pb-1 flex justify-center bg-[#FAF5EB]/95 cursor-grab active:cursor-grabbing"
          >
            <span className="w-10 h-1.5 rounded-full bg-[#D5C7B2]" />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

function CommentsDrawer({ lib }) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      lib.submitComment();
    }
  };

  return (
    <LibraryBottomSheetOverlay
      onClose={lib.closeComments}
      zClass="z-[60]"
      backdropClass="bg-black/40"
      panelClass="bg-[#FAF5EB] w-full max-w-xl h-[80vh] sm:h-[600px] rounded-t-3xl sm:rounded-3xl flex flex-col shadow-[0_6px_0px_#3D352E] border-2 border-[#3D352E] overflow-hidden"
      showHandle
    >
      <div className="flex items-center justify-between p-4 border-b-2 border-dashed border-[#3D352E]/20 sticky top-0 bg-[#FAF5EB]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#557A46]" />
            <h3 className="font-black text-base sm:text-lg text-[#3D352E] truncate pr-4">
              Bình luận: {lib.activeCommentsTitle || 'Bộ từ vựng'}
            </h3>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={lib.closeComments}
            className="w-9 h-9 p-0"
            aria-label="Đóng bình luận"
          >
            <X className="w-4 h-4" />
          </CrayonButton>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {lib.isCommentsLoading ? (
            <LoadingSpinner />
          ) : lib.comments.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center opacity-70 p-8">
              <MessageSquare className="w-10 h-10 text-[#786F66]/50 mb-2" />
              <p className="text-sm font-bold text-[#786F66]">Chưa có bình luận nào.<br/>Hãy là người đầu tiên để lại lời nhắn cùng các bạn học!</p>
            </div>
          ) : (
            lib.comments.map(c => (
              <div key={c.id} className="flex gap-3">
                <div className="w-9 h-9 rounded-full flex items-center justify-center bg-[#EAF5E4] border-2 border-[#3D352E] text-[#557A46] font-black text-xs shrink-0 mt-0.5 shadow-[0_2px_0px_#3D352E]">
                  {getSafeAvatarUrl(c.author_avatar) ? (
                    <img src={getSafeAvatarUrl(c.author_avatar)} alt="" width={36} height={36} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    getInitials(c.author_name)
                  )}
                </div>
                <div className="flex flex-col bg-white rounded-2xl p-3 max-w-[85%] border-2 border-[#3D352E]/20 shadow-xs">
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="font-extrabold text-xs sm:text-sm text-[#3D352E]">{c.author_name || 'Học viên'}</span>
                    <span className="text-[10px] text-[#786F66]">{formatTimeAgo(c.created_at)}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#3D352E] whitespace-pre-wrap leading-relaxed font-medium">{c.content}</p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-3.5 border-t-2 border-[#3D352E]/15 bg-[#FAF5EB] flex gap-2 items-end">
          <textarea
            value={lib.commentInput}
            onChange={(e) => lib.setCommentInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Viết bình luận... (Ctrl+Enter để gửi nhanh)"
            className="flex-1 bg-white rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-[#3D352E] placeholder:text-[#786F66]/70 outline-none border-2 border-[#3D352E] focus:ring-2 focus:ring-[#557A46] resize-none max-h-[120px] min-h-[44px] font-semibold"
            rows={1}
          />
          <CrayonButton
            variant="secondary"
            size="sm"
            onClick={lib.submitComment}
            disabled={!lib.commentInput.trim() || lib.isSubmittingComment}
            className="w-11 h-11 p-0 shrink-0"
            aria-label="Gửi bình luận"
          >
            <Send className="w-4 h-4" />
          </CrayonButton>
        </div>
    </LibraryBottomSheetOverlay>
  );
}

function HashtagPublishModal({ lib }) {
  const toggleTag = (tag) => {
    lib.setSelectedTags(prev => 
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-[#FAF5EB] w-full max-w-[440px] rounded-3xl flex flex-col shadow-[0_6px_0px_#3D352E] p-6 border-2 border-[#3D352E]">
        <BookOpen className="w-10 h-10 text-[#DE5D53] mx-auto mb-3" />
        <h3 className="font-black text-xl text-center text-[#3D352E] mb-1">Công khai bộ từ vựng</h3>
        <p className="text-center text-[#786F66] text-xs font-semibold mb-4 leading-relaxed">
          Thêm mô tả và hashtag để bộ từ của bạn tiếp cận hàng ngàn học viên trên Thư Viện Sáp Màu.
        </p>

        <textarea
          value={lib.publishDescription}
          onChange={(e) => lib.setPublishDescription(e.target.value)}
          placeholder="Mô tả ngắn gọn về bộ từ vựng này..."
          className="w-full bg-white rounded-2xl p-3.5 text-xs sm:text-sm text-[#3D352E] placeholder:text-[#786F66]/70 outline-none border-2 border-[#3D352E] focus:ring-2 focus:ring-[#557A46] resize-none h-24 mb-4 font-medium"
        />

        <p className="text-xs font-black text-[#3D352E] mb-2">Chọn ít nhất 1 hashtag <span className="text-[#DE5D53]">*</span></p>
        <div className="flex flex-wrap gap-2 mb-6 max-h-[140px] overflow-y-auto pb-2">
          {lib.SUGGESTED_HASHTAGS.map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] cursor-pointer ${
                lib.selectedTags.includes(tag)
                  ? 'bg-[#3D6130] text-white'
                  : 'bg-white text-[#3D352E] hover:bg-[#FAEBE1]'
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>

        <div className="flex gap-3">
          <CrayonButton
            variant="outline"
            size="md"
            onClick={lib.cancelPublish}
            disabled={lib.isPublishing}
            className="flex-1"
          >
            Hủy
          </CrayonButton>
          <CrayonButton
            variant="primary"
            size="md"
            onClick={lib.confirmPublish}
            disabled={lib.isPublishing || lib.selectedTags.length === 0}
            className="flex-1 gap-2"
          >
            {lib.isPublishing ? 'Đang đăng tải...' : 'Đăng tải ngay'}
          </CrayonButton>
        </div>
      </div>
    </div>
  );
}

function LibrarySearchModal({ lib, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] bg-[#FAF5EB] flex flex-col p-4 sm:hidden">
      <div className="flex items-center gap-3 pb-3 border-b-2 border-dashed border-[#3D352E]/20">
        <CrayonButton
          variant="outline"
          size="sm"
          onClick={onClose}
          className="w-10 h-10 p-0 shrink-0"
          aria-label="Quay lại"
        >
          <ChevronLeft className="w-5 h-5 text-[#3D352E]" />
        </CrayonButton>
        <div className="flex-1 relative">
          <CrayonInput
            autoFocus
            type="text"
            value={lib.searchQuery}
            onChange={(e) => lib.setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm bộ từ..."
            className="pl-10 pr-10 py-2.5 text-xs sm:text-sm shadow-[0_2px_0px_#3D352E]"
          />
          <Search className="w-4 h-4 text-[#786F66] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          {lib.searchQuery && (
            <button 
              type="button"
              onClick={() => lib.setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-[#FAEBE1] text-[#3D352E] text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="pt-4">
        <p className="text-xs font-black text-[#786F66] uppercase tracking-wider mb-3">Hashtag phổ biến</p>
        <div className="flex flex-wrap gap-2">
          {lib.SUGGESTED_HASHTAGS.map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                lib.setSearchQuery(tag);
                onClose();
              }}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-white text-[#3D352E] border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ThreadDetailModal({ lib }) {
  const detail = lib.activeTopicDetail;
  if (!detail) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-[#FAF5EB] w-full max-w-3xl h-full sm:h-[88vh] rounded-3xl flex flex-col shadow-[0_6px_0px_#3D352E] overflow-hidden relative border-2 border-[#3D352E]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b-2 border-dashed border-[#3D352E]/20 sticky top-0 bg-[#FAF5EB]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-6 h-6 text-[#DE5D53] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-black text-base sm:text-lg text-[#3D352E] truncate">
                {detail.name || 'Chi tiết bộ từ vựng'}
              </h2>
              <span className="text-[11px] font-bold text-[#786F66]">HiVocab Crayon Picture Book</span>
            </div>
          </div>
          <CrayonButton
            variant="outline"
            size="sm"
            onClick={lib.closeDetail}
            className="w-10 h-10 p-0 shrink-0"
            aria-label="Đóng chi tiết"
          >
            <X className="w-4 h-4" />
          </CrayonButton>
        </div>

        {/* Body content */}
        <div className="flex-1 overflow-y-auto pb-28 p-4 sm:p-6 space-y-6">
          {detail._loading ? (
            <LoadingSpinner />
          ) : lib.detailError ? (
            <ErrorState error={lib.detailError} onRetry={() => lib.openDetail(detail.id)} />
          ) : (
            <>
              {/* Author & Header info */}
              <CrayonCard variant="elevated" padding="md" className="flex gap-4 items-start p-5">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-[#EAF5E4] border-2 border-[#3D352E] text-[#557A46] font-black text-lg shrink-0 shadow-[0_2px_0px_#3D352E]">
                  {getSafeAvatarUrl(detail.author_avatar) ? (
                    <img src={getSafeAvatarUrl(detail.author_avatar)} alt="" width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full rounded-2xl object-cover" />
                  ) : (
                    getInitials(detail.author_name)
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-black text-[#3D352E] text-base truncate">{detail.author_name || 'Học viên HiVocab'}</span>
                    <span className="text-[#786F66]/50">•</span>
                    <span className="text-[#786F66] text-xs font-semibold">{formatTimeAgo(detail.created_at)}</span>
                  </div>
                  <h3 className="font-black text-[#3D352E] text-xl sm:text-2xl mb-2 flex items-center gap-2">
                    {renderTopicIcon(detail.icon, 'text-2xl')}
                    <span>{detail.name}</span>
                  </h3>
                  {detail.description && (
                    <p className="text-[#786F66] text-xs sm:text-sm whitespace-pre-wrap leading-relaxed mb-3 font-medium">
                      {detail.description}
                    </p>
                  )}
                  {detail.tags && detail.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {detail.tags.map(tag => (
                        <CrayonChip key={tag} tone="primary">
                          #{tag}
                        </CrayonChip>
                      ))}
                    </div>
                  )}
                </div>
              </CrayonCard>

              {/* Words list */}
              <div>
                <div className="flex items-center justify-between mb-4 pb-2 border-b-2 border-dashed border-[#3D352E]/20">
                  <h4 className="font-black text-base text-[#3D352E] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#557A46]" />
                    Danh sách từ ({detail.words?.length || 0} từ)
                  </h4>
                  <CrayonChip tone="neutral" className="bg-[#FAF5EB]">
                    Kèm phát âm & ví dụ
                  </CrayonChip>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(detail.words || []).map((word, idx) => (
                    <CrayonCard key={word.id || idx} variant="compact" padding="md" className="p-4 flex flex-col justify-between hover:-translate-y-0.5 transition-all">
                      <div>
                        <div className="flex justify-between items-start mb-1.5 gap-2">
                          <div>
                            <h5 className="font-black text-base text-[#3D352E]">{word.word}</h5>
                            <span className="text-[#786F66] text-xs font-mono font-bold">
                              {word.phonetic ? `/${word.phonetic}/` : ''} {word.pos && `• ${word.pos}`}
                            </span>
                          </div>
                          <button 
                            type="button"
                            onClick={() => lib.playWordAudio(word.word)}
                            className="w-8 h-8 rounded-full bg-[#FAF5EB] border-2 border-[#3D352E] text-[#3D352E] flex items-center justify-center hover:bg-[#FAEBE1] transition-colors shrink-0 shadow-[0_2px_0px_#3D352E] cursor-pointer"
                            title="Nghe phát âm"
                          >
                            <Volume2 className="w-4 h-4 text-[#3D352E]" />
                          </button>
                        </div>
                        <p className="text-[#3D352E] text-xs sm:text-sm font-bold mb-1.5">{word.meaning}</p>
                        {word.english_meaning && (
                          <div className="flex items-start gap-1.5 text-xs text-[#594B43] font-medium mb-2 leading-relaxed">
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-[#EAF5E4] border border-[#557A46]/40 text-[#3D6130] font-black text-[10px] shrink-0 mt-0.5">
                              EN
                            </span>
                            <span>{word.english_meaning}</span>
                          </div>
                        )}
                      </div>
                      {word.example_sentence && (
                        <p className="text-[#786F66] text-xs italic border-l-2 border-[#DE5D53] pl-2.5 py-0.5 mt-auto bg-[#FAF5EB] rounded-r-lg font-medium">
                          "{word.example_sentence}"
                        </p>
                      )}
                    </CrayonCard>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Action bar bottom */}
        {!detail._loading && !lib.detailError && (
          <div className="absolute bottom-0 left-0 right-0 p-2.5 sm:p-4 bg-white border-t-2 border-[#3D352E] flex items-center justify-between sm:justify-around gap-1.5 sm:gap-2 z-20">
            <CrayonButton
              variant={detail.hasLiked ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => lib.handleLike(detail.id)}
              aria-label="Thích bộ từ"
              className={`min-h-[44px] px-3 sm:px-4 gap-1.5 ${
                detail.hasLiked ? 'bg-[#FDEEE9] text-[#DE5D53] hover:bg-[#fbdcd2]' : ''
              }`}
            >
              <Heart className={`w-4 h-4 shrink-0 ${detail.hasLiked ? 'fill-[#DE5D53] text-[#DE5D53]' : 'text-[#3D352E]'}`} />
              <span>{detail.like_count || 0}</span>
            </CrayonButton>
            <CrayonButton
              variant="outline"
              size="sm"
              onClick={() => lib.openComments(detail.id, detail.name)}
              aria-label="Bình luận"
              className="min-h-[44px] px-3 sm:px-4 gap-1.5"
            >
              <MessageSquare className="w-4 h-4 shrink-0 text-[#3D352E]" />
              <span className="hidden sm:inline">
                Bình luận{detail.comment_count > 0 ? ` (${detail.comment_count})` : ''}
              </span>
            </CrayonButton>
            {(() => {
              const isOwner = Boolean(lib.currentUserId && detail.user_id === lib.currentUserId);
              const isCloned = Boolean(lib.clonedMap?.[detail.id]);
              const isCloning = lib.isCloningId === detail.id;
              return (
                <CrayonButton
                  variant={isCloned || isOwner ? 'primaryDark' : 'primary'}
                  size="md"
                  disabled={isCloning}
                  onClick={() => lib.handleClone(detail)}
                  aria-label="Lưu bộ từ"
                  className="px-4 sm:px-5 gap-1.5 shrink-0"
                >
                  {isCloned ? (
                    <Check className="w-4 h-4 shrink-0 text-white" />
                  ) : isOwner ? (
                    <ArrowRight className="w-4 h-4 shrink-0 text-white" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0 text-white" />
                  )}
                  <span>
                    {isCloning ? (
                      'Đang lưu...'
                    ) : isOwner ? (
                      'Mở học ngay'
                    ) : isCloned ? (
                      'Đã lưu · Mở học'
                    ) : (
                      <>
                        <span className="hidden sm:inline">Lưu bộ từ</span>
                        <span className="sm:hidden">Lưu</span> ({detail.clone_count || 0})
                      </>
                    )}
                  </span>
                </CrayonButton>
              );
            })()}
            <CrayonButton
              variant="outline"
              size="sm"
              onClick={() => lib.handleShare(detail.id, detail.name)}
              aria-label="Chia sẻ"
              className="min-h-[44px] px-3 sm:px-4 gap-1.5"
            >
              <Share2 className="w-4 h-4 shrink-0 text-[#3D352E]" />
              <span className="hidden sm:inline">Chia sẻ</span>
            </CrayonButton>
          </div>
        )}
      </div>
    </div>
  );
}

export function PageLibrary() {
  const { navigateTo } = useRoute();
  const { openModal } = useModal ? useModal() : { openModal: () => {} };
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);

  const handleOpenTopicStudy = useCallback(
    (topic) => {
      if (!topic?.id) return;
      const finalName = topic.name || 'Bộ từ vựng';
      const finalCat = topic.category || 'Từ vựng của tôi';
      if (typeof window !== 'undefined') {
        window._currentTopicId = topic.id;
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
          sessionStorage.setItem(
            'hi_current_lesson_state',
            JSON.stringify({
              topicId: topic.id,
              topicName: finalName,
              category: finalCat,
            })
          );
        } catch (_) {}
      }
      navigateTo('topic-detail');
    },
    [navigateTo]
  );

  const lib = useLibrary({ onOpenTopic: handleOpenTopicStudy });
  const chat = useCommunityChat({ currentUserId: lib.currentUserId, enabled: true });

  // Build real dynamic author leaderboard from live public decks (no static/mock sample data)
  const topAuthors = useMemo(() => {
    if (lib.currentTab !== 'feed' || !Array.isArray(lib.topics) || lib.topics.length === 0) {
      return [];
    }
    const map = new Map();
    for (const t of lib.topics) {
      const name = String(t.author_name || '').trim();
      if (!name) continue;
      const cur = map.get(name) || { name, deckCount: 0, interactions: 0, isPro: false };
      cur.deckCount += 1;
      cur.interactions += (t.like_count || 0) + (t.clone_count || 0);
      cur.isPro = cur.isPro || Boolean(t.is_pro);
      map.set(name, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.interactions - a.interactions || b.deckCount - a.deckCount)
      .slice(0, 3);
  }, [lib.currentTab, lib.topics]);

  const handleOpenCreate = () => {
    if (openModal) {
      openModal('createTopic');
    } else {
      window.openCreateTopicModal?.();
    }
  };

  return (
    <div id="page-library" className="page active min-h-screen bg-[#FAF5EB] text-[#3D352E] selection:bg-[#F5B745] selection:text-[#3D352E]">
      
      {/* ─────────────────────────────────────────────────────────────────
          DESKTOP VIEW (lg:flex, offset lg:pl-[var(--sidebar-w)] for sidebar)
          ───────────────────────────────────────────────────────────────── */}
      <div className="hidden lg:flex flex-col min-h-screen lg:pl-[var(--sidebar-w,244px)] w-full">
        
        {/* Search & Filter Toolbar */}
        <section className="max-w-[1440px] w-full mx-auto px-6 xl:px-8 pt-5 pb-2 space-y-3.5">
          <div className="flex flex-col md:flex-row items-center gap-3.5">
            
            {/* Search Box */}
            <div className="relative flex-1 w-full min-w-0">
              <Search className="w-4 h-4 text-[#786F66] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <CrayonInput
                type="text"
                value={lib.searchQuery}
                onChange={(e) => lib.setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm bộ từ vựng, tác giả, nội dung hoặc chủ đề..."
                className="pl-11 pr-10 py-2.5 text-sm shadow-[0_2px_0px_#3D352E]"
              />
              {lib.searchQuery && (
                <button 
                  type="button"
                  onClick={() => lib.setSearchQuery('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#786F66] hover:bg-[#FAEBE1] transition-all font-bold text-xs cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Segmented Tab Bar */}
            <div className="flex items-center gap-1 bg-[#FAEBE1] p-1 rounded-full border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] shrink-0">
              <button 
                type="button"
                onClick={() => lib.setCurrentTab('feed')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  lib.currentTab === 'feed'
                    ? 'bg-[#3D6130] text-white shadow-xs'
                    : 'text-[#554D42] hover:text-[#3D352E] hover:bg-white/70'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Khám phá</span>
              </button>
              <button 
                type="button"
                onClick={() => lib.setCurrentTab('my')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  lib.currentTab === 'my'
                    ? 'bg-[#3D6130] text-white shadow-xs'
                    : 'text-[#554D42] hover:text-[#3D352E] hover:bg-white/70'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>Bộ từ của tôi</span>
              </button>
              <button 
                type="button"
                onClick={() => lib.setCurrentTab('liked')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  lib.currentTab === 'liked'
                    ? 'bg-[#3D6130] text-white shadow-xs'
                    : 'text-[#554D42] hover:text-[#3D352E] hover:bg-white/70'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Đã thích</span>
              </button>
            </div>
          </div>

          {/* Filter Tags & Sort Options */}
          {lib.currentTab !== 'my' && (
            <div className="flex items-center justify-between flex-wrap gap-2.5 pt-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                
                {/* Sort selector */}
                <select
                  value={lib.sortBy}
                  onChange={(e) => lib.setSortBy(e.target.value)}
                  className="bg-[#FDEEE9] text-[#DE5D53] border-2 border-[#3D352E] px-3.5 py-1.5 rounded-full font-black text-xs shadow-[0_2px_0px_#3D352E] cursor-pointer outline-none hover:bg-orange-100 transition-all"
                >
                  <option value="popular">Phổ biến nhất</option>
                  <option value="clones">Tải nhiều nhất</option>
                  <option value="newest">Mới nhất</option>
                </select>

                <span className="text-[#3D352E]/20">|</span>

                {/* Filter tags pills */}
                {lib.AVAILABLE_TAGS.map(tag => (
                  <button
                    key={tag.value}
                    type="button"
                    onClick={() => lib.setCurrentTag(tag.value)}
                    className={`border-2 border-[#3D352E] px-3 py-1 rounded-full shadow-[0_2px_0px_#3D352E] transition-all whitespace-nowrap hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer ${
                      lib.currentTag === tag.value
                        ? 'bg-[#3D352E] text-white font-black'
                        : 'bg-white hover:bg-[#FAF5EB] text-[#3D352E] font-bold'
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>

              {/* Total counter */}
              <div className="text-xs font-extrabold text-[#786F66] flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#557A46] animate-pulse inline-block"></span>
                Hiển thị {lib.topics.length} bộ từ vựng tuyển chọn
              </div>
            </div>
          )}
        </section>

        {/* Main Grid: Left Column Decks + Right Column Sidebar */}
        <section className="max-w-[1440px] w-full mx-auto px-6 xl:px-8 py-4 grid grid-cols-12 gap-6 xl:gap-8 items-start pb-16">
          
          {/* Left Column (8 cols) */}
          <div className="col-span-12 lg:col-span-8 space-y-5">
            {lib.isLoading ? (
              <LoadingSpinner />
            ) : lib.error ? (
              <ErrorState error={lib.error} onRetry={() => lib.setCurrentTab(lib.currentTab)} />
            ) : lib.topics.length === 0 ? (
              <EmptyState tab={lib.currentTab} onOpenCreate={handleOpenCreate} />
            ) : lib.currentTab === 'my' ? (
              /* My Topics List with Public/Private Switch */
              <div className="space-y-4">
                {lib.topics.map(topic => (
                  <CrayonCard key={topic.id} as="article" variant="elevated" padding="lg" className="hover:-translate-y-0.5 transition-all">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5">
                          {renderTopicIcon(topic.icon, 'text-2xl')}
                          <h3 className="text-lg font-black text-[#3D352E] truncate">{topic.name}</h3>
                        </div>
                        {topic.description && (
                          <p className="text-xs text-[#786F66] font-medium line-clamp-2 mb-2.5">
                            {topic.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 text-xs text-[#786F66] font-bold">
                          <span className="flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5" />
                            {topic.totalWords || 0} từ
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-[#DE5D53]" />
                            {topic.like_count || 0}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Download className="w-3.5 h-3.5 text-[#557A46]" />
                            {topic.clone_count || 0}
                          </span>
                          <span>•</span>
                          <span>{formatTimeAgo(topic.created_at)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                        <button 
                          type="button"
                          onClick={() => lib.handlePublicToggle(topic.id, !topic.is_public)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-black border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E] transition-all flex items-center gap-1.5 cursor-pointer ${
                            topic.is_public 
                              ? 'bg-[#EAF5E4] text-[#557A46]' 
                              : 'bg-[#FAF5EB] text-[#786F66]'
                          }`}
                        >
                          {topic.is_public ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          <span>{topic.is_public ? 'Công khai' : 'Riêng tư'}</span>
                        </button>

                        <CrayonButton
                          variant="primary"
                          size="sm"
                          onClick={() => lib.openTopicStudy(topic)}
                          className="px-4 gap-1.5"
                        >
                          <span>Mở học</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </CrayonButton>
                      </div>
                    </div>
                  </CrayonCard>
                ))}
              </div>
            ) : (
              /* Feed & Liked Cards Grid */
              <div className="space-y-6">
                {lib.topics.map(topic => (
                  <CrayonCard
                    key={topic.id}
                    as="article"
                    variant="elevated"
                    padding="lg"
                    className="hover:-translate-y-1 transition-all duration-200"
                  >
                    {/* Author Header */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className="w-12 h-12 rounded-full bg-[#EAF5E4] border-2 border-[#3D352E] flex items-center justify-center font-black text-sm text-[#557A46] shadow-[0_2px_0px_#3D352E]">
                            {getSafeAvatarUrl(topic.author_avatar) ? (
                              <img src={getSafeAvatarUrl(topic.author_avatar)} alt="" width={40} height={40} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full rounded-full object-cover" />
                            ) : (
                              getInitials(topic.author_name)
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); lib.handleClone(topic); }}
                            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#F5B745] border-2 border-[#3D352E] text-[#3D352E] flex items-center justify-center text-[11px] font-black hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                            title="Lưu bộ từ về kho cá nhân"
                          >
                            +
                          </button>
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 
                              onClick={() => lib.openDetail(topic.id)}
                              className="font-black text-base text-[#3D352E] hover:underline cursor-pointer"
                            >
                              {topic.author_name || 'Học viên HiVocab'}
                            </h3>
                            <span className="bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#3D352E]/30">
                              {topic.is_pro ? 'Học viên PRO' : 'Thành viên'}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#786F66]">
                            {formatTimeAgo(topic.created_at)} • Đã kiểm duyệt nội dung
                          </p>
                        </div>
                      </div>

                      {/* Share and quick action */}
                      <div className="flex items-center gap-2">
                        <button 
                          type="button"
                          onClick={() => lib.handleShare(topic.id, topic.name)}
                          className="w-9 h-9 rounded-full border-2 border-[#3D352E] bg-white flex items-center justify-center text-[#786F66] hover:bg-[#FAF5EB] shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer"
                          title="Sao chép liên kết chia sẻ"
                        >
                          <Share2 className="w-4 h-4 text-[#786F66]" />
                        </button>
                        <button 
                          type="button"
                          onClick={() => lib.handleLike(topic.id)}
                          className={`w-9 h-9 rounded-full border-2 border-[#3D352E] flex items-center justify-center shadow-[0_2px_0px_#3D352E] active:translate-y-0.5 transition-all cursor-pointer ${
                            topic.hasLiked ? 'bg-[#FDEEE9] text-[#DE5D53]' : 'bg-white text-[#786F66] hover:bg-[#FAF5EB]'
                          }`}
                          title={topic.hasLiked ? 'Bỏ thích' : 'Thích bộ từ'}
                        >
                          <Heart className={`w-4 h-4 ${topic.hasLiked ? 'fill-[#DE5D53] text-[#DE5D53]' : 'text-[#786F66]'}`} />
                        </button>
                      </div>
                    </div>

                    {/* Deck Content Title & Description */}
                    <div 
                      onClick={() => lib.openDetail(topic.id)}
                      className="space-y-2 border-l-4 border-[#DE5D53] pl-3.5 my-2 cursor-pointer group"
                    >
                      <h4 className="text-lg font-black text-[#3D352E] group-hover:text-[#DE5D53] transition-colors leading-tight flex items-center gap-2">
                        {renderTopicIcon(topic.icon, 'text-xl')}
                        <span className="truncate">{topic.name}</span>
                      </h4>
                      {topic.description && (
                        <p className="text-xs font-medium text-[#786F66] leading-relaxed line-clamp-3">
                          {topic.description}
                        </p>
                      )}
                    </div>

                    {/* Tags Section */}
                    <div className="flex flex-wrap items-center gap-2 pt-3 pb-4">
                      <CrayonChip tone="neutral" className="bg-[#FAF5EB] gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#786F66]" />
                        <span>{topic.totalWords || 0} từ vựng</span>
                      </CrayonChip>
                      {topic.tags && topic.tags.map(tag => (
                        <CrayonChip key={tag} tone="neutral" className="bg-[#FAF5EB]/60 text-[#786F66] border-[#3D352E]/20">
                          #{tag}
                        </CrayonChip>
                      ))}
                    </div>

                    {/* Card Bottom Bar: Metrics & CTA */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t-2 border-dashed border-[#3D352E]/15">
                      <div className="flex items-center gap-4 xl:gap-6 text-xs font-black text-[#786F66]">
                        <button 
                          type="button"
                          onClick={() => lib.handleLike(topic.id)}
                          className="flex items-center gap-1.5 hover:text-[#DE5D53] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Heart className={`w-4 h-4 ${topic.hasLiked ? 'fill-[#DE5D53] text-[#DE5D53]' : 'text-[#786F66]'}`} />
                          <span>{topic.like_count || 0}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => lib.openComments(topic.id, topic.name)}
                          className="flex items-center gap-1.5 hover:text-[#3D352E] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>Bình luận{topic.comment_count > 0 ? ` (${topic.comment_count})` : ''}</span>
                        </button>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <Download className="w-4 h-4" />
                          <span>{topic.clone_count || 0} lượt lưu</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <CrayonButton
                          variant="primary"
                          size="sm"
                          onClick={() => lib.openDetail(topic.id)}
                          className="px-4 gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>Mở học ngay</span>
                        </CrayonButton>
                      </div>
                    </div>
                  </CrayonCard>
                ))}
              </div>
            )}
          </div>

          {/* Right Column (4 cols) - Community Chat Widget */}
          <aside className="col-span-12 lg:col-span-4 space-y-5">
            <CommunityChatWidget
              chat={chat}
              currentUserId={lib.currentUserId}
              getSafeAvatarUrl={getSafeAvatarUrl}
              onOpenTopicDetail={(topicId) => lib.openDetail(topicId)}
              onOpenCreateTopic={handleOpenCreate}
              onJoinBattleRoom={(code) => {
                try {
                  sessionStorage.setItem('hi_arena_pending_room', String(code || '').trim().toUpperCase());
                } catch (_) {}
                if (typeof window !== 'undefined') {
                  window.location.hash = `#arena?room=${encodeURIComponent(code)}`;
                }
                navigateTo('arena', true);
              }}
              onExpandChat={() => setIsChatModalOpen(true)}
              variant="card"
            />

            {/* Real Dynamic Top Contributors Widget */}
            <CrayonCard variant="elevated" padding="md" className="xl:p-6 space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-[#3D352E]/20">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                  <h4 className="font-black text-sm xl:text-base text-[#3D352E] font-quicksand truncate">Tác giả đóng góp</h4>
                </div>
                <span className="text-xs font-bold text-[#DE5D53] whitespace-nowrap shrink-0">Cộng đồng</span>
              </div>

              {topAuthors.length === 0 ? (
                <p className="text-xs font-semibold text-[#786F66] leading-relaxed py-2">
                  Chưa có bộ từ công khai nào được chia sẻ. Hãy chuyển một bộ từ của bạn sang <strong className="text-[#3D352E]">Công khai</strong> ở tab Bộ từ của tôi để lên bảng xếp hạng nhé!
                </p>
              ) : (
                topAuthors.map((author, idx) => (
                  <div key={author.name} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Award
                        className={`w-5 h-5 shrink-0 ${
                          idx === 0 ? 'text-amber-500' : idx === 1 ? 'text-stone-400' : 'text-amber-700'
                        }`}
                      />
                      <div className="min-w-0">
                        <h5 className="text-xs font-black text-[#3D352E] truncate">{author.name}</h5>
                        <p className="text-[11px] font-medium text-[#786F66] truncate">
                          {author.deckCount} bộ từ • {author.interactions} tương tác
                        </p>
                      </div>
                    </div>
                    <CrayonChip tone="neutral" className="bg-[#FAF5EB] whitespace-nowrap shrink-0">
                      {author.isPro ? 'Thành viên PRO' : 'Thành viên'}
                    </CrayonChip>
                  </div>
                ))
              )}
            </CrayonCard>

            {/* Community Guidelines Note */}
            <CrayonCard variant="soft" padding="md" className="bg-[#FEF8EA] rounded-2xl shadow-[0_2px_0px_#3D352E]">
              <div className="flex items-start gap-2.5">
                <Lightbulb className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="text-xs leading-relaxed text-[#786F66] font-semibold">
                  <strong className="text-[#3D352E] font-black block mb-0.5">Tiêu chuẩn cộng đồng sáp màu:</strong>
                  Mọi bộ từ vựng được tải lên đều được tự động hỗ trợ phiên âm IPA và đồng bộ giải thuật ngắt quãng thông minh (SRS) giúp cả nhà cùng nhau ghi nhớ lâu dài!
                </div>
              </div>
            </CrayonCard>
          </aside>
        </section>
      </div>

      {/* ─────────────────────────────────────────────────────────────────
          MOBILE VIEW (block lg:hidden — Native Minimalist Crayon)
          ───────────────────────────────────────────────────────────────── */}
      <div className="block lg:hidden w-full max-w-[540px] mx-auto min-h-screen px-4 pt-2 hi-mobile-pb relative pwa-safe-top">
        {/* Compact Native Header */}
        <header className="flex items-center justify-between gap-2 py-2">
          <h1 className="text-[22px] font-black font-heading text-[#382E2B] tracking-tight">
            Thư viện
          </h1>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsChatModalOpen(true)}
              aria-label="Mở phòng chat cộng đồng"
              className="min-h-[42px] px-3 rounded-full bg-[#E8F1E8] text-[#4D6B53] text-xs font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span className="tabular-nums">Chat ({chat.onlineCount})</span>
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              aria-label="Tạo bộ từ mới"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#D95D39] text-white border-2 border-[#382E2B] shadow-[0_2px_0px_#382E2B] flex items-center justify-center active:translate-y-0.5 transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Minimalist Segmented Tabs */}
        <div className="my-2">
          <div className="bg-[#F5EFE3] rounded-2xl p-1 flex items-center justify-between border-[1.5px] border-[#E3D7C5] gap-1">
            <button 
              type="button"
              onClick={() => lib.setCurrentTab('feed')}
              className={`flex-1 min-h-[40px] py-2 px-1 rounded-xl flex items-center justify-center gap-1.5 transition-all text-xs font-extrabold cursor-pointer ${
                lib.currentTab === 'feed'
                  ? 'bg-[#4D6B53] text-white shadow-[0_1.5px_0px_#382E2B]'
                  : 'text-[#6E6259]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Khám phá</span>
            </button>
            <button 
              type="button"
              onClick={() => lib.setCurrentTab('my')}
              className={`flex-1 min-h-[40px] py-2 px-1 rounded-xl flex items-center justify-center gap-1.5 transition-all text-xs font-extrabold cursor-pointer ${
                lib.currentTab === 'my'
                  ? 'bg-[#4D6B53] text-white shadow-[0_1.5px_0px_#382E2B]'
                  : 'text-[#6E6259]'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Của tôi</span>
            </button>
            <button 
              type="button"
              onClick={() => lib.setCurrentTab('liked')}
              className={`flex-1 min-h-[40px] py-2 px-1 rounded-xl flex items-center justify-center gap-1.5 transition-all text-xs font-extrabold cursor-pointer ${
                lib.currentTab === 'liked'
                  ? 'bg-[#4D6B53] text-white shadow-[0_1.5px_0px_#382E2B]'
                  : 'text-[#6E6259]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>Đã thích</span>
            </button>
          </div>
        </div>

        {/* Search Bar on Mobile */}
        <div className="mt-2.5">
          <div className="relative flex items-center bg-[#FFFDF9] rounded-2xl border-[1.5px] border-[#E3D7C5] focus-within:border-[#4D6B53] px-3.5 min-h-[44px]">
            <Search className="w-4 h-4 text-[#6E6259] mr-2.5 shrink-0" />
            <input 
              type="text"
              value={lib.searchQuery}
              onChange={(e) => lib.setSearchQuery(e.target.value)}
              placeholder="Tìm bộ từ vựng, tác giả..."
              className="w-full bg-transparent border-0 p-0 text-[#382E2B] placeholder:text-[#8E8176] focus:outline-none text-base font-semibold"
            />
            {lib.searchQuery && (
              <button 
                type="button"
                onClick={() => lib.setSearchQuery('')}
                aria-label="Xóa từ khóa"
                className="w-10 h-10 -mr-2 flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter chips (Tier 3 Borderless Horizontal Scroll) */}
        {lib.currentTab !== 'my' && (
          <div className="mt-3 overflow-x-auto no-scrollbar flex items-center gap-1.5 pb-1">
            <button 
              type="button"
              onClick={() => lib.setSortBy(lib.sortBy === 'popular' ? 'clones' : lib.sortBy === 'clones' ? 'newest' : 'popular')}
              className="inline-flex items-center gap-1.5 min-h-[38px] bg-[#FBECE7] text-[#D95D39] text-xs font-extrabold py-1.5 px-3.5 rounded-full whitespace-nowrap active:scale-95 transition-all cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{lib.sortBy === 'popular' ? 'Phổ biến' : lib.sortBy === 'clones' ? 'Tải nhiều' : 'Mới nhất'}</span>
            </button>

            {lib.AVAILABLE_TAGS.map(tag => (
              <button
                key={tag.value}
                type="button"
                onClick={() => lib.setCurrentTag(tag.value)}
                className={`inline-flex items-center min-h-[38px] text-xs font-extrabold py-1.5 px-3.5 rounded-full whitespace-nowrap active:scale-95 transition-all cursor-pointer ${
                  lib.currentTag === tag.value
                    ? 'bg-[#382E2B] text-white'
                    : 'bg-[#F5EFE3] text-[#382E2B]'
                }`}
              >
                {tag.label}
              </button>
            ))}
          </div>
        )}

        {/* Vocabulary Sets List */}
        <div className="mt-4 flex flex-col gap-4">
          {lib.isLoading ? (
            <LoadingSpinner />
          ) : lib.error ? (
            <ErrorState error={lib.error} onRetry={() => lib.setCurrentTab(lib.currentTab)} />
          ) : lib.topics.length === 0 ? (
            <EmptyState tab={lib.currentTab} onOpenCreate={handleOpenCreate} />
          ) : lib.currentTab === 'my' ? (
            /* My Topics List on Mobile */
            lib.topics.map(topic => (
              <CrayonCard key={topic.id} as="article" variant="elevated" padding="md" className="p-4 relative">
                <div className="flex items-center gap-2 mb-2">
                  {renderTopicIcon(topic.icon, 'text-xl')}
                  <h2 className="text-base font-black text-[#3D352E] truncate flex-1">{topic.name}</h2>
                </div>
                {topic.description && (
                  <p className="text-xs text-[#786F66] font-medium line-clamp-2 mb-3">
                    {topic.description}
                  </p>
                )}
                <div className="flex items-center justify-between pt-2.5 border-t-2 border-dashed border-[#3D352E]/10">
                  <div className="text-xs font-bold text-[#786F66] flex items-center gap-2">
                    <span className="flex items-center gap-1">
                      <BookOpen className="w-3 h-3" />
                      {topic.totalWords || 0} từ
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Heart className="w-3 h-3 text-[#DE5D53]" />
                      {topic.like_count || 0}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => lib.handlePublicToggle(topic.id, !topic.is_public)}
                      className={`px-3 py-1.5 text-xs font-black rounded-full border-2 border-[#3D352E] flex items-center gap-1 cursor-pointer ${
                        topic.is_public ? 'bg-[#EAF5E4] text-[#557A46]' : 'bg-[#FAF5EB] text-[#786F66]'
                      }`}
                    >
                      {topic.is_public ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      <span>{topic.is_public ? 'Công khai' : 'Riêng tư'}</span>
                    </button>
                    <CrayonButton
                      variant="primary"
                      size="sm"
                      onClick={() => lib.openTopicStudy(topic)}
                      className="min-h-[34px] px-3.5 py-1 gap-1"
                    >
                      <span>Mở</span>
                      <ArrowRight className="w-3 h-3" />
                    </CrayonButton>
                  </div>
                </div>
              </CrayonCard>
            ))
          ) : (
            /* Feed List on Mobile */
            lib.topics.map((topic) => (
              <CrayonCard
                key={topic.id}
                as="article"
                variant="elevated"
                padding="md"
                className="p-4 relative transition-transform hover:-translate-y-0.5"
              >
                {/* Card Header: Avatar, Name, Time, Share */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-11 h-11 rounded-full bg-[#CCE8FF] text-[#3D352E] flex items-center justify-center font-black text-sm border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
                        {getSafeAvatarUrl(topic.author_avatar) ? (
                          <img src={getSafeAvatarUrl(topic.author_avatar)} alt="" width={40} height={40} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          getInitials(topic.author_name)
                        )}
                      </div>
                    </div>
                    <div>
                      <h2 
                        onClick={() => lib.openDetail(topic.id)}
                        className="font-black text-sm text-[#382E2B] tracking-tight cursor-pointer hover:underline"
                      >
                        {topic.author_name || 'Học viên HiVocab'}
                      </h2>
                      <p className="text-[11px] font-bold text-[#6E6259] flex items-center gap-1">
                        <span>{formatTimeAgo(topic.created_at)}</span>
                      </p>
                    </div>
                  </div>
                  
                  <button 
                    type="button"
                    onClick={() => lib.handleShare(topic.id, topic.name)}
                    aria-label="Chia sẻ bộ từ"
                    className="w-11 h-11 rounded-full flex items-center justify-center text-[#6E6259] hover:text-[#382E2B] active:bg-[#F5EFE3] transition-colors cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Card Content Body */}
                <div 
                  onClick={() => lib.openDetail(topic.id)}
                  className="mt-2.5 pl-3 border-l-3 border-[#D95D39] cursor-pointer"
                >
                  <h3 className="font-black text-sm text-[#382E2B] flex items-center gap-1.5 leading-snug">
                    {renderTopicIcon(topic.icon, 'text-base')}
                    <span className="truncate">{topic.name}</span>
                  </h3>
                  {topic.description && (
                    <p className="text-xs text-[#6E6259] font-medium mt-1 leading-relaxed line-clamp-2">
                      {topic.description}
                    </p>
                  )}

                  {/* Badges & Tags Row */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5EFE3] text-[#382E2B] text-[11px] font-extrabold tabular-nums">
                      <BookOpen className="w-3 h-3 text-[#6E6259]" />
                      <span>{topic.totalWords || 0} từ</span>
                    </span>
                    {topic.tags && topic.tags.map(tag => (
                      <span key={tag} className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF5EB] text-[#6E6259] text-[11px] font-bold">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Card Footer Actions (44px tap height) */}
                <div className="flex items-center justify-between pt-1.5 mt-2.5 border-t border-[#E3D7C5] text-xs font-extrabold text-[#6E6259]">
                  <button 
                    type="button"
                    onClick={() => lib.handleLike(topic.id)}
                    className="min-h-[44px] px-2 flex items-center gap-1.5 hover:text-[#D95D39] transition-colors cursor-pointer"
                  >
                    <Heart className={`w-4 h-4 ${topic.hasLiked ? 'fill-[#D95D39] text-[#D95D39]' : 'text-[#6E6259]'}`} />
                    <span className="tabular-nums">{topic.like_count || 0}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => lib.openComments(topic.id, topic.name)}
                    className="min-h-[44px] px-2 flex items-center gap-1.5 hover:text-[#382E2B] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Bình luận{topic.comment_count > 0 ? ` (${topic.comment_count})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => lib.handleClone(topic)}
                    className="min-h-[44px] px-2 flex items-center gap-1.5 hover:text-[#4D6B53] transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span className="tabular-nums">{topic.clone_count || 0} lưu</span>
                  </button>
                </div>
              </CrayonCard>
            ))
          )}

          {/* Subtle feedback link instead of floating FAB that overlaps chat/dock */}
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => window.openBugReportModal?.({ initialType: 'feedback', feature: 'Thư viện cộng đồng', title: 'Góp ý Thư viện' })}
              className="min-h-[44px] px-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#6E6259] hover:text-[#382E2B] cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-[#D95D39]" />
              <span>Góp ý cho Thư viện cộng đồng</span>
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────
          MODALS & DRAWERS
          ───────────────────────────────────────────────────────────────── */}
      {lib.activeTopicDetail && <ThreadDetailModal lib={lib} />}
      {lib.activeCommentsTopicId && <CommentsDrawer lib={lib} />}
      {lib.publishTopicId && <HashtagPublishModal lib={lib} />}
      {isSearchOpen && <LibrarySearchModal lib={lib} onClose={() => setIsSearchOpen(false)} />}
      {isChatModalOpen && (
        <LibraryBottomSheetOverlay
          onClose={() => setIsChatModalOpen(false)}
          zClass="z-[65]"
          backdropClass="bg-black/45"
          panelClass="w-full max-w-2xl"
        >
          <CommunityChatWidget
            chat={chat}
            currentUserId={lib.currentUserId}
            getSafeAvatarUrl={getSafeAvatarUrl}
            onOpenTopicDetail={(topicId) => {
              setIsChatModalOpen(false);
              lib.openDetail(topicId);
            }}
            onOpenCreateTopic={handleOpenCreate}
            onJoinBattleRoom={(code) => {
              setIsChatModalOpen(false);
              try {
                sessionStorage.setItem('hi_arena_pending_room', String(code || '').trim().toUpperCase());
              } catch (_) {}
              if (typeof window !== 'undefined') {
                window.location.hash = `#arena?room=${encodeURIComponent(code)}`;
              }
              navigateTo('arena', true);
            }}
            variant="modal"
            onCloseModal={() => setIsChatModalOpen(false)}
          />
        </LibraryBottomSheetOverlay>
      )}
    </div>
  );
}

export default PageLibrary;
