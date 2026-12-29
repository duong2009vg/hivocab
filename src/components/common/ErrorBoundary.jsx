// src/components/common/ErrorBoundary.jsx
// Catches unhandled runtime rendering errors and displays a user-friendly UI instead of blank screen
import React from 'react';
import { getSanitizedCurrentUrl } from '../../utils/browserLogger.js';
import { isChunkLoadError, forceHardReload, tryAutoChunkReload } from '../../utils/chunkRecovery.js';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, isChunkMismatch: false, isResetting: false };
  }

  static getDerivedStateFromError(error) {
    const isChunkMismatch = isChunkLoadError(error);
    return { hasError: true, error, isChunkMismatch, isResetting: false };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && this.props.resetKey !== undefined && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, errorInfo: null, isChunkMismatch: false, isResetting: false });
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary caught error]:', error, errorInfo);
    this.setState({ errorInfo });

    const isChunkMismatch = isChunkLoadError(error);

    if (isChunkMismatch) {
      // Uses unified session throttle (max 1 auto-reload / 90s across ALL handlers)
      tryAutoChunkReload('hi_chunk_autoreload_ts');
    } else {
      // Ghi nhận log lỗi runtime vào bảng system_error_logs để Admin theo dõi
      try {
        import('../../lib/supabaseClient.js').then(({ supabase }) => {
          const u = typeof window !== 'undefined' ? window._currentUser : null;
          const validUserId = (typeof u?.id === 'string' && u.id.length === 36) ? u.id : null;
          supabase.from('system_error_logs').insert({
            user_id: validUserId,
            user_email: u?.email || null,
            error_message: String(error?.message || error || 'Unknown runtime error'),
            error_stack: error?.stack ? String(error.stack).slice(0, 2000) : null,
            component: errorInfo?.componentStack ? String(errorInfo.componentStack).slice(0, 1000) : 'ErrorBoundary',
            url: getSanitizedCurrentUrl(),
          }).then(() => {}).catch(() => {});
        }).catch(() => {});
      } catch (_) {}
    }
  }

  clearCachesAndReload = (targetHref = null) => {
    this.setState({ isResetting: true });
    void forceHardReload(targetHref, { clearThrottles: false, isManual: true });
  };

  handleReload = () => {
    if (this.state.isResetting) return;
    if (!this.state.isChunkMismatch && this.props.onReset) {
      this.setState({ hasError: false, error: null, errorInfo: null, isChunkMismatch: false, isResetting: false });
      this.props.onReset();
      return;
    }
    this.clearCachesAndReload(null);
  };

  handleGoHome = () => {
    if (this.state.isResetting) return;
    if (typeof window !== 'undefined') {
      const origin = window.location?.origin || '';
      const path = (window.location?.pathname || '').startsWith('/app') ? '/app' : '/';
      this.clearCachesAndReload(`${origin}${path}`);
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const { isChunkMismatch, isResetting } = this.state;

      return (
        <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-6 text-center bg-[#FAF5EB] text-[#3D352E]">
          <div className="max-w-md w-full bg-white border border-[#E3D7C5] rounded-2xl shadow-lg p-7 flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF3D1] text-[#B45309] flex items-center justify-center mb-4 border border-[#E5C98B]">
              <span className="material-symbols-outlined text-[28px]">
                {isChunkMismatch ? 'update' : 'warning'}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-extrabold text-[#3D352E] mb-2">
              {isChunkMismatch ? 'Đã có bản cập nhật mới' : 'Đã có lỗi xảy ra khi hiển thị'}
            </h2>
            <p className="text-sm font-medium text-[#786F66] mb-6 leading-relaxed">
              {isChunkMismatch
                ? 'Phiên bản mới vừa được cập nhật. Bấm nút bên dưới để làm mới sạch giao diện (tiến độ học vẫn được giữ nguyên).'
                : 'Ứng dụng gặp sự cố tạm thời khi tải nội dung này. Vui lòng thử tải lại hoặc quay về trang chủ.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              <button
                type="button"
                disabled={isResetting}
                onClick={this.handleReload}
                className="px-5 py-2.5 bg-[#4D6B53] hover:bg-[#3F5944] disabled:opacity-65 text-white rounded-xl font-bold text-sm shadow-xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <span className={`material-symbols-outlined text-[18px] ${isResetting ? 'animate-spin' : ''}`}>refresh</span>
                <span>{isResetting ? 'Đang cập nhật...' : isChunkMismatch ? 'Cập nhật ngay' : 'Tải lại trang'}</span>
              </button>

              <button
                type="button"
                disabled={isResetting}
                onClick={this.handleGoHome}
                className="px-5 py-2.5 bg-[#FAF5EB] hover:bg-[#EFE8D6] disabled:opacity-65 text-[#3D352E] rounded-xl font-bold text-sm border border-[#E3D7C5] flex items-center gap-2 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">home</span>
                <span>Về trang chủ</span>
              </button>
            </div>
          </div>

          {process.env.NODE_ENV !== 'production' && this.state.error && (
            <details className="mt-8 text-left max-w-xl w-full bg-white p-4 rounded-2xl border border-[#E3D7C5] text-xs text-[#786F66] font-mono overflow-auto max-h-48">
              <summary className="cursor-pointer font-bold text-[#DE5D53] mb-2">Chi tiết lỗi (dành cho lập trình viên)</summary>
              <pre className="whitespace-pre-wrap">{this.state.error.toString()}</pre>
              {this.state.errorInfo?.componentStack && (
                <pre className="mt-2 text-[10px] text-[#786F66]/80 whitespace-pre-wrap">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </details>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
