/**
 * Router de «Planificación de directos» (Netlify Functions v2: Request -> Response).
 *   /pauta/...       páginas
 *   /api/pauta       JSON (?desde=AAAA-MM-DD&hasta=AAAA-MM-DD)
 * Datos en Netlify Blobs (almacén «pauta», clave «eventos»).
 */
import { blobsStore, fileStore } from '../netlify/store.js';
import * as M from './modelo.js';
import * as UI from './ui.js';

const P = UI.P;
const html = (b, status = 200) => new Response(b, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const redirect = (to) => new Response(null, { status: 303, headers: { location: to } });
const conMsg = (path, msg) => `${path}${path.includes('?') ? '&' : '?'}msg=${encodeURIComponent(msg)}`;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

function usuario(req) {
  const [t, v] = (req?.headers.get('authorization') || '').split(' ');
  if (t !== 'Basic' || !v) return 'web';
  try { return Buffer.from(v, 'base64').toString().split(':')[0] || 'web'; } catch { return 'web'; }
}

export function createPautaHandler({ store: storeOpt, inicioSemana = Number(process.env.PAUTA_INICIO_SEMANA ?? 2), now = () => Date.now() } = {}) {
  let sp = null;
  const getStore = () => (sp ||= storeOpt ? Promise.resolve(storeOpt)
    : process.env.AFILIACION_STORE_DIR ? Promise.resolve(fileStore(`${process.env.AFILIACION_STORE_DIR}/pauta`)) : blobsStore('pauta'));
  const cargar = async () => ((await (await getStore()).get('eventos')) || []);
  const guardar = async (evs) => {
    // Poda: más de 180 días atrás
    const corte = M.sumarDias(M.hoy(now()), -180);
    await (await getStore()).set('eventos', evs.filter((e) => e.fecha >= corte).sort(M.ordenar));
  };
  const semanaDe = (q) => M.inicioSemana(DIA.test(q.get('semana') || '') ? q.get('semana') : M.hoy(now()), inicioSemana);
  const deSemana = (evs, ini) => { const fin = M.sumarDias(ini, 6); return evs.filter((e) => e.fecha >= ini && e.fecha <= fin).sort(M.ordenar); };
  const responsables = (evs) => [...new Set(evs.map((e) => e.seccion).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  async function handle(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const q = url.searchParams;
    const user = usuario(req);
    const form = req.method === 'POST' ? new URLSearchParams(await req.text()) : null;
    const page = (title, body, sub = '', err = null) => html(UI.layout({ title, body, sub, msg: q.get('msg'), err }));
    let mm;

    if (p === '/api/pauta') {
      const evs = await cargar();
      const desde = DIA.test(q.get('desde') || '') ? q.get('desde') : semanaDe(q);
      const hasta = DIA.test(q.get('hasta') || '') ? q.get('hasta') : M.sumarDias(desde, 6);
      const sel = evs.filter((e) => e.fecha >= desde && e.fecha <= hasta).sort(M.ordenar)
        .map((e) => ({ ...e, horas_calculadas: M.horasEstimadas(e).horas, afiliacion: M.requiereAfiliacion(e) }));
      return json({ desde, hasta, resumen: M.resumen(sel, now()), directos: sel });
    }

    if (p === P && req.method === 'GET') {
      const ini = semanaDe(q);
      const evs = deSemana(await cargar(), ini);
      return page(`Semana ${M.nombreSemana(ini)}`, UI.semanaPage({ ini, eventos: evs, res: M.resumen(evs, now()), ahora: now() }));
    }
    if (p === `${P}/semana.csv`) {
      const ini = semanaDe(q);
      return new Response(`﻿${M.aCsv(deSemana(await cargar(), ini))}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="directos-${ini}.csv"` } });
    }
    if (p === `${P}/semana.ics`) {
      const ini = semanaDe(q);
      return new Response(M.aIcs(deSemana(await cargar(), ini), { nombre: `Directos MD ${M.nombreSemana(ini)}` }), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="directos-${ini}.ics"` } });
    }
    if (p === `${P}/nuevo` && req.method === 'GET') {
      const fecha = DIA.test(q.get('fecha') || '') ? q.get('fecha') : M.hoy(now());
      return page('Añadir directo', UI.formPage({ ev: { fecha, estado: 'pendiente' }, isNew: true, responsables: responsables(await cargar()) }), '/nuevo');
    }
    if (p === `${P}/guardar` && req.method === 'POST') {
      const evs = await cargar();
      const id = form.get('id');
      const existente = id ? evs.find((e) => e.id === id) : null;
      if (id && !existente) return redirect(conMsg(P, 'Ese directo ya no existe.'));
      const { ev, errores } = M.desdeFormulario(form, { user, existente });
      if (errores.length) return page('Directo', UI.formPage({ ev, isNew: !existente, errores, responsables: responsables(evs) }), existente ? '' : '/nuevo');
      await guardar(existente ? evs.map((e) => (e.id === id ? ev : e)) : [...evs, ev]);
      return redirect(conMsg(`${P}?semana=${ev.fecha}`, `${existente ? 'Guardado' : 'Añadido'}: ${ev.tema}.`));
    }
    if (p === `${P}/copiar-semana` && req.method === 'POST') {
      const ini = M.inicioSemana(DIA.test(form.get('semana') || '') ? form.get('semana') : M.hoy(now()), inicioSemana);
      const evs = await cargar();
      if (deSemana(evs, ini).length) return redirect(conMsg(`${P}?semana=${ini}`, 'Esta semana ya tiene directos: no se ha copiado nada.'));
      const ant = deSemana(evs, M.sumarDias(ini, -7));
      if (!ant.length) return redirect(conMsg(`${P}?semana=${ini}`, 'La semana anterior está vacía.'));
      const t = new Date(now()).toISOString();
      const copia = ant.map((e, i) => ({ ...e, id: `c${now().toString(36)}${i.toString(36)}`, fecha: M.sumarDias(e.fecha, 7), url: '', uuid: '', estado: 'pendiente', creado: t, creado_por: user, actualizado: t, actualizado_por: user }));
      await guardar([...evs, ...copia]);
      return redirect(conMsg(`${P}?semana=${ini}`, `Copiadas ${copia.length} filas de la semana anterior como pendientes de confirmación.`));
    }
    if (p === `${P}/importar` && req.method === 'GET') return page('Importar', UI.importarPage({}), '/importar');
    if (p === `${P}/importar` && req.method === 'POST') {
      const texto = form.get('texto') || '';
      const estado = M.ESTADOS[form.get('estado')] ? form.get('estado') : 'confirmado';
      const { eventos, error } = M.importar(texto, { user, ref: now(), estado });
      if (error) return page('Importar', UI.importarPage({ texto, error }), '/importar');
      const evs = await cargar();
      const reemplazar = form.get('reemplazar') === '1';
      const dias = new Set(eventos.map((e) => e.fecha));
      const base = reemplazar ? evs.filter((e) => !dias.has(e.fecha)) : evs;
      const claves = new Set(base.map(M.clave));
      const marcados = eventos.map((e) => ({ ...e, dup: claves.has(M.clave(e)) }));
      const nuevos = marcados.filter((e) => !e.dup);
      if (form.get('accion') !== 'importar') {
        return page('Importar', UI.importarPage({ texto, previa: { eventos: marcados, nuevos: nuevos.length, duplicados: marcados.length - nuevos.length } }), '/importar');
      }
      await guardar([...base, ...nuevos.map(({ dup, ...e }) => e)]);
      const primera = [...dias].sort()[0];
      return redirect(conMsg(`${P}?semana=${primera}`, `Importadas ${nuevos.length} filas${marcados.length - nuevos.length ? ` (${marcados.length - nuevos.length} ya estaban)` : ''}.`));
    }
    if ((mm = p.match(new RegExp(`^${P}/([a-z0-9]+)(?:/(estado|duplicar|borrar))?$`)))) {
      const [, id, accion] = mm;
      const evs = await cargar();
      const ev = evs.find((e) => e.id === id);
      if (!ev) return html('No encontrado', 404);
      if (!accion && req.method === 'GET') return page(ev.tema, UI.formPage({ ev, isNew: false, responsables: responsables(evs) }));
      if (req.method !== 'POST') return html('Método no permitido', 405);
      const t = new Date(now()).toISOString();
      const vuelta = `${P}?semana=${ev.fecha}`;
      if (accion === 'estado') {
        const est = M.ESTADOS[form.get('estado')] ? form.get('estado') : ev.estado;
        await guardar(evs.map((e) => (e.id === id ? { ...e, estado: est, actualizado: t, actualizado_por: user } : e)));
        return redirect(conMsg(vuelta, `${ev.tema}: ${M.ESTADOS[est].label.toLowerCase()}.`));
      }
      if (accion === 'duplicar') {
        const copia = { ...ev, id: `c${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, url: '', uuid: '', creado: t, creado_por: user, actualizado: t, actualizado_por: user };
        await guardar([...evs, copia]);
        return redirect(`${P}/${copia.id}`);
      }
      if (accion === 'borrar') {
        await guardar(evs.filter((e) => e.id !== id));
        return redirect(conMsg(vuelta, `Borrado: ${ev.tema}.`));
      }
    }
    return html('No encontrado', 404);
  }

  return { handle };
}

let instancia;
export const handle = (req) => (instancia ||= createPautaHandler()).handle(req);
