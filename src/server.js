import http from 'node:http';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { runCheck, inspectUrl, applyResult } from './checker.js';
import * as V from './views.js';
import { seccionAfiliacion } from './informe-md.js';
import { applyRules, listRules, getRule, upsertRule, deleteRule, moveRule, formToRule } from './rules-store.js';
import { generateDailyReport, sendDailyReport, maybeRunDailyReport, reportConfig, reportsToCsv, localDate, addDays } from './reports.js';

const cfg = loadConfig();
const db = openDb();
applyRules(cfg, db);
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
    if (p === '/api/report' && req.method === 'POST' && process.env.RUN_TOKEN && req.headers.authorization === `Bearer ${process.env.RUN_TOKEN}`) {
      const date = url.searchParams.get('date') || addDays(localDate(new Date(), reportConfig(cfg).timezone), -1);
      const rep = generateDailyReport(cfg, db, date);
      if (url.searchParams.get('send') === '1') await sendDailyReport(cfg, db, rep);
      return send(res, 200, JSON.stringify(rep), 'application/json');
    }
    // Sección para el Informe diario de MD: acceso con token (INFORME_TOKEN o RUN_TOKEN) o con el usuario del panel
    let mm;
    if ((mm = p.match(/^\/api\/informe-diario\/(\d{4}-\d{2}-\d{2})(?:\.(html|md|txt|datos\.txt))?$/)) && req.method === 'GET') {
      const tokens = [process.env.INFORME_TOKEN, process.env.RUN_TOKEN].filter(Boolean);
      const okToken = tokens.some((t) => req.headers.authorization === `Bearer ${t}`);
      if (!okToken && !authorized(req)) return send(res, 401, JSON.stringify({ error: 'No autorizado' }), 'application/json');
      const sec = seccionAfiliacion(cfg, db, mm[1]);
      const cors = { 'Cache-Control': 'no-store' };
      if (mm[2] === 'html') return send(res, 200, sec.html, 'text/html; charset=utf-8', cors);
      if (mm[2] === 'md') return send(res, 200, sec.md, 'text/markdown; charset=utf-8', cors);
      if (mm[2] === 'txt') return send(res, 200, sec.txt, 'text/plain; charset=utf-8', cors);
      if (mm[2] === 'datos.txt') return send(res, 200, sec.datos_txt, 'text/plain; charset=utf-8', cors);
      return send(res, 200, JSON.stringify(sec), 'application/json', cors);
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
    if (p === '/informes' && req.method === 'GET') {
      return page('Informes diarios', '/informes', V.reportsListPage({ reports: db.listReports(60), cfg, rc: reportConfig(cfg) }), url.searchParams.get('msg'));
    }
    if (p === '/informes/generar' && req.method === 'POST') {
      const b = await readBody(req);
      const date = b.get('date');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return send(res, 400, 'Fecha no válida');
      const rep = generateDailyReport(cfg, db, date);
      let msg = `Informe del ${date} generado.`;
      if (b.get('send')) {
        try { const r = await sendDailyReport(cfg, db, rep); msg += r.sent ? ' Enviado a Teams.' : ` No enviado: ${r.reason}.`; }
        catch (e) { msg += ` Error al enviar a Teams: ${e.message}`; }
      }
      return redirect(res, `/informes/${date}?msg=${encodeURIComponent(msg)}`);
    }
    if ((m = p.match(/^\/informes\/(\d{4}-\d{2}-\d{2})$/))) {
      const r = db.getReport(m[1]);
      return r ? page(`Informe ${m[1]}`, '/informes', V.reportPage({ rep: r.data, sentAt: r.sent_at }), url.searchParams.get('msg')) : send(res, 404, 'Informe no generado');
    }
    if (p === '/informes.csv') {
      return send(res, 200, reportsToCsv(db.listReports(400).reverse()), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="informes-afiliacion.csv"' });
    }
    if (p === '/api/reports') return send(res, 200, JSON.stringify(db.listReports(400).map((r) => ({ ...r.data, sent_at: r.sent_at }))), 'application/json');
    if ((m = p.match(/^\/api\/reports\/(\d{4}-\d{2}-\d{2})$/))) {
      const r = db.getReport(m[1]);
      return r ? send(res, 200, JSON.stringify(r.data), 'application/json') : send(res, 404, '{}', 'application/json');
    }
    if (p === '/normas' && req.method === 'GET') return page('Normas', '/normas', V.rulesPage({ cfg, rules: listRules(db) }), url.searchParams.get('msg'));
    if (p === '/normas/nueva' && req.method === 'GET') return page('Nueva norma', '/normas', V.ruleForm({ cfg, rule: null, isNew: true }));
    if (p === '/normas/guardar' && req.method === 'POST') {
      const b = await readBody(req);
      const isNew = !b.get('id');
      const { rule, errors } = formToRule(b, cfg.affiliate.networks, listRules(db).map((r) => r.id));
      if (b.get('action') === 'test') {
        const testUrl = (b.get('test_url') || '').trim();
        let test = null;
        if (!testUrl) errors.push('Escribe una URL de ejemplo para probar.');
        else if (!errors.length) {
          const r = await inspectUrl(testUrl, { ...cfg, content_types: [rule] });
          test = r.error ? { error: r.error } : { matched: !!r.type, matched_by: r.matched_by, affiliate_count: r.page.affiliate_count, issues: r.issues };
        }
        return page('Probar norma', '/normas', V.ruleForm({ cfg, rule, isNew, errors, test, testUrl }));
      }
      if (errors.length) return page('Norma', '/normas', V.ruleForm({ cfg, rule, isNew, errors }));
      upsertRule(db, rule, user);
      applyRules(cfg, db);
      return redirect(res, `/normas?msg=${encodeURIComponent(`Norma «${rule.name}» guardada. Se aplicará en la próxima revisión (o pulsa «Revisar ahora»).`)}`);
    }
    if ((m = p.match(/^\/normas\/([a-z0-9-]+)\/mover$/)) && req.method === 'POST') {
      moveRule(db, m[1], (await readBody(req)).get('dir')); applyRules(cfg, db);
      return redirect(res, '/normas');
    }
    if ((m = p.match(/^\/normas\/([a-z0-9-]+)\/borrar$/)) && req.method === 'POST') {
      const r = getRule(db, m[1]); deleteRule(db, m[1]); applyRules(cfg, db);
      return redirect(res, `/normas?msg=${encodeURIComponent(`Norma «${r?.name || m[1]}» eliminada.`)}`);
    }
    if ((m = p.match(/^\/normas\/([a-z0-9-]+)$/)) && req.method === 'GET') {
      const r = getRule(db, m[1]);
      return r ? page(r.name, '/normas', V.ruleForm({ cfg, rule: r, isNew: false })) : send(res, 404, 'Norma no encontrada');
    }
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
  const rc = reportConfig(cfg);
  if (rc.enabled) {
    log.info(`Informe diario a las ${rc.hour}:00 (${rc.timezone})${rc.teams && cfg.teams.enabled ? ' -> Teams' : ''}`);
    const tick = () => { if (!running) maybeRunDailyReport(cfg, db, log).catch((e) => log.warn('[informe]', e.message)); };
    setTimeout(tick, 15000);
    setInterval(tick, 60e3);
  }
});
