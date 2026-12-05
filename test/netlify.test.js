import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHandler } from '../src/netlify/handler.js';
import { memoryStore } from '../src/netlify/store.js';
import baseConfig from '../src/netlify/config.js';

const art = (t, b) => `<html><head><title>${t}</title></head><body><article>${b}</article></body></html>`;
let fixed = false;
const teams = [];
const pages = {
  '/tecnologia/mejores-portatiles': () => art('Los mejores portátiles', fixed ? [1, 2, 3].map((i) => `<a rel="sponsored" href="https://amzn.to/${i}">p</a>`).join('') : '<p>x</p>'),
  '/analisis/movil-x': () => art('Análisis del móvil X', '<a rel="sponsored" href="https://amzn.to/1">Comprar</a>'),
  '/futbol/barca': () => art('El Barça gana', '<p>x</p>'),
};
const server = http.createServer((req, res) => {
  const base = `http://localhost:${server.address().port}`;
  if (req.url === '/sitemap.xml') { res.writeHead(200, { 'content-type': 'application/xml' }); return res.end(`<urlset>${Object.keys(pages).map((p) => `<url><loc>${base}${p}</loc><lastmod>${new Date().toISOString()}</lastmod></url>`).join('')}</urlset>`); }
  if (req.url === '/teams') { let d = ''; req.on('data', (c) => (d += c)); return req.on('end', () => { teams.push(JSON.parse(d)); res.end('1'); }); }
  const f = pages[req.url]; if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(f());
});

test('pestaña de afiliación en Netlify: revisión por tandas, panel, decisiones, normas e informe', async (t) => {
  await new Promise((ok) => server.listen(0, ok));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const config = structuredClone(baseConfig);
  config.sources.sitemaps = [{ url: `${base}/sitemap.xml`, max_age_hours: 72 }];
  config.teams = { ...config.teams, enabled: true, webhook_url: `${base}/teams` };
  config.crawl.concurrency = 1;
  const store = memoryStore();
  const { handle, tickProgramado } = createHandler({ config, store, log: { info() {}, warn() {} } });
  const S = 'https://informe-diario-md.netlify.app';
  const get = (p) => handle(new Request(S + p));
  const post = (p, body, headers = {}) => handle(new Request(S + p, { method: 'POST', body: new URLSearchParams(body).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers } }));

  // 1ª tanda con presupuesto mínimo: deja cola pendiente
  process.env.AFILIACION_BUDGET_MS = '100';   // sin tiempo para revisar: solo crea la cola
  let r = await tickProgramado();
  assert.equal(r.accion, 'iniciada');
  assert.deepEqual(r.cola, { hechas: 0, total: 3 });
  process.env.AFILIACION_BUDGET_MS = '20000';
  // siguientes tandas hasta terminar
  for (let i = 0; i < 5 && r.accion !== 'terminada'; i++) r = await tickProgramado();
  assert.equal(r.accion, 'terminada');
  const avisos = teams.filter((x) => /incumplen/.test(x.title));
  assert.equal(avisos.length, 1, 'un aviso con la alerta nueva');
  assert.match(avisos[0].title, /1 URL/);
  // pasadas las 9:00 (Madrid) también sale solo el informe de ayer
  const madridHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  assert.equal(teams.some((x) => /Informe diario/.test(x.title)), madridHour >= 9);

  let res = await get('/afiliacion');
  assert.equal(res.status, 200);
  let body = await res.text();
  assert.match(body, /Los mejores portátiles/);
  assert.match(body, /Informes de audiencia/);
  assert.match(body, /\(1\) Alertas/);

  const estado = await (await get('/api/afiliacion/estado')).json();
  assert.equal(estado.abiertas, 1);

  // decisión manual con usuario de la autenticación básica
  res = await post('/afiliacion/alerta/1/estado', { status: 'ignored', note: 'pieza patrocinada' }, { authorization: `Basic ${Buffer.from('ana:x').toString('base64')}` });
  assert.equal(res.status, 303);
  const al = await (await get('/api/afiliacion/alertas?status=all')).json();
  assert.equal(al[0].status, 'ignored');
  assert.equal(al[0].resolved_by, 'ana');

  // una revisión en curso no pisa la decisión
  await post('/afiliacion/alerta/1/estado', { status: 'open' });
  res = await post('/afiliacion/revisar-ahora', {});
  assert.equal(res.status, 303);

  // nueva norma desde el formulario y prueba previa
  res = await post('/afiliacion/normas/guardar', { name: 'Fútbol con producto', url_patterns: '/futbol/', min_affiliate_links: '1', severity: 'media', active: '1', position: '1', action: 'test', test_url: `${base}/futbol/barca` });
  body = await res.text();
  assert.match(body, /Se aplica/);
  res = await post('/afiliacion/normas/guardar', { name: 'Fútbol con producto', url_patterns: '/futbol/', min_affiliate_links: '1', severity: 'media', active: '1', position: '1', action: 'save' });
  assert.equal(res.status, 303);
  body = await (await get('/afiliacion/normas')).text();
  assert.match(body, /Fútbol con producto/);

  // corrección + recheck manual resuelve
  fixed = true;
  res = await post('/afiliacion/alerta/1/revisar', {});
  assert.match(decodeURIComponent(res.headers.get('location')), /ya cumple/);

  // informe diario
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  res = await post('/afiliacion/informes/generar', { date: hoy });
  assert.equal(res.status, 303);
  body = await (await get(`/afiliacion/informes/${hoy}`)).text();
  assert.match(body, /Cumplen al publicarse/);
  const rep = await (await get(`/api/afiliacion/informes/${hoy}`)).json();
  assert.equal(rep.activity.new_urls_with_rule, 2);
  assert.equal(rep.activity.alerts_resolved, 1);
  assert.match(await (await get('/afiliacion/informes.csv')).text(), /compliance_first_check_pct/);
  assert.equal((await get('/afiliacion/ejecuciones')).status, 200);
  assert.equal((await get('/afiliacion/revisar')).status, 200);
  assert.match(await (await get('/afiliacion/alertas.csv?status=all')).text(), /mejores-portatiles/);
});
