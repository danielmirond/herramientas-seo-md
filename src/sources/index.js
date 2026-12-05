import { readSitemap } from './sitemap.js';
import { readRss } from './rss.js';
import { readMarfeel } from './marfeel.js';
import { fetchText } from '../fetcher.js';

/**
 * Sin sitemaps ni RSS configurados: el sitemap de noticias que anuncia el robots.txt del
 * sitio (news / noticias) y, si no hay, los RSS que enlaza la portada.
 */
export async function fuentesAuto(cfg) {
  const base = String(cfg.site.base_url || '').replace(/\/$/, '');
  if (!base) return { sitemaps: [], rss: [], origen: null };
  const robots = await fetchText(`${base}/robots.txt`, cfg, { accept: 'text/plain' }).catch(() => ({ ok: false }));
  const todos = robots.ok ? [...robots.text.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]) : [];
  const news = todos.filter((u) => /news|noticias/i.test(u)).slice(0, 4);
  if (news.length) return { sitemaps: news.map((url) => ({ url, max_age_hours: 72 })), rss: [], origen: 'sitemap de noticias del robots.txt' };
  const home = await fetchText(`${base}/`, cfg).catch(() => ({ ok: false }));
  const feeds = home.ok ? [...home.text.matchAll(/<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/gi)]
    .map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1]).filter(Boolean).map((u) => new URL(u.replace(/&amp;/g, '&'), `${base}/`).href) : [];
  if (feeds.length) return { sitemaps: [], rss: [...new Set(feeds)].slice(0, 6).map((url) => ({ url, max_age_hours: 72 })), origen: 'RSS de la portada' };
  return { sitemaps: [], rss: [], origen: null };
}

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
  let src = cfg.sources;
  let origen = 'configuración';
  if (!src.sitemaps.length && !src.rss.length) {
    const auto = await fuentesAuto(cfg);
    src = { ...src, sitemaps: auto.sitemaps, rss: auto.rss };
    origen = auto.origen;
    if (!origen) errors.push('Sin fuentes: no hay sitemap de noticias en robots.txt ni RSS en la portada (configura AFILIACION_SITEMAPS o AFILIACION_RSS)');
  }
  const fuentes = { origen, urls: [...src.sitemaps.map((s) => s.url), ...src.rss.map((s) => s.url)] };
  const jobs = [
    ...src.sitemaps.map((s) => ['sitemap', s, () => readSitemap(s, cfg)]),
    ...src.rss.map((s) => ['rss', s, () => readRss(s, cfg)]),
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
  return { items: [...map.values()], errors, fuentes };
}
