import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { execSync } from 'child_process';
import fs from 'fs';

function resolveBuildInfo() {
  let commit = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 7);
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
        .slice(0, 7);
    } catch {
      commit = '';
    }
  }
  if (!commit) {
    try {
      const headPath = resolve(__dirname, '.git', 'HEAD');
      if (fs.existsSync(headPath)) {
        const head = fs.readFileSync(headPath, 'utf8').trim();
        if (head.startsWith('ref: ')) {
          const refPath = resolve(__dirname, '.git', head.slice(5).trim());
          if (fs.existsSync(refPath)) {
            commit = fs.readFileSync(refPath, 'utf8').trim().slice(0, 7);
          }
        } else if (/^[0-9a-f]{7,40}$/i.test(head)) {
          commit = head.slice(0, 7);
        }
      }
    } catch {
      commit = '';
    }
  }
  let version = '0.2.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(resolve(__dirname, 'package.json'), 'utf8'));
    if (pkg?.version) version = pkg.version;
  } catch {
    // ignore
  }
  const builtAt = new Date().toISOString();
  const safeCommit = commit || 'local';
  const buildId = `${safeCommit}-${builtAt.replace(/[^0-9]/g, '').slice(0, 14)}`;
  return {
    version,
    commit: safeCommit,
    builtAt,
    buildId,
  };
}

const BUILD_INFO = resolveBuildInfo();

function assetVersionAndManifestPlugin() {
  const tag = encodeURIComponent(BUILD_INFO.buildId);
  return {
    name: 'hivocab-asset-version-and-manifest',
    transformIndexHtml(html) {
      return html
        .replace(/\/css\/hivocab\.min\.css(?:\?v=[^"']*)?/g, `/css/hivocab.min.css?v=${tag}`)
        .replace(/\/css\/app-inline\.css(?:\?v=[^"']*)?/g, `/css/app-inline.css?v=${tag}`)
        .replace(/\/themes\.css(?:\?v=[^"']*)?/g, `/themes.css?v=${tag}`)
        .replace(/\/bootstrap\.js(?:\?v=[^"']*)?/g, `/bootstrap.js?v=${tag}`)
        .replace(/\/register-sw\.js(?:\?v=[^"']*)?/g, `/register-sw.js?v=${tag}`);
    },
    closeBundle() {
      const outDir = resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;
      fs.writeFileSync(
        resolve(outDir, 'version.json'),
        JSON.stringify(BUILD_INFO, null, 2),
        'utf8'
      );
      console.log(`[version-manifest] Wrote version.json (${BUILD_INFO.buildId})`);
    },
  };
}

function copyStaticAssetsPlugin() {
  return {
    name: 'copy-static-assets',
    closeBundle() {
      const outDir = resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;

      // 1. Copy css/
      const cssSrc = resolve(__dirname, 'css');
      const cssDest = resolve(outDir, 'css');
      if (fs.existsSync(cssSrc)) {
        if (!fs.existsSync(cssDest)) fs.mkdirSync(cssDest, { recursive: true });
        for (const f of fs.readdirSync(cssSrc)) {
          fs.copyFileSync(resolve(cssSrc, f), resolve(cssDest, f));
        }
        console.log('[copy-assets] Copied css/ directory');
      }

      // 2. Copy standalone static HTML pages that don't need Vite processing
      // Note: Do NOT copy functions/ into dist/ (Cloudflare Pages deploys functions/ from repo root)
      const staticPages = ['privacy.html', 'terms.html'];
      for (const page of staticPages) {
        const src = resolve(__dirname, page);
        const dest = resolve(outDir, page);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
          console.log(`[copy-assets] Copied static page: ${page}`);
        }
      }
    },
  };
}

function ttsDevPlugin() {
  return {
    name: 'tts-dev-plugin',
    configureServer(server) {
      server.middlewares.use('/api/tts', async (req, res) => {
        try {
          const url = new URL(req.url, 'http://localhost');
          const text = (url.searchParams.get('text') || url.searchParams.get('q') || '').trim();
          const lang = (url.searchParams.get('tl') || url.searchParams.get('lang') || 'en').trim();
          if (!text) {
            res.statusCode = 400;
            res.end('Missing text');
            return;
          }
          const sanitized = text
            .replace(/\.{2,}/g, ' ')
            .replace(/[/_]/g, ' ')
            .replace(/[-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300);
          const googleUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(sanitized)}`;
          const upstream = await fetch(googleUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
          });
          if (!upstream.ok) {
            res.statusCode = upstream.status;
            res.end('TTS Error');
            return;
          }
          res.setHeader('Content-Type', 'audio/mpeg');
          res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          const buffer = await upstream.arrayBuffer();
          res.end(Buffer.from(buffer));
        } catch (e) {
          res.statusCode = 502;
          res.end(e.message);
        }
      });
    },
  };
}

function corpusDevPlugin() {
  return {
    name: 'corpus-dev-plugin',
    configureServer(server) {
      server.middlewares.use('/api/corpus', async (req, res) => {
        try {
          const url = new URL(req.url, 'http://localhost');
          const { onRequestGet } = await server.ssrLoadModule('/functions/api/corpus.js');
          const webReq = new Request(`http://localhost/api/corpus${url.search}`, {
            method: req.method || 'GET',
            headers: req.headers,
          });
          const webRes = await onRequestGet({ request: webReq, env: { ALLOW_LOCAL_RATE_LIMIT: 'true' } });
          res.statusCode = webRes.status;
          webRes.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await webRes.text());
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: e.message }));
        }
      });
    },
  };
}

function spaRoutesPlugin() {
  return {
    name: 'spa-routes-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawPath = req.url ? req.url.split('?')[0].replace(/\/+$/, '') : '';
        // If route is /app, /login, or /admin, redirect internally to /index.html
        if (rawPath === '/app' || rawPath === '/login' || rawPath === '/admin') {
          req.url =
            '/index.html' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  define: {
    __HIVOCAB_BUILD__: JSON.stringify(BUILD_INFO),
  },
  plugins: [react(), spaRoutesPlugin(), ttsDevPlugin(), corpusDevPlugin(), assetVersionAndManifestPlugin(), copyStaticAssetsPlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            if (id.includes('xlsx')) {
              return 'vendor-xlsx';
            }
            if (id.includes('three.core')) {
              return 'vendor-three-core';
            }
            if (id.includes('three')) {
              return 'vendor-three-render';
            }
            return 'vendor';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    open: false,
  },
});
