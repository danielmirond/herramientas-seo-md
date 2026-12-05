/**
 * Pauta semanal de directos (hoja «Planificación semanal de directos - Pauta»).
 *
 * Formato de la hoja: una fila de cabecera con «Tema | H. inicio directo | Hora evento |
 * Retransmisión | SECCION | … | Uuid | URL», filas de día («martes, 1 de diciembre») y
 * una fila por evento («LaLiga | Barcelona - Atlético», «F1 | GP Abu Dhabi | Qualy»).
 * Lo usa «Planificación de directos» para importar la hoja pegando sus celdas.
 */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA_RE = /^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo),?\s+(\d{1,2})\s+de\s+([a-zé]+)/i;

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** CSV (coma o punto y coma) o TSV (copiar celdas de Sheets) → filas. */
export function parseTable(text) {
  const t = String(text ?? '').replace(/^﻿/, '');
  const first = t.split('\n').find((l) => l.trim()) || '';
  const sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}

/** Año más cercano a la fecha de referencia para «1 de diciembre». */
function fechaCercana(dia, mes, ref) {
  const r = new Date(ref);
  let best = null;
  for (const y of [r.getUTCFullYear() - 1, r.getUTCFullYear(), r.getUTCFullYear() + 1]) {
    const d = Date.UTC(y, mes, dia);
    if (best == null || Math.abs(d - r) < Math.abs(best - r)) best = d;
  }
  return new Date(best).toISOString().slice(0, 10);
}

/**
 * Lee la pauta. `plataformas` traduce el texto de «Retransmisión» a la red de afiliación
 * ({ dazn: 'dazn', movistar: 'movistar' }, sin acentos ni mayúsculas, por prefijo).
 */
export function parsePauta(text, { plataformas = {}, ref = Date.now(), todos = false } = {}) {
  const rows = parseTable(text);
  const hi = rows.findIndex((r) => r.some((c) => norm(c) === 'tema'));
  if (hi < 0) return { eventos: [], error: 'No encuentro la fila de cabecera con «Tema».' };
  const head = rows[hi].map(norm);
  const col = (...names) => head.findIndex((c) => names.some((n) => c.startsWith(n)));
  const C = { tema: col('tema'), inicio: col('h. inicio', 'hora inicio', 'inicio'), hora: col('hora evento'), tv: col('retransmision'), seccion: col('seccion'), horas: col('horas'), uuid: col('uuid'), url: col('url') };
  const eventos = []; let dia = null;
  for (const r of rows.slice(hi + 1)) {
    const tema = (r[C.tema] || '').trim();
    if (!tema) continue;
    const md = norm(tema).match(DIA_RE);
    if (md) { const mes = MESES.indexOf(md[2]); if (mes >= 0) dia = fechaCercana(Number(md[1]), mes, ref); continue; }
    if (!dia || /^total/i.test(norm(tema))) continue;
    let tv = (r[C.tv] || '').trim();
    if (!todos && (/^actualidad/.test(norm(tema)) || norm(tv) === 'pauta')) continue;
    if (norm(tv) === 'pauta') tv = '';
    const red = Object.entries(plataformas).find(([k]) => norm(tv).startsWith(norm(k)))?.[1] || null;
    const url = C.url >= 0 ? (r[C.url] || '').trim() : '';
    const uuid = C.uuid >= 0 ? (r[C.uuid] || '').trim() : '';
    eventos.push({
      id: `${dia}-${norm(tema).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
      fecha: dia, tema, inicio: r[C.inicio] || '', hora: C.hora >= 0 ? r[C.hora] || '' : '',
      horas: C.horas >= 0 ? r[C.horas] || '' : '',
      retransmision: tv, red, seccion: C.seccion >= 0 ? r[C.seccion] || '' : '',
      url: /^https?:\/\//.test(url) ? url : '', uuid: /^\d{6,}$/.test(uuid) ? uuid : (url.match(/\/(\d{9,})\//)?.[1] || ''),
    });
  }
  // Mismo evento repetido (p. ej. pegado dos veces): el último manda
  const unicos = [...new Map(eventos.map((e) => [e.id, e])).values()];
  return { eventos: unicos, error: unicos.length ? null : 'No hay eventos en la pauta.' };
}
