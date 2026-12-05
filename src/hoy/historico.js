/**
 * Histórico de «Hoy interesa» para anticiparse.
 *
 *  - Fotos: cada hora se guarda qué temas eran candidatos (puntos y fuentes), lo que había
 *    en Google Trends y en Search Console. Clave «foto:AAAA-MM-DD».
 *  - Selección: lo que el equipo eligió cada día (clave «dia:AAAA-MM-DD», ya existente).
 *  - Anticipar: cruza lo anterior y la pauta de directos (desde agosto de 2022) para ver qué
 *    se repite en estas fechas cada año, qué está planificado y qué no.
 */
import { norm } from '../pauta.js';
import { sumarDias } from '../planificacion/modelo.js';
import { fichas, candidatosCalendario } from './motor.js';

const H2 = (n) => String(n).padStart(2, '0');

/** Guarda la foto de esta hora (los 30 mejores candidatos y las fuentes en bruto, resumidas). */
export async function guardarFoto(store, r, { hora }) {
  const key = `foto:${r.dia}`;
  const f = (await store.get(key)) || { dia: r.dia, horas: {}, trends: {}, organico: {} };
  f.x ||= {};
  f.horas[H2(hora)] = r.candidatos.slice(0, 30).map((c) => ({ e: c.etiqueta, p: c.puntos, f: c.fuentes, md: c.md ? 1 : 0 }));
  for (const t of r.fuentes?.trends || []) f.trends[t.titulo] = Math.max(f.trends[t.titulo] || 0, t.trafico || 0);
  for (const q of r.fuentes?.organico || []) f.organico[q.consulta] = Math.max(f.organico[q.consulta] || 0, q.clics || 0);
  for (const t of r.fuentes?.x || []) f.x[t.nombre] = Math.max(f.x[t.nombre] || 0, t.posts || 51 - t.posicion);
  await store.set(key, f);
  return f;
}

/** Resumen de un día guardado: temas con su mejor puntuación y cuántas horas estuvieron arriba. */
export function resumenFoto(f, sel) {
  const temas = new Map();
  for (const lista of Object.values(f?.horas || {})) {
    for (const c of lista) {
      const t = temas.get(c.e) || { etiqueta: c.e, max: 0, horas: 0, fuentes: new Set() };
      t.max = Math.max(t.max, c.p); t.horas++; c.f.forEach((x) => t.fuentes.add(x));
      temas.set(c.e, t);
    }
  }
  for (const e of sel?.elegidos || []) {
    const t = temas.get(e.etiqueta) || { etiqueta: e.etiqueta, max: 0, horas: 0, fuentes: new Set(e.fuentes || []) };
    t.elegido = true; temas.set(e.etiqueta, t);
  }
  return [...temas.values()].map((t) => ({ ...t, fuentes: [...t.fuentes] }))
    .sort((a, b) => (b.elegido - a.elegido) || b.max - a.max || b.horas - a.horas);
}

/* ------------------------------- Eventos que vuelven ------------------------------- */

const COMP = [[/laliga( ea sports| santander| hypermotion| smartbank)?$/, 'laliga'], [/^premier league$/, 'premier'], [/^formula 1$/, 'f1'], [/^primera rfef$/, 'primera federacion'], [/^liga endesa$/, 'acb']];
const SES = /\b(qualy|practice ?\d?|fp\d|free practice|libres ?\d?|carrera|sprint( race)?|clasificacion|warm ?up|etapa \d+|jornada \d+|ida|vuelta(?! (a )?espana)|previa)\b/g;

/**
 * Clave estable de un evento para reconocerlo de un año a otro:
 *  - partido: los dos equipos, en orden alfabético (el Clásico es el Clásico se juegue donde se juegue);
 *  - resto: competición + nombre del evento sin sesión ni año («f1 gp abu dhabi», «sorteo copa del rey»).
 */
