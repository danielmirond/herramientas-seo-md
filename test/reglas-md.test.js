import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../src/analyzer.js';
import { Afiliacion } from '../src/netlify/motor.js';
import { memoryStore } from '../src/netlify/store.js';
import baseConfig from '../src/netlify/config.js';

const MD = 'https://www.mundodeportivo.com';
const tipo = (path, title = '') => classify({ url: MD + path, title, section: '', schema_types: [], has_selector: () => false, meta: () => null },
  baseConfig.content_types.filter((t) => t.active !== false))?.type.id ?? null;

test('directos de F1 y MotoGP (URLs reales de MD)', () => {
  for (const p of [
    '/motor/f1/20261204/1004259000/f1-gp-abu-dhabi-directo-libres-1-libres-2-formula-1-yas-marina-fernando-alonso-carlos-sainz.html',
    '/motor/f1/20261129/1004257000/f1-2026-gran-premio-qatar-losail-carrera-formula-1-hoy-en-directo-alonso-sainz.html',
    '/motor/f1/20261121/1004254000/f1-gp-vegas-directo-libres-2-formula-1.html',
    '/motor/motogp/20261122/1004254100/motogp-valencia-hoy-directo-carreras-gran-premio-comunitat-valenciana-circuito-ricardo-tormo.html',
    '/motor/motogp/20261108/1004248000/motogp-moto2-moto3-carrera-en-directo-qatar-lusail-ext-pau.html',
    '/motor/motogp/20261124/1004255000/motogp-test-valencia-directo-hoy-preparacion-temporada-2027.html',
    '/motor/motogp/20261101/1004246000/clasificacion-carrera-sprint-motogp-sepang-directo-gran-premio-malasia-marc-marquez.html',
  ]) assert.equal(tipo(p), 'directo-f1-motogp', p);
});

test('no confunde entrevistas o noticias de motor con directos', () => {
  for (const p of [
    '/motor/f1/20261110/1004249238/charles-leclerc-no-pasa-no-acuerdo-vemos-cosas-directo-supuesto-creo-bueno-habla.html',
    '/motor/motogp/20261123/1004254800/gigi-dall-igna-director-general-ducati-marc-marquez-mayor-campeon-existe.html',
    '/motor/motogp/20261124/1004255100/marc-marquez-ofrece-ultimo-servicio-ducati-test-martes.html',
  ]) assert.equal(tipo(p), null, p);
  // Directo de fútbol: no entra en la norma de motor (la de otros deportes está pausada)
  assert.equal(tipo('/futbol/fc-barcelona/20261204/1004259200/alaves-espanyol-directo-laliga.html'), null);
});

test('piezas de horarios / dónde ver', () => {
  assert.equal(tipo('/horarios/motociclismo/20261126/1004256021/motogp-horario-canal-ver-tv-gran-premio-valencia-motociclismo.html'), 'horarios');
  assert.equal(tipo('/running/20261204/1004258812/maraton-valencia-2026-hora-empieza-verlo-seguir-corredor-directo-crs.html',
    'Maratón de Valencia 2026: a qué hora empieza, dónde verlo y cómo seguir a un corredor en directo'), 'horarios');
  assert.equal(tipo('/actualidad/20261201/1004258047/fumen-horario-laboral-dct.html', 'Los trabajadores que fumen en horario laboral'), null);
  assert.equal(tipo('/elotromundo/television/20261113/1/looks-mas-atrevidos-latin-grammy-galeria-dct.html', "Los mejores 'looks' de los Latin Grammy"), null);
});

test('las normas nuevas se añaden una vez a una instalación existente y los directos se revisan cada hora', async () => {
  const store = memoryStore();
  // Instalación anterior: solo las 3 normas iniciales, y el equipo borró «ofertas»
  await store.set('normas', baseConfig.content_types.filter((t) => ['guia-compra', 'review'].includes(t.id)).map((t, i) => ({ ...t, position: (i + 1) * 10, active: true })));
  const m = new Afiliacion({ cfg: structuredClone(baseConfig), store, log: { info() {}, warn() {} } });
  const ids = (await m.normas()).map((r) => r.id);
  assert.deepEqual(ids.slice(0, 3), ['directo-f1-motogp', 'horarios', 'directo-otros']);
  assert.ok(!ids.includes('ofertas'), 'una norma borrada no vuelve');
  assert.equal((await m.normas()).length, ids.length, 'idempotente');
  await m.borrarNorma('horarios');
  assert.ok(!(await m.normas()).some((r) => r.id === 'horarios'), 'borrada por el equipo, no reaparece');

  const hace = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const st = { urls: {
    [`${MD}/motor/f1/1/d.html`]: { content_type: 'directo-f1-motogp', first_seen: hace(5), last_checked: hace(1.5) },
    [`${MD}/motor/f1/2/viejo.html`]: { content_type: 'directo-f1-motogp', first_seen: hace(24 * 5), last_checked: hace(10) },
    [`${MD}/compras/3/g.html`]: { content_type: 'guia-compra', first_seen: hace(5), last_checked: hace(1.5) },
  }, alertas: [] };
  m.cfg.sources = { sitemaps: [], rss: [], marfeel: { enabled: false } };
  const cola = await m.iniciarRevision(st, 'test');
  assert.deepEqual(cola.items.map((i) => i.url), [`${MD}/motor/f1/1/d.html`]);
});
