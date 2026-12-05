import http from 'node:http';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { runCheck, inspectUrl, applyResult } from './checker.js';
import * as V from './views.js';

const cfg = loadConfig();
const db = openDb();
const PORT = Number(process.env.PORT || 3000);
const INTERVAL_MIN = Number(process.env.CHECK_INTERVAL_MINUTES ?? 60);
const log = { info: (...a) => console.log(new Date().toISOString(), ...a), warn: (...a) => console.warn(new Date().toISOString(), ...a) };

let running = null;
function startRun(trigger) {
  if (running) return running;
  running = runCheck(cfg, db, { trigger, log }).catch((e) => log.warn('[run] fallo', e)).finally(() => { running = null; });
  return running;
}

function apiStats() {
  const s = db.stats();
  const r = db.raw.prepare("SELECT MAX(id) max_id FROM alerts").get();
  const recent = db.raw.prepare("SELECT id FROM alerts WHERE status='open' AND created_at >= ? ORDER BY id DESC LIMIT 200")
    .all(new Date(Date.now() - 864e5).toISOString()).map((x) => x.id);
  return { open: s.bySev.reduce((a, x) => a + x.n, 0), by_severity: s.bySev, by_type: s.byType, max_id: r.max_id || 0, recent_ids: recent, last_run: s.lastRun, running: !!running };
}

const send = (res, code, body, type = 'text/html; charset=utf-8', extra = {}) => { res.writeHead(code, { 'Content-Type': type, ...extra }); res.end(body); };
const redirect = (res, to) => { res.writeHead(303, { Location: to }); res.end(); };
const readBody = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 1e5) req.destroy(); }); req.on('end', () => ok(new URLSearchParams(d))); });

