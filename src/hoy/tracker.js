/**
 * Histórico del Trends Tracker (repo trends-tracker: SQLite con Google Trends de España
 * dos veces al día) → eventos recurrentes para la planificación de directos.
 *
 * Se exporta desde la pestaña «SQL» del tracker con CONSULTA_TRACKER y se pega aquí. Con ello:
 *  - cada tema se agrupa en «episodios» (días seguidos en tendencia, huecos de hasta 4 días);
 *  - si el episodio corresponde a un directo de la pauta, se aprende cuántos días antes empezó
 *    a ser tendencia (alimenta «fue tendencia N días antes» de Anticipar);
 *  - si es un evento deportivo, o una cita no deportiva con fecha (fiestas, sorteos, galas…), que NO
 *    estaba en la pauta, se propone para la del año que viene.
 */
import { norm, parseTable } from '../pauta.js';
import { sumarDias } from '../planificacion/modelo.js';
import { candidatosCalendario, eventoFuturo, fichas } from './motor.js';
import { claveEvento } from './historico.js';
import { citaDe, fechaYPrecision } from './recurrentes.js';

export const CONSULTA_TRACKER = `SELECT date(fetched_at) AS fecha, term, MAX(traffic_bucket_value) AS trafico, category, entity_kind
FROM snapshots
WHERE geo = 'ES'
GROUP BY fecha, term
ORDER BY fecha;`;

const DIA = /^\d{4}-\d{2}-\d{2}/;
const HUECO = 4;
// Pistas de evento deportivo con fecha (para proponer aunque la categoría no venga)
const PISTA = /\b(gp|gran premio|final|semifinal|sorteo|copa|supercopa|liga|champions|europa league|mundial|eurocopa|open|masters?|vuelta|tour|giro|derbi|clasico|maraton|behobia|san silvestre|balon de oro|draft|all star|super bowl|ryder|roland garros|wimbledon|juegos olimpicos|jjoo|dakar)\b|\s(vs|v|[-–])\s/;

/** Filas del CSV/TSV exportado: { fecha, term, trafico, categoria, tipo }. */
export function parseTracker(texto) {
  const [cab = [], ...filas] = parseTable(texto).filter((r) => r.some((c) => c));
  const col = (...ns) => cab.findIndex((c) => ns.includes(norm(c).replace(/[^a-z_]/g, '')));
  const iF = col('fecha', 'dia', 'date', 'fetched_at', 'pub_date');
  const iT = col('term', 'termino', 'term_es', 'tema');
  const iV = col('trafico', 'traffic', 'traffic_bucket_value', 'traffic_value');
  const iC = col('category', 'categoria');
  const iK = col('entity_kind', 'tipo');
  if (iF < 0 || iT < 0) throw new Error('Faltan las columnas «fecha» y «term» (usa la consulta de arriba).');
  return filas.map((f) => ({
    fecha: String(f[iF] || '').trim().slice(0, 10),
    term: String(f[iT] || '').trim(),
    trafico: Number(String(f[iV] ?? '').replace(/[^0-9]/g, '')) || 0,
    categoria: iC >= 0 ? String(f[iC] || '').trim() : '',
    tipo: iK >= 0 ? String(f[iK] || '').trim() : '',
  })).filter((r) => DIA.test(r.fecha) && r.term);
}

/** Episodios: un tema en tendencia en días seguidos (o con huecos de hasta 4 días). */
export function episodios(filas) {
  const porTema = new Map();
  for (const r of filas) {
    const k = norm(r.term);
    const t = porTema.get(k) || { term: r.term, dias: new Map(), categoria: r.categoria, tipo: r.tipo };
    t.dias.set(r.fecha, Math.max(t.dias.get(r.fecha) || 0, r.trafico));
    if (r.categoria) t.categoria = r.categoria;
    if (r.tipo) t.tipo = r.tipo;
    porTema.set(k, t);
  }
  const out = [];
  for (const t of porTema.values()) {
    const fechas = [...t.dias.keys()].sort();
    let ep = null;
    for (const f of fechas) {
      if (ep && sumarDias(ep.ultima, HUECO + 1) > f) { ep.ultima = f; ep.dias++; }
      else { if (ep) out.push(ep); ep = { term: t.term, categoria: t.categoria, tipo: t.tipo, primera: f, ultima: f, dias: 1, pico: f, trafico: 0 }; }
      const v = t.dias.get(f);
      if (v > ep.trafico) { ep.trafico = v; ep.pico = f; }
    }
    if (ep) out.push(ep);
  }
  return out.sort((a, b) => a.primera.localeCompare(b.primera));
}

