import * as cheerio from 'cheerio';
import { fetchText } from '../fetcher.js';

/** Lee RSS 2.0 o Atom y devuelve [{url, lastmod, source}]. */
export async function readRss(src, cfg) {
  const res = await fetchText(src.url, cfg, { accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml' });
  if (!res.ok) throw new Error(`RSS ${src.url}: HTTP ${res.status} ${res.error || ''}`.trim());
  const $ = cheerio.load(res.text, { xml: true });
  const out = [];
  $('item, entry').each((_, el) => {
    const $el = $(el);
    const link = $el.find('link').first();
    const url = (link.attr('href') || link.text() || $el.find('guid').first().text()).trim();
    if (!/^https?:\/\//.test(url)) return;
    const raw = $el.find('pubDate, updated, published, dc\\:date').first().text().trim();
    const date = raw ? new Date(raw) : null;
    if (src.max_age_hours && date && !Number.isNaN(date.getTime()) && Date.now() - date.getTime() > src.max_age_hours * 3600e3) return;
    if (src.include?.length && !src.include.some((s) => url.includes(s))) return;
    if ((src.exclude || []).some((s) => url.includes(s))) return;
    out.push({ url, lastmod: date && !Number.isNaN(date.getTime()) ? date.toISOString() : null, source: 'rss' });
  });
  return out;
}
