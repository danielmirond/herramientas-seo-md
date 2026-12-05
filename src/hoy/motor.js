/**
 * «Hoy interesa»: convierte las señales (Trends, Search Console, Marfeel, pauta de directos)
 * en candidatos con puntuación, y junta los que hablan de lo mismo.
 */
import { norm } from '../pauta.js';
import { minutos, rango, horasEstimadas } from '../planificacion/modelo.js';

export const FUENTES = {
  calendario: { label: 'Calendario', clase: 'cal' },
  trends: { label: 'Google Trends', clase: 'tr' },
  organico: { label: 'Search Console', clase: 'sc' },
  marfeel: { label: 'Marfeel', clase: 'mf' },
  x: { label: 'X', clase: 'xx' },
  proximas: { label: 'Próximas', clase: 'px' },
};

const VACIAS = new Set(['real', 'club', 'de', 'del', 'la', 'el', 'los', 'las', 'en', 'y', 'vs', 'contra', 'hoy', 'directo', 'partido', 'donde', 'ver', 'hora', 'que', 'como', 'futbol', 'cf', 'fc', 'cd', 'ud', 'sd', 'gp', 'gran', 'premio', 'sobre', 'para', 'por', 'con', 'una', 'uno', 'tras', 'ultima', 'hora', 'noticias', 'mundo', 'deportivo', 'qualy', 'practice', 'carrera', 'sprint', 'libres', 'clasificacion', 'final']);
const ALIAS = { barca: 'barcelona', atleti: 'atletico', madrid: 'madrid', 'man': 'manchester' };
export const fichas = (s) => [...new Set(norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VACIAS.has(w) && !/^(19|20)\d\d$/.test(w)).map((w) => ALIAS[w] || w))];

const log = (x, top) => Math.max(0, Math.min(100, (Math.log10(x + 1) / Math.log10(top)) * 100));

/* ------------------------------ Calendario (pauta) ------------------------------ */

const PESOS = [
  [/champions league(?! f)|final/, 90], [/seleccion|eurocopa|mundial|nations league|amistoso internacional/, 85],
  [/^laliga(?! f)|laliga ea|laliga santander/, 75], [/copa del rey|supercopa/, 70], [/f1|formula 1|motogp/, 60],
  [/premier|serie a|bundesliga|ligue 1|europa league|conference/, 50], [/euroliga|acb|liga endesa|nba/, 45],
  [/segunda|smartbank|hypermotion|primera federacion|liga f|femenin/, 35], [/tenis|roland|wimbledon|open|ciclismo|tour|vuelta|giro/, 45],
];
const GRANDES = /barcelona|barca|real madrid|atletico|athletic|sevilla|betis|valencia|real sociedad|villarreal|espanyol|girona|alonso|sainz|marquez|alcaraz|nadal/;
const SESION = (t) => (/carrera|final/.test(t) ? 1 : /qualy|clasificacion|sprint/.test(t) ? 0.75 : /practice|libres|fp\d|free practice/.test(t) ? 0.45 : 1);

/**
 * Directos de la pauta de hoy (y de madrugada) como candidatos. Lo que está a punto de
 * empezar o en juego puntúa más; lo ya terminado, menos.
 */
export function candidatosCalendario(eventos, { ahoraMin = 12 * 60 } = {}) {
  const out = [];
  for (const e of eventos) {
    if (/^actualidad|^tv \||^total/i.test(norm(e.tema))) continue;
    const t = norm(e.tema);
    const base = PESOS.find(([re]) => re.test(t))?.[1] ?? 40;
    let p = base * SESION(t) + (GRANDES.test(t) ? 15 : 0);
    const ini = rango(e.inicio)?.[0] ?? minutos(e.inicio) ?? minutos(e.hora);
    const fin = ini == null ? null : ini + (horasEstimadas(e).horas || 2) * 60;
    let cuando = 'hoy';
    if (ini != null) {
      if (ahoraMin >= ini && ahoraMin < fin) { p *= 1.15; cuando = 'en juego'; }
      else if (ahoraMin < ini) { const h = (ini - ahoraMin) / 60; p *= h <= 3 ? 1.1 : h <= 8 ? 1 : 0.85; cuando = `a las ${e.hora || e.inicio}`; }
      else { p *= 0.6; cuando = 'terminado'; }
    }
    const partes = e.tema.split('|').map((s) => s.trim());
    const etiqueta = partes.length > 1 ? partes.slice(1).join(' · ') : e.tema;
    const lados = (partes.slice(1).find((x) => /\s[-–]\s|\w-\w/.test(x)) || '').split(/\s*[-–]\s*/).map(fichas).filter((l) => l.length);
    out.push({ etiqueta, lados: lados.length >= 2 ? lados : null, fuente: 'calendario', puntos: Math.round(Math.min(90, p * 0.85)), detalle: `${partes[0]}${partes.length > 1 ? '' : ''} · ${cuando}${e.retransmision ? ` · ${e.retransmision}` : ''}`, url: e.url || null, ref: e.id });
  }
  return out;
}