export function claveEvento(tema) {
  const partes = String(tema).split('|').map((s) => norm(s).replace(/\(.*?\)/g, '').replace(/\b20\d\d\b/g, '').trim()).filter(Boolean);
  if (!partes.length) return null;
  let comp = partes[0];
  for (const [re, v] of COMP) if (re.test(comp)) comp = v;
  const partido = partes.slice(1).find((p) => /\s[-–]\s/.test(p));
  if (partido) {
    const lados = partido.split(/\s*[-–]\s*/).map((l) => fichas(l).join(' ')).filter(Boolean);
    return lados.length === 2 ? { clave: `partido:${lados.sort().join(' | ')}`, tipo: 'partido' } : null;
  }
  const nombre = [comp, ...partes.slice(1)].join(' ').replace(SES, ' ').replace(/[-–/:,.?!]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(actualidad|generico de actualidad|tv|mercado de fichajes)$/.test(nombre) || /multi ?futbol|multi fase|^total/.test(nombre) || nombre.length < 4) return null;
  return { clave: `evento:${nombre}`, tipo: 'evento' };
}

// Día del año «sin 29 de febrero» (0 = 1 de enero, 59 = 1 de marzo), para comparar años bisiestos y no
const bisiesto = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const diaDelAño = (f) => { const [y, m, d] = f.split('-').map(Number); const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5); return bisiesto(y) && n >= 59 ? n - 1 : n; };
const fechaDelDia = (y, n) => new Date(Date.UTC(y, 0, 1) + (bisiesto(y) && n >= 59 ? n + 1 : n) * 864e5).toISOString().slice(0, 10);

/**
 * Qué vuelve en las próximas semanas.
 * @param pauta    instancia de Pauta (lee por rangos de fechas)
 * @param leerDia  (dia) -> { foto, sel } del histórico de «Hoy interesa»
 */