// Citas no deportivas con fecha (para que no entre cualquier noticia del día)
const PISTA_OTROS = /\b(dia (de|del|de la|internacional)|noche de|loteria|sorteo|gordo|nino|rebajas|black friday|cyber monday|prime day|cambio de hora|semana santa|carnaval|fallas|feria|san fermin|chupinazo|halloween|navidad|nochevieja|nochebuena|campanadas|reyes|cabalgata|eurovision|benidorm fest|goya|oscars?|grammy|emmy|premios|gala|festival|met gala|selectividad|pau|ebau|renta|puente|san valentin|san juan|sant jordi|san isidro|perseidas|eclipse|superluna|orgullo|tomatina|discurso|wrapped|mwc|mobile world|nobel|princesa de asturias|desfile|hispanidad|inocentes|ano nuevo chino|ramadan|vuelta al cole)\b/;
const esCita = (e) => /event/i.test(e.tipo) || PISTA_OTROS.test(norm(e.term));
const esDeportivo = (e) => /sport|deporte/i.test(e.categoria) || (/event/i.test(e.tipo) && PISTA.test(norm(e.term))) || (!e.categoria && PISTA.test(norm(e.term)));

/**
 * Cruza los episodios con la pauta.
 * @returns { aprendidas: {clave|fecha: registro futuras}, enPauta: [], propuestas: [] }
 */
export async function analizarTracker(filas, pauta, { hoy } = {}) {
  const eps = episodios(filas);
  if (!eps.length) return { episodios: 0, aprendidas: {}, enPauta: [], propuestas: [] };
  const desde = sumarDias(eps[0].primera, -3);
  const hasta = sumarDias(eps.at(-1).ultima, 30);
  const evs = await pauta.leer(desde, hasta);
  const cal = candidatosCalendario(evs, { ahoraMin: -1 }).map((c) => { const e = evs.find((x) => x.id === c.ref); return { ...c, fecha: e.fecha, tema: e.tema }; });
  const aprendidas = {}; const enPauta = []; const propuestas = new Map();
  for (const ep of eps) {
    // ¿Qué directo de la pauta (entre el primer día en tendencia y 30 días después) es?
    const ventana = cal.filter((c) => c.fecha >= sumarDias(ep.primera, -1) && c.fecha <= sumarDias(ep.ultima, 30));
    const cand = { etiqueta: ep.term, fuentes: ['trends'], señales: [{ etiqueta: ep.term }] };
    const ev = eventoFuturo(cand, ventana);
    if (ev) {
      const clave = claveEvento(ev.tema)?.clave || ev.ref;
      const k = `${clave}|${ev.fecha}`;
      const a = aprendidas[k] || { clave, tema: ev.tema, fecha_evento: ev.fecha, primera: ep.primera, ultima: ep.ultima, max: 0, fuentes: ['trends'], ejemplos: [], origen: 'tracker' };
      if (ep.primera < a.primera) a.primera = ep.primera;
      if (ep.ultima > a.ultima) a.ultima = ep.ultima;
      a.max = Math.max(a.max, Math.round(ep.trafico / 1000));
      if (!a.ejemplos.includes(ep.term)) a.ejemplos = [...a.ejemplos, ep.term].slice(-5);
      aprendidas[k] = a;
      continue;
    }
    const ambito = esDeportivo(ep) ? 'deporte' : esCita(ep) ? 'otros' : null;
    if (!ambito || ep.trafico < (ambito === 'deporte' ? 2000 : 5000)) continue;
    // No estaba en la pauta: propuesta para el año que viene (misma fecha del pico)
    const k = claveEvento(ep.term)?.clave || `tema:${fichas(ep.term).join(' ')}`;
    const p = propuestas.get(k) || { clave: k, tema: ep.term, ambito, episodios: [], trafico: 0 };
    p.episodios.push({ primera: ep.primera, pico: ep.pico, ultima: ep.ultima, trafico: ep.trafico });
    if (ep.trafico > p.trafico) { p.trafico = ep.trafico; p.tema = ep.term; p.pico = ep.pico; p.primera = ep.primera; }
    propuestas.set(k, p);
  }
  for (const a of Object.values(aprendidas)) enPauta.push({ ...a, dias_antes: Math.round((Date.parse(a.fecha_evento) - Date.parse(a.primera)) / 864e5) });
  const año = (f, n) => `${Number(f.slice(0, 4)) + n}${f.slice(4)}`;
  const lista = [...propuestas.values()].map((p) => {
    // Si es una cita del calendario (Black Friday, cambio de hora…), la próxima fecha sale de su regla
    const cita = citaDe(p.tema);
    let proxima = null; let aprox = false;
    if (cita) {
      for (let y = Number(p.pico.slice(0, 4)) + 1; y <= Number(p.pico.slice(0, 4)) + 4 && !proxima; y++) {
        const f = fechaYPrecision(cita, y);
        if (f && (!hoy || f.fecha >= hoy)) ({ fecha: proxima, aprox } = f);
      }
    }
    if (!proxima) { proxima = año(p.pico, 1); aprox = true; while (hoy && proxima < hoy) proxima = año(proxima, 1); }
    return { ...p, veces: p.episodios.length, proxima, aprox, cita: cita?.tema || null, dias_antes: Math.round((Date.parse(p.pico) - Date.parse(p.primera)) / 864e5) };
  }).sort((a, b) => b.trafico - a.trafico);
  return { episodios: eps.length, aprendidas, enPauta: enPauta.sort((a, b) => a.fecha_evento.localeCompare(b.fecha_evento)), propuestas: lista };
}
