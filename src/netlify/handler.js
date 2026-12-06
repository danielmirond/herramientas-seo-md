/**
 * Router de la pestaña «Afiliación» (Netlify Functions v2: Request -> Response).
 *   /afiliacion/...        páginas
 *   /api/afiliacion/...    JSON
 */
import { normalizeConfig } from '../config-core.js';
import { inspectUrl } from '../checker.js';
import { formToRule } from '../rules-store.js';
import { reportConfig, reportsToCsv } from '../reports.js';
import { Afiliacion } from './motor.js';
import { blobsStore, fileStore } from './store.js';
import * as UI from './ui.js';
import rawConfig from './config.js';

const B = UI.B;
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const redirect = (to) => new Response(null, { status: 303, headers: { location: to } });
const csv = (body, name) => new Response(`﻿${body}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"` } });
const conMsg = (path, msg) => `${path}${path.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`;

/** Usuario de la autenticación básica del sitio (para «editada por …»). */
function usuario(req) {
  const [t, v] = (req.headers.get('authorization') || '').split(' ');
  if (t !== 'Basic' || !v) return 'web';
  try { return Buffer.from(v, 'base64').toString().split(':')[0] || 'web'; } catch { return 'web'; }
}

async function defaultStore() {
  return process.env.AFILIACION_STORE_DIR ? fileStore(process.env.AFILIACION_STORE_DIR) : blobsStore('afiliacion');
}

