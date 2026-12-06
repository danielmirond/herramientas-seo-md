import test from 'node:test';
import assert from 'node:assert/strict';
import { collectUrls } from '../src/sources/index.js';

const cfg = (sources = { sitemaps: [], rss: [] }) => ({ site: { base_url: 'https://www.mundodeportivo.com', user_agent: 't' }, crawl: { timeout_ms: 2000 }, sources });
const ahora = new Date().toISOString();
const respuestas = (mapa) => async (url) => {
  const body = mapa[String(url)];
  return body == null ? new Response('no', { status: 404 }) : new Response(body, { status: 200 });
};

test('afiliación sin configurar: usa el sitemap de noticias del robots.txt', async (t) => {
  t.mock.method(globalThis, 'fetch', respuestas({
    'https://www.mundodeportivo.com/robots.txt': 'User-agent: *\nSitemap: https://www.mundodeportivo.com/sitemap-index.xml\nSitemap: https://www.mundodeportivo.com/sitemap-news.xml',
    'https://www.mundodeportivo.com/sitemap-news.xml': `<urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://www.mundodeportivo.com/horarios/20261205/1/donde-ver-barca-celta.html</loc><news:news><news:publication_date>${ahora}</news:publication_date></news:news></url></urlset>`,
  }));
  const r = await collectUrls(cfg(), {});
  assert.equal(r.fuentes.origen, 'sitemap de noticias del robots.txt');
  assert.deepEqual(r.fuentes.urls, ['https://www.mundodeportivo.com/sitemap-news.xml']);
  assert.equal(r.items.length, 1);
});

test('afiliación sin sitemap de noticias: usa los RSS de la portada', async (t) => {
  t.mock.method(globalThis, 'fetch', respuestas({
    'https://www.mundodeportivo.com/robots.txt': 'User-agent: *',
    'https://www.mundodeportivo.com/': '<html><head><link rel="alternate" type="application/rss+xml" href="/rss/home.xml"></head></html>',
    'https://www.mundodeportivo.com/rss/home.xml': `<rss><channel><item><link>https://www.mundodeportivo.com/a.html</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`,
  }));
  const r = await collectUrls(cfg(), {});
  assert.equal(r.fuentes.origen, 'RSS de la portada');
  assert.deepEqual(r.items.map((i) => i.url), ['https://www.mundodeportivo.com/a.html']);
});

test('afiliación configurada: no busca fuentes', async (t) => {
  const f = t.mock.method(globalThis, 'fetch', respuestas({ 'https://x/s.xml': '<urlset></urlset>' }));
  const r = await collectUrls(cfg({ sitemaps: [{ url: 'https://x/s.xml' }], rss: [] }), {});
  assert.equal(r.fuentes.origen, 'configuración');
  assert.equal(f.mock.callCount(), 1);
});
