// Cruce de tendencias con piezas de MD. Lógica pura (sin red) para poder probarla.
//
// Una tendencia «casa» con una pieza cuando todas las palabras del término (sin artículos ni preposiciones) están
// entre las palabras del slug, del titular o de las keywords de la pieza, admitiendo plural/singular. Se compara
// por palabras completas, no por subcadena: «tren» no casa con «entrenador» ni «marca» con «dinamarca».
// Si el término no casa, se prueba con cada búsqueda relacionada de Google (p. ej. «barça alineación» → «once barça»).

export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const STOP = new Set(["de", "del", "la", "el", "los", "las", "y", "e", "o", "u", "en", "a", "al", "vs", "con", "por", "para", "hoy", "que", "un", "una", "unos", "unas", "the", "of", "lo", "su", "sus", "se", "es", "ayer", "manana", "directo", "vivo", "online", "ver", "horario", "resultado", "partido"]);
const STOP_ETIQUETA = new Set(["de", "del", "la", "el", "los", "las", "y", "e", "o", "en", "a", "al", "vs", "con", "por", "para", "que", "un", "una"]);

/** Palabras significativas de un texto: minúsculas, sin acentos, sin palabras vacías, de 3+ letras (o números). */
export const palabras = (s) => norm(s).split(/[^a-z0-9]+/).filter((p) => p && !STOP.has(p) && (p.length >= 3 || /^\d+$/.test(p)));

/** Conjunto de palabras de una pieza: slug de la URL (sin fecha, id ni sufijos) + titular + keywords. */
export function palabrasPieza(pieza) {
  let slug = "";
  try { slug = new URL(pieza.url).pathname.split("/").pop().replace(/\.html?$/, "").replace(/-(smd|dct|mdd?)$/, ""); } catch { slug = pieza.url || ""; }
  const todo = [slug.replace(/-/g, " "), pieza.titulo || "", pieza.keywords || ""].join(" ");
  return new Set(norm(todo).split(/[^a-z0-9]+/).filter(Boolean));
}

const esta = (set, p) => set.has(p) || set.has(p + "s") || set.has(p + "es") || (p.endsWith("es") && set.has(p.slice(0, -2))) || (p.endsWith("s") && set.has(p.slice(0, -1)));

/** ¿Todas las palabras de `frase` están en el conjunto de la pieza? */
export const casa = (frase, set) => { const ps = palabras(frase); return ps.length > 0 && ps.every((p) => esta(set, p)); };

/** Sección de una pieza por su ruta (p. ej. «horarios/futbol», «futbol/fc-barcelona», «actualidad»). */
export function seccion(url) {
  try { return new URL(url).pathname.split("/").filter(Boolean).filter((s) => !/^\d{8}$/.test(s)).slice(0, -1).filter((s) => !/^\d+$/.test(s)).join("/"); } catch { return ""; }
}

/** Puntuación de una pieza para una tendencia: la más reciente gana; las de horarios suman un poco (son las que más se enlazan). */
export function puntuar(pieza, ahora = Date.now()) {
  const horas = pieza.fecha ? (ahora - new Date(pieza.fecha).getTime()) / 36e5 : 48;
  return Math.max(0, 72 - horas) + (seccion(pieza.url).startsWith("horarios") ? 6 : 0);
}

/** Etiqueta corta para el módulo: el término con mayúscula inicial en cada palabra (salvo artículos), 4 palabras como mucho,
 * sin artículo ni preposición colgando al final («Selección de fútbol de España» → «Selección de Fútbol»). */
export function etiqueta(termino) {
  const ps = String(termino || "").trim().split(/\s+/).slice(0, 4);
  while (ps.length > 1 && STOP_ETIQUETA.has(norm(ps[ps.length - 1]))) ps.pop();
  const cap = (w) => w.split("-").map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join("-");
  return ps.map((p, i) => (i && STOP_ETIQUETA.has(norm(p)) ? p.toLowerCase() : cap(p))).join(" ");
}

/**
 * Para cada tendencia, la mejor pieza de MD y hasta dos alternativas.
 * tendencias: [{termino, relacionadas?, ...}]   piezas: [{url, titulo, fecha, keywords}]
 */
export function emparejar(tendencias, piezas, { ahora = Date.now() } = {}) {
  const indexadas = piezas.map((p) => ({ p, set: palabrasPieza(p), puntos: puntuar(p, ahora) }));
  return tendencias.map((t) => {
    let via = null, candidatas = [];
    for (const [frase, tipo] of [[t.termino, "termino"], ...(t.relacionadas || []).map((r) => [r, "relacionada"])]) {
      candidatas = indexadas.filter((x) => casa(frase, x.set));
      if (candidatas.length) { via = tipo === "termino" ? "termino" : `relacionada: ${frase}`; break; }
    }
    candidatas.sort((a, b) => b.puntos - a.puntos);
    const [mejor, ...resto] = candidatas.map((x) => x.p);
    return { ...t, etiqueta: etiqueta(t.termino), pieza: mejor || null, alternativas: resto.slice(0, 2), via };
  });
}

/** ¿La tendencia ya está en el módulo? Casa si el texto de una entrada está dentro del término (o al revés) o si su URL casa con el término. */
export function enCabecera(t, cabecera) {
  const pt = palabras(t.termino);
  if (!pt.length) return null;
  const setT = new Set(pt);
  for (const c of cabecera || []) {
    const pc = palabras(c.texto);
    if (pc.length && (pc.every((p) => esta(setT, p)) || pt.every((p) => esta(new Set(pc), p)))) return c;
    if (c.url && casa(t.termino, palabrasPieza({ url: c.url }))) return c;
  }
  return null;
}
