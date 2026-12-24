// src/components/admin/tabs/ReportDiagnosticInspector.jsx
// Tabbed Diagnostic Inspector for AdminReportsTab with 1-click "Copy gói Debug cho AI"
import React, { useState } from 'react';

export function buildAiDebugPrompt(report) {
  const dev = report?.device_info || {};
  const ctx = report?.context_data || {};
  const lines = [
    `# Bug Report (${report?.feature_context || 'Chung'})`,
    `- **Mô tả:** ${report?.description || '(trống)'}`,
    `- **User:** ${report?.user_email || 'Khách'} · **Thời gian:** ${report?.created_at || dev?.capturedAt || ''}`,
    `- **Build:** \`${dev?.appBuild?.commit || 'unknown'}\` (${dev?.appBuild?.version || ''})`,
    `- **Route:** \`${dev?.pathname || ''}${dev?.hash || ''}\` (URL: ${ctx?.targetUrl || dev?.url || ''})`,
    `- **Môi trường:** ${dev?.os || '?'} / ${dev?.browser || '?'}${dev?.webView ? ` [${dev.webView}]` : ''} · Viewport ${dev?.viewport || '?'} · Touch=${Boolean(dev?.isTouchDevice)}`,
  ];

  if (dev?.capabilities) {
    const c = dev.capabilities;
    lines.push(
      `- **Capabilities:** localStorage=${c.localStorage}, sessionStorage=${c.sessionStorage}, voices=${c.speechVoices}, webgl=${c.webgl}, sw=${c.swControlled}, pwa=${c.pwaStandalone}`
    );
  }
  if (dev?.imeActivity?.hadComposition) {
    lines.push(`- **IME Composition:** active (${dev.imeActivity.compositionCount} lần, gần nhất ${dev.imeActivity.lastCompositionAt || '?'})`);
  }
  if (dev?.appContext && Object.keys(dev.appContext).length > 0) {
    lines.push('', '## App State Snapshot', '```json', JSON.stringify(dev.appContext, null, 2), '```');
  }
  if (ctx?.pickedElement) {
    lines.push('', '## Picked DOM Element', '```json', JSON.stringify(ctx.pickedElement, null, 2), '```');
  }
  if (ctx?.attachment?.url) {
    lines.push('', `## Screenshot`, ctx.attachment.url);
  }
  if (Array.isArray(dev?.recentErrors) && dev.recentErrors.length > 0) {
    lines.push('', `## JS / Console Errors (${dev.recentErrors.length})`, '```json', JSON.stringify(dev.recentErrors, null, 2), '```');
  }
  if (Array.isArray(dev?.networkIssues) && dev.networkIssues.length > 0) {
    lines.push('', `## Failed / Slow Network Requests (${dev.networkIssues.length})`, '```json', JSON.stringify(dev.networkIssues, null, 2), '```');
  }
  if (Array.isArray(dev?.breadcrumbs) && dev.breadcrumbs.length > 0) {
    const trail = dev.breadcrumbs
      .slice(0, 20)
      .map((b) => `- [${b.t || ''}] (${b.cat || 'evt'}) ${b.msg || ''}${b.meta ? ` ${JSON.stringify(b.meta)}` : ''}`)
      .join('\n');
    lines.push('', `## User Action Breadcrumbs (mới → cũ)`, trail);
  }
  return lines.join('\n');
}

