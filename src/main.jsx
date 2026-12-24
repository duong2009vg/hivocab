import React from 'react';
import ReactDOM from 'react-dom/client';
import './utils/browserLogger.js';
import App from './App.jsx';
import { stripCacheBustParam, tryAutoChunkReload } from './utils/chunkRecovery.js';

// HiVocab currently ships with a light-only design. Keep this decision local to
// the document root instead of mutating user preferences or observing every DOM
// class change for the lifetime of the page.
if (typeof document !== 'undefined') {
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = 'light';
}

// Tự động tải lại trang khi có bản build mới làm lỗi dynamic import chunk (Vite standard)
if (typeof window !== 'undefined') {
  stripCacheBustParam();

  window.addEventListener('vite:preloadError', (event) => {
    // Only prevent default error throw when we are actually performing a recovery reload;
    // when within cooldown, let the error reject cleanly so ErrorBoundary shows the manual update button.
    const startedReload = tryAutoChunkReload('hi_vite_preload_reload', 20000);
    if (startedReload) {
      event.preventDefault();
    }
  });
}

const container = document.getElementById('root');
if (container) {
  if (typeof window !== 'undefined') {
    window.__hiAppBooted = true;
  }
  const root = ReactDOM.createRoot(container);
  root.render(<App />);
}
