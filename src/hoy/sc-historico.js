/**
 * Histórico de tráfico orgánico de Search Console para saber CUÁNDO interesa un tema.
 *
 * Search Console guarda 16 meses. Este módulo:
 *  - rellena hacia atrás esos 16 meses, unos pocos días por ejecución (la función
 *    programada tiene ~25 s), y después guarda cada día nuevo;
 *  - guarda por mes («sc:AAAA-MM» → { dias: { DD: [[consulta, clics, impresiones], …] } }),
 *    con las 400 consultas con más clics de cada día;
 *  - responde «¿cuándo interesa X?»: serie diaria de clics de las consultas que contienen
 *    todas las palabras de X, con el día en que empieza a subir y el pico.
 */
import { sumarDias } from '../planificacion/modelo.js';
import { norm } from '../pauta.js';
import { fichas } from './motor.js';
import { consultaSC } from './fuentes.js';

const MESES_SC = 16;
const FILAS_DIA = 400;
const mesDe = (f) => f.slice(0, 7);

/** Primer día disponible en Search Console (16 meses atrás). */
export const inicioSC = (hoy) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - MESES_SC); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); };

async function guardarDia(store, dia, filas) {
  const key = `sc:${mesDe(dia)}`;
  const m = (await store.get(key)) || { dias: {} };
  m.dias[dia.slice(8)] = filas.slice(0, FILAS_DIA).map((r) => [r.keys[0], r.clicks, r.impressions]);
  await store.set(key, m);
}

/**
 * Una tanda: primero los 3 últimos días (Search Console los va completando) y después
 * rellena hacia atrás hasta 16 meses. Devuelve el estado del relleno.
 */
export async function tandaSC(store, { hoy, presupuestoMs = 20000, consulta = consultaSC, ahora = Date.now } = {}) {
  const t0 = ahora();
  const st = (await store.get('sc_estado')) || { mas_antiguo: null, recientes: null, dias: 0 };
  const limite = inicioSC(hoy);
  const hechos = [];
  // Recientes: una vez cada 6 horas
  if (!st.recientes || ahora() - Date.parse(st.recientes) > 6 * 3600e3) {
    for (let k = 1; k <= 3; k++) {
      const d = sumarDias(hoy, -k);
      await guardarDia(store, d, await consulta({ startDate: d, endDate: d }));
      hechos.push(d);
    }
    st.recientes = new Date(ahora()).toISOString();
    if (!st.mas_antiguo) st.mas_antiguo = sumarDias(hoy, -3);
  }
  // Hacia atrás
  while (st.mas_antiguo > limite && ahora() - t0 < presupuestoMs) {
    const d = sumarDias(st.mas_antiguo, -1);
    await guardarDia(store, d, await consulta({ startDate: d, endDate: d }));
    st.mas_antiguo = d; st.dias++; hechos.push(d);
  }
  st.completo = st.mas_antiguo <= limite;
  await store.set('sc_estado', st);
  return { ...st, hechos };
}

/** Serie diaria de clics de las consultas que contienen todas las palabras del tema. */
export async function serieSC(store, tema, { desde, hasta }) {
  const ws = fichas(tema);
  if (!ws.length) return { tema, serie: [], consultas: [] };
  const meses = [];
  for (let m = mesDe(desde); m <= mesDe(hasta);) { meses.push(m); const [y, mm] = m.split('-').map(Number); m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; }
  const datos = await Promise.all(meses.map((m) => store.get(`sc:${m}`)));
  const serie = []; const porConsulta = new Map();
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const dias = datos[meses.indexOf(mesDe(f))]?.dias || {};
    const filas = dias[f.slice(8)];
    if (!filas) { serie.push({ fecha: f, clics: null }); continue; }
    let clics = 0;
    for (const [q, c] of filas) {
      const fq = fichas(q);
      if (ws.every((w) => fq.includes(w) || norm(q).includes(w))) { clics += c; porConsulta.set(q, (porConsulta.get(q) || 0) + c); }
    }
    serie.push({ fecha: f, clics });
  }
  return { tema, serie, consultas: [...porConsulta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10) };
}

/**
 * Momento de interés de una serie: pico, y día en que empieza a subir (primer día de la
 * racha que lleva al pico por encima del 20 % del pico y del doble de la base).
 */
export function momento(serie) {
  const con = serie.filter((x) => x.clics != null);
  if (!con.length) return null;
  const pico = con.reduce((a, b) => (b.clics > a.clics ? b : a));
  if (!pico.clics) return null;
  const orden = [...con].sort((a, b) => a.clics - b.clics);
  const base = orden[Math.floor(orden.length * 0.3)]?.clics || 0;
  const umbral = Math.max(pico.clics * 0.2, base * 2, 5);
  let i = con.indexOf(pico);
  while (i > 0 && con[i - 1].clics >= umbral) i--;
  let j = con.indexOf(pico);
  while (j < con.length - 1 && con[j + 1].clics >= umbral) j++;
  const total = con.reduce((s, x) => s + x.clics, 0);
  return { pico: pico.fecha, clics_pico: pico.clics, empieza: con[i].fecha, termina: con[j].fecha, dias_antes: Math.round((Date.parse(pico.fecha) - Date.parse(con[i].fecha)) / 864e5), total, base };
}

/** Momento del año pasado alrededor de una fecha (−30 … +7 días). */
export async function momentoAlrededor(store, tema, fecha) {
  const s = await serieSC(store, tema, { desde: sumarDias(fecha, -30), hasta: sumarDias(fecha, 7) });
  const m = momento(s.serie);
  return m ? { ...m, dias_antes_evento: Math.round((Date.parse(fecha) - Date.parse(m.empieza)) / 864e5), consultas: s.consultas.slice(0, 3) } : null;
}
