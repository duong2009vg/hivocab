// src/services/systemSettingsService.js
// Single-query, deduplicated 5-minute cache for public.system_settings
import { supabase } from '../lib/supabaseClient.js';

const KEY = 'hivocab_sys_cfg_v1';
const TTL = 300000;
let mem = null;
let ts = 0;
let pending = null;

function saveSession(m, t) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ m, t }));
  } catch {
    return;
  }
}

export async function getSystemSettingsMap({ force = false } = {}) {
  const now = Date.now();
  if (!force && mem && now - ts < TTL) return mem;
  if (!force && !mem && typeof sessionStorage !== 'undefined') {
    try {
      const p = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (p?.m && now - p.t < TTL) {
        mem = p.m;
        ts = p.t;
        return mem;
      }
    } catch {
      mem = null;
    }
  }
  if (!force && pending) return pending;
  const req = (async () => {
    try {
      const { data, error } = await supabase.from('system_settings').select('key, value');
      if (!error && Array.isArray(data)) {
        const m = {};
        for (const r of data) if (r?.key) m[r.key] = r.value;
        mem = m;
        ts = Date.now();
        saveSession(m, ts);
        return m;
      }
    } catch {
      return mem || {};
    }
    return mem || {};
  })();
  pending = req;
  try {
    return await req;
  } finally {
    if (pending === req) pending = null;
  }
}

export async function getSystemSettingValue(k, opts) {
  const m = await getSystemSettingsMap(opts);
  return k in m ? m[k] : null;
}

export function invalidateSystemSettingsCache(patch = null) {
  if (patch && mem) {
    mem = { ...mem, ...patch };
    ts = Date.now();
    saveSession(mem, ts);
    return;
  }
  mem = null;
  ts = 0;
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      return;
    }
  }
}
