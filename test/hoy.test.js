import test from 'node:test';
import assert from 'node:assert/strict';
import { createHoyHandler } from '../src/hoy/handler.js';
import { parseTrendsRss } from '../src/hoy/fuentes.js';
import * as C from '../src/hoy/motor.js';
import { memoryStore } from '../src/netlify/store.js';

const RSS = `<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss"><channel>
<item><title>Barcelona - Celta</title><ht:approx_traffic>200.000+</ht:approx_traffic><pubDate>Sat, 05 Dec 2026 09:00:00 +0100</pubDate>
<ht:news_item><ht:news_item_title>Barça - Celta, en directo</ht:news_item_title><ht:news_item_url>https://www.mundodeportivo.com/futbol/fc-barcelona/20261205/1/barca-celta-directo.html</ht:news_item_url><ht:news_item_source>Mundo Deportivo</ht:news_item_source></ht:news_item></item>
<item><title>Lotería de Navidad</title><ht:approx_traffic>500.000+</ht:approx_traffic><ht:news_item><ht:news_item_title>x</ht:news_item_title><ht:news_item_url>https://www.as.com/x</ht:news_item_url><ht:news_item_source>AS</ht:news_item_source></ht:news_item></item>
<item><title>Kimi Antonelli</title><ht:approx_traffic>20.000+</ht:approx_traffic></item>
</channel></rss>`;

test('Trends RSS y puntuación', () => {
  const t = parseTrendsRss(RSS);
  assert.equal(t.length, 3);
  assert.equal(t[0].trafico, 200000);
  assert.equal(t[0].noticias[0].fuente, 'Mundo Deportivo');
  const c = C.candidatosTrends(t);
  assert.ok(c[1].puntos > c[0].puntos && c[0].puntos > c[2].puntos);
  assert.equal(c[0].md, true);
});

