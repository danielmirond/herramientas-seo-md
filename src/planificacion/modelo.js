/**
 * Planificación semanal de directos: modelo y reglas (sin E/S).
 * Sustituye a la hoja «Planificación semanal de directos - Pauta».
 */
import { parsePauta, norm } from '../pauta.js';

export { norm };

export const ESTADOS = {
  pendiente: { label: 'Pendiente de confirmación', clase: 'pend' },
  no_planificado: { label: 'No planificado anteriormente', clase: 'nopl' },
  confirmado: { label: 'Confirmado', clase: 'conf' },
  historico: { label: 'Histórico (sin estado en la hoja)', clase: 'hist' },
};

/** Id con el mes delante (AAAAMM…): permite saber en qué mes está guardado sin buscar. */
export const nuevoId = (fecha) => `${String(fecha || '').slice(0, 7).replace('-', '') || '000000'}${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 7)}`;
export const mesDeId = (id) => (/^\d{6}/.test(id) ? `${id.slice(0, 4)}-${id.slice(4, 6)}` : null);
export const mesDe = (fecha) => String(fecha).slice(0, 7);
export function mesesEntre(desde, hasta) {
  const out = []; let [y, m] = mesDe(desde).split('-').map(Number); const [y2, m2] = mesDe(hasta).split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) { out.push(`${y}-${pad(m)}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}

export const RETRANSMISIONES = ['Movistar', 'DAZN', 'TVE / TDP', 'Esport3', 'Gol', 'Max', 'Eurosport', 'Prime Video', 'Netflix', 'Abierto (otros)'];
export const COMPETICIONES = ['Actualidad', 'LaLiga', 'Segunda División', 'Primera Federación', 'Copa del Rey', 'Champions League', 'Europa League', 'Conference League', 'Premier', 'Selección', 'Liga F', 'Euroliga', 'ACB', 'Balonmano', 'Fútbol sala', 'F1', 'MotoGP', 'Tenis', 'Ciclismo', 'Running', 'Sorteo', 'Otros'];
// Plataformas cuyos directos deben llevar enlace de afiliación (enlaza con la pestaña Afiliación)
const pad = (x) => String(x).padStart(2, '0');
export const CON_AFILIACION = ['movistar', 'dazn'];

const H = 3600e3;
export const isoDia = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const sumarDias = (f, n) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return isoDia(d); };

/** Hoy en Madrid (AAAA-MM-DD). */
export const hoy = (t = Date.now(), tz = 'Europe/Madrid') => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));

/** Inicio de la semana que contiene `f`. `inicio` = día en que arranca (0 domingo … 2 martes, como la hoja). */
export function inicioSemana(f, inicio = 2) {
  const d = new Date(`${f}T12:00:00Z`);
  return sumarDias(f, -((d.getUTCDay() - inicio + 7) % 7));
}
export const diasSemana = (ini) => Array.from({ length: 7 }, (_, i) => sumarDias(ini, i));
export const nombreSemana = (ini) => { const [a, b] = [ini, sumarDias(ini, 6)].map((f) => f.split('-').map(Number)); return `${a[2]}/${a[1]} - ${b[2]}/${b[1]}`; };

/** «18:30» → minutos; «9:00 - 21:00» → [540, 1260]. */
export function minutos(s) {
  const m = String(s || '').match(/(\d{1,2})[:.h](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export function rango(s) {
  const ms = [...String(s || '').matchAll(/(\d{1,2})[:.h](\d{2})/g)].map((m) => Number(m[1]) * 60 + Number(m[2]));
  return ms.length >= 2 ? [ms[0], ms[1]] : null;
}

/**
 * Horas de cobertura de un directo. Si no se han puesto a mano:
 *  - franja «9:00 - 21:00» → su duración;
 *  - si no, desde el inicio del directo hasta el evento + la duración típica del evento.
 */
export function horasEstimadas(ev, duracion = 2) {
  const manual = Number(String(ev.horas ?? '').replace(',', '.'));
  if (ev.horas !== '' && ev.horas != null && Number.isFinite(manual)) return { horas: manual, estimada: false };
  const r = rango(ev.inicio);
  if (r) return { horas: Math.max(0, (r[1] - r[0]) / 60), estimada: true };
  const ini = minutos(ev.inicio); const evt = minutos(ev.hora);
  if (ini == null) return { horas: null, estimada: true };
  const previa = evt != null && evt >= ini ? (evt - ini) / 60 : 0;
  return { horas: Math.round((previa + duracionTipica(ev, duracion)) * 4) / 4, estimada: true };
}

export function duracionTipica(ev, def = 2) {
  const t = norm(ev.tema);
  if (/practice|libres|qualy|clasificacion|sorteo|rueda de prensa/.test(t)) return 1.25;
  if (/carrera|^f1|motogp/.test(t)) return 2;
  if (/euroliga|acb|baloncesto|balonmano|futbol sala/.test(t)) return 2;
  if (/tenis/.test(t)) return 3;
  return def;
}

export const requiereAfiliacion = (ev) => CON_AFILIACION.some((p) => norm(ev.retransmision).startsWith(p));

/** Valida y normaliza el formulario de un directo. */
export function desdeFormulario(f, { user = 'web', existente = null } = {}) {
  const g = (k) => String(f.get?.(k) ?? f[k] ?? '').trim();
  const errores = [];
  const fecha = g('fecha');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errores.push('Indica la fecha.');
  const comp = g('competicion'); const partido = g('partido');
  const tema = g('tema') || [comp, partido].filter(Boolean).join(' | ');
  if (!tema) errores.push('Indica el tema (competición y partido o evento).');
  const inicio = g('inicio');
  if (inicio && minutos(inicio) == null) errores.push('La hora de inicio del directo debe ser tipo 18:30 (o una franja 9:00 - 21:00).');
  const hora = g('hora');
  if (hora && minutos(hora) == null) errores.push('La hora del evento debe ser tipo 19:00.');
  const horas = g('horas').replace(',', '.');
  if (horas && !Number.isFinite(Number(horas))) errores.push('Las horas deben ser un número (p. ej. 2,5).');
  const url = g('url');
  if (url && !/^https?:\/\//.test(url)) errores.push('La URL debe empezar por https://');
  const estado = ESTADOS[g('estado')] ? g('estado') : 'pendiente';
  const ev = {
    id: existente && mesDeId(existente.id) === mesDe(fecha) ? existente.id : nuevoId(fecha),
    fecha, tema, inicio, hora, retransmision: g('retransmision'), seccion: g('seccion'),
    horas, uuid: g('uuid') || (url.match(/\/(\d{9,})\//)?.[1] ?? ''), url, estado, notas: g('notas'),
    creado: existente?.creado || new Date().toISOString(), creado_por: existente?.creado_por || user,
    actualizado: new Date().toISOString(), actualizado_por: user,
  };
  return { ev, errores };
}

/** Importa filas pegadas desde la hoja (copiar celdas) o un CSV. */
export function importar(texto, { user = 'importación', ref = Date.now(), estado = 'confirmado' } = {}) {
  const { eventos, error } = parsePauta(texto, { ref, todos: true });
  const now = new Date().toISOString();
  return {
    error,
    eventos: eventos.map((e, i) => ({
      id: nuevoId(e.fecha),
      fecha: e.fecha, tema: e.tema, inicio: e.inicio, hora: e.hora, retransmision: e.retransmision,
      seccion: e.seccion, horas: e.horas, uuid: e.uuid, url: e.url, estado, notas: '',
      creado: now, creado_por: user, actualizado: now, actualizado_por: user,
    })),
  };
}

/** Clave para detectar duplicados al importar (mismo día, mismo tema). */
export const clave = (e) => `${e.fecha}|${norm(e.tema).replace(/[^a-z0-9]+/g, '')}`;

/** Orden de la hoja: Actualidad primero, después por hora de inicio. */
export function ordenar(a, b) {
  return a.fecha.localeCompare(b.fecha)
    || (/^actualidad/i.test(b.tema) - /^actualidad/i.test(a.tema))
    || (minutos(a.inicio) ?? 9999) - (minutos(b.inicio) ?? 9999)
    || a.tema.localeCompare(b.tema, 'es');
}

/** ¿Está en directo ahora? (desde el inicio hasta el fin estimado) */
export function enCurso(ev, ahora = Date.now(), tz = 'Europe/Madrid') {
  if (ev.fecha !== hoy(ahora, tz)) return false;
  const local = new Date(new Date(ahora).toLocaleString('en-US', { timeZone: tz }));
  const m = local.getHours() * 60 + local.getMinutes();
  const r = rango(ev.inicio);
  if (r) return m >= r[0] && m < r[1];
  const ini = minutos(ev.inicio); if (ini == null) return false;
  const { horas } = horasEstimadas(ev);
  return m >= ini && m < ini + (horas || 2) * 60;
}

/** Resumen de una semana. */
export function resumen(eventos, ahora = Date.now()) {
  const evs = eventos.filter((e) => !/^actualidad/i.test(e.tema));
  const total = eventos.reduce((s, e) => s + (horasEstimadas(e).horas || 0), 0);
  const porTv = {};
  for (const e of evs) { const k = e.retransmision || 'Sin retransmisión'; porTv[k] = (porTv[k] || 0) + 1; }
  const hoyF = hoy(ahora);
  return {
    directos: evs.length,
    horas: Math.round(total * 10) / 10,
    estimadas: eventos.some((e) => horasEstimadas(e).estimada),
    por_estado: Object.fromEntries(Object.keys(ESTADOS).map((k) => [k, evs.filter((e) => e.estado === k).length])),
    total_filas: eventos.length,
    por_tv: Object.entries(porTv).sort((a, b) => b[1] - a[1]),
    sin_responsable: evs.filter((e) => !e.seccion).length,
    sin_url: evs.filter((e) => !e.url && e.fecha <= hoyF && e.fecha >= sumarDias(hoyF, -14)).length,
    con_afiliacion: evs.filter(requiereAfiliacion).length,
  };
}

/** CSV con las columnas de la hoja (para Excel en español: separado por «;»). */
export function aCsv(eventos) {
  const q = (v) => (/[;"\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ''));
  const head = ['Fecha', 'Tema', 'H. inicio directo', 'Hora evento', 'Retransmisión', 'SECCION', 'Horas', 'Uuid', 'URL', 'Estado', 'Notas'];
  return [head, ...eventos.map((e) => [e.fecha, e.tema, e.inicio, e.hora, e.retransmision, e.seccion, String(horasEstimadas(e).horas ?? '').replace('.', ','), e.uuid, e.url, ESTADOS[e.estado]?.label || e.estado, e.notas])]
    .map((r) => r.map(q).join(';')).join('\r\n');
}

/** Calendario .ics de la semana (para Outlook / Teams). */
export function aIcs(eventos, { nombre = 'Directos MD', tz = 'Europe/Madrid' } = {}) {
  const esc = (s) => String(s ?? '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const dt = (f, min) => `${f.replace(/-/g, '')}T${pad(Math.floor(min / 60) % 24)}${pad(min % 60)}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MD SEO//Planificacion directos//ES', `X-WR-CALNAME:${esc(nombre)}`];
  for (const e of eventos) {
    const r = rango(e.inicio); const ini = r ? r[0] : minutos(e.inicio);
    if (ini == null) continue;
    const fin = r ? r[1] : ini + Math.round((horasEstimadas(e).horas || 2) * 60);
    lines.push('BEGIN:VEVENT', `UID:${e.id}@directos-md`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;TZID=${tz}:${dt(e.fecha, ini)}`, `DTEND;TZID=${tz}:${dt(e.fecha, Math.min(fin, 23 * 60 + 59))}`,
      `SUMMARY:${esc(`Directo · ${e.tema}`)}`,
      `DESCRIPTION:${esc([e.hora && `Evento: ${e.hora}`, e.retransmision && `TV: ${e.retransmision}`, e.seccion && `Responsable: ${e.seccion}`, e.url].filter(Boolean).join('\n'))}`,
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
