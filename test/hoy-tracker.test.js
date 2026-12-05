import test from 'node:test';
import assert from 'node:assert/strict';
import { createHoyHandler } from '../src/hoy/handler.js';
import { parseTracker, episodios } from '../src/hoy/tracker.js';
import { memoryStore } from '../src/netlify/store.js';

const CSV = `fecha,term,trafico,category,entity_kind
2025-12-01,sorteo copa del rey,2000,Sports,EVENT
2025-12-02,sorteo copa del rey,5000,Sports,EVENT
2025-12-03,sorteo copa del rey,20000,Sports,EVENT
2025-12-10,behobia san sebastian,10000,Sports,EVENT
2025-12-11,behobia san sebastian,50000,Sports,EVENT
2025-12-11,receta turron,90000,Food,
2026-03-10,behobia san sebastian,1000,Sports,EVENT`;

test('tracker: parseo y episodios', () => {
  const f = parseTracker(CSV);
  assert.equal(f.length, 7);
  const eps = episodios(f);
  assert.equal(eps.filter((e) => e.term === 'behobia san sebastian').length, 2); // hueco > 4 días
  const s = eps.find((e) => e.term === 'sorteo copa del rey');
  assert.equal(s.dias, 3); assert.equal(s.pico, '2025-12-03');
  assert.throws(() => parseTracker('a,b\n1,2'), /fecha/);
});

test('tracker: aprende antelación de lo planificado y propone lo que faltó', async () => {
  const NOW = Date.parse('2026-12-05T10:00:00Z');
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2025-12']);
  await pautaStore.set('mes:2025-12', [{ id: 'a', fecha: '2025-12-04', tema: 'Copa del Rey | Sorteo', inicio: '13:00' }]);
  await pautaStore.set('historico_cargado', true);
  const store = memoryStore();
  const lectores = { trends: async () => [], organico: async () => [], marfeel: async () => [], x: async () => [], sitemap: async () => [] };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores });
  const res = await handle(new Request('https://x/api/hoy-interesa/tracker', { method: 'POST', body: new URLSearchParams({ datos: CSV }) }));
  const r = await res.json();
  assert.equal(r.enPauta.length, 1);
  assert.equal(r.enPauta[0].dias_antes, 3);
  assert.deepEqual(r.propuestas.map((p) => p.tema), ['behobia san sebastian']);
  assert.equal(r.propuestas[0].proxima, '2026-12-11');
  assert.ok((await store.get('futuras'))[`${r.enPauta[0].clave}|2025-12-04`]);
  const pag = await (await handle(new Request('https://x/hoy-interesa/tracker'))).text();
  assert.match(pag, /behobia/); assert.match(pag, /pauta\/nuevo\?fecha=2026-12-11/);
});

import { pascua, fechaYPrecision, citasEntre, CITAS } from '../src/hoy/recurrentes.js';

test('citas no deportivas: reglas de fecha', () => {
  assert.equal(pascua(2026), '2026-04-05');
  assert.equal(pascua(2027), '2027-03-28');
  const c = (t) => CITAS.find((x) => x.tema === t);
  assert.equal(fechaYPrecision(c('Black Friday'), 2026).fecha, '2026-11-27');
  assert.equal(fechaYPrecision(c('Cambio de hora (horario de invierno)'), 2026).fecha, '2026-10-25');
  assert.equal(fechaYPrecision(c('Día de la Madre'), 2026).fecha, '2026-05-03');
  assert.deepEqual(fechaYPrecision(c('Premios Óscar: gala'), 2027), { fecha: '2027-03-14', aprox: false });
  assert.equal(fechaYPrecision(c('Premios Goya: gala'), 2027).aprox, true);
  const e = citasEntre('2027-05-01', '2027-05-31').filter((x) => /Eurovisión/.test(x.tema));
  assert.ok(e[0].tema.includes('semifinales') && e[0].fecha < e[1].fecha);
});

test('Anticipar: citas no deportivas, con lo ya planificado marcado', async () => {
  const NOW = Date.parse('2026-12-05T10:00:00Z');
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2026-12']);
  await pautaStore.set('mes:2026-12', [{ id: 'l', fecha: '2026-12-22', tema: 'Sorteo Lotería de Navidad', inicio: '08:30' }]);
  await pautaStore.set('historico_cargado', true);
  const store = memoryStore();
  const lectores = { trends: async () => [], organico: async () => [], marfeel: async () => [], x: async () => [], sitemap: async () => [] };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores });
  const r = await (await handle(new Request('https://x/api/hoy-interesa/anticipar?dias=30'))).json();
  const lot = r.citas.find((c) => c.tema === 'Lotería de Navidad');
  assert.equal(lot.planificado.id, 'l');
  const campanadas = r.citas.find((c) => c.tema === 'Campanadas de Nochevieja');
  assert.equal(campanadas.planificado, null);
  assert.ok(!r.citas.some((c) => c.tema === 'Premios Óscar: gala')); // aún lejos
  const pag = await (await handle(new Request('https://x/hoy-interesa/anticipar?dias=30'))).text();
  assert.match(pag, /Citas no deportivas/); assert.match(pag, /Campanadas/);
  // Tracker: lo no deportivo con fecha también se propone
  const csv = 'fecha,term,trafico,category,entity_kind\n2026-05-14,eurovision 2026,200000,Entertainment,\n2026-05-16,eurovision 2026,500000,Entertainment,\n2026-06-02,muere actor famoso,200000,Entertainment,';
  const t = await (await handle(new Request('https://x/api/hoy-interesa/tracker', { method: 'POST', body: new URLSearchParams({ datos: csv }) }))).json();
  assert.deepEqual(t.propuestas.map((p) => [p.tema, p.ambito, p.proxima]), [['eurovision 2026', 'otros', '2027-05-15']]);
});