test('pestaña Hoy interesa: junta calendario + Trends + orgánico, elegir, ordenar y copiar', async () => {
  const NOW = Date.parse('2026-12-05T16:00:00Z'); // 17:00 en Madrid
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2026-12']);
  await pautaStore.set('mes:2026-12', [
    { id: '202612a', fecha: '2026-12-05', tema: 'Actualidad', inicio: '9:00 - 21:00' },
    { id: '202612b', fecha: '2026-12-05', tema: 'LaLiga | Barcelona - Celta', inicio: '19:00', hora: '21:00', retransmision: 'Movistar' },
    { id: '202612c', fecha: '2026-12-05', tema: 'Segunda División | Tenerife - Eldense', inicio: '20:30', hora: '21:00', retransmision: 'Movistar' },
    { id: '202612d', fecha: '2026-12-05', tema: 'F1 | GP Abu Dhabi | Qualy', inicio: '14:30', hora: '15:00', retransmision: 'DAZN' },
  ]);
  const store = memoryStore();
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores: {
    trends: async () => ({ items: parseTrendsRss(RSS), error: null }),
    organico: async () => ({ items: [{ consulta: 'barça celta', clics: 4000, previo: 500, crecimiento: 8, url: 'https://www.mundodeportivo.com/futbol/x.html' }, { consulta: 'antonelli novia', clics: 900, previo: 0, crecimiento: null, url: null }], error: null }),
    marfeel: async () => ({ items: [], error: null, desactivada: 'Falta MARFEEL_ENDPOINT' }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }),
  } });
  const get = async (p) => handle(new Request(`https://x${p}`));
  const api = await (await get('/api/hoy-interesa')).json();
  const top = api.candidatos[0];
  assert.equal(top.etiqueta, 'Barcelona - Celta', 'calendario + Trends + orgánico arriba');
  assert.deepEqual([...top.fuentes].sort(), ['calendario', 'organico', 'trends']);
  assert.ok(api.candidatos.some((c) => c.etiqueta === 'Kimi Antonelli' && c.fuentes.includes('organico')), 'junta «antonelli novia» con la tendencia');
  assert.ok(!api.candidatos.some((c) => /Actualidad/.test(c.etiqueta)));
  const qualy = api.candidatos.find((c) => c.etiqueta.includes('Qualy'));
  assert.ok(qualy.señales[0].detalle.includes('terminado'));
  assert.equal(api.estado.marfeel.desactivada, 'Falta MARFEEL_ENDPOINT');

  const post = (body) => handle(new Request('https://x/hoy-interesa/seleccion', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${Buffer.from('alba:x').toString('base64')}` }, body: new URLSearchParams({ dia: '2026-12-05', ...body }).toString() }));
  await post({ accion: 'elegir', etiqueta: 'Barcelona - Celta', fuentes: 'calendario,trends' });
  await post({ accion: 'elegir', etiqueta: 'Lotería de Navidad' });
  await post({ accion: 'subir', i: '1' });
  await post({ accion: 'renombrar', i: '1', etiqueta: 'Barça - Celta' });
  await post({ accion: 'descartar', etiqueta: 'Tenerife · Eldense' });
  const page = await (await get('/hoy-interesa')).text();
  assert.match(page, /Lotería de Navidad · Barça - Celta/);
  assert.match(page, /última edición: alba/);
  assert.match(page, /href="\/hoy-interesa" class="on"/);
  // caché: no vuelve a llamar a las fuentes en 10 minutos
  const cache = await store.get('cache');
  assert.equal(cache.t, NOW);
});

test('tendencias de X: hashtags, API oficial y endpoint propio, y se juntan con el calendario', async () => {
  const { parseTendenciasX, textoHashtag, leerX } = await import('../src/hoy/fuentes.js');
  assert.equal(textoHashtag('#BarçaCelta'), 'Barça Celta');
  assert.equal(textoHashtag('#AbuDhabiGP'), 'Abu Dhabi GP');
  const api = { data: [{ trend_name: '#BarçaCelta', tweet_count: 85000 }, { trend_name: 'Lamine', tweet_count: 0 }] };
  const t = parseTendenciasX(api);
  assert.deepEqual(t.map((x) => [x.texto, x.posts, x.posicion]), [['Barça Celta', 85000, 1], ['Lamine', 0, 2]]);
  let pedido;
  const r = await leerX({ env: { X_BEARER_TOKEN: 'tok' }, fetchImpl: async (u, o) => { pedido = [u, o.headers.authorization]; return new Response(JSON.stringify(api)); } });
  assert.match(pedido[0], /\/2\/trends\/by\/woeid\/23424950/);
  assert.equal(pedido[1], 'Bearer tok');
  assert.equal(r.items.length, 2);
  const r2 = await leerX({ env: { X_TRENDS_URL: 'https://prov/x', X_ITEMS_PATH: 'res.lista', X_NAME_FIELD: 'n', X_COUNT_FIELD: 'v' }, fetchImpl: async () => new Response(JSON.stringify({ res: { lista: [{ n: 'Sorteo Champions', v: 1200 }] } })) });
  assert.equal(r2.items[0].posts, 1200);
  assert.equal((await leerX({ env: {} })).desactivada, 'Falta X_BEARER_TOKEN o X_TRENDS_URL');
  const g = C.combinar([
    ...C.candidatosCalendario([{ id: 'a', fecha: '2026-12-05', tema: 'LaLiga | Barcelona - Celta', inicio: '21:00' }], { ahoraMin: 1000 }),
    ...C.candidatosX(t),
  ]);
  assert.deepEqual(g[0].fuentes.sort(), ['calendario', 'x']);
});

test('selección de hoy: cada tema lleva su URL de MD (sugerida, editable y en lo que se copia)', async () => {
  const store = memoryStore(); const pautaStore = memoryStore();
  const lectores = {
    trends: async () => ({ items: parseTrendsRss(RSS), error: null }),
    organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }),
  };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => Date.parse('2026-12-05T16:00:00Z'), lectores });
  const post = (b) => handle(new Request('http://x/hoy-interesa/seleccion', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ dia: '2026-12-05', ...b }).toString() }));
  await post({ accion: 'elegir', etiqueta: 'Barça Celta', url: 'https://www.mundodeportivo.com/futbol/a.html' });
  await post({ accion: 'elegir', etiqueta: 'Lotería de Navidad', url: 'https://www.as.com/x' }); // de fuera: no se guarda
  await post({ accion: 'elegir', etiqueta: 'Barcelona Celta' });
  let sel = await store.get('dia:2026-12-05');
  assert.equal(sel.elegidos[0].url, 'https://www.mundodeportivo.com/futbol/a.html');
  assert.equal(sel.elegidos[1].url, null);
  let html = await (await handle(new Request('http://x/hoy-interesa?dia=2026-12-05'))).text();
  assert.match(html, /Faltan 2 URL/);
  assert.match(html, /Usar la de MD/); // «Barcelona Celta» → la URL del candidato de Trends
  assert.match(html, /Barça Celta — https:\/\/www\.mundodeportivo\.com\/futbol\/a\.html/);
  assert.match(html, /&lt;a href=&quot;https:\/\/www\.mundodeportivo\.com\/futbol\/a\.html&quot;&gt;Barça Celta&lt;\/a&gt;/);
  const r = await post({ accion: 'url', i: '1', url: 'https://x.com/no' });
  assert.match(r.headers.get('location'), /mundodeportivo\.com/);
  await post({ accion: 'url', i: '1', url: 'https://www.mundodeportivo.com/loteria.html' });
  sel = await store.get('dia:2026-12-05');
  assert.equal(sel.elegidos[1].url, 'https://www.mundodeportivo.com/loteria.html');
});

test('sitemap de MD: ¿hay pieza? (robots.txt → sitemap de noticias, partidos con los dos equipos)', async () => {
  const { leerSitemapMD, parseSitemapNoticias } = await import('../src/hoy/fuentes.js');
  const NEWS = `<?xml version="1.0"?><urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
<url><loc>https://www.mundodeportivo.com/futbol/fc-barcelona/20261205/1/barca-celta-directo.html</loc><news:news><news:publication_date>2026-12-05T15:00:00+01:00</news:publication_date><news:title><![CDATA[Barça - Celta, en directo | LaLiga]]></news:title></news:news></url>
<url><loc>https://www.mundodeportivo.com/futbol/celta/20261205/2/celta-giraldez-rueda.html</loc><news:news><news:publication_date>2026-12-05T12:00:00+01:00</news:publication_date><news:title>Giráldez: «El Celta va a competir»</news:title></news:news></url>
<url><loc>https://www.mundodeportivo.com/motor/f1/20261205/3/kimi-antonelli-pole-abu-dhabi.html</loc><news:news><news:publication_date>2026-12-05T16:10:00+01:00</news:publication_date><news:title>Antonelli se lleva la pole en Abu Dhabi</news:title></news:news></url>
<url><loc>https://www.mundodeportivo.com/futbol/20261201/9/vieja.html</loc><news:news><news:publication_date>2026-12-01T10:00:00+01:00</news:publication_date><news:title>Barça Celta vieja</news:title></news:news></url>
</urlset>`;
  const pedidos = [];
  const fetchImpl = async (u) => { pedidos.push(u); return new Response(u.endsWith('robots.txt') ? 'User-agent: *\nSitemap: https://www.mundodeportivo.com/sitemap.xml\nSitemap: https://www.mundodeportivo.com/sitemap-news.xml' : NEWS); };
  const r = await leerSitemapMD({ env: {}, fetchImpl, ahora: Date.parse('2026-12-05T16:00:00Z') });
  assert.deepEqual(pedidos, ['https://www.mundodeportivo.com/robots.txt', 'https://www.mundodeportivo.com/sitemap-news.xml']);
  assert.equal(r.items.length, 3); // la del día 1 queda fuera (48 h)
  assert.equal(parseSitemapNoticias('<sitemapindex><sitemap><loc>https://a/x.xml</loc></sitemap></sitemapindex>').hijos[0], 'https://a/x.xml');

  const P = r.items;
  assert.equal(C.buscarPiezas(P, 'Barcelona - Celta')[0].url, P.find((p) => /barca-celta/.test(p.url)).url);
  assert.equal(C.buscarPiezas(P, 'Celta - Valencia').length, 0); // nombrar solo a uno no vale
  assert.equal(C.buscarPiezas(P, 'Kimi Antonelli').length, 1);
  assert.equal(C.buscarPiezas(P, 'Aemet nieve').length, 0);
  const [c] = C.conPiezas([{ etiqueta: 'Kimi Antonelli', fuentes: ['trends'], md: false, url: null }], P);
  assert.equal(c.md, true);
  assert.match(c.url, /antonelli-pole/);
});
