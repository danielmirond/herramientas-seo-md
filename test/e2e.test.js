import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { runCheck } from '../src/checker.js';
import { seccionAfiliacion } from '../src/informe-md.js';
import { generateDailyReport, sendDailyReport, localDate, reportsToCsv } from '../src/reports.js';

const art = (title, body) => `<html><head><title>${title}</title></head><body><article><h1>${title}</h1>${body}</article></body></html>`;
const pages = {
  '/tecnologia/mejores-portatiles': art('Los mejores portátiles', '<p>Sin enlaces</p>'),
  '/analisis/movil-x': art('Análisis del móvil X', '<a rel="sponsored" href="https://amzn.to/1">Comprar</a>'),
  '/ofertas/chollo-tv': art('Chollo tele', '<a rel="sponsored" href="https://www.amazon.es/dp/1?tag=mimedio-21">1</a>'),
  '/politica/pleno': art('Pleno', '<p>nada</p>'),
};
let fixed = false;
const teams = [];

const server = http.createServer((req, res) => {
  const base = `http://localhost:${server.address().port}`;
  if (req.url === '/sitemap_news.xml') {
    res.writeHead(200, { 'Content-Type': 'application/xml' });
    const now = new Date().toISOString();
    return res.end(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
      ${['/tecnologia/mejores-portatiles', '/analisis/movil-x', '/politica/pleno'].map((p) => `<url><loc>${base}${p}</loc><news:news><news:publication_date>${now}</news:publication_date></news:news></url>`).join('')}
      <url><loc>${base}/viejo</loc><lastmod>2020-01-01</lastmod></url></urlset>`);
  }
  if (req.url === '/rss') {
    res.writeHead(200, { 'Content-Type': 'application/rss+xml' });
    return res.end(`<rss><channel><item><title>x</title><link>${base}/ofertas/chollo-tv</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`);
  }
  if (req.url === '/teams' && req.method === 'POST') {
    let d = ''; req.on('data', (c) => (d += c)); return req.on('end', () => { teams.push(JSON.parse(d)); res.end('1'); });
  }
  let html = pages[req.url];
  if (req.url === '/tecnologia/mejores-portatiles' && fixed) html = art('Los mejores portátiles', [1, 2, 3].map((i) => `<a rel="sponsored" href="https://amzn.to/${i}">p</a>`).join(''));
  if (!html) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html);
});

test('flujo completo: fuentes -> alertas -> Teams -> resolución', async (t) => {
  await new Promise((ok) => server.listen(0, ok));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const yaml = fs.readFileSync(new URL('../config/rules.example.yaml', import.meta.url), 'utf8')
    .replaceAll('https://www.example.com/sitemap_news.xml', `${base}/sitemap_news.xml`)
    .replaceAll('https://www.example.com/rss/compras.xml', `${base}/rss`)
    .replace('"${TEAMS_WEBHOOK_URL}"', `"${base}/teams"`)
    .replace('"${PANEL_PUBLIC_URL}"', '"https://panel.test"')
    .replace('"\\\\?"', '"\\\\?nunca"');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'afil-')), 'rules.yaml');
  fs.writeFileSync(file, yaml);
  const cfg = loadConfig(file);
  const db = openDb(':memory:');
  const quiet = { info() {}, warn() {} };

  const r1 = await runCheck(cfg, db, { trigger: 'test', log: quiet });
  assert.equal(r1.candidates, 4, 'URL antigua descartada por max_age_hours');
  assert.equal(r1.new_alerts, 2, 'guía sin enlaces + ofertas con 1 enlace');
  const open = db.listAlerts({ status: 'open' });
  assert.deepEqual(open.map((a) => a.url.replace(base, '')).sort(), ['/ofertas/chollo-tv', '/tecnologia/mejores-portatiles']);
  assert.equal(teams.length, 1);
  assert.equal(teams[0]['@type'], 'MessageCard');
  assert.match(teams[0].title, /2 URL/);

  // Segunda pasada sin cambios: no re-alerta
  const r2 = await runCheck(cfg, db, { trigger: 'test', log: quiet });
  assert.equal(r2.new_alerts, 0);
  assert.equal(teams.length, 1);

  // La redacción corrige la guía; forzamos revisión de alertas abiertas
  fixed = true;
  db.raw.exec("UPDATE urls SET last_checked = '2000-01-01T00:00:00Z'");
  const r3 = await runCheck(cfg, db, { trigger: 'test', log: quiet });
  assert.equal(r3.resolved, 1);
  assert.equal(teams.length, 2);
  assert.match(teams[1].title, /corregida/);

  // Informe diario del día de hoy
  const today = localDate(new Date(), 'Europe/Madrid');
  const rep = generateDailyReport(cfg, db, today);
  assert.equal(rep.activity.new_urls, 4);
  assert.equal(rep.activity.new_urls_with_rule, 3, 'la noticia de política no tiene norma');
  assert.equal(rep.activity.ok_first_check, 1, 'solo el análisis cumplía al publicarse');
  assert.equal(rep.activity.compliance_first_check_pct, 33.3);
  assert.equal(rep.activity.ok_now, 2, 'la guía ya está corregida');
  assert.equal(rep.activity.alerts_opened, 2);
  assert.equal(rep.activity.alerts_resolved, 1);
  assert.equal(rep.backlog.open, 1);
  assert.equal(rep.top_open[0].url, `${base}/ofertas/chollo-tv`);
  assert.equal(rep.by_content_type.find((t) => t.id === 'guia-compra').new_urls, 1);
  const sent = await sendDailyReport(cfg, db, rep);
  assert.ok(sent.sent);
  assert.match(teams[2].title, /Informe diario/);
  assert.ok(db.getReport(today).sent_at);
  assert.match(reportsToCsv(db.listReports()), /"compliance_first_check_pct";"total";33,3/);

  // Sección para el Informe diario de MD
  const sec = seccionAfiliacion(cfg, db, today);
  assert.equal(sec.datos.piezas_con_norma, 3);
  assert.match(sec.html, /<section id="afiliacion">/);
  assert.match(sec.html, /class="grid kpis"/);
  assert.match(sec.md, /^\*\*Afiliación \(ayer\)\*\*/);
  assert.match(sec.txt, /^AFILIACIÓN/);
  assert.match(sec.datos_txt, /Cumplen afiliación al publicarse: 33%/);
});
