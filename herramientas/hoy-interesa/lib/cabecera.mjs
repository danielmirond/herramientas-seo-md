// Lo que hay ahora mismo en el módulo «Hoy interesa» de la cabecera de MD (portada): [{texto, url}].
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
export const PORTADA = "https://www.mundodeportivo.com/";

export async function cabeceraActual(url = PORTADA) {
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "es-ES,es;q=0.9" } });
  if (!res.ok) throw new Error(`Portada de MD: HTTP ${res.status}`);
  return parsearCabecera(await res.text());
}

export function parsearCabecera(html) {
  const bloque = html.match(/c-header__aside__container[\s\S]*?<\/ul>/);
  if (!bloque) return [];
  return [...bloque[0].matchAll(/<a[^>]*class="[^"]*c-header__aside__link[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, href, texto]) => ({ texto: texto.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), url: href.startsWith("http") ? href : "https://www.mundodeportivo.com" + href }))
    .filter((x) => x.texto);
}
