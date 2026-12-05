import { readSitemap } from './sitemap.js';
import { readRss } from './rss.js';
import { readMarfeel } from './marfeel.js';

/** Recoge URLs de todas las fuentes y las fusiona (sin duplicados). */
export async function collectUrls(cfg, log = console) {
  const map = new Map();
  const errors = [];
  const add = (item) => {
    const key = item.url.split('#')[0];
    const prev = map.get(key);
    if (!prev) return map.set(key, { ...item, url: key, sources: [item.source] });
    prev.sources = [...new Set([...prev.sources, item.source])];
    if (item.lastmod && (!prev.lastmod || item.lastmod > prev.lastmod)) prev.lastmod = item.lastmod;
    if (item.pageviews) prev.pageviews = item.pageviews;
  };
  const jobs = [
    ...cfg.sources.sitemaps.map((s) => ['sitemap', s, () => readSitemap(s, cfg)]),
    ...cfg.sources.rss.map((s) => ['rss', s, () => readRss(s, cfg)]),
  ];
  if (cfg.sources.marfeel?.enabled) jobs.push(['marfeel', cfg.sources.marfeel, () => readMarfeel(cfg.sources.marfeel, cfg)]);

  for (const [kind, src, run] of jobs) {
    try {
      const items = await run();
      items.forEach(add);
      log.info?.(`[${kind}] ${src.url || src.endpoint}: ${items.length} URLs`);
    } catch (e) {
      errors.push(`${kind}: ${e.message}`);
      log.warn?.(`[${kind}] ${e.message}`);
    }
  }
  return { items: [...map.values()], errors };
}