/* ------------------------------------ Trends ----------------------------------- */

export function candidatosTrends(items) {
  return items.map((t) => {
    const md = t.noticias.find((n) => /mundodeportivo/i.test(n.url) || /mundo deportivo/i.test(n.fuente));
    return {
      etiqueta: t.titulo, fuente: 'trends', puntos: Math.round(Math.max(25, log(t.trafico, 2e6))),
      detalle: `${t.trafico ? `${t.trafico.toLocaleString('es-ES')}+ búsquedas` : 'en tendencia'}${t.noticias[0] ? ` · ${t.noticias[0].fuente}` : ''}`,
      url: md?.url || null, md: Boolean(md), noticias: t.noticias.slice(0, 3),
    };
  });
}

/* ---------------------------------- Orgánico ----------------------------------- */

export function candidatosOrganico(items) {
  return items.map((q) => ({
    etiqueta: q.consulta, fuente: 'organico',
    puntos: Math.round(Math.min(100, log(q.clics, 50000) * (q.crecimiento == null ? 1.2 : Math.min(1.6, 0.7 + q.crecimiento / 5)))),
    detalle: `${q.clics.toLocaleString('es-ES')} clics/día${q.crecimiento == null ? ' · nueva' : ` · ×${q.crecimiento.toFixed(1).replace('.', ',')}`}`,
    url: q.url, md: Boolean(q.url),
  }));
}

/** Tendencias de X: por volumen de posts si lo hay; si no, por la posición en la lista. */
export function candidatosX(items) {
  return items.map((t) => ({
    etiqueta: t.texto || t.nombre, fuente: 'x',
    puntos: Math.round(t.posts ? Math.max(20, log(t.posts, 1e6) * 0.9) : Math.max(20, 70 - t.posicion * 2)),
    detalle: `${t.nombre}${t.posts ? ` · ${t.posts.toLocaleString('es-ES')} posts` : ` · n.º ${t.posicion} en tendencias`}`,
    url: null, md: false,
  }));
}

export function candidatosMarfeel(items) {
  return items.map((m) => {
    const titulo = m.titulo || decodeURIComponent(String(m.url).split('/').pop() || '').replace(/\.html?$/, '').replace(/-/g, ' ');
    return { etiqueta: titulo, fuente: 'marfeel', puntos: Math.round(log(m.pv, 200000)), detalle: `${m.pv.toLocaleString('es-ES')} páginas vistas`, url: m.url || null, md: true };
  });
}

/* ------------------------------ Juntar y ordenar ------------------------------ */

function parecidos(a, b) {
  // Dos directos distintos de la pauta nunca son el mismo tema
  if (a.fuente === 'calendario' && b.fuente === 'calendario') return norm(a.etiqueta) === norm(b.etiqueta);
  const cal = a.fuente === 'calendario' ? a : b.fuente === 'calendario' ? b : null;
  if (cal) {
    const otro = cal === a ? b : a;
    // Partido: el otro tiene que nombrar a los dos equipos; evento (GP, sorteo…): todas sus palabras
    if (cal.lados) return cal.lados.every((l) => l.some((w) => otro.fichas.includes(w)));
    return cal.fichas.length > 0 && cal.fichas.every((w) => otro.fichas.includes(w));
  }
  const A = a.fichas; const B = b.fichas;
  if (!A.length || !B.length) return false;
  const comunes = A.filter((w) => B.includes(w));
  if (!comunes.length) return false;
  const corto = Math.min(A.length, B.length);
  return comunes.length / corto >= (corto <= 2 ? 0.5 : 0.6) || norm(a.etiqueta).includes(norm(b.etiqueta)) || norm(b.etiqueta).includes(norm(a.etiqueta));
}

/**
 * Junta las señales en candidatos. Puntuación: la mejor señal + 15 % del resto (máx. 15) + 8 por
 * cada fuente distinta adicional (que lo confirmen varias fuentes es lo que más pesa).
 */
