// Almacén de estado: urls revisadas, alertas y ejecuciones en un único documento JSON en memoria,
// con persistencia intercambiable: fichero (local, Docker), Netlify Blobs (Netlify Functions) o memoria (tests).
// Misma API síncrona que tenía la capa SQLite; solo load()/save() son asíncronos.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';

const now = () => new Date().toISOString();
const SEV = { alta: 0, media: 1, baja: 2 };
const DAY = 864e5;

export function emptyState() {
  return { v: 1, seq: { alerts: 0, runs: 0 }, urls: {}, alerts: [], runs: [], running_since: null };
}

export function fileAdapter(file) {
  return {
    name: `file:${file}`,
    async load() {
      try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
    },
    async save(state) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, file);
    },
  };
}

export function memoryAdapter() {
  let saved = null;
  return { name: 'memory', async load() { return saved; }, async save(state) { saved = JSON.parse(JSON.stringify(state)); } };
}

export async function blobsAdapter(storeName = process.env.BLOB_STORE || 'alertas', key = 'state') {
  const { getStore } = await import('@netlify/blobs');
  // Consistencia fuerte: el bloqueo de "revisión en curso" y la fusión de cambios leen el estado recién escrito
  const store = getStore({ name: storeName, consistency: 'strong' });
  return {
    name: `blobs:${storeName}/${key}`,
    async load() { return (await store.get(key, { type: 'json' })) ?? null; },
    async save(state) { await store.setJSON(key, state); },
  };
}

export const onNetlify = () => !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY_DEV);

/** Abre el almacén. Sin adaptador: Blobs en Netlify, fichero data/state.json (o DB_FILE) en el resto. */
export async function openStore(adapter) {
  if (!adapter) adapter = onNetlify() ? await blobsAdapter() : fileAdapter(process.env.DB_FILE || path.join(ROOT, 'data/state.json'));
  const state = (await adapter.load()) || emptyState();
  return wrap(state, adapter);
}

function prune(state) {
  if (state.runs.length > 300) state.runs.splice(0, state.runs.length - 300);
  const openUrls = new Set(state.alerts.filter((a) => a.status === 'open').map((a) => a.url));
  const oldUrl = new Date(Date.now() - 120 * DAY).toISOString();
  for (const [url, u] of Object.entries(state.urls)) if (!openUrls.has(url) && (u.last_checked || '') < oldUrl) delete state.urls[url];
  const oldAlert = new Date(Date.now() - 365 * DAY).toISOString();
  state.alerts = state.alerts.filter((a) => a.status === 'open' || (a.updated_at || a.created_at) > oldAlert);
}

/** Incorpora cambios hechos desde el panel mientras corría una revisión (estado/nota de alertas, alertas nuevas). */
function mergeRemote(state, remote) {
  if (!remote) return;
  const local = new Map(state.alerts.map((a) => [a.id, a]));
  for (const r of remote.alerts || []) {
    const l = local.get(r.id);
    if (!l) { state.alerts.push(r); state.seq.alerts = Math.max(state.seq.alerts, r.id); continue; }
    if ((r.updated_at || '') > (l.updated_at || '')) Object.assign(l, { status: r.status, updated_at: r.updated_at, resolved_at: r.resolved_at, resolved_by: r.resolved_by, note: r.note });
  }
  state.alerts.sort((a, b) => a.id - b.id);
  for (const [url, u] of Object.entries(remote.urls || {})) if (!state.urls[url]) state.urls[url] = u;
  // Ejecuciones: conserva las de ambos lados; si coinciden en id, la que esté cerrada
  const runs = new Map(state.runs.map((r) => [r.id, r]));
  for (const r of remote.runs || []) {
    const l = runs.get(r.id);
    if (!l || (!l.finished_at && r.finished_at)) runs.set(r.id, r);
  }
  state.runs = [...runs.values()].sort((a, b) => a.id - b.id);
  state.seq.runs = Math.max(state.seq.runs, ...state.runs.map((r) => r.id), 0);
}

