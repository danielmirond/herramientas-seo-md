/**
 * Pestaña «Hoy interesa» (Herramientas del equipo SEO · MD).
 *   /hoy-interesa             candidatos del momento + selección del día
 *   /api/hoy-interesa         JSON con candidatos y selección
 *   /hoy-interesa/anticipar   qué vuelve en las próximas semanas (pauta de otros años + histórico)
 *   /hoy-interesa/cuando?q=   «¿cuándo interesa…?»: curva de clics orgánicos (Search Console guardado)
 * Candidatos a partir de Google Trends, Search Console (orgánico), Marfeel, tendencias de X y la pauta de directos.
 * Datos en Netlify Blobs (almacén «hoy»): selección por día y caché de fuentes (10 min).
 */
import { CSS, tabs } from '../netlify/ui.js';
import { blobsStore, fileStore } from '../netlify/store.js';
import { Pauta } from '../planificacion/handler.js';
import { hoy as hoyMadrid, sumarDias } from '../planificacion/modelo.js';
import * as F from './fuentes.js';
import * as C from './motor.js';
import { guardarFoto, anticipar, temaDeClave, claveEvento } from './historico.js';
import { tandaSC, serieSC, momento, momentoAlrededor } from './sc-historico.js';
import { CONSULTA_TRACKER, parseTracker, analizarTracker } from './tracker.js';
import { citasEntre, clavesSeñal, enTema } from './recurrentes.js';
import { norm } from '../pauta.js';

export const HI = '/hoy-interesa';
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const redirect = (to) => new Response(null, { status: 303, headers: { location: to } });
const CACHE_MS = 10 * 60e3;