export async function anticipar({ pauta, leerDia, dia, dias = 14, años = 4, momentoSC = null, tendencias = {} }) {
  const fin = sumarDias(dia, dias);
  const actuales = await pauta.leer(dia, fin);
  const clavesActuales = new Map();
  for (const e of actuales) { const k = claveEvento(e.tema); if (k && !clavesActuales.has(k.clave)) clavesActuales.set(k.clave, e); }

  const vistos = new Map(); // clave -> {tipo, ejemplos[], años:Set, puntos}
  const pasado = [];
  for (let a = 1; a <= años; a++) {
    const desde = sumarDias(dia, -365 * a - Math.floor(a / 4) - 3);
    const hasta = sumarDias(fin, -365 * a - Math.floor(a / 4) + 3);
    const evs = await pauta.leer(desde, hasta);
    const pesos = new Map(candidatosCalendario(evs, { ahoraMin: -1 }).map((c) => [c.ref, c.puntos]));
    for (const e of evs) {
      const k = claveEvento(e.tema); if (!k) continue;
      const v = vistos.get(k.clave) || { clave: k.clave, tipo: k.tipo, ejemplos: [], años: new Set(), puntos: 0 };
      v.años.add(e.fecha.slice(0, 4)); v.puntos = Math.max(v.puntos, pesos.get(e.id) || 0);
      if (!v.ejemplos.some((x) => x.fecha.slice(0, 4) === e.fecha.slice(0, 4))) v.ejemplos.push({ fecha: e.fecha, tema: e.tema, retransmision: e.retransmision || '' });
      vistos.set(k.clave, v);
    }
    // Lo que se eligió / fue tendencia en estas fechas (cuando haya histórico de Hoy interesa)
    for (let d = 0; d <= dias; d += 1) {
      const f = sumarDias(dia, d - 365 * a - Math.floor(a / 4));
      const { foto, sel } = await leerDia(f);
      if (foto || sel?.elegidos?.length) pasado.push({ fecha: f, temas: resumenFoto(foto, sel).slice(0, 8) });
    }
  }

  const recurrentes = [...vistos.values()]
    .filter((v) => v.años.size >= 2 || (v.tipo === 'evento' && v.puntos >= 50))
    .map((v) => {
      let doys = v.ejemplos.map((x) => diaDelAño(x.fecha));
      if (Math.max(...doys) - Math.min(...doys) > 180) doys = doys.map((n) => (n < 180 ? n + 365 : n)); // fin/principio de año
      const medio = Math.round(doys.reduce((s, x) => s + x, 0) / doys.length) % 365;
      const y = Number(dia.slice(0, 4));
      let esperado = fechaDelDia(y, medio);
      if (esperado < sumarDias(dia, -3)) esperado = fechaDelDia(y + 1, medio);
      const plan = clavesActuales.get(v.clave) || null;
      return {
        clave: v.clave, tipo: v.tipo, nombre: v.ejemplos.sort((a, b) => b.fecha.localeCompare(a.fecha))[0].tema,
        años: [...v.años].sort(), veces: v.años.size, puntos: v.puntos, esperado,
        planificado: plan ? { fecha: plan.fecha, tema: plan.tema, id: plan.id } : null,
        ejemplos: v.ejemplos.sort((a, b) => b.fecha.localeCompare(a.fecha)),
      };
    })
    .sort((a, b) => (Boolean(a.planificado) - Boolean(b.planificado)) || b.veces - a.veces || b.puntos - a.puntos || a.esperado.localeCompare(b.esperado));
  // Los eventos (GP, sorteos, finales…) vuelven por fecha; que dos equipos coincidan el mismo día
  // otro año suele ser casualidad del calendario, así que van aparte y solo los que se repiten más.
  const eventos = recurrentes.filter((r) => r.tipo === 'evento').slice(0, 45);
  const partidos = recurrentes.filter((r) => r.tipo === 'partido').slice(0, 15);

  const proximos = candidatosCalendario(actuales, { ahoraMin: -1 })
    .map((c) => ({ ...c, fecha: actuales.find((e) => e.id === c.ref)?.fecha }))
    .sort((a, b) => b.puntos - a.puntos).slice(0, 25)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || b.puntos - a.puntos);

  const top = [...eventos, ...partidos];
  // Lo aprendido de otros años: cuántos días antes del evento empezó a ser tendencia
  const regs = Object.values(tendencias);
  for (const r of top) {
    const prev = regs.filter((e) => e.clave === r.clave && e.fecha_evento < dia).sort((a, b) => b.fecha_evento.localeCompare(a.fecha_evento))[0];
    if (prev) r.tendencia = { fecha_evento: prev.fecha_evento, primera: prev.primera, dias_antes: Math.round((Date.parse(prev.fecha_evento) - Date.parse(prev.primera)) / 864e5) };
  }
  const ya = regs.filter((e) => e.fecha_evento >= dia && e.ultima >= sumarDias(dia, -2)).sort((a, b) => a.fecha_evento.localeCompare(b.fecha_evento));
  // Cuándo empezó a interesar el año pasado (Search Console): se calcula para los 25 primeros
  if (momentoSC) {
    await Promise.all(top.slice(0, 25).map(async (r) => {
      const ej = r.ejemplos.find((x) => x.fecha < dia);
      if (!ej) return;
      const m = await momentoSC(temaDeClave(r.clave), ej.fecha).catch(() => null);
      if (m) r.sc = { ...m, referencia: ej.fecha, publicar_antes: sumarDias(r.planificado?.fecha || r.esperado, -Math.max(1, m.dias_antes_evento)) };
    }));
  }
  return { dia, hasta: fin, recurrentes: top, eventos, partidos, ya, proximos, pasado: pasado.sort((a, b) => b.fecha.localeCompare(a.fecha)) };
}

/** Palabras con las que buscar el evento en Search Console. */
export function temaDeClave(clave) {
  const [tipo, resto] = clave.split(/:(.*)/s);
  if (tipo === 'partido') return resto.replace(/\|/g, ' ');
  const sin = resto.replace(/^(laliga|premier|champions league|europa league|f1|motogp|tenis|ciclismo|acb|euroliga|segunda division|serie a|bundesliga)\s+/, (m) => (/^(f1|motogp)/.test(m) ? m : ''));
  return sin.split(' ').length >= 2 ? sin : resto;
}
