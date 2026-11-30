// src/components/common/ErrorBoundary.jsx
// Catches unhandled runtime rendering errors and displays a user-friendly UI instead of blank screen
import React from 'react';
import { getSanitizedCurrentUrl } from '../../utils/browserLogger.js';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null, isChunkMismatch: false };
  }

  static getDerivedStateFromError(error) {
    const msg = String(error?.message || '');
    const isChunkMismatch = (
      msg.includes('dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('ChunkLoadError') ||
      msg.includes('MIME type') ||
      msg.includes("reading 'default'") ||
      error?.name === 'ChunkLoadError'
    );
    return { hasError: true, error, isChunkMismatch };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && this.props.resetKey !== undefined && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, errorInfo: null, isChunkMismatch: false });
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary caught error]:', error, errorInfo);
    this.setState({ errorInfo });

    const msg = String(error?.message || '');
    const isChunkMismatch = (
      msg.includes('dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('ChunkLoadError') ||
      msg.includes('MIME type') ||
      msg.includes("reading 'default'") ||
      error?.name === 'ChunkLoadError'
    );

    if (isChunkMismatch) {
      const retryKey = 'hi_chunk_autoreload_ts';
      const lastRetry = sessionStorage.getItem(retryKey);
      const now = Date.now();
      // Tự động xóa cache và reload 1 lần khi phát hiện lệch chunk do deploy mới
      if (!lastRetry || (now - parseInt(lastRetry, 10)) > 20000) {
        sessionStorage.setItem(retryKey, String(now));
        this.clearCachesAndReload();
      }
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

  clearCachesAndReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          await reg.update().catch(() => {});
        }
      }
    } catch (_) {}
    window.location.reload();
  };

  handleReload = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, isChunkMismatch: false });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      this.clearCachesAndReload();
    }
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, isChunkMismatch: false });
    if (typeof window !== 'undefined') {
      window.location.hash = '';
      this.clearCachesAndReload();
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const { isChunkMismatch } = this.state;

      return (
        <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-6 text-center bg-[#FAF5EB] text-[#3D352E]">
          <div className="max-w-md w-full bg-white border-2 border-[#3D352E] rounded-3xl shadow-[0_6px_0px_#3D352E] p-7 flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-[#FFF3D1] text-[#D97706] flex items-center justify-center mb-4 border-2 border-[#3D352E] shadow-[0_2px_0px_#3D352E]">
              <span className="material-symbols-outlined text-[32px]">
                {isChunkMismatch ? 'update' : 'warning'}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-[#3D352E] mb-2">
              {isChunkMismatch ? 'Đã có bản cập nhật mới' : 'Đã có lỗi xảy ra khi hiển thị'}
            </h2>
            <p className="text-sm font-medium text-[#786F66] mb-6 leading-relaxed">
              {isChunkMismatch
                ? 'Hệ thống vừa cập nhật phiên bản mới nhất. Vui lòng bấm cập nhật để nạp tài nguyên mới.'
                : 'Ứng dụng gặp sự cố tạm thời khi tải nội dung này. Vui lòng thử tải lại hoặc quay về trang chủ.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 w-full">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-5 py-2.5 bg-[#557A46] hover:bg-[#476739] text-white rounded-full font-extrabold text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] flex items-center gap-2 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">refresh</span>
                <span>{isChunkMismatch ? 'Cập nhật ứng dụng' : 'Tải lại trang'}</span>
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                className="px-5 py-2.5 bg-white hover:bg-[#FAF5EB] text-[#3D352E] rounded-full font-extrabold text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_1px_0px_#3D352E] flex items-center gap-2 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">home</span>
                <span>Về trang chủ</span>
              </button>
            </div>
          </div>

          {process.env.NODE_ENV !== 'production' && this.state.error && (
            <details className="mt-8 text-left max-w-xl w-full bg-white p-4 rounded-2xl border-2 border-[#3D352E]/20 text-xs text-[#786F66] font-mono overflow-auto max-h-48">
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
