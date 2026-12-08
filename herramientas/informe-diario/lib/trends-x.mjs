// Tendencias de X (Twitter) en España. X no da las tendencias sin cuenta de pago, así que se leen de webs públicas
// que las publican. Todas están detrás de Cloudflare y pueden rechazar (403) las peticiones desde servidores
// —trends24.in lo hace con los de Netlify—, así que se prueban varias, en este orden, y vale la primera que responde:
//   1. trends24.in         lista de España hora a hora (50 por hora, con el número de publicaciones cuando X lo da)
//   2. getdaytrends.com    lo mismo, con una página por cada hora hacia atrás
//   3. xtrends.iamrohit.in solo la lista del momento
// X no clasifica las tendencias: llegan sin categoría (deportiva, entretenimiento…), al contrario que las de Google.
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const CABECERAS = { "user-agent": UA, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "accept-language": "es-ES,es;q=0.9,en;q=0.8" };
const MIN = 10; // menos de 10 términos en la última lista = página incompleta o cambiada: se pasa a la siguiente fuente
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
const cuenta = (c, u) => (c ? Math.round(parseFloat(c.replace(",", "")) * (/m/i.test(u || "") ? 1e6 : /k/i.test(u || "") ? 1e3 : 1)) : 0);

/** Descarga una página; un segundo intento tras una pausa si falla (los bloqueos de Cloudflare a veces son puntuales). */
async function pagina(url, intentos = 2) {
  let error;
  for (let i = 0; i < intentos; i++) {
    if (i) await dormir(2500);
    try {
      const res = await fetch(url, { headers: CABECERAS });
      if (res.ok) return await res.text();
      error = new Error(`${new URL(url).host} ${res.status}`);
    } catch (e) { error = new Error(`${new URL(url).host}: ${e.message}`); }
  }
  throw error;
}

/** Listas por hora de trends24: [{ t: ms, lista: [{ termino, tuits }] }], de la más reciente a la más antigua. */
export function horasTrends24(html) {
  return [...html.matchAll(/<h3 class="?title"? data-timestamp="?([\d.]+)"?[^>]*>[^<]*<\/h3>\s*<ol[^>]*>([\s\S]*?)<\/ol>/g)].map(([, t, ol]) => ({
    t: Number(t) * 1000,
    lista: [...ol.matchAll(/<a [^>]*class="?trend-link"?[^>]*>([^<]+)<\/a>(?:\s*<span class="?tweet-count"? data-count="?(\d*)"?)?/g)].map(([, termino, c]) => ({ termino: decode(termino), tuits: Number(c) || 0 })),
  })).filter((h) => h.lista.length).sort((a, b) => b.t - a.t);
}

/** Lista de una página de getdaytrends: las tablas «trends» (15 visibles + 35 plegadas), en orden. */
export function listaGetdaytrends(html) {
  const tablas = [...html.matchAll(/<table[^>]*class="[^"]*\branking trends\b[^"]*"[^>]*>([\s\S]*?)<\/table>/g)].map((m) => m[1]).join("");
  const vistos = new Set();
  return [...tablas.matchAll(/<a [^>]*href="\/spain\/trend\/[^"]*"[^>]*>([^<]+)<\/a>(?:\s*<div class="desc">\s*<span[^>]*>([\d.,]+)\s*([KM])? tweets)?/g)]
    .map(([, termino, c, u]) => ({ termino: decode(termino), tuits: cuenta(c, u) }))
    .filter((x) => !vistos.has(x.termino.toLowerCase()) && vistos.add(x.termino.toLowerCase()));
}

/** Lista del momento de xtrends.iamrohit.in. */
export function listaXtrends(html) {
  const tabla = (html.match(/<table[^>]*id="twitter-trends"[^>]*>([\s\S]*?)<\/table>/) || [])[1] || "";
  return [...tabla.matchAll(/<a ([^>]*class='tweet'[^>]*)>([^<]+)<\/a>/gi)].map(([, atributos, termino]) => {
    const [, c, u] = atributos.match(/tweetCount='([\d.,]+)\s*([km])?/i) || [];
    return { termino: decode(termino), tuits: cuenta(c, u) };
  });
}

// Cada fuente devuelve listas por hora, de la más reciente a la más antigua: [{ t, lista }].
export const FUENTES = [
  { nombre: "trends24.in", async listas() { return horasTrends24(await pagina("https://trends24.in/spain/")); } },
  {
    nombre: "getdaytrends.com",
    async listas(horas) {
      const ahora = Date.now();
      const out = [{ t: ahora, lista: listaGetdaytrends(await pagina("https://getdaytrends.com/spain/")) }];
      if (out[0].lista.length < MIN) return out;
      // Una página por cada hora hacia atrás; si alguna falla se sigue con las que haya.
      for (let h = 1; h < Math.min(horas, 23); h++) {
        await dormir(300);
        try { const lista = listaGetdaytrends(await pagina(`https://getdaytrends.com/spain/${h}/`, 1)); if (lista.length) out.push({ t: ahora - h * 36e5, lista }); } catch {}
      }
      return out;
    },
  },
  { nombre: "xtrends.iamrohit.in", async listas() { return [{ t: Date.now(), lista: listaXtrends(await pagina("https://xtrends.iamrohit.in/spain")) }]; } },
];

/**
 * Tendencias de X España en las últimas `horas`: cada término puntúa por su puesto en cada hora (1.º = 50 puntos),
 * de modo que arriba quedan las que más tiempo han estado más altas, no las de un único pico.
 * `hasta` (ms) deja fuera las listas posteriores a ese momento: sirve para añadirlas a un día capturado unas horas antes.
 * Devuelve { fuente, terminos: [{ termino, puntos, horas, mejor, ahora, tuits }] } ordenados por puntos
 * (`ahora` = puesto en la última lista, o null). Si ninguna fuente responde, lanza un error con el fallo de cada una.
 */
export async function tendenciasXConFuente(horas = 12, hasta = Infinity, fuentes = FUENTES) {
  const fallos = [];
  for (const f of fuentes) {
    try {
      const listas = (await f.listas(horas)).filter((h) => h.t <= hasta);
      if (!listas.length || listas[0].lista.length < MIN) throw new Error(`${f.nombre}: ${listas.length ? `solo ${listas[0].lista.length} términos` : "sin listas de ese momento"}`);
      const desde = listas[0].t - horas * 36e5;
      const m = new Map();
      for (const [i, h] of listas.filter((h) => h.t >= desde).entries()) {
        h.lista.forEach((x, pos) => {
          const k = x.termino.toLowerCase();
          const a = m.get(k) || m.set(k, { termino: x.termino, puntos: 0, horas: 0, mejor: 99, ahora: null, tuits: 0 }).get(k);
          a.puntos += Math.max(50 - pos, 1); a.horas++; a.mejor = Math.min(a.mejor, pos + 1); a.tuits = Math.max(a.tuits, x.tuits);
          if (i === 0) a.ahora = pos + 1;
        });
      }
      return { fuente: f.nombre, terminos: [...m.values()].sort((a, b) => b.puntos - a.puntos).slice(0, 40), ...(fallos.length ? { fallos } : {}) };
    } catch (e) { fallos.push(e.message); }
  }
  throw new Error(fallos.join(" · "));
}

/** Solo los términos (ver tendenciasXConFuente). */
export const tendenciasX = async (horas, hasta) => (await tendenciasXConFuente(horas, hasta)).terminos;