export function createHandler({ config = rawConfig, store: storeOpt, log = console } = {}) {
  let storeP = null;
  const getStore = () => (storeP ||= storeOpt ? Promise.resolve(storeOpt) : defaultStore());
  const motor = async (req) => new Afiliacion({ cfg: normalizeConfig(structuredClone(config), 'afiliacion/netlify/config.js'), store: await getStore(), log, user: req ? usuario(req) : 'sistema' });

  async function handle(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const q = url.searchParams;
    const m = await motor(req);
    const form = req.method === 'POST' ? new URLSearchParams(await req.text()) : null;
    let mm;
    const page = async (title, sub, body, extra = {}) => {
      const st = extra.st || await m.estado();
      return html(UI.layout({ title, sub, body, msg: q.get('msg'), abiertas: st.alertas.filter((a) => a.status === 'open').length, ...extra }));
    };

    /* ---------------- API JSON ---------------- */
    if (p === '/api/afiliacion/estado') {
      const st = await m.estado();
      const open = st.alertas.filter((a) => a.status === 'open');
      return json({ abiertas: open.length, alta: open.filter((a) => a.severity === 'alta').length, revision: st.cola ? { hechas: st.cola.hechas, total: st.cola.total } : null, ultima: st.ejecuciones[0] || null });
    }
    if (p === '/api/afiliacion/alertas') {
      await m.normas(); const st = await m.estado();
      const status = q.get('status') || 'open';
      return json(st.alertas.filter((a) => status === 'all' || a.status === status).map((a) => ({ ...a, title: st.urls[a.url]?.title, section: st.urls[a.url]?.section, pageviews: st.urls[a.url]?.pageviews, tipo: m.typeName(a.content_type) })));
    }
    if ((mm = p.match(/^\/api\/afiliacion\/informes\/(\d{4}-\d{2}-\d{2})$/))) {
      const st = await m.estado();
      return st.informes[mm[1]] ? json(st.informes[mm[1]]) : json({ error: 'Informe no generado' }, 404);
    }
    if (p === '/api/afiliacion/tick' && req.method === 'POST') return json(await m.tick({ budgetMs: 8000, trigger: 'api' }));

    /* ---------------- Páginas ---------------- */
    if (p === B && req.method === 'GET') {
      await m.normas(); let st = await m.estado();
      // Primera visita sin ninguna revisión: arranca una ya (lee el sitemap de noticias o el RSS)
      // para que haya datos sin esperar a la función programada; el resto sigue por tandas.
      if (!st.ejecuciones.length && !st.cola && process.env.AFILIACION_PRIMERA !== '0') {
        await m.tick({ budgetMs: 6000, trigger: 'primera visita' }).catch((e) => log.warn?.(`[afiliacion] ${e.message}`));
        st = await m.estado();
      }
      const filtros = { status: q.get('status') || 'open', severity: q.get('severity') || '', content_type: q.get('content_type') || '', q: q.get('q') || '' };
      return page('Alertas', '', UI.alertasPage({ m, st, filtros }), { st });
    }
    if (p === `${B}/revisar-ahora` && req.method === 'POST') {
      // Arranca la revisión y avanza lo que quepa; el resto lo hace la función programada.
      const r = await m.tick({ budgetMs: 7000, trigger: 'manual', forzar: true });
      const txt = r.accion === 'terminada' ? 'Revisión completada.' : r.cola ? `Revisión en marcha: ${r.cola.hechas} de ${r.cola.total} URLs. Sigue sola cada 5 minutos.` : 'Revisión lanzada.';
      return redirect(conMsg(B, txt));
    }
    if ((mm = p.match(new RegExp(`^${B}/alerta/(\\d+)$`))) && req.method === 'GET') {
      await m.normas(); const st = await m.estado();
      const a = st.alertas.find((x) => x.id === Number(mm[1]));
      return a ? page(st.urls[a.url]?.title || a.url, '', UI.alertaPage({ m, st, a }), { st }) : html('Alerta no encontrada', 404);
    }
    if ((mm = p.match(new RegExp(`^${B}/alerta/(\\d+)/estado$`))) && req.method === 'POST') {
      const status = form.get('status');
      if (!['open', 'resolved', 'ignored'].includes(status)) return html('Estado no válido', 400);
      await m.decidir(Number(mm[1]), status, form.get('note') || null);
      const back = (req.headers.get('referer') || '').includes(`/alerta/${mm[1]}`) ? `${B}/alerta/${mm[1]}` : B;
      return redirect(conMsg(back, { resolved: 'Alerta marcada como resuelta.', ignored: 'Alerta ignorada.', open: 'Alerta reabierta.' }[status]));
    }
    if ((mm = p.match(new RegExp(`^${B}/alerta/(\\d+)/revisar$`))) && req.method === 'POST') {
      const st = await m.estado();
      const a = st.alertas.find((x) => x.id === Number(mm[1]));
      if (!a) return html('Alerta no encontrada', 404);
      const r = await m.revisarAhora(a.url);
      const txt = { resolved: 'Revisada: ya cumple la norma. Alerta resuelta.', updated: 'Revisada: sigue sin cumplir la norma.', error: `No se pudo descargar: ${r.error}`, ok: 'Revisada: cumple.' }[r.action] || 'Revisada.';
      return redirect(conMsg(`${B}/alerta/${a.id}`, txt));
    }
    if (p === `${B}/revisar` && req.method === 'GET') {
      await m.normas();
      const target = q.get('url');
      const r = target ? await inspectUrl(target, m.cfg) : null;
      return page('Revisar URL', '/revisar', UI.revisarPage({ m, url: target, r }));
    }
    if (p === `${B}/revisar/guardar` && req.method === 'POST') {
      const out = await m.revisarAhora(form.get('url'));
      return out.id ? redirect(`${B}/alerta/${out.id}`) : redirect(conMsg(B, out.action === 'ok' ? 'La URL cumple la norma.' : `Resultado: ${out.action}${out.error ? ` (${out.error})` : ''}.`));
    }
    if (p === `${B}/normas` && req.method === 'GET') return page('Normas', '/normas', UI.normasPage({ m, rules: await m.normas() }));
    if (p === `${B}/normas/nueva` && req.method === 'GET') { await m.normas(); return page('Nueva norma', '/normas', UI.normaForm({ m, rule: null, isNew: true })); }
    if (p === `${B}/normas/guardar` && req.method === 'POST') {
      const rules = await m.normas();
      const isNew = !form.get('id');
      const { rule, errors } = formToRule(form, m.cfg.affiliate.networks, rules.map((r) => r.id));
      if (form.get('action') === 'test') {
        const testUrl = (form.get('test_url') || '').trim();
        let test = null;
        if (!testUrl) errors.push('Escribe una URL de ejemplo para probar.');
        else if (!errors.length) {
          const r = await inspectUrl(testUrl, { ...m.cfg, content_types: [rule] });
          test = r.error ? { error: r.error } : { matched: !!r.type, matched_by: r.matched_by, affiliate_count: r.page.affiliate_count, issues: r.issues };
        }
        return page('Probar norma', '/normas', UI.normaForm({ m, rule, isNew, errors, test, testUrl }));
      }
      if (errors.length) return page('Norma', '/normas', UI.normaForm({ m, rule, isNew, errors }));
      await m.guardarNorma(rule);
      return redirect(conMsg(`${B}/normas`, `Norma «${rule.name}» guardada. Se aplica desde la próxima revisión.`));
    }
    if ((mm = p.match(new RegExp(`^${B}/normas/([a-z0-9-]+)/mover$`))) && req.method === 'POST') { await m.moverNorma(mm[1], form.get('dir')); return redirect(`${B}/normas`); }
    if ((mm = p.match(new RegExp(`^${B}/normas/([a-z0-9-]+)/borrar$`))) && req.method === 'POST') {
      const r = (await m.normas()).find((x) => x.id === mm[1]);
      await m.borrarNorma(mm[1]);
      return redirect(conMsg(`${B}/normas`, `Norma «${r?.name || mm[1]}» eliminada.`));
    }
    if ((mm = p.match(new RegExp(`^${B}/normas/([a-z0-9-]+)$`))) && req.method === 'GET') {
      const r = (await m.normas()).find((x) => x.id === mm[1]);
      return r ? page(r.name, '/normas', UI.normaForm({ m, rule: r, isNew: false })) : html('Norma no encontrada', 404);
    }
    if (p === `${B}/informes` && req.method === 'GET') { await m.normas(); const st = await m.estado(); return page('Informe diario', '/informes', UI.informesPage({ st, rc: reportConfig(m.cfg) }), { st }); }
    if (p === `${B}/informes/generar` && req.method === 'POST') {
      const date = form.get('date');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return html('Fecha no válida', 400);
      await m.normas(); const st = await m.estado();
      await m.generarInforme(st, date);
      let txt = `Informe del ${date} generado.`;
      if (form.get('send')) {
        try { const r = await m.enviarInforme(st, date); txt += r.sent ? ' Enviado a Teams.' : ` No enviado: ${r.reason}.`; } catch (e) { txt += ` Error al enviar a Teams: ${e.message}`; }
      }
      await m.guardar(st);
      return redirect(conMsg(`${B}/informes/${date}`, txt));
    }
    if ((mm = p.match(new RegExp(`^${B}/informes/(\\d{4}-\\d{2}-\\d{2})$`)))) {
      const st = await m.estado();
      const rep = st.informes[mm[1]];
      return rep ? page(`Informe ${mm[1]}`, '/informes', UI.informePage({ rep }), { st }) : html('Informe no generado', 404);
    }
    if (p === `${B}/informes.csv`) {
      const st = await m.estado();
      return csv(reportsToCsv(Object.values(st.informes).sort((a, b) => a.date.localeCompare(b.date)).map((data) => ({ data }))).replace(/^﻿/, ''), 'informes-afiliacion.csv');
    }
    if (p === `${B}/alertas.csv`) {
      await m.normas(); const st = await m.estado();
      const status = q.get('status') || 'open';
      const c = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = st.alertas.filter((a) => status === 'all' || a.status === status).map((a) => { const u = st.urls[a.url] || {}; return [a.id, a.status, a.severity, m.typeName(a.content_type), u.section, u.title, a.url, u.affiliate_count, u.pageviews, a.issues.map((i) => i.message).join(' | '), a.created_at, u.last_checked].map(c).join(';'); });
      return csv(['id;estado;severidad;tipo;seccion;titulo;url;enlaces_afiliacion;pageviews;incidencias;detectada;ultima_revision', ...rows].join('\n'), 'alertas-afiliacion.csv');
    }
    if (p === `${B}/ejecuciones`) { const st = await m.estado(); return page('Ejecuciones', '/ejecuciones', UI.ejecucionesPage({ st }), { st }); }
    return html('No encontrado', 404);
  }

  async function tickProgramado() {
    const m = await motor(null);
    const r = await m.tick({ budgetMs: Number(process.env.AFILIACION_BUDGET_MS || 22000), trigger: 'programada' });
    log.info?.(`[afiliacion] ${JSON.stringify(r)}`);
    return r;
  }

  return { handle, tickProgramado };
}

const instancia = createHandler();
export const handle = (req, ctx) => instancia.handle(req, ctx);
export const tickProgramado = () => instancia.tickProgramado();