export function ReportDiagnosticInspector({ report, onCopy }) {
  const dev = report?.device_info || {};
  const ctx = report?.context_data || {};
  const errors = Array.isArray(dev.recentErrors) ? dev.recentErrors : [];
  const warnings = Array.isArray(dev.recentWarnings) ? dev.recentWarnings : [];
  const netIssues = Array.isArray(dev.networkIssues) ? dev.networkIssues : [];
  const breadcrumbs = Array.isArray(dev.breadcrumbs) ? dev.breadcrumbs : [];
  const appContext = dev.appContext && typeof dev.appContext === 'object' ? dev.appContext : {};
  const pickedEl = ctx.pickedElement || null;
  const attachment = ctx.attachment || null;

  const hasVisual = Boolean(attachment?.url || pickedEl);
  const [tab, setTab] = useState(
    errors.length > 0 || netIssues.length > 0 ? 'errors' : (hasVisual ? 'visual' : 'overview')
  );

  const tabs = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'timeline', label: `Timeline (${breadcrumbs.length})` },
    { id: 'errors', label: `Lỗi JS & API (${errors.length + netIssues.length})` },
    ...(hasVisual ? [{ id: 'visual', label: 'Ảnh & DOM chấm' }] : []),
    { id: 'raw', label: 'JSON gốc' },
  ];

  const caps = dev.capabilities || {};

  return (
    <div className="mt-3.5 rounded-2xl bg-[#241E19] text-[#FAF5EB] text-[11px] font-mono leading-relaxed overflow-hidden animate-fade-in border-2 border-[#3D352E]">
      {/* Top Bar: Tabs + Copy AI Debug Prompt */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#1B1612] border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition cursor-pointer ${
                tab === t.id
                  ? 'bg-[#DE5D53] text-white'
                  : 'bg-white/10 text-[#D9CEBA] hover:bg-white/20'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCopy?.(buildAiDebugPrompt(report))}
            className="px-2.5 py-1 rounded-lg bg-[#557A46] hover:bg-[#466638] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
            title="Copy báo cáo định dạng Markdown ngắn gọn để dán thẳng cho AI sửa lỗi"
          >
            <span className="material-symbols-outlined text-[13px]">auto_fix_high</span>
            <span>Copy gói Debug cho AI</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy?.(JSON.stringify({ context_data: ctx, device_info: dev }, null, 2))}
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[12px]">content_copy</span>
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-3.5 max-h-[380px] overflow-y-auto space-y-3">
        {tab === 'overview' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-[#8FB383] font-bold uppercase text-[10px]">Môi trường &amp; Build</div>
                <div>Build: <span className="text-[#F5B745] font-bold">{dev.appBuild?.commit || 'N/A'}</span> ({dev.appBuild?.version || 'N/A'})</div>
                <div>OS/Browser: {dev.os || '?'} · {dev.browser || '?'}{dev.webView ? ` [${dev.webView}]` : ''}</div>
                <div>Viewport: {dev.viewport || '?'} · Screen: {dev.screenResolution || '?'} (DPR {dev.devicePixelRatio || 1})</div>
                <div>Route: <span className="text-sky-300">{dev.pathname || ''}{dev.hash || ''}</span></div>
                <div>Phiên mở: {dev.sessionDurationSec ?? '?'}s · Mạng: {dev.network?.online === false ? 'OFFLINE' : (dev.network?.effectiveType || 'Online')}</div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-[#8FB383] font-bold uppercase text-[10px]">Capabilities &amp; Bộ gõ</div>
                <div>
                  localStorage: <span className={caps.localStorage === false ? 'text-red-400 font-bold' : 'text-emerald-300'}>{String(caps.localStorage ?? '?')}</span>
                  {' · '}sessionStorage: <span className={caps.sessionStorage === false ? 'text-red-400 font-bold' : 'text-emerald-300'}>{String(caps.sessionStorage ?? '?')}</span>
                </div>
                <div>Cookies: {String(caps.cookies ?? '?')} · WebGL: {String(caps.webgl ?? '?')} · SW: {String(caps.swControlled ?? '?')}</div>
                <div>TTS Voices: {caps.speechVoices ?? '?'} · PWA: {String(caps.pwaStandalone ?? false)}</div>
                <div>
                  IME Composition: {dev.imeActivity?.hadComposition
                    ? <span className="text-amber-300 font-bold">Có ({dev.imeActivity.compositionCount}x, lúc {dev.imeActivity.lastCompositionAt})</span>
                    : 'Không ghi nhận'}
                </div>
              </div>
            </div>

            {Object.keys(appContext).length > 0 && (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[#F5B745] font-bold uppercase text-[10px] mb-1.5">Trạng thái màn hình đang mở (App State Snapshot)</div>
                <pre className="whitespace-pre-wrap text-[10.5px] text-[#FAF5EB]">{JSON.stringify(appContext, null, 2)}</pre>
              </div>
            )}
          </div>
        )}

        {tab === 'timeline' && (
          <div className="space-y-1.5">
            {breadcrumbs.length === 0 ? (
              <div className="text-[#A89B8E]">Chưa ghi nhận thao tác nào trước lúc báo lỗi (hoặc báo cáo từ bản build cũ).</div>
            ) : (
              breadcrumbs.map((b, idx) => {
                const badgeColor =
                  b.cat === 'error' || b.cat === 'rejection' || b.cat === 'http_err' || b.cat === 'net_err'
                    ? 'bg-red-500/25 text-red-300 border-red-400/40'
                    : b.cat === 'route'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
                    : b.cat === 'ime'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                    : 'bg-white/10 text-[#D9CEBA] border-white/15';
                return (
                  <div key={`${b.t}-${idx}`} className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-white/5">
                    <span className="text-[#A89B8E] shrink-0">{b.t || '--:--:--'}</span>
                    <span className={`px-1.5 py-0.2 rounded border text-[9.5px] font-bold uppercase shrink-0 ${badgeColor}`}>
                      {b.cat || 'evt'}
                    </span>
                    <span className="text-[#FAF5EB] break-all">
                      {b.msg}
                      {b.meta ? <span className="text-[#A89B8E] ml-1.5">{JSON.stringify(b.meta)}</span> : null}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'errors' && (
          <div className="space-y-3">
            <div>
              <div className="text-red-300 font-bold uppercase text-[10px] mb-1.5">
                Lỗi JS / Promise / Console ({errors.length})
              </div>
              {errors.length === 0 ? (
                <div className="text-[#A89B8E]">Không có lỗi JS runtime nào được ghi nhận.</div>
              ) : (
                <div className="space-y-2">
                  {errors.map((err, i) => (
                    <div key={i} className="p-2.5 rounded-xl bg-red-950/40 border border-red-400/30 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-red-300 font-bold">[{err.type || 'error'}] {err.message}</span>
                        <span className="text-[#A89B8E] shrink-0">{err.time || ''}</span>
                      </div>
                      {err.source && (
                        <div className="text-[10px] text-amber-200">{err.source}{err.line ? `:${err.line}:${err.column || 0}` : ''}</div>
                      )}
                      {err.stack && (
                        <pre className="text-[10px] text-red-100/80 whitespace-pre-wrap break-all mt-1">{err.stack}</pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="text-amber-300 font-bold uppercase text-[10px] mb-1.5">
                Request API lỗi / chậm ({netIssues.length})
              </div>
              {netIssues.length === 0 ? (
                <div className="text-[#A89B8E]">Không có request lỗi (4xx/5xx/timeout) hay chậm (&ge;4s).</div>
              ) : (
                <div className="space-y-1.5">
                  {netIssues.map((n, i) => (
                    <div key={i} className="p-2 rounded-xl bg-amber-950/35 border border-amber-400/30 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-200 break-all">
                          {n.method || 'GET'} {n.status ?? 0} {n.slow ? '(SLOW)' : ''} — {n.url}
                        </span>
                        <span className="text-[#A89B8E] shrink-0">{n.durationMs}ms · {n.time}</span>
                      </div>
                      {n.errorPreview && (
                        <div className="text-[10px] text-red-200 break-all">{n.errorPreview}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {warnings.length > 0 && (
              <div>
                <div className="text-[#D9CEBA] font-bold uppercase text-[10px] mb-1.5">
                  Console Warnings ({warnings.length})
                </div>
                <div className="space-y-1">
                  {warnings.map((w, i) => (
                    <div key={i} className="text-[10px] text-[#D9CEBA] px-2 py-1 rounded bg-white/5 break-all">
                      [{w.time}] {w.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'visual' && (
          <div className="space-y-3">
            {attachment?.url && (
              <div className="space-y-1.5">
                <div className="text-[#8FB383] font-bold uppercase text-[10px]">
                  Ảnh chụp màn hình đính kèm ({attachment.width || '?'}×{attachment.height || '?'} · {attachment.sizeBytes ? `${Math.round(attachment.sizeBytes / 1024)} KB` : ''})
                </div>
                <a
                  href={attachment.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl overflow-hidden border border-white/15 hover:border-[#8FB383] transition"
                >
                  <img
                    src={attachment.url}
                    alt="Ảnh chụp lỗi của người dùng"
                    className="max-h-72 w-auto max-w-full object-contain bg-black/40 mx-auto"
                  />
                </a>
              </div>
            )}

            {pickedEl && (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-[#F5B745] font-bold uppercase text-[10px]">Phần tử DOM người dùng đã chấm lỗi</div>
                <div>Selector: <span className="text-sky-300 break-all">{pickedEl.selector}</span></div>
                {pickedEl.text && <div>Text/Label: &ldquo;{pickedEl.text}&rdquo;</div>}
                {pickedEl.rect && (
                  <div>Tọa độ &amp; Kích thước: x={pickedEl.rect.x}, y={pickedEl.rect.y}, {pickedEl.rect.w}×{pickedEl.rect.h}px</div>
                )}
                <div>Disabled: <span className={pickedEl.disabled ? 'text-red-300 font-bold' : ''}>{String(Boolean(pickedEl.disabled))}</span></div>
                {pickedEl.computed && (
                  <div className="text-[10px] text-[#D9CEBA]">
                    CSS: display={pickedEl.computed.display}, visibility={pickedEl.computed.visibility}, opacity={pickedEl.computed.opacity}, pointerEvents={pickedEl.computed.pointerEvents}, zIndex={pickedEl.computed.zIndex}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'raw' && (
          <pre className="whitespace-pre-wrap text-[10.5px]">
            {JSON.stringify({ context_data: ctx, device_info: dev }, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export default ReportDiagnosticInspector;