function wrap(state, adapter) {
  const urls = state.urls;
  const byId = (id) => state.alerts.find((a) => a.id === id);
  const join = (a) => {
    const u = urls[a.url] || {};
    return { ...a, title: u.title ?? null, section: u.section ?? null, pageviews: u.pageviews ?? null, affiliate_count: u.affiliate_count ?? 0, links: u.links ?? '[]', by_network: u.by_network ?? '{}', last_checked: u.last_checked ?? null };
  };
  const since = (ms) => new Date(Date.now() - ms).toISOString();

  return {
    state,
    adapter,
    async save({ merge = false } = {}) {
      if (merge) mergeRemote(state, await adapter.load());
      prune(state);
      await adapter.save(state);
    },

    getUrl: (url) => urls[url],
    upsertUrl(row) {
      const prev = urls[row.url];
      urls[row.url] = {
        url: row.url, title: row.title ?? null, section: row.section ?? null, content_type: row.content_type ?? null,
        matched_by: row.matched_by ?? null, sources: row.sources ?? null, lastmod: row.lastmod ?? null,
        pageviews: row.pageviews ?? prev?.pageviews ?? null, status_code: row.status_code ?? null, error: row.error ?? null,
        affiliate_count: row.affiliate_count ?? 0, by_network: JSON.stringify(row.by_network ?? {}), links: JSON.stringify(row.links ?? []),
        first_seen: prev?.first_seen ?? now(), last_checked: now(),
      };
    },

    openAlertFor: (url) => state.alerts.findLast((a) => a.url === url && a.status === 'open'),
    ignoredAlertFor: (url) => state.alerts.findLast((a) => a.url === url && a.status === 'ignored'),
    createAlert(a) {
      const id = ++state.seq.alerts;
      state.alerts.push({
        id, url: a.url, content_type: a.content_type ?? null, severity: a.severity,
        issues: JSON.stringify(a.issues), issue_codes: a.issues.map((i) => i.code).join(','),
        status: 'open', created_at: now(), updated_at: now(), resolved_at: null, resolved_by: null,
        notified_at: null, resolved_notified_at: null, note: null,
      });
      return id;
    },
    updateAlert(id, a) {
      const x = byId(id); if (!x) return;
      Object.assign(x, { content_type: a.content_type ?? null, severity: a.severity, issues: JSON.stringify(a.issues), issue_codes: a.issues.map((i) => i.code).join(','), updated_at: now() });
    },
    setStatus(id, status, by = 'sistema', note = null) {
      const x = byId(id); if (!x) return;
      x.status = status; x.updated_at = now(); x.resolved_at = ['resolved', 'ignored'].includes(status) ? now() : null; x.resolved_by = by;
      if (note != null) x.note = note;
    },
    markNotified: (ids) => ids.forEach((id) => { const x = byId(id); if (x) x.notified_at = now(); }),
    markResolvedNotified: (ids) => ids.forEach((id) => { const x = byId(id); if (x) x.resolved_notified_at = now(); }),
    getAlert: (id) => { const x = byId(id); return x ? join(x) : undefined; },
    listAlerts({ status = 'open', severity, content_type, q, limit = 500 } = {}) {
      const text = (q || '').toLowerCase();
      return state.alerts
        .filter((a) => (!status || status === 'all' || a.status === status) && (!severity || a.severity === severity) && (!content_type || a.content_type === content_type))
        .map(join)
        .filter((a) => !text || a.url.toLowerCase().includes(text) || (a.title || '').toLowerCase().includes(text))
        .sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)
          || (SEV[a.severity] ?? 3) - (SEV[b.severity] ?? 3)
          || (b.pageviews || 0) - (a.pageviews || 0)
          || String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, limit);
    },
    stats() {
      const open = state.alerts.filter((a) => a.status === 'open');
      const count = (rows, key) => { const m = new Map(); for (const r of rows) m.set(r[key] ?? '—', (m.get(r[key] ?? '—') || 0) + 1); return m; };
      const bySev = [...count(open, 'severity')].map(([severity, n]) => ({ severity, n }));
      const byType = [...count(open, 'content_type')].map(([content_type, n]) => ({ content_type, n })).sort((a, b) => b.n - a.n);
      const d1 = since(DAY); const d7 = since(7 * DAY);
      const all = Object.values(urls);
      return {
        bySev, byType,
        checked24: all.filter((u) => u.last_checked >= d1).length,
        typed24: all.filter((u) => u.last_checked >= d1 && u.content_type).length,
        resolved7: state.alerts.filter((a) => a.status === 'resolved' && (a.resolved_at || '') >= d7).length,
        lastRun: state.runs.at(-1) || null,
      };
    },
    maxAlertId: () => state.seq.alerts,
    recentOpenIds: (ms = DAY) => state.alerts.filter((a) => a.status === 'open' && a.created_at >= since(ms)).map((a) => a.id).sort((a, b) => b - a).slice(0, 200),
    urlsDueForCheck: (hours) => Object.values(urls).filter((u) => u.last_checked < since(hours * 3600e3)).map((u) => ({ url: u.url, lastmod: u.lastmod, last_checked: u.last_checked })),
    openAlertUrlsDue(hours) {
      const limit = since(hours * 3600e3);
      return [...new Set(state.alerts.filter((a) => a.status === 'open' && urls[a.url] && urls[a.url].last_checked < limit).map((a) => a.url))];
    },
    startRun(trigger) {
      const id = ++state.seq.runs;
      state.runs.push({ id, started_at: now(), finished_at: null, trigger, candidates: null, checked: null, new_alerts: null, resolved: null, errors: '[]' });
      return id;
    },
    finishRun(id, r) {
      const x = state.runs.find((y) => y.id === id); if (!x) return;
      Object.assign(x, { finished_at: now(), candidates: r.candidates, checked: r.checked, new_alerts: r.new_alerts, resolved: r.resolved, errors: JSON.stringify(r.errors || []) });
    },
    listRuns: (limit = 20) => [...state.runs].reverse().slice(0, limit),

    // Marca de "revisión en curso" compartida entre funciones (se considera caducada a los 15 min)
    setRunning: (iso) => { state.running_since = iso; },
    isRunning: (staleMin = 15) => !!state.running_since && Date.now() - new Date(state.running_since).getTime() < staleMin * 60e3,

    /** Solo tests: fuerza la fecha de última revisión de todas las URLs. */
    touchAllUrls: (iso) => { for (const u of Object.values(urls)) u.last_checked = iso; },
  };
}
