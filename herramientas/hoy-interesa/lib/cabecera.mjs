// Lo que hay ahora mismo en el módulo «Hoy interesa» de la cabecera de MD: [{texto, url}].
// El módulo sale en todas las páginas de MD. Se lee de la portada y, si esta no lo trae (otra plantilla, bloqueo del
// CDN a la petición…), de las URL alternativas que se pasen (p. ej. la última pieza publicada).
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const CABECERAS = { "user-agent": UA, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "accept-language": "es-ES,es;q=0.9", "cache-control": "no-cache" };
export const PORTADA = "https://www.mundodeportivo.com/";

export async function cabeceraActual(urls = [PORTADA]) {
  const fallos = [];
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: CABECERAS, redirect: "follow" });
      if (!res.ok) { fallos.push(`${url}: HTTP ${res.status}`); continue; }
      const lista = parsearCabecera(await res.text());
      if (lista.length) return lista;
      fallos.push(`${url}: la página no trae el módulo`);
    } catch (e) { fallos.push(`${url}: ${e.message}`); }
  }
  throw new Error(fallos.join(" · ") || "sin URL de donde leer");
}

export function parsearCabecera(html) {
  const bloque = html.match(/c-header__aside__container[\s\S]*?<\/ul>/);
  if (!bloque) return [];
  return [...bloque[0].matchAll(/<a[^>]*class="[^"]*c-header__aside__link[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, href, texto]) => ({ texto: texto.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), url: href.startsWith("http") ? href : "https://www.mundodeportivo.com" + href }))
    .filter((x) => x.texto);
}