export function combinar(señales, { descartados = [] } = {}) {
  const grupos = [];
  for (const s of señales.map((x) => ({ ...x, fichas: fichas(x.etiqueta) })).sort((a, b) => b.puntos - a.puntos)) {
    const g = grupos.find((gr) => gr.señales.some((o) => parecidos(o, s)));
    if (g) g.señales.push(s); else grupos.push({ señales: [s] });
  }
  const fuera = new Set(descartados.map((d) => norm(d)));
  return grupos.map((g) => {
    const ord = [...g.señales].sort((a, b) => b.puntos - a.puntos);
    const fuentes = [...new Set(ord.map((s) => s.fuente))];
    const puntos = Math.round(Math.min(100, ord[0].puntos + Math.min(15, ord.slice(1).reduce((t, s) => t + s.puntos * 0.15, 0)) + (fuentes.length - 1) * 8));
    // Etiqueta: la más corta de las que vienen de calendario o trends (suelen ser el «tema»)
    // Etiqueta: la del calendario (es el «tema»); si no hay, la más corta de Trends y, si no, de X
    const de = (f) => ord.filter((s) => s.fuente === f).sort((a, b) => a.etiqueta.length - b.etiqueta.length)[0];
    const etiqueta = (de('calendario') || de('trends') || de('x') || ord[0]).etiqueta;
    const url = ord.find((s) => s.url && /mundodeportivo\.com/.test(s.url))?.url || null;
    return { id: norm(etiqueta).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60), etiqueta, puntos, fuentes, señales: ord.map(({ fichas: _f, lados: _l, ...s }) => s), url, md: ord.some((s) => s.md) };
  }).filter((c) => !fuera.has(norm(c.etiqueta))).sort((a, b) => b.puntos - a.puntos);
}

/* ------------------------- Tendencias que apuntan al futuro ------------------------- */

/**
 * Si un candidato que no viene del calendario de hoy habla de un directo futuro de la pauta
 * (p. ej. «Lotería de Navidad» el 5 de diciembre), devuelve ese evento: el más cercano.
 * @param futuros  señales de candidatosCalendario() de los próximos días, con `fecha`
 */
export function eventoFuturo(c, futuros) {
  if (c.fuentes.includes('calendario')) return null;
  const tf = [...new Set(c.señales.flatMap((s) => fichas(s.etiqueta)))];
  const ce = fichas(c.etiqueta);
  const ok = futuros.filter((f) => {
    // Partido: tiene que nombrar a los dos equipos
    if (f.lados) return f.lados.every((l) => l.some((w) => tf.includes(w)));
    const ef = fichas(f.etiqueta);
    // Evento: todas sus palabras, o el tema entero (2+ palabras) está dentro del evento
    return ef.length > 0 && (ef.every((w) => tf.includes(w)) || (ce.length >= 2 && ce.every((w) => ef.includes(w))));
  });
  return ok.sort((a, b) => a.fecha.localeCompare(b.fecha))[0] || null;
}

/* --------------------------- ¿MD ya tiene pieza? (sitemap) --------------------------- */

const fichasPieza = (p) => (p._f ||= fichas(`${p.titulo} ${p.claves || ''} ${decodeURIComponent(String(p.url).split('/').pop() || '').replace(/[-_.]/g, ' ')}`));

/**
 * Piezas de MD que hablan de un tema. Partido («Barcelona - Celta»): tiene que nombrar a los
 * dos equipos; resto: todas las palabras del tema (máx. las 3 primeras). Las más recientes primero.
 */
export function buscarPiezas(piezas, tema, max = 3) {
  const t = String(tema).split('·')[0];
  const lados = t.split(/\s+[-–]\s+/).map(fichas).filter((l) => l.length);
  const ws = fichas(t).slice(0, 3);
  if (!ws.length) return [];
  const ok = lados.length === 2
    ? (fp) => lados.every((l) => l.some((w) => fp.includes(w)))
    : (fp) => ws.every((w) => fp.includes(w));
  return piezas.filter((p) => ok(fichasPieza(p))).slice(0, max).map(({ _f, ...p }) => p);
}

/** Añade a cada candidato las piezas de MD del sitemap; si las hay, MD «ya lo tiene». */
export function conPiezas(candidatos, piezas) {
  if (!piezas?.length) return candidatos;
  return candidatos.map((c) => {
    const ps = buscarPiezas(piezas, c.etiqueta);
    return ps.length ? { ...c, piezas: ps, md: true, url: c.url || ps[0].url } : c;
  });
}

/** Texto para pegar en Teams / el CMS: un tema por línea con su URL. */
export const textoSeleccion = (sel) => sel.map((s) => `${s.etiqueta} — ${s.url || 'FALTA URL'}`).join('\n');
/** HTML del bloque «Hoy interesa» (enlaces). */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const htmlSeleccion = (sel) => sel.map((s) => (s.url ? `<a href="${esc(s.url)}">${esc(s.etiqueta)}</a>` : esc(s.etiqueta))).join(' · ');
/** Solo URLs de mundodeportivo.com (o relativas del propio sitio). */
export const urlValida = (u) => { const t = String(u || '').trim(); return /^https?:\/\/([a-z0-9-]+\.)*mundodeportivo\.com\//i.test(t) ? t.slice(0, 500) : null; };
