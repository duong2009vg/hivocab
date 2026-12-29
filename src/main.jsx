import React from 'react';
import ReactDOM from 'react-dom/client';
import './utils/browserLogger.js';
import App from './App.jsx';
import {
  stripCacheBustParam,
  tryAutoChunkReload,
  scheduleRecoveryStabilityReset,
} from './utils/chunkRecovery.js';

// HiVocab currently ships with a light-only design. Keep this decision local to
// the document root instead of mutating user preferences or observing every DOM
// class change for the lifetime of the page.
if (typeof document !== 'undefined') {
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = 'light';
}

// Tự động tải lại trang (tối đa 1 lần / 90s) khi có bản build mới làm lỗi dynamic import chunk
if (typeof window !== 'undefined') {
  stripCacheBustParam();

  window.addEventListener('vite:preloadError', (event) => {
    // Only prevent default error throw when we are actually performing a recovery reload;
    // when within cooldown, let the error reject cleanly so ErrorBoundary shows the manual update button.
    const startedReload = tryAutoChunkReload('hi_vite_preload_reload');
    if (startedReload) {
      event.preventDefault();
    }
  });
}

const container = document.getElementById('root');
if (container) {
  if (typeof window !== 'undefined') {
    window.__hiAppBooted = true;
    scheduleRecoveryStabilityReset(15000);
  }
  const root = ReactDOM.createRoot(container);
  root.render(<App />);
}
