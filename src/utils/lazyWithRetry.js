import { lazy } from 'react';
import { isChunkLoadError, tryAutoChunkReload } from './chunkRecovery.js';

/**
 * Bọc React.lazy() với cơ chế tự động phục hồi khi chunk bị 404 do deploy mới.
 * Nếu dynamic import thất bại (do chunk hash thay đổi giữa các phiên bản deploy),
 * hàm sẽ gỡ Service Worker / xóa cache và tự động hard-reload trang để nạp bản build mới nhất.
 */
export function lazyWithRetry(factory) {
  return lazy(async () => {
    try {
      const mod = await factory();
      if (!mod || !mod.default) {
        throw new Error('ChunkLoadError: Loaded module is missing default export');
      }
      return mod;
    } catch (err) {
      if (isChunkLoadError(err) && tryAutoChunkReload('hi_lazy_retried', 20000)) {
        return new Promise(() => {}); // Giữ pending cho đến khi trình duyệt điều hướng xong
      }
      throw err;
    }
  });
}

export default lazyWithRetry;
