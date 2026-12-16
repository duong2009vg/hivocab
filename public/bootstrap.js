// Small pre-React bootstrap. It only derives the initial route and theme;
// authentication remains owned by AuthProvider after React mounts.
(function bootstrapHiVocab() {
  try {
    document.documentElement.classList.remove('dark');

    var h = new Date().getHours();
    var autoTheme = (h >= 0 && h < 4) ? 'ocean'
      : (h >= 4 && h < 12) ? 'morning'
      : (h >= 12 && h < 18) ? 'afternoon'
      : 'night';
    var saved = localStorage.getItem('colour-theme');
    var themes = ['ocean', 'morning', 'afternoon', 'night'];
    var theme = saved && themes.indexOf(saved) !== -1 ? saved : autoTheme;
    document.documentElement.setAttribute('data-theme', theme);

    var hasAuth = false;
    for (var i = 0; i < localStorage.length; i += 1) {
      var key = localStorage.key(i);
      if (key && key.indexOf('sb-') === 0 && key.indexOf('-auth-token') !== -1) {
        try {
          var tokenData = JSON.parse(localStorage.getItem(key) || '{}');
          if (tokenData && (tokenData.access_token || tokenData.refresh_token || tokenData.user)) {
            hasAuth = true;
            break;
          }
        } catch (_) {}
      }
    }

    var curPath = (window.location.pathname || '').replace(/^\/+/, '').replace(/\/+$/, '');
    var curHash = (window.location.hash || '').replace(/^#/, '').replace(/^page-/, '');
    var isAuthHash = curHash.indexOf('access_token=') !== -1 || curHash.indexOf('error=') !== -1;
    var isDeckRoute = curHash.indexOf('d=') === 0 || curHash.indexOf('deck=') === 0 ||
      curHash.indexOf('topic=') === 0 || curHash.indexOf('library') === 0;
    var isLoginRoute = curHash === 'login' || curPath === 'login';
    var guestEntered = sessionStorage.getItem('hivocab_guest_entered') === '1';

    if (hasAuth) {
      window._isPreAuthenticated = true;
      document.documentElement.classList.add('user-logged-in');
      var initialRoute = isDeckRoute ? 'library'
        : ((!curHash || curHash === 'landing' || isLoginRoute || isAuthHash)
          ? 'dashboard'
          : curHash.split('?')[0]);
      document.documentElement.setAttribute('data-initial-route', initialRoute);
    } else if (isLoginRoute) {
      document.documentElement.setAttribute('data-initial-route', 'login');
    } else if (guestEntered) {
      document.documentElement.setAttribute('data-initial-route', curHash || curPath || 'dashboard');
    } else {
      document.documentElement.setAttribute('data-initial-route', 'landing');
    }
  } catch (_) {
    document.documentElement.setAttribute('data-initial-route', 'landing');
  }

  // Pre-React module load safeguard: recover automatically from white screens if an entry
  // ES module fails to load (e.g. Cloudflare deploy cutover / MIME "text/html" / stale SW cache).
  try {
    window.__hiAppBooted = false;
    var recoveryTriggered = false;

    var clearCachesAndReload = function (forceImmediate) {
      if (recoveryTriggered) return;
      recoveryTriggered = true;

      var now = Date.now();
      var lastTs = 0;
      try {
        lastTs = Number(sessionStorage.getItem('hi_preboot_reload_ts') || '0');
      } catch (_) {}

      var doHardNavigate = function () {
        try {
          var nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('_cb', String(Date.now()));
          window.location.replace(nextUrl.toString());
        } catch (_) {
          window.location.reload();
        }
      };

      var purgeSwAndCaches = function (done) {
        var tasks = [];
        try {
          if ('caches' in window && caches.keys) {
            tasks.push(
              caches.keys().then(function (keys) {
                return Promise.all(keys.map(function (k) { return caches.delete(k).catch(function () {}); }));
              }).catch(function () {})
            );
          }
        } catch (_) {}
        try {
          if ('serviceWorker' in navigator && navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
            tasks.push(
              navigator.serviceWorker.getRegistrations().then(function (regs) {
                return Promise.all(regs.map(function (r) { return r.unregister().catch(function () {}); }));
              }).catch(function () {})
            );
          }
        } catch (_) {}
        Promise.race([
          Promise.all(tasks),
          new Promise(function (resolve) { setTimeout(resolve, 900); }),
        ]).then(done, done);
      };

      if (forceImmediate || !lastTs || now - lastTs > 20000) {
        try {
          sessionStorage.setItem('hi_preboot_reload_ts', String(now));
        } catch (_) {}
        purgeSwAndCaches(doHardNavigate);
        return;
      }

      // Already retried within 20s and still blocked: render CSP-safe manual recovery card instead of blank screen
      var showFallbackCard = function () {
        if (window.__hiAppBooted) return;
        var rootEl = document.getElementById('root');
        if (!rootEl || rootEl.hasChildNodes()) return;

        var wrap = document.createElement('div');
        wrap.className = 'min-h-screen flex items-center justify-center p-6 bg-[#FAF5EB] text-[#3D352E] font-sans';

        var card = document.createElement('div');
        card.className = 'max-w-md w-full rounded-3xl border-2 border-[#3D352E] bg-white p-6 text-center shadow-[0_6px_0px_#3D352E] space-y-3';

        var heading = document.createElement('h2');
        heading.className = 'text-lg font-black text-[#3D352E]';
        heading.textContent = 'Ứng dụng vừa cập nhật phiên bản mới';

        var desc = document.createElement('p');
        desc.className = 'text-sm font-semibold text-[#6E5D53]';
        desc.textContent = 'Trình duyệt đang giữ tệp tải cũ nên chưa mở được giao diện. Bấm nút bên dưới để làm mới sạch nhé.';

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'px-5 py-2.5 rounded-2xl bg-[#DE5D53] text-white font-black text-sm border-2 border-[#3D352E] shadow-[0_3px_0px_#3D352E] cursor-pointer';
        btn.textContent = 'Tải lại HiVocab';
        btn.addEventListener('click', function () {
          btn.disabled = true;
          btn.textContent = 'Đang tải lại…';
          purgeSwAndCaches(doHardNavigate);
        });

        card.appendChild(heading);
        card.appendChild(desc);
        card.appendChild(btn);
        wrap.appendChild(card);
        rootEl.appendChild(wrap);
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showFallbackCard);
      } else {
        showFallbackCard();
      }
    };

    window.addEventListener('error', function (ev) {
      var target = ev && ev.target;
      var isEntryCssErr =
        target &&
        target.tagName === 'LINK' &&
        String(target.rel || '').toLowerCase() === 'stylesheet' &&
        String(target.href || '').indexOf('/assets/') !== -1;
      if (isEntryCssErr) {
        clearCachesAndReload(false);
        return;
      }
      if (window.__hiAppBooted) return;
      var isEntryScriptErr =
        target &&
        target.tagName === 'SCRIPT' &&
        String(target.src || '').indexOf('/assets/') !== -1;
      var msg = String((ev && ev.message) || '');
      var isMimeOrModuleErr =
        msg.indexOf('MIME type') !== -1 ||
        msg.indexOf('module script') !== -1 ||
        msg.indexOf('dynamically imported module') !== -1;
      if (isEntryScriptErr || isMimeOrModuleErr) {
        clearCachesAndReload(false);
      }
    }, true);

    setTimeout(function () {
      if (window.__hiAppBooted) return;
      var rootEl = document.getElementById('root');
      if (rootEl && !rootEl.hasChildNodes()) {
        clearCachesAndReload(false);
      }
    }, 7000);
  } catch (_) {}
})();
