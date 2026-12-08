// Panel y API como manejador Request -> Response (estándar web), compartido por el servidor Node (npm start, Docker)
// y por la función de Netlify. `runtime` abstrae cómo se lanza una revisión en cada entorno.
import { inspectUrl, applyResult } from './checker.js';
import * as V from './views.js';
import { base } from './views.js';

const BASE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...BASE, 'content-type': 'text/html; charset=utf-8', ...extra } });
const text = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...BASE, 'content-type': 'text/plain; charset=utf-8', ...extra } });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...BASE, 'content-type': 'application/json; charset=utf-8' } });
const redirect = (to) => new Response(null, { status: 303, headers: { location: base() + to } });
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function authorized(req) {
  const u = process.env.PANEL_USER; const p = process.env.PANEL_PASS;
  if (!u || !p) return true;
  const [type, val] = (req.headers.get('authorization') || '').split(' ');
  return type === 'Basic' && Buffer.from(val || '', 'base64').toString() === `${u}:${p}`;
}

export function bearerOk(req) {
  const t = process.env.RUN_TOKEN;
  return !!t && req.headers.get('authorization') === `Bearer ${t}`;
}

export function apiStats(db, runtime) {
  const s = db.stats();
  return { open: s.bySev.reduce((a, x) => a + x.n, 0), by_severity: s.bySev, by_type: s.byType, max_id: db.maxAlertId(), recent_ids: db.recentOpenIds(), last_run: s.lastRun, running: runtime.running() };
}

/**
 * @param {Request} req
 * @param {{cfg: object, db: object, runtime: {running(): boolean, startRun(trigger: string): Promise<{already?: boolean}>}, log?: object}} ctx
 */
export async function handle(req, { cfg, db, runtime, log = console }) {
  try {
    const url = new URL(req.url);
    const B = base();
    let p = url.pathname;
    if (B && (p === B || p.startsWith(`${B}/`))) p = p.slice(B.length);
    p = p.replace(/\/+$/, '') || '/';
    const method = req.method;
    const form = async () => new URLSearchParams(await req.text());

    if (p === '/health') return json({ ok: true, running: runtime.running() });
    if (p === '/api/run' && method === 'POST') {
      if (!bearerOk(req)) return text('No autorizado', 401);
      const r = await runtime.startRun('api');
      return json({ started: !r.already, already: !!r.already }, 202);
    }
    if (!authorized(req)) return text('Acceso restringido', 401, { 'www-authenticate': 'Basic realm="Herramientas SEO MD"' });
    const user = process.env.PANEL_USER || 'panel';
    const stats = apiStats(db, runtime);
    const page = (title, active, body, flash) => html(V.layout({ title, active, body, stats, flash }));

    if (p === '/' && method === 'GET') {
      const filters = Object.fromEntries(['status', 'severity', 'content_type', 'q'].map((k) => [k, url.searchParams.get(k) || '']));
      filters.status ||= 'open';
      return page('Alertas de afiliación', '/', V.dashboard({ cfg, stats: db.stats(), alerts: db.listAlerts(filters), filters }), url.searchParams.get('msg'));
    }
    let m;
    if ((m = p.match(/^\/alert\/(\d+)$/)) && method === 'GET') {
      const a = db.getAlert(Number(m[1]));
      return a ? page(a.title || a.url, '/', V.alertDetail({ cfg, a }), url.searchParams.get('msg')) : text('No encontrada', 404);
    }
    if ((m = p.match(/^\/alert\/(\d+)\/status$/)) && method === 'POST') {
      const b = await form();
      const status = b.get('status');
      if (!['open', 'resolved', 'ignored'].includes(status)) return text('Estado no válido', 400);
      db.setStatus(Number(m[1]), status, user, b.get('note') || null);
      await db.save();
      return redirect((req.headers.get('referer') || '').includes('/alert/') ? `/alert/${m[1]}` : '/');
    }
    if ((m = p.match(/^\/alert\/(\d+)\/recheck$/)) && method === 'POST') {
      const a = db.getAlert(Number(m[1]));
      if (!a) return text('No encontrada', 404);
      const r = await inspectUrl(a.url, cfg);
      const out = applyResult(db, r, {});
      await db.save();
      const msg = { resolved: 'Revisada: ya cumple la norma. Alerta resuelta.', updated: 'Revisada: sigue incumpliendo.', error: `Error al descargar: ${r.error}`, ok: 'Revisada: cumple.' }[out.action] || 'Revisada.';
      return redirect(`/alert/${a.id}?msg=${encodeURIComponent(msg)}`);
    }
    if (p === '/run' && method === 'POST') {
      const r = await runtime.startRun('panel');
      return redirect(`/?msg=${encodeURIComponent(r.already ? 'Ya hay una revisión en curso.' : 'Revisión lanzada. Recarga en unos minutos para ver los resultados.')}`);
    }
    if (p === '/check' && method === 'GET') {
      const target = url.searchParams.get('url');
      const result = target ? await inspectUrl(target, cfg) : null;
      return page('Revisar URL', '/check', V.checkPage({ url: target, result, cfg }));
    }
    if (p === '/check/save' && method === 'POST') {
      const target = (await form()).get('url');
      if (!target) return redirect('/check');
      const out = applyResult(db, await inspectUrl(target, cfg), { sources: ['manual'] });
      await db.save();
      return out.id ? redirect(`/alert/${out.id}`) : redirect(`/?msg=${encodeURIComponent(`URL guardada (${out.action === 'ok' ? 'cumple la norma' : out.action}).`)}`);
    }
    if (p === '/normas') return page('Normas', '/normas', V.rulesPage({ cfg }));
    if (p === '/runs') return page('Ejecuciones', '/runs', V.runsPage({ runs: db.listRuns(50) }));
    if (p === '/api/stats') return json(stats);
    if (p === '/api/alerts') {
      const rows = db.listAlerts({ status: url.searchParams.get('status') || 'open', severity: url.searchParams.get('severity'), content_type: url.searchParams.get('content_type') });
      return json(rows.map((r) => ({ ...r, issues: JSON.parse(r.issues || '[]') })));
    }
    if (p === '/export.csv') {
      const rows = db.listAlerts({ status: url.searchParams.get('status') || 'open', severity: url.searchParams.get('severity'), content_type: url.searchParams.get('content_type'), q: url.searchParams.get('q'), limit: 10000 });
      const head = ['id', 'estado', 'severidad', 'tipo', 'seccion', 'titulo', 'url', 'enlaces_afiliacion', 'pageviews', 'incidencias', 'detectada', 'ultima_revision'];
      const lines = rows.map((r) => [r.id, r.status, r.severity, r.content_type, r.section, r.title, r.url, r.affiliate_count, r.pageviews, JSON.parse(r.issues || '[]').map((i) => i.message).join(' | '), r.created_at, r.last_checked].map(csvCell).join(';'));
      return new Response('﻿' + [head.join(';'), ...lines].join('\n'), { status: 200, headers: { ...BASE, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="alertas-afiliacion.csv"' } });
    }
    return text('No encontrado', 404);
  } catch (e) {
    log.warn?.(e);
    return text('Error interno', 500);
  }
}
