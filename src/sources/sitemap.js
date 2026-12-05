import * as cheerio from 'cheerio';
import { fetchText } from '../fetcher.js';

const recentEnough = (date, maxAgeHours) =>
  !maxAgeHours || !date || Number.isNaN(date.getTime()) || Date.now() - date.getTime() <= maxAgeHours * 3600e3;

const filterUrl = (url, src) =>
  (!src.include?.length || src.include.some((s) => url.includes(s))) &&
  !(src.exclude || []).some((s) => url.includes(s));

/** Lee un sitemap (o sitemap index, recursivo) y devuelve [{url, lastmod, source}]. */
export async function readSitemap(src, cfg, depth = 0, seen = new Set()) {
  if (depth > 3 || seen.has(src.url)) return [];
  seen.add(src.url);
  const res = await fetchText(src.url, cfg, { accept: 'application/xml,text/xml' });
  if (!res.ok) throw new Error(`Sitemap ${src.url}: HTTP ${res.status} ${res.error || ''}`.trim());
  const $ = cheerio.load(res.text, { xml: true });
  const out = [];

  const children = $('sitemapindex > sitemap').toArray();
  for (const el of children) {
    const loc = $(el).find('loc').first().text().trim();
    const lastmod = new Date($(el).find('lastmod').first().text().trim());
    if (!loc || !recentEnough(lastmod, src.max_age_hours)) continue; // hijos antiguos: no se descargan
    try { out.push(...await readSitemap({ ...src, url: loc }, cfg, depth + 1, seen)); }
    catch (e) { console.warn(`[sitemap] ${e.message}`); }
  }

  $('urlset > url').each((_, el) => {
    const loc = $(el).find('loc').first().text().trim();
    if (!loc || !filterUrl(loc, src)) return;
    // news:publication_date tiene prioridad sobre lastmod en news sitemaps
    const pub = $(el).find('news\\:publication_date, publication_date').first().text().trim();
    const lm = $(el).find('lastmod').first().text().trim() || pub;
    const date = lm ? new Date(lm) : null;
    if (!recentEnough(date, src.max_age_hours)) return;
    out.push({ url: loc, lastmod: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null, source: 'sitemap' });
  });
  return out;
}