function usuario(req) {
  const [t, v] = (req?.headers.get('authorization') || '').split(' ');
  if (t !== 'Basic' || !v) return 'web';
  try { return Buffer.from(v, 'base64').toString().split(':')[0] || 'web'; } catch { return 'web'; }
}
const minutosMadrid = (t) => { const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'Europe/Madrid' })); return d.getHours() * 60 + d.getMinutes(); };
const json = (r) => new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const html = (s) => new Response(s, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export function createHoyHandler({ store: storeOpt, pautaStore, now = () => Date.now(), lectores = {}, consultaSC, gsc = () => Boolean(process.env.GSC_SERVICE_ACCOUNT && process.env.GSC_SITE) } = {}) {
  const dir = process.env.AFILIACION_STORE_DIR;
  let sp = null; let pp = null;
  const getStore = () => (sp ||= storeOpt ? Promise.resolve(storeOpt) : dir ? Promise.resolve(fileStore(`${dir}/hoy`)) : blobsStore('hoy'));
  const getPauta = () => (pp ||= pautaStore ? Promise.resolve(pautaStore) : dir ? Promise.resolve(fileStore(`${dir}/pauta`)) : blobsStore('pauta'));
  const L = { trends: F.leerTrends, organico: F.leerSearchConsole, marfeel: F.leerMarfeel, x: F.leerX, sitemap: F.leerSitemapMD, ...lectores };

  /** Fuentes externas con caché de 10 minutos (y «Actualizar» para forzar). */
  async function fuentes(store, dia, forzar) {
    const c = await store.get('cache');
    if (!forzar && c && c.dia === dia && now() - c.t < CACHE_MS) return c;
    const [trends, organico, marfeel, x, sitemap] = await Promise.all([L.trends(), L.organico({ hoy: dia }), L.marfeel(), L.x(), L.sitemap({ ahora: now() })]);
    const nuevo = { t: now(), dia, trends, organico, marfeel, x, sitemap };
    await store.set('cache', nuevo);
    return { ...nuevo, fresco: true };
  }

  async function calcular(store, dia, forzar = false) {
    const src = await fuentes(store, dia, forzar);
    const pauta = new Pauta(await getPauta(), { historico: async () => [] });
    const eventos = await pauta.leer(dia, sumarDias(dia, 1));
    const ahora = minutosMadrid(now());
    // Mañana solo cuenta la madrugada (hasta las 6:00)
    const deHoy = eventos.filter((e) => e.fecha === dia || (parseInt(e.inicio, 10) < 6));
    const sel = (await store.get(`dia:${dia}`)) || { elegidos: [], descartados: [] };
    const señales = [
      ...C.candidatosCalendario(deHoy.filter((e) => e.fecha === dia), { ahoraMin: ahora }),
      ...C.candidatosTrends(src.trends.items),
      ...C.candidatosOrganico(src.organico.items),
      ...C.candidatosMarfeel(src.marfeel.items),
      ...C.candidatosX(src.x?.items || []),
    ];
    // Lo guardado en «Próximas» que es hoy vuelve a los candidatos
    const registro = (await store.get('futuras')) || {};
    for (const e of Object.values(registro)) {
      if (e.fecha_evento !== dia || e.descartada) continue;
      const antes = Math.round((Date.parse(dia) - Date.parse(e.primera)) / 864e5);
      señales.push({ etiqueta: e.tema, fuente: 'proximas', puntos: Math.max(40, Math.round(e.max * 0.8)), detalle: `guardada en Próximas · tendencia desde hace ${antes} días (${e.ejemplos.slice(-2).join(' · ')})`, url: null, md: false });
    }
    const piezas = src.sitemap?.items || [];
    // Tendencias que en realidad son de un directo de los próximos 30 días: se avisan y pesan menos hoy
    const futuros = (await pauta.leer(sumarDias(dia, 1), sumarDias(dia, 30))).filter((e) => !(e.fecha === sumarDias(dia, 1) && parseInt(e.inicio, 10) < 6));
    // …y lo del año pasado en esas fechas que aún no está en la pauta de este año (evento que vuelve)
    const claves = new Set(futuros.map((e) => claveEvento(e.tema)?.clave).filter(Boolean));
    const unAño = (f, n) => { const [y, m, d] = f.split('-'); return `${Number(y) + n}-${m}-${m === '02' && d === '29' ? '28' : d}`; };
    const pasado = (await pauta.leer(unAño(sumarDias(dia, 1), -1), unAño(sumarDias(dia, 30), -1)))
      .filter((e) => { const k = claveEvento(e.tema); return k?.tipo === 'evento' && !claves.has(k.clave); })
      .map((e) => ({ ...e, fecha: unAño(e.fecha, 1), previsto: true }));
    const todosFut = [...futuros, ...pasado];
    const calFut = C.candidatosCalendario(todosFut, { ahoraMin: -1 }).map((c) => { const e = todosFut.find((x) => x.id === c.ref); return { ...c, fecha: e?.fecha, tema: e?.tema, previsto: Boolean(e?.previsto) }; });
    // …y las citas no deportivas que vuelven cada año (Black Friday, Eurovisión, Goya…)
    for (const ci of citasEntre(sumarDias(dia, 1), sumarDias(dia, 30))) {
      const plan = futuros.find((e) => Math.abs(Date.parse(e.fecha) - Date.parse(ci.fecha)) <= 3 * 864e5 && enTema(e.tema, ci.claves));
      for (const k of clavesSeñal(ci)) calFut.push({ etiqueta: k, fecha: ci.fecha, tema: ci.tema, ref: `cita:${ci.tema}`, cita: true, aprox: ci.aprox, sinPauta: !plan });
    }
    const todos = C.conPiezas(C.combinar(señales, { descartados: sel.descartados }), piezas).map((c) => {
      const f = C.eventoFuturo(c, calFut);
      if (!f) return c;
      const dias = Math.round((Date.parse(f.fecha) - Date.parse(dia)) / 864e5);
      return { ...c, puntos: Math.round(c.puntos * (dias <= 2 ? 0.9 : 0.6)), futuro: { fecha: f.fecha, tema: f.tema, dias, ref: f.ref, previsto: f.previsto || f.aprox, sinPauta: f.previsto || f.sinPauta } };
    }).sort((a, b) => b.puntos - a.puntos);
    // Lo que es de otro día no va en «Hoy interesa»: se guarda en Próximas y vuelve el día que toca
    const vivas = todos.filter((c) => c.futuro);
    const candidatos = todos.filter((c) => !c.futuro);
    if (src.fresco) await guardarFuturas(store, dia, vivas).catch(() => {});
    const regAhora = (await store.get('futuras')) || registro;
    const proximas = listaProximas(regAhora, vivas, dia);
    const quitadas = Object.values(regAhora).filter((e) => e.descartada && e.fecha_evento >= dia).length;
    // Elegidos sin URL: la de la pieza de MD más reciente sobre ese tema (sugerencia, no se guarda sola)
    for (const e of sel.elegidos) if (!e.url) e.sugerida = C.buscarPiezas(piezas, e.etiqueta, 1)[0]?.url || null;
    const estado = {
      calendario: { n: deHoy.length, error: null },
      trends: { n: src.trends.items.length, error: src.trends.error },
      organico: { n: src.organico.items.length, error: src.organico.error, desactivada: src.organico.desactivada },
      marfeel: { n: src.marfeel.items.length, error: src.marfeel.error, desactivada: src.marfeel.desactivada },
      x: { n: src.x?.items.length || 0, error: src.x?.error || null, desactivada: src.x ? src.x.desactivada : 'sin datos' },
      sitemap: { n: piezas.length, error: src.sitemap?.error || null },
    };
    const r = { dia, actualizado: src.t, candidatos, proximas, quitadas, seleccion: sel, estado, fuentes: { trends: src.trends.items, organico: src.organico.items, x: src.x?.items || [] } };
    // Cada vez que se refrescan las fuentes, foto de la hora para el histórico
    if (src.fresco) await guardarFoto(store, r, { hora: Math.floor(ahora / 60) }).catch(() => {});
    return r;
  }

  /** Registro de tendencias que apuntan a eventos futuros: desde qué día se ven y con qué fuerza. */
  async function guardarFuturas(store, dia, candidatos) {
    const fut = candidatos.filter((c) => c.futuro);
    if (!fut.length) return;
    const t = (await store.get('futuras')) || {};
    for (const c of fut) {
      const k = claveProxima(c.futuro);
      const e = t[k] || { clave: claveEvento(c.futuro.tema)?.clave || null, tema: c.futuro.tema, fecha_evento: c.futuro.fecha, primera: dia, ultima: dia, max: 0, fuentes: [], ejemplos: [] };
      e.sin_pauta = Boolean(c.futuro.sinPauta ?? c.futuro.previsto); e.previsto = Boolean(c.futuro.previsto);
      e.primera = e.primera < dia ? e.primera : dia; e.ultima = e.ultima > dia ? e.ultima : dia;
      e.max = Math.max(e.max, c.puntos); e.fuentes = [...new Set([...e.fuentes, ...c.fuentes])];
      if (!e.ejemplos.includes(c.etiqueta)) e.ejemplos = [...e.ejemplos, c.etiqueta].slice(-5);
      t[k] = e;
    }
    await store.set('futuras', t);
  }

  /** Tarea programada (cada hora): refresca y guarda la foto; si hay Search Console, avanza el relleno. */
  async function programado() {
    const store = await getStore();
    const dia = hoyMadrid(now());
    const r = await calcular(store, dia, true);
    const sc = gsc() ? await tandaSC(store, { hoy: dia, ...(consultaSC ? { consulta: consultaSC } : {}), ahora: now }).catch((e) => ({ error: e.message })) : null;
    return { dia, candidatos: r.candidatos.length, sc };
  }

  async function datosAnticipar(store, dia, dias) {
    const pauta = new Pauta(await getPauta());
    const hayHistorico = Boolean(await store.get('sc_estado'));
    return anticipar({
      pauta, dia, dias, tendencias: (await store.get('futuras')) || {},
      leerDia: async (f) => ({ foto: await store.get(`foto:${f}`), sel: await store.get(`dia:${f}`) }),
      momentoSC: hayHistorico ? (tema, fecha) => momentoAlrededor(store, tema, fecha) : null,
    }).then(async (r) => {
      // Propuestas del Trends Tracker que caen en estas fechas y no están en la pauta de este año
      const props = ((await store.get('tracker_propuestas')) || []).filter((p) => p.proxima >= dia && p.proxima <= r.hasta);
      const actuales = await pauta.leer(dia, sumarDias(r.hasta, 7));
      const tracker = props.filter((p) => !C.eventoFuturo({ etiqueta: p.tema, fuentes: ['trends'], señales: [{ etiqueta: p.tema }] }, C.candidatosCalendario(actuales, { ahoraMin: -1 }).map((c) => ({ ...c, fecha: '' }))));
      // Citas no deportivas que hay que empezar a trabajar en estas fechas (aunque el día sea después)
      const lejos = await pauta.leer(dia, sumarDias(r.hasta, 60));
      const citas = citasEntre(dia, sumarDias(r.hasta, 60)).filter((c) => c.publicar_desde <= r.hasta).map((c) => {
        const plan = lejos.find((e) => Math.abs(Date.parse(e.fecha) - Date.parse(c.fecha)) <= 3 * 864e5 && enTema(e.tema, c.claves));
        return { ...c, planificado: plan ? { fecha: plan.fecha, tema: plan.tema, id: plan.id } : null };
      });
      return { ...r, sc: hayHistorico, tracker, citas };
    });
  }

  async function datosCuando(store, tema, dia) {
    const st = await store.get('sc_estado');
    if (!st) return { tema, sc: false, serie: [], consultas: [], momentos: [] };
    const desde = st.mas_antiguo; const hasta = sumarDias(dia, -1);
    const s = await serieSC(store, tema, { desde, hasta });
    // Picos separados (cada uno, su ventana de ±21 días)
    const momentos = []; let resto = s.serie.map((x) => ({ ...x }));
    for (let k = 0; k < 5; k++) {
      const m = momento(resto);
      if (!m || m.clics_pico < 10) break;
      momentos.push(m);
      const ini = sumarDias(m.empieza, -7); const fin = sumarDias(m.termina, 7);
      resto = resto.map((x) => (x.fecha >= ini && x.fecha <= fin ? { ...x, clics: 0 } : x));
    }
    return { tema, sc: true, desde, hasta, serie: s.serie, consultas: s.consultas, momentos: momentos.sort((a, b) => a.pico.localeCompare(b.pico)) };
  }

  async function handle(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '');
    const q = url.searchParams;
    const store = await getStore();
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(q.get('dia') || '') ? q.get('dia') : hoyMadrid(now());

    if (p === `${HI}/anticipar` || p === '/api/hoy-interesa/anticipar') {
      const dias = Math.min(60, Math.max(3, Number(q.get('dias')) || 14));
      const r = await datosAnticipar(store, dia, dias);
      return p.startsWith('/api') ? json(r) : html(paginaAnticipar(r));
    }
    if (p === `${HI}/cuando` || p === '/api/hoy-interesa/cuando') {
      const tema = (q.get('q') || '').trim().slice(0, 80);
      const r = tema ? await datosCuando(store, tema, dia) : { tema: '', sc: Boolean(await store.get('sc_estado')) };
      return p.startsWith('/api') ? json(r) : html(paginaCuando(r));
    }
    if (p === `${HI}/tracker` || p === '/api/hoy-interesa/tracker') {
      if (req.method === 'POST') {
        const f = new URLSearchParams(await req.text());
        let r;
        try {
          const filas = parseTracker(f.get('datos') || '');
          if (!filas.length) throw new Error('No hay filas con fecha y término.');
          r = await analizarTracker(filas, new Pauta(await getPauta()), { hoy: dia });
          const fs = filas.map((x) => x.fecha).sort(); r.filas = filas.length; r.desde = fs[0]; r.hasta = fs.at(-1);
        } catch (e) { return html(paginaTracker({ error: e.message, previo: await store.get('tracker_resumen') })); }
        // Lo aprendido se suma al registro de tendencias a futuro (sin pisar lo visto en vivo)
        const fut = (await store.get('futuras')) || {};
        for (const [k, a] of Object.entries(r.aprendidas)) {
          const e = fut[k];
          fut[k] = e ? { ...e, primera: e.primera < a.primera ? e.primera : a.primera, max: Math.max(e.max, a.max), ejemplos: [...new Set([...e.ejemplos, ...a.ejemplos])].slice(-5) } : a;
        }
        await store.set('futuras', fut);
        await store.set('tracker_propuestas', r.propuestas);
        const resumen = { t: new Date(now()).toISOString(), por: usuario(req), filas: r.filas, desde: r.desde, hasta: r.hasta, episodios: r.episodios, en_pauta: r.enPauta.length, propuestas: r.propuestas.length };
        await store.set('tracker_resumen', resumen);
        await store.set('tracker_en_pauta', r.enPauta);
        return p.startsWith('/api') ? json({ resumen, enPauta: r.enPauta, propuestas: r.propuestas }) : html(paginaTracker({ resumen, enPauta: r.enPauta, propuestas: r.propuestas }));
      }
      const resumen = await store.get('tracker_resumen');
      const datos = { resumen, enPauta: (await store.get('tracker_en_pauta')) || [], propuestas: (await store.get('tracker_propuestas')) || [] };
      return p.startsWith('/api') ? json(datos) : html(paginaTracker(datos));
    }
    if (p === '/api/hoy-interesa') {
      const r = await calcular(store, dia, q.get('actualizar') === '1');
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (p === HI && req.method === 'GET') {
      const r = await calcular(store, dia, q.get('actualizar') === '1');
      return new Response(pagina({ ...r, msg: q.get('msg') }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if ((p === `${HI}/proximas` || p === '/api/hoy-interesa/proximas') && req.method === 'POST') {
      // Quitar una próxima que no es (no vuelve a salir ni a Candidatos el día del evento) o recuperarlas
      const f = new URLSearchParams(await req.text());
      const reg = (await store.get('futuras')) || {};
      const k = f.get('k') || '';
      if (f.get('accion') === 'quitar' && /\|\d{4}-\d{2}-\d{2}$/.test(k)) {
        const [, fecha] = k.match(/\|(\d{4}-\d{2}-\d{2})$/);
        reg[k] = { ...(reg[k] || { clave: null, tema: (f.get('tema') || '').slice(0, 120), fecha_evento: fecha, primera: dia, ultima: dia, max: 0, fuentes: [], ejemplos: [] }), descartada: { por: usuario(req), t: new Date(now()).toISOString() } };
      }
      if (f.get('accion') === 'recuperar') for (const e of Object.values(reg)) if (e.descartada && e.fecha_evento >= dia) delete e.descartada;
      await store.set('futuras', reg);
      return p.startsWith('/api') ? json({ ok: true }) : redirect(`${HI}?dia=${dia}#proximas`);
    }
    if (p === `${HI}/seleccion` && req.method === 'POST') {
      const f = new URLSearchParams(await req.text());
      const d = /^\d{4}-\d{2}-\d{2}$/.test(f.get('dia') || '') ? f.get('dia') : dia;
      const key = `dia:${d}`;
      const sel = (await store.get(key)) || { elegidos: [], descartados: [] };
      const accion = f.get('accion'); const etiqueta = (f.get('etiqueta') || '').trim().slice(0, 80); const i = Number(f.get('i'));
      if (accion === 'elegir' && etiqueta && !sel.elegidos.some((e) => e.etiqueta === etiqueta)) sel.elegidos.push({ etiqueta, ref: f.get('ref') || null, url: C.urlValida(f.get('url')), fuentes: (f.get('fuentes') || 'manual').split(','), por: usuario(req), t: new Date(now()).toISOString() });
      if (accion === 'quitar') sel.elegidos.splice(i, 1);
      if (accion === 'subir' && i > 0) [sel.elegidos[i - 1], sel.elegidos[i]] = [sel.elegidos[i], sel.elegidos[i - 1]];
      if (accion === 'bajar' && i < sel.elegidos.length - 1) [sel.elegidos[i + 1], sel.elegidos[i]] = [sel.elegidos[i], sel.elegidos[i + 1]];
      if (accion === 'renombrar' && etiqueta && sel.elegidos[i]) sel.elegidos[i].etiqueta = etiqueta;
      if (accion === 'url' && sel.elegidos[i]) {
        const u = C.urlValida(f.get('url'));
        if (f.get('url') && !u) return redirect(`${HI}?dia=${d}&msg=${encodeURIComponent('La URL tiene que ser de mundodeportivo.com')}#seleccion`);
        sel.elegidos[i].url = u;
      }
      if (accion === 'descartar' && etiqueta) sel.descartados = [...new Set([...sel.descartados, etiqueta])];
      if (accion === 'recuperar') sel.descartados = [];
      if (accion === 'copiar-ayer') { const ayer = (await store.get(`dia:${sumarDias(d, -1)}`))?.elegidos || []; for (const e of ayer) if (!sel.elegidos.some((x) => x.etiqueta === e.etiqueta)) sel.elegidos.push({ ...e, por: usuario(req), t: new Date(now()).toISOString() }); }
      sel.actualizado = new Date(now()).toISOString(); sel.actualizado_por = usuario(req);
      await store.set(key, sel);
      return redirect(`${HI}?dia=${d}#seleccion`);
    }
    return new Response('No encontrado', { status: 404 });
  }

  return { handle, calcular, programado };
}

const CSS_H = `
.wrap{max-width:1180px}
.cols{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:20px;align-items:start}
@media (max-width:900px){.cols{grid-template-columns:1fr}}
.cand{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:12px;align-items:start;padding:12px 4px;border-bottom:1px solid var(--line)}
.cand:last-child{border-bottom:0}
.score{font-family:var(--font-d);font-size:30px;font-weight:700;line-height:1;text-align:center;font-variant-numeric:tabular-nums;color:var(--accent)}
.score small{display:block;font-family:var(--font-b);font-size:10px;font-weight:600;letter-spacing:.08em;color:var(--muted);text-transform:uppercase;margin-top:3px}
.cand .et{font-weight:600;font-size:16px}
.sen{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px;font-size:13px;color:var(--muted)}
.f{display:inline-block;font-size:11px;font-weight:600;padding:1px 7px;border-radius:3px;margin-right:6px}
.f.cal{background:#e7eef9;color:#1d4f91}.f.tr{background:#e8f5e9;color:#1e6b43}.f.sc{background:#fdf1e3;color:#8a4b0c}.f.mf{background:#f1e8fb;color:#6b2fa3}.f.xx{background:#e9e9e9;color:#111}.f.px{background:#fdf1e3;color:#8a4b0c}.f.manual{background:var(--chip);color:var(--muted)}
@media (prefers-color-scheme: dark){.f.cal{background:#1f2c3f;color:#9fc0f0}.f.tr{background:#163424;color:#9ad8b3}.f.sc{background:#3a2a14;color:#f1c68a}.f.mf{background:#2c1f3d;color:#d3b2f5}.f.xx{background:#2a2a2a;color:#eee}.f.px{background:#3a2a14;color:#f1c68a}}
.md{font-size:11.5px;font-weight:600;color:var(--pos)}.nomd{font-size:11.5px;font-weight:600;color:var(--neg)}
.cand form{margin:0}.cand .acc{display:flex;gap:6px}
.sel ol{margin:0;padding:0;list-style:none;counter-reset:n}
.sel li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:4px 8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line);counter-increment:n}
.sel li .u{grid-column:2/4;display:flex;gap:6px;align-items:center}
.sel li .u input{flex:1;width:100%;min-height:0;padding:4px 7px;font-size:12.5px;color:var(--muted)}.sel li .u.falta input{border-color:var(--neg)}
.sel li .u button{white-space:nowrap}.sel .anadir{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin-top:10px}.sel .anadir input[name=url]{grid-column:1}.sel .anadir button{grid-row:1/3;grid-column:2}
.sel .falta-n{color:var(--neg);font-size:13px;font-weight:600}
.sel li::before{content:counter(n);font-family:var(--font-d);font-weight:700;font-size:18px;color:var(--accent)}
.sel li form{margin:0;display:inline}.sel li button{font-size:12px;padding:2px 7px}
.sel input[type=text]{width:100%;min-height:0;padding:4px 7px;font-size:14px}
.fuentes{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--muted)}
.fuentes .ko{color:var(--neg)}
.prox tr.viva td:first-child{box-shadow:inset 3px 0 0 #c77a1a}
.fut{font-size:11.5px;font-weight:600;color:#8a4b0c;background:#fdf1e3;padding:1px 7px;border-radius:3px}
@media (prefers-color-scheme: dark){.fut{background:#3a2a14;color:#f1c68a}}
.piezas{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px;font-size:13px}
.piezas a{color:var(--fg)}.f.md-f{background:#e3f4ea;color:#17603a}
@media (prefers-color-scheme: dark){.f.md-f{background:#163424;color:#9ad8b3}}
.copiar{width:100%;font-family:var(--font-b);font-size:14px}
`;

const fechaCortaH = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const horaPieza = (f) => { const d = new Date(f); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }); };

function pagina({ dia, actualizado, candidatos, proximas = [], quitadas = 0, seleccion, estado, msg }) {
  const elegidas = new Set(seleccion.elegidos.flatMap((e) => [e.ref, C.fichas(e.etiqueta).join(' ')]).filter(Boolean));
  const esElegido = (c) => elegidas.has(c.id) || elegidas.has(C.fichas(c.etiqueta).join(' '));
  const fuenteChip = (f) => `<span class="f ${C.FUENTES[f]?.clase || 'manual'}">${h(C.FUENTES[f]?.label || 'Manual')}</span>`;
  const est = (k, l) => { const e = estado[k]; return `<span class="${e.error ? 'ko' : ''}">${l}: ${e.desactivada ? `<i>sin configurar</i>` : e.error ? h(e.error) : `${e.n}`}</span>`; };
  const fecha = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const texto = C.textoSeleccion(seleccion.elegidos);
  const htmlSel = C.htmlSeleccion(seleccion.elegidos);
  const sinUrl = seleccion.elegidos.filter((e) => !e.url).length;
  // URL sugerida para un elegido sin URL: la de un candidato que hable de lo mismo
  const sugerida = (e) => { const fe = C.fichas(e.etiqueta); return candidatos.find((c) => c.url && (c.id === e.ref || (fe.length && fe.every((w) => C.fichas(c.etiqueta).includes(w)))))?.url || e.sugerida || null; };
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Hoy interesa · Herramientas del equipo SEO · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>${CSS}${CSS_H}</style></head><body><div class="wrap">
<header>
  <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Hoy interesa</h1>
  <p>Candidatos para el bloque «Hoy interesa» según la pauta de directos, Google Trends, las tendencias de X, el tráfico orgánico (Search Console) y lo más visto en Marfeel. Lo que confirman varias fuentes sube arriba.</p>
  ${tabs(HI)}
</header>
${subnav('')}
${msg ? `<p class="aviso" role="status">${h(msg)}</p>` : ''}
<div class="linea"><b style="font-family:var(--font-d);font-size:22px">${fecha[0].toUpperCase() + fecha.slice(1)}</b><span class="muted">datos de las ${new Date(actualizado).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })}</span><a class="btn" href="${HI}?dia=${dia}&actualizar=1">Actualizar</a></div>
<div class="fuentes">${est('calendario', 'Directos en la pauta')}${est('trends', 'Google Trends')}${est('organico', 'Search Console')}${est('marfeel', 'Marfeel')}${est('x', 'X')}${est('sitemap', 'Piezas de MD (sitemap, 48 h)')}</div>
<div class="cols">
<section class="panel"><h2>Candidatos <span class="sub">${candidatos.length} temas · puntuación de 0 a 100</span></h2>
${candidatos.slice(0, 40).map((c) => `<div class="cand">
  <div class="score">${c.puntos}<small>${c.fuentes.length > 1 ? `${c.fuentes.length} fuentes` : 'puntos'}</small></div>
  <div><div class="et">${h(c.etiqueta)} ${c.futuro ? `<span class="fut" title="${h(c.futuro.tema)}">${c.futuro.previsto ? 'previsto el' : 'es el'} ${h(fechaCortaH(c.futuro.fecha))} · ${c.futuro.dias === 1 ? 'mañana' : `dentro de ${c.futuro.dias} días`}${c.futuro.sinPauta ?? c.futuro.previsto ? ' · aún no está en la pauta' : ''}</span> ` : ''}${c.md ? '<span class="md">● MD ya lo tiene</span>' : c.fuentes.some((f) => f === 'trends' || f === 'organico' || f === 'x') ? '<span class="nomd">○ sin pieza de MD detectada</span>' : ''}</div>
    <ul class="sen">${c.señales.slice(0, 4).map((s) => `<li>${fuenteChip(s.fuente)}${h(s.etiqueta !== c.etiqueta ? `${s.etiqueta} · ` : '')}${h(s.detalle)}</li>`).join('')}</ul>
    ${c.piezas?.length ? `<ul class="piezas">${c.piezas.map((p) => `<li><span class="f md-f">MD</span><a href="${h(p.url)}" target="_blank" rel="noopener">${h(p.titulo)}</a>${p.fecha ? ` <span class="muted">· ${h(horaPieza(p.fecha))}</span>` : ''}</li>`).join('')}</ul>` : c.url ? `<div class="url"><a href="${h(c.url)}" target="_blank" rel="noopener">${h(c.url)}</a></div>` : ''}</div>
  <div class="acc">${esElegido(c) ? '<span class="pill ok">Elegido</span>' : `<form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="elegir"><input type="hidden" name="etiqueta" value="${h(c.etiqueta)}"><input type="hidden" name="url" value="${h(c.url || '')}"><input type="hidden" name="fuentes" value="${h(c.fuentes.join(','))}"><input type="hidden" name="ref" value="${h(c.id)}"><button class="pri" style="padding:5px 11px">+ Elegir</button></form>`}
  <form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="descartar"><input type="hidden" name="etiqueta" value="${h(c.etiqueta)}"><button title="Descartar para hoy" aria-label="Descartar">✕</button></form></div>
</div>`).join('') || '<p class="vacio">Sin candidatos: revisa que haya directos en la pauta de hoy y que las fuentes estén configuradas.</p>'}
${seleccion.descartados.length ? `<form method="post" action="${HI}/seleccion" style="margin-top:10px"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="recuperar"><button>Recuperar ${seleccion.descartados.length} descartados</button></form>` : ''}
</section>
<aside class="panel sel" id="seleccion"><h2>Selección de hoy <span class="sub">${seleccion.actualizado_por ? `última edición: ${h(seleccion.actualizado_por)}` : ''}</span></h2>
<ol>${seleccion.elegidos.map((e, i) => `<li><form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="i" value="${i}"><input type="hidden" name="accion" value="renombrar"><input type="text" name="etiqueta" value="${h(e.etiqueta)}" aria-label="Texto del destacado" onchange="this.form.submit()"></form>
<span>${['subir', 'bajar', 'quitar'].map((a) => `<form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="i" value="${i}"><button name="accion" value="${a}" aria-label="${a}">${{ subir: '↑', bajar: '↓', quitar: '✕' }[a]}</button></form>`).join('')}</span>
<form method="post" action="${HI}/seleccion" class="u${e.url ? '' : ' falta'}"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="i" value="${i}"><input type="hidden" name="accion" value="url"><input type="url" name="url" value="${h(e.url || '')}" placeholder="Falta la URL de MD" aria-label="URL de ${h(e.etiqueta)}" onchange="this.form.submit()">${!e.url && sugerida(e) ? `<button name="url" value="${h(sugerida(e))}" title="${h(sugerida(e))}">Usar la de MD</button>` : e.url ? `<a href="${h(e.url)}" target="_blank" rel="noopener" aria-label="Abrir">↗</a>` : ''}</form></li>`).join('') || '<p class="muted" style="margin:0">Elige candidatos o añade uno a mano.</p>'}</ol>
<form method="post" action="${HI}/seleccion" class="anadir"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="elegir"><input type="text" name="etiqueta" placeholder="Añadir a mano…" aria-label="Tema"><input type="url" name="url" placeholder="URL de MD" aria-label="URL de MD"><button>Añadir</button></form>
${seleccion.elegidos.length ? `<h3 style="margin-top:14px">Propuesta</h3>${sinUrl ? `<p class="falta-n">${sinUrl === 1 ? 'Falta 1 URL' : `Faltan ${sinUrl} URL`}</p>` : ''}<textarea class="copiar" id="cp-texto" rows="${Math.min(8, seleccion.elegidos.length + 1)}" readonly onclick="this.select()">${h(texto)}</textarea><button type="button" onclick="navigator.clipboard.writeText(document.getElementById('cp-texto').value);this.textContent='Copiado'">Copiar texto con URL</button>
<textarea class="copiar" id="cp-html" rows="3" readonly onclick="this.select()" style="margin-top:8px;font-size:12px">${h(htmlSel)}</textarea><button type="button" onclick="navigator.clipboard.writeText(document.getElementById('cp-html').value);this.textContent='Copiado'">Copiar HTML (enlaces)</button>` : `<form method="post" action="${HI}/seleccion" style="margin-top:10px"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="copiar-ayer"><button>Empezar con la selección de ayer</button></form>`}
</aside>
</div>
${proximas.length || quitadas ? `<section class="panel prox" id="proximas"><h2>Próximas <span class="sub">tendencias de días que llegan · se guardan y vuelven a Candidatos el día que toca · ${proximas.length}</span></h2>
<table class="t"><thead><tr><th>Cuándo</th><th>Tema</th><th>Se ve desde</th><th></th></tr></thead><tbody>${proximas.slice(0, 40).map((e) => `<tr${e.ahora.length ? ' class="viva"' : ''}>
<td><b>${h(fechaCortaH(e.fecha_evento))}</b><div class="anos">${e.dias === 1 ? 'mañana' : `dentro de ${e.dias} días`}</div></td>
<td><b>${h(e.tema)}</b> <span class="fut">${e.previsto ? 'previsto el' : 'es el'} ${h(fechaCortaH(e.fecha_evento))} · ${e.dias === 1 ? 'mañana' : `dentro de ${e.dias} días`}${e.sin_pauta ? ' · aún no está en la pauta' : ''}</span>
<div class="anos">${e.ahora.length ? `<b>ahora:</b> ${e.ahora.map((a) => `${h(a.etiqueta)} (${a.puntos})`).join(' · ')}` : `visto: ${h(e.ejemplos.join(' · '))}`} · ${h(e.fuentes.map((f) => C.FUENTES[f]?.label || f).join(', '))}</div></td>
<td>${fechaCortaH(e.primera)}<div class="anos">${Math.round((Date.parse(e.fecha_evento) - Date.parse(e.primera)) / 864e5)} días antes</div></td>
<td style="text-align:right;white-space:nowrap">${e.sin_pauta ? `<a class="btn" href="${h(nuevoDirecto(e.fecha_evento, e.tema, `Guardada en Próximas: tendencia desde el ${e.primera} (${e.ejemplos.join(', ')}).`))}">+ A la planificación</a>` : '<span class="ok">✓ En la pauta</span>'}
<form method="post" action="${HI}/proximas" style="display:inline"><input type="hidden" name="accion" value="quitar"><input type="hidden" name="k" value="${h(e.k)}"><input type="hidden" name="tema" value="${h(e.tema)}"><button title="No es de este evento: quitar de Próximas" aria-label="Quitar de Próximas">✕</button></form></td></tr>`).join('')}</tbody></table>
${quitadas ? `<form method="post" action="${HI}/proximas" style="margin-top:10px"><input type="hidden" name="accion" value="recuperar"><button>Recuperar ${quitadas} quitadas</button></form>` : ''}</section>` : ''}
<footer class="pie"><p>Puntuación: la mejor señal, más una parte del resto y +8 por cada fuente distinta que lo confirme. Calendario: peso de la competición, equipos grandes y cercanía de la hora. Trends: búsquedas aproximadas. Search Console: clics de hoy y ayer frente a la media de la semana anterior. Marfeel: páginas vistas. «MD ya lo tiene»: hay una pieza en el sitemap de noticias de MD de las últimas 48 h que nombra el tema (en partidos, a los dos equipos). X: posts de la tendencia (o su puesto en la lista).</p></footer>
</div></body></html>`;
}

let instancia;
export const handle = (req) => (instancia ||= createHoyHandler()).handle(req);
export const programado = () => (instancia ||= createHoyHandler()).programado();

/* ------------------------------ Anticipar y «¿Cuándo?» ------------------------------ */

const SUBS = [['', 'Candidatos ahora'], ['/anticipar', 'Anticipar'], ['/cuando', '¿Cuándo interesa…?'], ['/tracker', 'Trends Tracker']];
function subnav(actual) {
  return `<nav class="sub" aria-label="Hoy interesa">${SUBS.map(([p, l]) => `<a href="${HI}${p}"${actual === p ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}
const fechaCorta = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const nfmt = (n) => Number(n || 0).toLocaleString('es-ES');

const CSS_A = `
.wrap{max-width:1180px}
table.t{width:100%;border-collapse:collapse;font-size:14px}
table.t th{text-align:left;font-weight:600;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);padding:6px 8px;border-bottom:1px solid var(--line)}
table.t td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
.ok{color:var(--pos);font-weight:600}.ko{color:var(--neg);font-weight:600}
.anos{font-variant-numeric:tabular-nums;color:var(--muted);font-size:12.5px}
.cols2{display:grid;grid-template-columns:minmax(0,3fr) minmax(260px,2fr);gap:20px;align-items:start}
@media (max-width:900px){.cols2{grid-template-columns:1fr}}
.curva{width:100%;height:180px;display:block}
.curva rect{fill:var(--accent)}.curva rect.pico{fill:var(--neg)}
.curva text{font-size:10px;fill:var(--muted);font-family:var(--font-b)}
.mom{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:12px}
.mom div{border:1px solid var(--line);border-radius:6px;padding:10px}
.mom b{font-family:var(--font-d);font-size:20px}
`;

function cabecera(titulo, intro, sub, extra = '') {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${h(titulo)} · Hoy interesa · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>${CSS}${CSS_H}${CSS_A}${extra}</style></head><body><div class="wrap">
<header><h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Hoy interesa</h1><p>${intro}</p>${tabs(HI)}</header>
${subnav(sub)}`;
}

const sinSC = `<p class="aviso">Search Console aún no está conectado, así que falta saber <b>cuándo</b> empieza a buscarse cada tema. Con <code>GSC_SERVICE_ACCOUNT</code> y <code>GSC_SITE</code> en Netlify, la herramienta guarda los últimos 16 meses de consultas orgánicas sola (unas horas de relleno) y desde entonces cada día nuevo.</p>`;

function paginaAnticipar({ dia, hasta, recurrentes, eventos, partidos, proximos, pasado, sc, ya = [], tracker = [], citas = [] }) {
  const sinPlan = eventos.filter((r) => !r.planificado);
  const fila = (r) => `<tr>
    <td><b>${h(r.nombre)}</b><div class="anos">${r.tipo === 'partido' ? 'Partido' : 'Evento'} · ${r.años.join(', ')}${r.ejemplos[0] ? ` · último: ${fechaCorta(r.ejemplos[0].fecha)} ${r.ejemplos[0].fecha.slice(0, 4)}` : ''}</div></td>
    <td>${r.planificado ? `<span class="ok">✓ ${fechaCorta(r.planificado.fecha)}</span><div class="anos">${h(r.planificado.tema)}</div>` : `<span class="ko">Sin planificar</span><div class="anos">hacia el ${fechaCorta(r.esperado)}</div>`}</td>
    <td>${r.tendencia ? `<div>Fue tendencia <b>${r.tendencia.dias_antes} días antes</b> en ${r.tendencia.fecha_evento.slice(0, 4)} <span class="anos">(${fechaCorta(r.tendencia.primera)})</span></div>` : ''}${r.sc ? `Empezó a buscarse <b>${r.sc.dias_antes_evento} días antes</b>, pico el ${fechaCorta(r.sc.pico)} (${nfmt(r.sc.clics_pico)} clics)<div class="anos">Publicar antes del <b>${fechaCorta(r.sc.publicar_antes)}</b>${r.sc.consultas?.[0] ? ` · «${h(r.sc.consultas[0][0])}»` : ''}</div>` : sc ? '<span class="muted">sin datos orgánicos</span>' : '<span class="muted">—</span>'}</td>
    <td>${sc ? `<a href="${HI}/cuando?q=${encodeURIComponent(temaDeClave(r.clave))}">Curva</a>` : ''}</td></tr>`;
  return `${cabecera('Anticipar', 'Lo que vuelve en estas fechas: directos de la pauta de años anteriores (desde 2022), lo que se eligió y fue tendencia, y —con Search Console— cuántos días antes empezó a buscarse.', '/anticipar')}
<form method="get" action="${HI}/anticipar" class="linea"><b style="font-family:var(--font-d);font-size:22px">Del ${fechaCorta(dia)} al ${fechaCorta(hasta)}</b>
<label>Días <select name="dias" onchange="this.form.submit()">${[7, 14, 30, 60].map((d) => `<option${Math.round((Date.parse(hasta) - Date.parse(dia)) / 864e5) === d ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
<input type="hidden" name="dia" value="${dia}"><noscript><button>Ver</button></noscript></form>
${sc ? '' : sinSC}
${ya.length ? `<section class="panel"><h2>Ya es tendencia <span class="sub">temas que suben hoy y son de un directo que llega</span></h2><table class="t"><thead><tr><th>Evento</th><th>Cuándo</th><th>Se ve desde</th><th>Fuentes</th></tr></thead><tbody>${ya.map((e) => `<tr><td><b>${h(e.tema)}</b><div class="anos">${h(e.ejemplos.join(' · '))}</div></td><td>${fechaCorta(e.fecha_evento)}<div class="anos">dentro de ${Math.round((Date.parse(e.fecha_evento) - Date.parse(dia)) / 864e5)} días</div></td><td>${fechaCorta(e.primera)}<div class="anos">${Math.round((Date.parse(e.fecha_evento) - Date.parse(e.primera)) / 864e5)} días antes · máx. ${e.max} puntos</div></td><td class="anos">${h(e.fuentes.map((f) => C.FUENTES[f]?.label || f).join(', '))}</td></tr>`).join('')}</tbody></table></section>` : ''}
${tracker.length ? `<section class="panel"><h2>Del Trends Tracker <span class="sub">fue tendencia en estas fechas y no está en la pauta (deportes y no deportivas)</span></h2><table class="t"><tbody>${tracker.map((t) => filaPropuesta(t)).join('')}</tbody></table></section>` : ''}
${citas.length ? `<section class="panel"><h2>Citas no deportivas <span class="sub">vuelven cada año · ${citas.filter((c) => !c.planificado).length} sin planificar</span></h2><table class="t"><thead><tr><th>Cita</th><th>Fecha</th><th>Empezar a publicar</th><th></th></tr></thead><tbody>${citas.map(filaCita).join('')}</tbody></table></section>` : ''}
<section class="panel"><h2>Vuelve en estas fechas <span class="sub">${eventos.length} eventos · ${sinPlan.length} sin planificar</span></h2>
${eventos.length ? `<table class="t"><thead><tr><th>Evento (años en la pauta)</th><th>Este año</th><th>Cuándo interesa</th><th></th></tr></thead><tbody>${eventos.map(fila).join('')}</tbody></table>` : '<p class="vacio">No hay eventos de otros años en estas fechas.</p>'}
${partidos.length ? `<details style="margin-top:14px"><summary>Partidos que coincidieron en estas fechas otros años (${partidos.length}) · muchas veces es casualidad del calendario</summary><table class="t"><tbody>${partidos.map(fila).join('')}</tbody></table></details>` : ''}
</section>
<div class="cols2">
<section class="panel"><h2>Lo más fuerte ya planificado</h2>
${proximos.length ? `<table class="t"><tbody>${proximos.map((c) => `<tr><td class="anos">${fechaCorta(c.fecha)}</td><td><b>${h(c.etiqueta)}</b><div class="anos">${h(c.detalle.split(' · ')[0])}</div></td><td style="text-align:right"><b>${c.puntos}</b></td></tr>`).join('')}</tbody></table>` : '<p class="vacio">Nada en la pauta para estas fechas.</p>'}
</section>
<section class="panel"><h2>Hoy interesa en otros años</h2>
${pasado.length ? pasado.slice(0, 12).map((d) => `<h3 style="font-size:16px;margin-top:10px">${fechaCorta(d.fecha)} ${d.fecha.slice(0, 4)}</h3><p class="anos" style="margin:0">${d.temas.map((t) => `${t.elegido ? '<b>' : ''}${h(t.etiqueta)}${t.elegido ? '</b>' : ''}`).join(' · ')}</p>`).join('') : '<p class="muted">El histórico de «Hoy interesa» empieza a guardarse ahora (una foto por hora con candidatos, Trends y orgánico, más lo elegido). Dentro de un año aparecerá aquí lo de estas fechas.</p>'}
</section></div>
<footer class="pie"><p>Un tema es recurrente si aparece en la pauta al menos dos años en estas fechas (±3 días), o si es un evento de peso. Los partidos se reconocen por los dos equipos; el resto, por competición y nombre sin sesión ni año. «Publicar antes del» = fecha prevista menos los días que tardó en empezar a buscarse el año pasado.</p></footer>
</div></body></html>`;
}

function curvaSVG(serie, momentos) {
  const con = serie.filter((x) => x.clics != null);
  if (!con.length) return '';
  const W = 900; const H = 160; const max = Math.max(...con.map((x) => x.clics), 1); const bw = W / serie.length;
  const picos = new Set(momentos.map((m) => m.pico));
  const meses = serie.map((x, i) => (x.fecha.slice(8) === '01' ? `<text x="${(i * bw).toFixed(1)}" y="${H + 14}">${x.fecha.slice(0, 7)}</text>` : '')).join('');
  return `<svg class="curva" viewBox="0 0 ${W} ${H + 18}" preserveAspectRatio="none" role="img" aria-label="Clics orgánicos diarios">${serie.map((x, i) => (x.clics ? `<rect${picos.has(x.fecha) ? ' class="pico"' : ''} x="${(i * bw).toFixed(1)}" y="${(H - (x.clics / max) * H).toFixed(1)}" width="${Math.max(1, bw - 0.4).toFixed(1)}" height="${((x.clics / max) * H).toFixed(1)}"><title>${x.fecha}: ${nfmt(x.clics)} clics</title></rect>` : '')).join('')}${meses}</svg>`;
}

function paginaCuando({ tema, sc, desde, hasta, serie = [], consultas = [], momentos = [] }) {
  return `${cabecera('¿Cuándo interesa?', 'Escribe un tema y verás sus clics orgánicos día a día en los últimos 16 meses: cuándo empieza a buscarse, cuándo es el pico y cuánto dura. Sirve para saber con cuántos días de antelación publicar.', '/cuando')}
<form method="get" action="${HI}/cuando" class="form linea"><input type="text" name="q" value="${h(tema)}" placeholder="p. ej. sorteo champions, gp abu dhabi, calendario laliga" style="flex:1;min-width:260px" autofocus><button class="pri">Buscar</button></form>
${sc ? '' : sinSC}
${tema && sc ? `<section class="panel"><h2>${h(tema)} <span class="sub">${desde ? `${fechaCorta(desde)} ${desde.slice(0, 4)} – ${fechaCorta(hasta)} ${hasta.slice(0, 4)}` : ''} · ${nfmt(serie.reduce((s, x) => s + (x.clics || 0), 0))} clics</span></h2>
${momentos.length ? curvaSVG(serie, momentos) + `<div class="mom">${momentos.map((m) => `<div><b>${fechaCorta(m.pico)} ${m.pico.slice(0, 4)}</b><br>pico de ${nfmt(m.clics_pico)} clics<br><span class="anos">empieza ${m.dias_antes} días antes (${fechaCorta(m.empieza)}) · dura hasta el ${fechaCorta(m.termina)}</span></div>`).join('')}</div>` : '<p class="vacio">Ninguna consulta guardada contiene todas esas palabras. Prueba con menos palabras.</p>'}
${consultas.length ? `<h3 style="margin-top:16px">Consultas que más aportan</h3><table class="t"><tbody>${consultas.map(([c, n]) => `<tr><td>${h(c)}</td><td style="text-align:right">${nfmt(n)}</td></tr>`).join('')}</tbody></table>` : ''}
</section>` : ''}
<footer class="pie"><p>Se guardan las 400 consultas con más clics de cada día (web). Una consulta cuenta si contiene todas las palabras buscadas. El inicio es el primer día de la racha que lleva al pico por encima del 20 % del pico y del doble de lo normal.</p></footer>
</div></body></html>`;
}

/* ----------------------------------- Trends Tracker ----------------------------------- */

const claveProxima = (f) => `${claveEvento(f.tema)?.clave || f.ref}|${f.fecha}`;

/** Próximas: lo guardado que aún no ha llegado, con lo que es tendencia ahora mismo. */
function listaProximas(registro, vivas, dia) {
  const porClave = new Map();
  for (const [k, e] of Object.entries(registro)) if (e.fecha_evento > dia && !e.descartada) porClave.set(k, { ...e, k, ahora: [] });
  for (const c of vivas) {
    const k = claveProxima(c.futuro);
    if (registro[k]?.descartada) continue;
    const e = porClave.get(k) || { k, clave: null, tema: c.futuro.tema, fecha_evento: c.futuro.fecha, primera: dia, ultima: dia, max: c.puntos, fuentes: c.fuentes, ejemplos: [c.etiqueta], sin_pauta: Boolean(c.futuro.sinPauta ?? c.futuro.previsto), previsto: Boolean(c.futuro.previsto), ahora: [] };
    e.ahora.push({ etiqueta: c.etiqueta, puntos: c.puntos, fuentes: c.fuentes, url: c.url || null });
    porClave.set(k, e);
  }
  return [...porClave.values()].map((e) => ({ ...e, dias: Math.round((Date.parse(e.fecha_evento) - Date.parse(dia)) / 864e5) }))
    .sort((a, b) => a.fecha_evento.localeCompare(b.fecha_evento) || b.max - a.max);
}

const nuevoDirecto = (fecha, tema, notas) => `/pauta/nuevo?${new URLSearchParams({ fecha, tema, notas })}`;
function filaPropuesta(t) {
  const ult = t.episodios.at(-1);
  return `<tr><td><b>${h(t.tema)}</b><div class="anos">tendencia del ${fechaCorta(ult.primera)} al ${fechaCorta(ult.ultima)} ${ult.pico.slice(0, 4)} · pico ${fechaCorta(t.pico)} (${nfmt(t.trafico)}+ búsquedas)${t.veces > 1 ? ` · ${t.veces} veces` : ''}</div></td>
<td>${t.aprox === false ? '' : 'hacia el '}<b>${fechaCorta(t.proxima)} ${t.proxima.slice(0, 4)}</b><div class="anos">${t.cita ? `${h(t.cita)} (calendario) · ` : ''}empezó ${t.dias_antes} días antes del pico</div></td>
<td style="text-align:right"><a class="btn" href="${h(nuevoDirecto(t.proxima, t.tema, `Del Trends Tracker: pico el ${t.pico} con ${t.trafico}+ búsquedas; empezó ${t.dias_antes} días antes.`))}">+ A la planificación</a></td></tr>`;
}

function filaCita(c) {
  return `<tr><td><b>${h(c.tema)}</b><div class="anos">${h(c.cat)}${c.aprox ? ' · la fecha cambia cada año: confírmala' : ''}</div></td>
<td>${c.aprox ? 'hacia el ' : ''}<b>${fechaCorta(c.fecha)} ${c.fecha.slice(0, 4)}</b></td>
<td>desde el <b>${fechaCorta(c.publicar_desde)}</b><div class="anos">${c.antes} días antes (orientativo)</div></td>
<td style="text-align:right">${c.planificado ? `<span class="ok">✓ En la pauta</span><div class="anos">${h(c.planificado.tema)}</div>` : `<a class="btn" href="${h(nuevoDirecto(c.fecha, c.tema, `Cita que vuelve cada año (${c.cat}). Empezar a publicar hacia el ${c.publicar_desde}.${c.aprox ? ' Fecha aproximada: confirmar.' : ''}`))}">+ A la planificación</a>`}</td></tr>`;
}

function paginaTracker({ resumen, enPauta = [], propuestas = [], error, previo }) {
  resumen ||= previo;
  return `${cabecera('Trends Tracker', 'Importa el histórico del Trends Tracker (Google Trends de España guardado dos veces al día) para encontrar eventos deportivos y citas no deportivas que fueron tendencia y no estaban en la pauta, y aprender con cuántos días de antelación empieza a buscarse cada directo.', '/tracker')}
${error ? `<p class="aviso err" role="alert">${h(error)}</p>` : ''}
<section class="panel"><h2>1 · Exporta del tracker</h2>
<p class="muted" style="margin-top:0">En el Trends Tracker, pestaña «SQL», pega esta consulta, ejecútala y descarga la tabla como CSV (icono de descarga al pasar por encima).</p>
<textarea class="copiar" id="cp-sql" rows="5" readonly onclick="this.select()" style="font-family:ui-monospace,monospace;font-size:12.5px">${h(CONSULTA_TRACKER)}</textarea>
<button type="button" onclick="navigator.clipboard.writeText(document.getElementById('cp-sql').value);this.textContent='Copiada'">Copiar consulta</button>
</section>
<section class="panel"><h2>2 · Pega o sube el CSV</h2>
<form method="post" action="${HI}/tracker" class="form" style="display:grid;gap:8px">
<input type="file" accept=".csv,.tsv,text/csv" onchange="const r=new FileReader();r.onload=()=>{this.form.datos.value=r.result};r.readAsText(this.files[0])" aria-label="Archivo CSV">
<textarea name="datos" rows="6" placeholder="fecha,term,trafico,category,entity_kind&#10;2026-05-22,gp monaco,20000,Sports,EVENT" required style="font-family:ui-monospace,monospace;font-size:12.5px"></textarea>
<div><button class="pri">Analizar</button></div></form>
${resumen ? `<p class="muted">Última importación: ${nfmt(resumen.filas)} filas del ${fechaCorta(resumen.desde)} ${resumen.desde.slice(0, 4)} al ${fechaCorta(resumen.hasta)} ${resumen.hasta.slice(0, 4)} · ${nfmt(resumen.episodios)} episodios · ${resumen.en_pauta} directos de la pauta reconocidos · ${resumen.propuestas} propuestas${resumen.por ? ` · por ${h(resumen.por)}` : ''}</p>` : ''}
</section>
${[['deporte', 'Deportes', 'eventos deportivos que fueron tendencia y no estaban en la pauta'], ['otros', 'No deportivas', 'citas con fecha (fiestas, sorteos, galas, consumo…) que fueron tendencia y no estaban en la pauta']].map(([a, t, sub]) => {
  const ps = propuestas.filter((p) => (p.ambito || 'deporte') === a);
  return ps.length ? `<section class="panel"><h2>Propuestas · ${t} <span class="sub">${sub} · ${ps.length}</span></h2>
<table class="t"><thead><tr><th>Tema</th><th>Próxima vez</th><th></th></tr></thead><tbody>${ps.slice(0, 80).map(filaPropuesta).join('')}</tbody></table></section>` : '';
}).join('')}
${enPauta.length ? `<section class="panel"><h2>Directos de la pauta que ya fueron tendencia <span class="sub">con cuántos días de antelación empezó a buscarse · ${enPauta.length}</span></h2>
<table class="t"><thead><tr><th>Directo</th><th>Fecha</th><th>Tendencia desde</th><th>Búsquedas</th></tr></thead><tbody>${enPauta.slice(0, 120).map((e) => `<tr><td><b>${h(e.tema)}</b><div class="anos">${h(e.ejemplos.join(' · '))}</div></td><td>${fechaCorta(e.fecha_evento)} ${e.fecha_evento.slice(0, 4)}</td><td><b>${e.dias_antes} días antes</b><div class="anos">${fechaCorta(e.primera)}</div></td><td class="anos">${nfmt(e.max * 1000)}+</td></tr>`).join('')}</tbody></table>
<p class="muted">Esto alimenta «fue tendencia N días antes» en Anticipar para el año que viene.</p></section>` : ''}
<footer class="pie"><p>Un episodio son los días seguidos (con huecos de hasta 4 días) en que un término estuvo en tendencia. Se reconoce un directo de la pauta si cae entre el primer día en tendencia y 30 días después y nombra lo mismo (en partidos, a los dos equipos). Se propone lo deportivo (categoría Sports, o un evento con pinta de competición) con más de 2.000 búsquedas, y lo no deportivo que tiene fecha (tipo EVENT, o fiestas, sorteos, galas, rebajas…) con más de 5.000.</p></footer>
</div></body></html>`;
}