function authorized(req) {
  const u = process.env.PANEL_USER; const p = process.env.PANEL_PASS;
  if (!u || !p) return true;
  const [type, val] = (req.headers.authorization || '').split(' ');
  return type === 'Basic' && Buffer.from(val || '', 'base64').toString() === `${u}:${p}`;
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const p = url.pathname;
    if (p === '/health') return send(res, 200, JSON.stringify({ ok: true, running: !!running }), 'application/json');
    if (p === '/api/run' && req.method === 'POST' && process.env.RUN_TOKEN && req.headers.authorization === `Bearer ${process.env.RUN_TOKEN}`) {
      startRun('api'); return send(res, 202, JSON.stringify({ started: true }), 'application/json');
    }
    if (!authorized(req)) return send(res, 401, 'Acceso restringido', 'text/plain', { 'WWW-Authenticate': 'Basic realm="Alertas afiliacion"' });
    const user = process.env.PANEL_USER || 'panel';
    const stats = apiStats();
    const page = (title, active, body, flash) => send(res, 200, V.layout({ title, active, body, stats, flash }));

    if (p === '/' && req.method === 'GET') {
      const filters = Object.fromEntries(['status', 'severity', 'content_type', 'q'].map((k) => [k, url.searchParams.get(k) || '']));
      filters.status ||= 'open';
      const alerts = db.listAlerts(filters);
      const flash = url.searchParams.get('msg');
      return page('Alertas de afiliación', '/', V.dashboard({ cfg, stats: db.stats(), alerts, filters }), flash);
    }
    let m;
    if ((m = p.match(/^\/alert\/(\d+)$/)) && req.method === 'GET') {
      const a = db.getAlert(Number(m[1]));
      return a ? page(a.title || a.url, '/', V.alertDetail({ cfg, a }), url.searchParams.get('msg')) : send(res, 404, 'No encontrada');
    }
    if ((m = p.match(/^\/alert\/(\d+)\/status$/)) && req.method === 'POST') {
      const b = await readBody(req);
      const status = b.get('status');
      if (!['open', 'resolved', 'ignored'].includes(status)) return send(res, 400, 'Estado no válido');
      db.setStatus(Number(m[1]), status, user, b.get('note') || null);
      return redirect(res, req.headers.referer?.includes('/alert/') ? `/alert/${m[1]}` : '/');
    }
    if ((m = p.match(/^\/alert\/(\d+)\/recheck$/)) && req.method === 'POST') {
      const a = db.getAlert(Number(m[1]));
      if (!a) return send(res, 404, 'No encontrada');
      const r = await inspectUrl(a.url, cfg);
      const out = applyResult(db, r, {});
      const msg = { resolved: 'Revisada: ya cumple la norma. Alerta resuelta.', updated: 'Revisada: sigue incumpliendo.', error: `Error al descargar: ${r.error}`, ok: 'Revisada: cumple.' }[out.action] || 'Revisada.';
      return redirect(res, `/alert/${a.id}?msg=${encodeURIComponent(msg)}`);
    }
    if (p === '/run' && req.method === 'POST') {
      const already = !!running; startRun('panel');
      return redirect(res, `/?msg=${encodeURIComponent(already ? 'Ya hay una revisión en curso.' : 'Revisión lanzada. Recarga en unos minutos para ver los resultados.')}`);
    }
    if (p === '/check' && req.method === 'GET') {
      const target = url.searchParams.get('url');
      const result = target ? await inspectUrl(target, cfg) : null;
      return page('Revisar URL', '/check', V.checkPage({ url: target, result, cfg }));
    }
    if (p === '/check/save' && req.method === 'POST') {
      const target = (await readBody(req)).get('url');
      const out = applyResult(db, await inspectUrl(target, cfg), { sources: ['manual'] });
      return out.id ? redirect(res, `/alert/${out.id}`) : redirect(res, `/?msg=${encodeURIComponent(`URL guardada (${out.action === 'ok' ? 'cumple la norma' : out.action}).`)}`);
    }
    if (p === '/normas') return page('Normas', '/normas', V.rulesPage({ cfg }));
    if (p === '/runs') return page('Ejecuciones', '/runs', V.runsPage({ runs: db.listRuns(50) }));
    if (p === '/api/stats') return send(res, 200, JSON.stringify(stats), 'application/json');
    if (p === '/api/alerts') {
      const rows = db.listAlerts({ status: url.searchParams.get('status') || 'open', severity: url.searchParams.get('severity'), content_type: url.searchParams.get('content_type') });
      return send(res, 200, JSON.stringify(rows.map((r) => ({ ...r, issues: JSON.parse(r.issues || '[]') }))), 'application/json');
    }
    if (p === '/export.csv') {
      const rows = db.listAlerts({ status: url.searchParams.get('status') || 'open', severity: url.searchParams.get('severity'), content_type: url.searchParams.get('content_type'), q: url.searchParams.get('q'), limit: 10000 });
      const head = ['id', 'estado', 'severidad', 'tipo', 'seccion', 'titulo', 'url', 'enlaces_afiliacion', 'pageviews', 'incidencias', 'detectada', 'ultima_revision'];
      const lines = rows.map((r) => [r.id, r.status, r.severity, r.content_type, r.section, r.title, r.url, r.affiliate_count, r.pageviews, JSON.parse(r.issues || '[]').map((i) => i.message).join(' | '), r.created_at, r.last_checked].map(csvCell).join(';'));
      return send(res, 200, '﻿' + [head.join(';'), ...lines].join('\n'), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="alertas-afiliacion.csv"' });
    }
    return send(res, 404, 'No encontrado');
  } catch (e) {
    log.warn(e);
    return send(res, 500, 'Error interno');
  }
});

server.listen(PORT, () => {
  log.info(`Panel en http://localhost:${PORT} · normas: ${cfg._file} · revisión cada ${INTERVAL_MIN || '∞'} min`);
  if (INTERVAL_MIN > 0) {
    setTimeout(() => startRun('arranque'), 5000);
    setInterval(() => startRun('programada'), INTERVAL_MIN * 60e3);
  }
});
