// Google Trends España, página «Tendencias ahora» (trends.google.com/trending) con ventana de horas.
// La página lleva los datos embebidos (AF_initDataCallback ds:0): término, inicio, volumen, crecimiento,
// búsquedas relacionadas y categorías de Google. El RSS público solo da las 10 más recientes y no admite
// ventana, así que se usa únicamente para añadir titulares de prensa a las tendencias que coincidan.
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

// Ids de categoría de Google Trends (los de la propia página).
export const CATEGORIAS = { 1: "Coches y vehículos", 2: "Belleza y moda", 3: "Negocios y finanzas", 4: "Entretenimiento", 5: "Comida y bebida", 6: "Videojuegos", 7: "Salud", 8: "Aficiones y ocio", 9: "Empleo y educación", 10: "Ley y gobierno", 11: "Otros", 13: "Mascotas y animales", 14: "Política", 15: "Ciencia", 16: "Compras", 17: "Deportes", 18: "Tecnología", 19: "Viajes y transporte", 20: "Clima" };
const DEPORTE = new Set([17]);
const ENTRETENIMIENTO = new Set([4, 6]);

const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
const texto = (xml, tag) => { const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)); return m ? decode(m[1].trim()) : ""; };
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const volumen = (n) => (n >= 1000 ? n.toLocaleString("es-ES") : String(n)) + "+";

/** Titulares del RSS (≈10 tendencias más recientes), indexados por término normalizado. */
async function noticiasRss(geo) {
  try {
    const res = await fetch(`https://trends.google.com/trending/rss?geo=${geo}`, { headers: { "user-agent": UA } });
    if (!res.ok) return new Map();
    const xml = await res.text();
    return new Map([...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => [norm(texto(it, "title")), [...it.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].map(([, n]) => ({ titulo: texto(n, "ht:news_item_title"), url: texto(n, "ht:news_item_url"), medio: texto(n, "ht:news_item_source") }))]));
  } catch { return new Map(); }
}

/** Tendencias activas en las últimas `horas` (4, 24, 48 o 168 en la interfaz; la página acepta otros valores, p. ej. 12). */
export async function trendsEspana(geo = "ES", horas = 12) {
  const res = await fetch(`https://trends.google.com/trending?geo=${geo}&hours=${horas}&hl=es`, { headers: { "user-agent": UA, "accept-language": "es-ES,es;q=0.9" } });
  if (!res.ok) throw new Error(`Google Trends ${res.status}`);
  const html = await res.text();
  const m = html.match(/AF_initDataCallback\(\{key: 'ds:0',[^]*?data:([^]*?), sideChannel: \{\}\}\);/);
  if (!m) throw new Error("Google Trends: no se encuentra el bloque de datos de la página");
  const items = JSON.parse(m[1])[1] || [];
  const rss = await noticiasRss(geo);
  const ahora = Date.now();
  return items.map((it) => {
    const inicio = new Date((it[3]?.[0] || 0) * 1000);
    const cats = it[10] || [];
    return {
      termino: it[0], trafico: volumen(it[6] || 0), traficoN: it[6] || 0, crecimiento: it[8] || 0,
      inicio: inicio.toISOString(), hace_h: Math.round((ahora - inicio.getTime()) / 36e5),
      relacionadas: (it[9] || []).filter((q) => norm(q) !== norm(it[0])).slice(0, 4),
      categorias: cats.map((c) => CATEGORIAS[c] || String(c)),
      categoria: cats.some((c) => DEPORTE.has(c)) ? "deportiva" : cats.some((c) => ENTRETENIMIENTO.has(c)) ? "entretenimiento" : "no_deportiva",
      noticias: rss.get(norm(it[0])) || [],
    };
  }).sort((a, b) => b.traficoN - a.traficoN || b.inicio.localeCompare(a.inicio));
}