test('Candidatos ahora: una tendencia de una cita no deportiva sale con «es el 31 dic»', async () => {
  const NOW = Date.parse('2026-12-05T16:00:00Z');
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2026-12']); await pautaStore.set('mes:2026-12', []); await pautaStore.set('historico_cargado', true);
  const store = memoryStore();
  const items = [{ titulo: 'campanadas nochevieja 2026 presentadores', trafico: 50000, noticias: [] }, { titulo: 'renta 2026', trafico: 50000, noticias: [] }, { titulo: 'Pau Cubarsí', trafico: 50000, noticias: [] }];
  const lectores = { trends: async () => ({ items }), organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }) };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores, gsc: () => false });
  const r = await (await handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  assert.ok(!r.candidatos.some((x) => /campanadas/i.test(x.etiqueta)));
  const px = r.proximas.find((x) => x.tema === 'Campanadas de Nochevieja');
  assert.deepEqual([px.fecha_evento, px.sin_pauta, px.ahora[0].etiqueta], ['2026-12-31', true, 'campanadas nochevieja 2026 presentadores']);
  assert.ok(r.candidatos.some((x) => /renta/i.test(x.etiqueta)) && r.candidatos.some((x) => /cubars/i.test(x.etiqueta)));
  const html = await (await handle(new Request('http://x/hoy-interesa'))).text();
  assert.match(html, /Próximas/);
  assert.match(html, /es el 31 dic\.? · dentro de 26 días · aún no está en la pauta/);
  assert.match(html, /pauta\/nuevo\?fecha=2026-12-31/);
  // Queda guardada aunque mañana deje de ser tendencia…
  items.length = 0;
  const r2 = await (await createHoyHandler({ store, pautaStore, now: () => Date.parse('2026-12-10T16:00:00Z'), lectores, gsc: () => false }).handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  assert.ok(r2.proximas.some((x) => x.tema === 'Campanadas de Nochevieja' && !x.ahora.length));
  // …y el 31 de diciembre vuelve a Candidatos
  const r3 = await (await createHoyHandler({ store, pautaStore, now: () => Date.parse('2026-12-31T10:00:00Z'), lectores, gsc: () => false }).handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  const c = r3.candidatos.find((x) => x.etiqueta === 'Campanadas de Nochevieja');
  assert.deepEqual(c.fuentes, ['proximas']);
  assert.ok(!r3.proximas.some((x) => x.tema === 'Campanadas de Nochevieja'));
});

test('tracker: si el tema es una cita del calendario, la próxima fecha sale de su regla', async () => {
  const pautaStore = memoryStore();
  await pautaStore.set('meses', []); await pautaStore.set('historico_cargado', true);
  const lectores = { trends: async () => [], organico: async () => [], marfeel: async () => [], x: async () => [], sitemap: async () => [] };
  const { handle } = createHoyHandler({ store: memoryStore(), pautaStore, now: () => Date.parse('2026-12-05T10:00:00Z'), lectores });
  const csv = 'fecha,term,trafico,category,entity_kind\n2026-11-27,black friday,1000000,Shopping,EVENT\n2026-05-16,eurovision 2026,500000,Entertainment,';
  const t = await (await handle(new Request('https://x/api/hoy-interesa/tracker', { method: 'POST', body: new URLSearchParams({ datos: csv }) }))).json();
  const bf = t.propuestas.find((p) => p.tema === 'black friday');
  assert.deepEqual([bf.proxima, bf.aprox, bf.cita], ['2027-11-26', false, 'Black Friday']);
  assert.equal(t.resumen.desde, '2026-05-16');
});

test('Próximas: quitar una que no es y recuperarla', async () => {
  const NOW = Date.parse('2026-12-05T16:00:00Z');
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2026-12']); await pautaStore.set('mes:2026-12', []); await pautaStore.set('historico_cargado', true);
  const store = memoryStore();
  const lectores = { trends: async () => ({ items: [{ titulo: 'campanadas nochevieja', trafico: 50000, noticias: [] }] }), organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }) };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores, gsc: () => false });
  const r = await (await handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  const k = r.proximas[0].k;
  await handle(new Request('http://x/hoy-interesa/proximas', { method: 'POST', body: new URLSearchParams({ accion: 'quitar', k }) }));
  const r2 = await (await handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  assert.equal(r2.proximas.length, 0); assert.equal(r2.quitadas, 1);
  assert.match(await (await handle(new Request('http://x/hoy-interesa'))).text(), /Recuperar 1 quitadas/);
  // El día del evento tampoco vuelve
  const r3 = await (await createHoyHandler({ store, pautaStore, now: () => Date.parse('2026-12-31T10:00:00Z'), lectores: { ...lectores, trends: async () => ({ items: [] }) }, gsc: () => false }).handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  assert.ok(!r3.candidatos.some((c) => c.fuentes.includes('proximas')));
  await handle(new Request('http://x/hoy-interesa/proximas', { method: 'POST', body: new URLSearchParams({ accion: 'recuperar' }) }));
  const r4 = await (await handle(new Request('http://x/api/hoy-interesa'))).json();
  assert.equal(r4.proximas.length, 1);
});
