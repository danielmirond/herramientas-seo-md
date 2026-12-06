/**
 * Router de «Planificación de directos» (Netlify Functions v2: Request -> Response).
 *   /pauta/...       páginas
 *   /api/pauta       JSON (?semana=AAAA-MM-DD, o ?desde=…&hasta=…)
 *
 * Datos en Netlify Blobs (almacén «pauta»), una clave por mes («mes:2026-12») para no
 * cargar todo el histórico en cada petición. La primera vez se carga solo el histórico
 * de la hoja «Planificación semanal de directos - Pauta» (historico.json).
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

const historicoPorDefecto = async () => (await import('./historico.json', { with: { type: 'json' } })).default;

/** Almacén por meses. */
export class Pauta {
  constructor(store, { historico = historicoPorDefecto } = {}) { this.store = store; this.historico = historico; }

  async meses() { return (await this.store.get('meses')) || []; }
  async mes(m) { return (await this.store.get(`mes:${m}`)) || []; }

  /** Filas entre dos fechas (incluidas). */
  async leer(desde, hasta) {
    const ms = M.mesesEntre(desde, hasta);
    const todas = (await Promise.all(ms.map((m) => this.mes(m)))).flat();
    return todas.filter((e) => e.fecha >= desde && e.fecha <= hasta).sort(M.ordenar);
  }

  async todas() {
    const ms = await this.meses();
    return (await Promise.all(ms.map((m) => this.mes(m)))).flat().sort(M.ordenar);
  }

  async porId(id) {
    const m = M.mesDeId(id);
    if (!m) return null;
    return (await this.mes(m)).find((e) => e.id === id) || null;
  }

  /**
   * Cambia filas: `fn(filas de esos meses) -> filas nuevas`. Escribe cada mes tocado
   * (incluidos los que reciben filas nuevas) y actualiza la lista de meses.
   */
  async actualizar(meses, fn) {
    const ms = [...new Set(meses)];
    const antes = (await Promise.all(ms.map((m) => this.mes(m)))).flat();
    const despues = await fn(antes);
    const grupos = Object.fromEntries(ms.map((m) => [m, []]));
    for (const e of despues) (grupos[M.mesDe(e.fecha)] ||= []).push(e);
    await Promise.all(Object.entries(grupos).map(([m, evs]) => this.store.set(`mes:${m}`, evs.sort(M.ordenar))));
    const lista = new Set(await this.meses());
    for (const [m, evs] of Object.entries(grupos)) { if (evs.length) lista.add(m); else lista.delete(m); }
    await this.store.set('meses', [...lista].sort());
    return despues;
  }

  /** Carga el histórico de la hoja una sola vez, sin duplicar lo que ya hubiera. */
  async asegurarHistorico() {
    if (await this.store.get('historico_cargado')) return null;
    const hist = await this.historico();
    const porMes = {};
    for (const e of hist) (porMes[M.mesDe(e.fecha)] ||= []).push({ creado_por: 'hoja', actualizado_por: 'hoja', ...e });
    let nuevas = 0;
    await this.actualizar(Object.keys(porMes), (actuales) => {
      const claves = new Set(actuales.map(M.clave));
      const add = Object.values(porMes).flat().filter((e) => !claves.has(M.clave(e)));
      nuevas = add.length;
      return [...actuales, ...add];
    });
    await this.store.set('historico_cargado', { fecha: new Date().toISOString(), filas: nuevas });
    return nuevas;
  }
}

