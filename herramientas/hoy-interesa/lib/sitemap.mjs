// Piezas publicadas en MD en las últimas horas, del sitemap de noticias (sitemap-news-v7.xml: ~500 URL con titular,
// fecha y keywords). Los sitemap.xml y sitemap-news.xml antiguos responden 410: no usarlos.
import * as cheerio from "cheerio";

export const SITEMAP = "https://www.mundodeportivo.com/sitemap-news-v7.xml";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const EXCLUIR = ["/videos/", "/fotos/", "/temas/", "/autor/", "/amp/"];

/** [{url, titulo, fecha, keywords}] de las últimas `horas`, de más reciente a más antigua. */
export async function piezasRecientes(horas = 48, url = SITEMAP) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/xml,text/xml" } });
  if (!res.ok) throw new Error(`Sitemap de MD: HTTP ${res.status}`);
  return parsearSitemap(await res.text(), horas);
}

export function parsearSitemap(xml, horas = 48, ahora = Date.now()) {
  const $ = cheerio.load(xml, { xml: true });
  const out = [];
  $("urlset > url").each((_, el) => {
    const loc = $(el).find("loc").first().text().trim();
    if (!loc || EXCLUIR.some((s) => loc.includes(s))) return;
    const pub = $(el).find("news\\:publication_date, publication_date").first().text().trim() || $(el).find("lastmod").first().text().trim();
    const fecha = pub ? new Date(pub) : null;
    if (!fecha || Number.isNaN(fecha.getTime()) || ahora - fecha.getTime() > horas * 36e5) return;
    out.push({ url: loc, titulo: $(el).find("news\\:title, title").first().text().trim(), fecha: fecha.toISOString(), keywords: $(el).find("news\\:keywords, keywords").first().text().trim() });
  });
  return out.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
