import { lazy } from 'react';
import { isChunkLoadError, tryAutoChunkReload } from './chunkRecovery.js';

/**
 * Bọc React.lazy() với 1 lần retry ngắn (chống rớt mạng thoáng qua / trễ propagate Cloudflare),
 * và nếu vẫn lệch chunk do deploy mới thì gọi unified auto-reload (tối đa 1 lần / 90s).
 */
export function lazyWithRetry(factory) {
  return lazy(async () => {
    try {
      const mod = await factory();
      if (!mod || !mod.default) {
        throw new Error('ChunkLoadError: Loaded module is missing default export');
      }
      return mod;
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }

      // Retry once after a brief backoff before ever considering a page reload
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        const retryMod = await factory();
        if (!retryMod || !retryMod.default) {
          throw new Error('ChunkLoadError: Loaded module is missing default export');
        }
        return retryMod;
      } catch (retryErr) {
        if (isChunkLoadError(retryErr) && tryAutoChunkReload('hi_lazy_retried')) {
          return new Promise(() => {}); // Giữ pending cho đến khi trình duyệt điều hướng xong
        }
        throw retryErr;
      }
    }
  });
}

export default lazyWithRetry;