export function createPautaHandler({ store: storeOpt, inicioSemana = Number(process.env.PAUTA_INICIO_SEMANA ?? 2), now = () => Date.now(), historico } = {}) {
  let sp = null;
  const getStore = () => (sp ||= storeOpt ? Promise.resolve(storeOpt)
    : process.env.AFILIACION_STORE_DIR ? Promise.resolve(fileStore(`${process.env.AFILIACION_STORE_DIR}/pauta`)) : blobsStore('pauta'));
  const semanaDe = (v) => M.inicioSemana(DIA.test(v || '') ? v : M.hoy(now()), inicioSemana);
  const fin = (ini) => M.sumarDias(ini, 6);
  const responsables = (evs) => [...new Set(evs.map((e) => e.seccion).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const recientes = (pz) => pz.leer(M.sumarDias(M.hoy(now()), -60), M.sumarDias(M.hoy(now()), 14));

  async function handle(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const q = url.searchParams;
    const user = usuario(req);
    const form = req.method === 'POST' ? new URLSearchParams(await req.text()) : null;
    const pz = new Pauta(await getStore(), historico ? { historico } : undefined);
    const cargadas = await pz.asegurarHistorico();
    const aviso = cargadas ? `Cargado el histórico de la hoja: ${cargadas.toLocaleString('es-ES')} filas desde agosto de 2022.` : null;
    const page = async (title, body, sub = '', err = null) => html(UI.layout({ title, body, sub, msg: q.get('msg') || aviso, err, meses: await pz.meses() }));
    let mm;

    if (p === '/api/pauta') {
      const desde = DIA.test(q.get('desde') || '') ? q.get('desde') : semanaDe(q.get('semana'));
      const hasta = DIA.test(q.get('hasta') || '') ? q.get('hasta') : fin(desde);
      if (Date.parse(hasta) - Date.parse(desde) > 400 * 864e5) return json({ error: 'Pide como mucho 400 días por consulta.' }, 400);
      const sel = (await pz.leer(desde, hasta)).map((e) => ({ ...e, horas_calculadas: M.horasEstimadas(e).horas, afiliacion: M.requiereAfiliacion(e) }));
      return json({ desde, hasta, resumen: M.resumen(sel, now()), directos: sel });
    }

    if (p === P && req.method === 'GET') {
      // ?mes=AAAA-MM salta a la primera semana de ese mes
      let ini = semanaDe(/^\d{4}-\d{2}$/.test(q.get('mes') || '') ? `${q.get('mes')}-01` : q.get('semana'));
      if (/^\d{4}-\d{2}$/.test(q.get('mes') || '') && M.mesDe(ini) < q.get('mes')) ini = M.sumarDias(ini, 7); // primera semana que empieza en ese mes
      const evs = await pz.leer(ini, fin(ini));
      return page(`Semana ${M.nombreSemana(ini)}`, UI.semanaPage({ ini, eventos: evs, res: M.resumen(evs, now()), ahora: now() }));
    }
    if (p === `${P}/buscar` && req.method === 'GET') {
      const texto = (q.get('q') || '').trim();
      const filtros = { q: texto, tv: q.get('tv') || '', estado: q.get('estado') || '', desde: DIA.test(q.get('desde') || '') ? q.get('desde') : '', hasta: DIA.test(q.get('hasta') || '') ? q.get('hasta') : '' };
      let res = null;
      if (texto || filtros.tv || filtros.estado || filtros.desde) {
        const todas = filtros.desde || filtros.hasta ? await pz.leer(filtros.desde || '2020-01-01', filtros.hasta || '2099-12-31') : await pz.todas();
        const n = (s) => M.norm(s);
        const ws = n(texto).split(/\s+/).filter(Boolean);
        res = todas.filter((e) => ws.every((w) => n(`${e.tema} ${e.seccion || ''} ${e.retransmision || ''} ${e.notas || ''}`).includes(w))
          && (!filtros.tv || n(e.retransmision).startsWith(n(filtros.tv)))
          && (!filtros.estado || e.estado === filtros.estado)).reverse();
      }
      if (q.get('formato') === 'csv' && res) return new Response(`﻿${M.aCsv([...res].reverse())}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="directos-busqueda.csv"' } });
      return page('Buscar', UI.buscarPage({ filtros, res }), '/buscar');
    }
    if (p === `${P}/semana.csv`) {
      const ini = semanaDe(q.get('semana'));
      return new Response(`﻿${M.aCsv(await pz.leer(ini, fin(ini)))}`, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="directos-${ini}.csv"` } });
    }
    if (p === `${P}/semana.ics`) {
      const ini = semanaDe(q.get('semana'));
      return new Response(M.aIcs(await pz.leer(ini, fin(ini)), { nombre: `Directos MD ${M.nombreSemana(ini)}` }), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="directos-${ini}.ics"` } });
    }
    if (p === `${P}/nuevo` && req.method === 'GET') {
      const fecha = DIA.test(q.get('fecha') || '') ? q.get('fecha') : M.hoy(now());
      const tema = (q.get('tema') || '').slice(0, 120); const notas = (q.get('notas') || '').slice(0, 300);
      return page('Añadir directo', UI.formPage({ ev: { fecha, estado: 'pendiente', ...(tema ? { tema } : {}), ...(notas ? { notas } : {}) }, isNew: true, responsables: responsables(await recientes(pz)) }), '/nuevo');
    }
    if (p === `${P}/guardar` && req.method === 'POST') {
      const id = form.get('id');
      const existente = id ? await pz.porId(id) : null;
      if (id && !existente) return redirect(conMsg(P, 'Ese directo ya no existe.'));
      const { ev, errores } = M.desdeFormulario(form, { user, existente });
      if (errores.length) return page('Directo', UI.formPage({ ev: { ...ev, id: existente?.id }, isNew: !existente, errores, responsables: responsables(await recientes(pz)) }), existente ? '' : '/nuevo');
      const meses = [M.mesDe(ev.fecha), ...(existente ? [M.mesDe(existente.fecha)] : [])];
      await pz.actualizar(meses, (evs) => [...evs.filter((e) => e.id !== existente?.id), ev]);
      return redirect(conMsg(`${P}?semana=${ev.fecha}`, `${existente ? 'Guardado' : 'Añadido'}: ${ev.tema}.`));
    }
    if (p === `${P}/copiar-semana` && req.method === 'POST') {
      const ini = semanaDe(form.get('semana'));
      if ((await pz.leer(ini, fin(ini))).length) return redirect(conMsg(`${P}?semana=${ini}`, 'Esta semana ya tiene directos: no se ha copiado nada.'));
      const ant = await pz.leer(M.sumarDias(ini, -7), M.sumarDias(ini, -1));
      if (!ant.length) return redirect(conMsg(`${P}?semana=${ini}`, 'La semana anterior está vacía.'));
      const t = new Date(now()).toISOString();
      const copia = ant.map((e) => { const fecha = M.sumarDias(e.fecha, 7); return { ...e, id: M.nuevoId(fecha), fecha, url: '', uuid: '', estado: 'pendiente', creado: t, creado_por: user, actualizado: t, actualizado_por: user }; });
      await pz.actualizar(copia.map((e) => M.mesDe(e.fecha)), (evs) => [...evs, ...copia]);
      return redirect(conMsg(`${P}?semana=${ini}`, `Copiadas ${copia.length} filas de la semana anterior como pendientes de confirmación.`));
    }
    if (p === `${P}/importar` && req.method === 'GET') return page('Importar', UI.importarPage({ historico: await (await getStore()).get('historico_cargado') }), '/importar');
    if (p === `${P}/importar` && req.method === 'POST') {
      const texto = form.get('texto') || '';
      const estado = M.ESTADOS[form.get('estado')] ? form.get('estado') : 'confirmado';
      const { eventos, error } = M.importar(texto, { user, ref: now(), estado });
      if (error) return page('Importar', UI.importarPage({ texto, error }), '/importar');
      const reemplazar = form.get('reemplazar') === '1';
      const dias = new Set(eventos.map((e) => e.fecha));
      const meses = [...new Set(eventos.map((e) => M.mesDe(e.fecha)))];
      const actuales = (await Promise.all(meses.map((m) => pz.mes(m)))).flat();
      const base = reemplazar ? actuales.filter((e) => !dias.has(e.fecha)) : actuales;
      const claves = new Set(base.map(M.clave));
      const marcados = eventos.map((e) => ({ ...e, dup: claves.has(M.clave(e)) }));
      const nuevos = marcados.filter((e) => !e.dup).map(({ dup, ...e }) => e);
      if (form.get('accion') !== 'importar') {
        return page('Importar', UI.importarPage({ texto, previa: { eventos: marcados, nuevos: nuevos.length, duplicados: marcados.length - nuevos.length } }), '/importar');
      }
      await pz.actualizar(meses, (evs) => [...(reemplazar ? evs.filter((e) => !dias.has(e.fecha)) : evs), ...nuevos]);
      const primera = [...dias].sort()[0];
      return redirect(conMsg(`${P}?semana=${primera}`, `Importadas ${nuevos.length} filas${marcados.length - nuevos.length ? ` (${marcados.length - nuevos.length} ya estaban)` : ''}.`));
    }
    if ((mm = p.match(new RegExp(`^${P}/([a-z0-9]+)(?:/(estado|duplicar|borrar))?$`)))) {
      const [, id, accion] = mm;
      const ev = await pz.porId(id);
      if (!ev) return html('No encontrado', 404);
      const mes = M.mesDe(ev.fecha);
      if (!accion && req.method === 'GET') return page(ev.tema, UI.formPage({ ev, isNew: false, responsables: responsables(await recientes(pz)) }));
      if (req.method !== 'POST') return html('Método no permitido', 405);
      const t = new Date(now()).toISOString();
      const vuelta = `${P}?semana=${ev.fecha}`;
      if (accion === 'estado') {
        const est = M.ESTADOS[form.get('estado')] ? form.get('estado') : ev.estado;
        await pz.actualizar([mes], (evs) => evs.map((e) => (e.id === id ? { ...e, estado: est, actualizado: t, actualizado_por: user } : e)));
        return redirect(conMsg(vuelta, `${ev.tema}: ${M.ESTADOS[est].label.toLowerCase()}.`));
      }
      if (accion === 'duplicar') {
        const copia = { ...ev, id: M.nuevoId(ev.fecha), url: '', uuid: '', creado: t, creado_por: user, actualizado: t, actualizado_por: user };
        await pz.actualizar([mes], (evs) => [...evs, copia]);
        return redirect(`${P}/${copia.id}`);
      }
      if (accion === 'borrar') {
        await pz.actualizar([mes], (evs) => evs.filter((e) => e.id !== id));
        return redirect(conMsg(vuelta, `Borrado: ${ev.tema}.`));
      }
    }
    return html('No encontrado', 404);
  }

  return { handle };
}

let instancia;
export const handle = (req) => (instancia ||= createPautaHandler()).handle(req);
