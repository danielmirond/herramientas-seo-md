import test from 'node:test';
import assert from 'node:assert/strict';
import { createHoyHandler } from '../src/hoy/handler.js';
import { claveEvento, temaDeClave, anticipar } from '../src/hoy/historico.js';
import { tandaSC, serieSC, momento, inicioSC } from '../src/hoy/sc-historico.js';
import { Pauta } from '../src/planificacion/handler.js';
import { sumarDias } from '../src/planificacion/modelo.js';
import { memoryStore } from '../src/netlify/store.js';

test('clave de evento estable entre años', () => {
  assert.equal(claveEvento('LaLiga EA Sports | Real Madrid - Barcelona').clave, claveEvento('LaLiga | Barcelona - Real Madrid (2023)').clave);
  assert.equal(claveEvento('F1 | GP Abu Dhabi | Qualy').clave, claveEvento('F1 | GP Abu Dhabi 2024 | Carrera').clave);
  assert.equal(claveEvento('Actualidad'), null);
  assert.equal(temaDeClave(claveEvento('Copa del Rey | Sorteo').clave), 'copa del rey sorteo');
});

/** SC simulado: «sorteo champions» sube 6 días antes del 15-dic-2025 y cae después. */
const consultaFalsa = async ({ startDate }) => {
  const d = Math.round((Date.parse(startDate) - Date.parse('2025-12-15')) / 864e5);
  const pico = d >= -6 && d <= 1 ? 2000 - 200 * Math.abs(d) : 3;
  return [{ keys: ['sorteo champions'], clicks: pico, impressions: pico * 10 }, { keys: ['barcelona'], clicks: 500, impressions: 9000 }];
};

test('Search Console: relleno por tandas, serie y momento', async () => {
  const store = memoryStore();
  let t = 0; const ahora = () => (t += 100); // cada consulta "cuesta" 100 ms
  const r1 = await tandaSC(store, { hoy: '2026-12-05', presupuestoMs: 3000, consulta: consultaFalsa, ahora });
  assert.ok(r1.hechos.length > 10 && !r1.completo);
  for (let i = 0; i < 40 && !(await store.get('sc_estado')).completo; i++) await tandaSC(store, { hoy: '2026-12-05', presupuestoMs: 3000, consulta: consultaFalsa, ahora });
  const st = await store.get('sc_estado');
  assert.ok(st.completo && st.mas_antiguo <= inicioSC('2026-12-05'));
  const s = await serieSC(store, 'sorteo champions', { desde: '2025-11-01', hasta: '2025-12-31' });
  const m = momento(s.serie);
  assert.equal(m.pico, '2025-12-15');
  assert.equal(m.empieza, '2025-12-09');
});

test('pestañas Anticipar y ¿Cuándo?: recurrentes sin planificar y días de antelación', async () => {
  const NOW = Date.parse('2026-12-05T10:00:00Z');
  const pautaStore = memoryStore();
  const filas = (y) => [
    { id: `${y}12a`, fecha: `${y}-12-15`, tema: 'Champions League | Sorteo champions', inicio: '12:00' },
    { id: `${y}12b`, fecha: `${y}-12-08`, tema: 'LaLiga | Barcelona - Real Madrid', inicio: '21:00' },
  ];
  await pautaStore.set('meses', ['2023-12', '2024-12', '2025-12', '2026-12']);
  for (const y of [2023, 2024, 2025]) await pautaStore.set(`mes:${y}-12`, filas(y));
  await pautaStore.set('mes:2026-12', [{ id: '202612z', fecha: '2026-12-07', tema: 'LaLiga | Real Madrid - Barcelona', inicio: '21:00' }]);
  await pautaStore.set('historico_cargado', true);

  const store = memoryStore();
  const lectores = { trends: async () => ({ items: [] }), organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }) };
  const { handle, programado } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores, gsc: () => true, consultaSC: consultaFalsa });

  // Sin SC todavía: avisa
  let html = await (await handle(new Request('http://x/hoy-interesa/anticipar'))).text();
  assert.match(html, /Search Console aún no está conectado/);

  // La tarea programada guarda foto y rellena SC (varias tandas)
  for (let i = 0; i < 60; i++) { await programado(); if ((await store.get('sc_estado'))?.completo) break; }
  assert.ok(await store.get('foto:2026-12-05'));

  const r = await (await handle(new Request('http://x/api/hoy-interesa/anticipar?dias=14'))).json();
  const sorteo = r.recurrentes.find((x) => x.clave.includes('sorteo'));
  const clasico = r.recurrentes.find((x) => x.tipo === 'partido');
  assert.equal(sorteo.planificado, null);
  assert.equal(sorteo.veces, 3);
  assert.equal(sorteo.esperado, '2026-12-15');
  assert.equal(sorteo.sc.dias_antes_evento, 6);
  assert.equal(sorteo.sc.publicar_antes, '2026-12-09');
  assert.equal(clasico.planificado.fecha, '2026-12-07');

  html = await (await handle(new Request('http://x/hoy-interesa/anticipar'))).text();
  assert.match(html, /Sin planificar/);
  assert.match(html, /6 días antes/);

  const c = await (await handle(new Request('http://x/api/hoy-interesa/cuando?q=sorteo%20champions'))).json();
  assert.equal(c.momentos[0].pico, '2025-12-15');
  html = await (await handle(new Request('http://x/hoy-interesa/cuando?q=sorteo%20champions'))).text();
  assert.match(html, /<svg class="curva"/);
});

test('tendencias a futuro: «es el 22 dic», pesan menos hoy, se guardan y se aprende con cuánta antelación', async () => {
  const NOW = Date.parse('2026-12-05T16:00:00Z');
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2024-12', '2025-12', '2026-12']);
  await pautaStore.set('mes:2024-12', [{ id: '202412l', fecha: '2024-12-22', tema: 'Sorteo Lotería Navidad', inicio: '8:00' }]);
  await pautaStore.set('mes:2025-12', [{ id: '202512l', fecha: '2025-12-22', tema: 'Sorteo Lotería Navidad', inicio: '8:00' }]);
  await pautaStore.set('mes:2026-12', [{ id: '202612l', fecha: '2026-12-22', tema: 'Sorteo Lotería Navidad', inicio: '8:00' }]);
  await pautaStore.set('historico_cargado', true);
  const store = memoryStore();
  // El año pasado ya se registró: fue tendencia desde el 1 de diciembre
  await store.set('futuras', { 'evento:sorteo loteria navidad|2025-12-22': { clave: 'evento:sorteo loteria navidad', tema: 'Sorteo Lotería Navidad', fecha_evento: '2025-12-22', primera: '2025-12-01', ultima: '2025-12-21', max: 60, fuentes: ['trends'], ejemplos: ['Lotería de Navidad'] } });
  const item = { titulo: 'Lotería de Navidad', trafico: 500000, noticias: [] };
  const lectores = { trends: async () => ({ items: [item] }), organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }) };
  const { handle } = createHoyHandler({ store, pautaStore, now: () => NOW, lectores, gsc: () => false });
  const r = await (await handle(new Request('http://x/api/hoy-interesa?actualizar=1'))).json();
  // No es de hoy: sale de Candidatos y se guarda en Próximas
  assert.ok(!r.candidatos.some((x) => /loter/i.test(x.etiqueta)));
  const px = r.proximas.find((x) => x.fecha_evento === '2026-12-22');
  assert.equal(px.dias, 17);
  assert.ok(px.ahora[0].puntos < C_SIN(item));
  const html = await (await handle(new Request('http://x/hoy-interesa'))).text();
  assert.match(html, /es el 22 dic\.? · dentro de 17 días/);
  const fut = await store.get('futuras');
  assert.equal(fut['evento:sorteo loteria navidad|2026-12-22'].primera, '2026-12-05');
  const a = await (await handle(new Request('http://x/api/hoy-interesa/anticipar?dias=30'))).json();
  assert.equal(a.ya[0].fecha_evento, '2026-12-22');
  const lot = a.recurrentes.find((x) => x.clave === 'evento:sorteo loteria navidad');
  assert.equal(lot.tendencia.dias_antes, 21);
  const ha = await (await handle(new Request('http://x/hoy-interesa/anticipar?dias=30'))).text();
  assert.match(ha, /Ya es tendencia/);
  assert.match(ha, /Fue tendencia <b>21 días antes<\/b>/);
});
import * as Cm from '../src/hoy/motor.js';
const C_SIN = (item) => Cm.candidatosTrends([item])[0].puntos;

test('tendencia de un evento que vuelve pero aún no está en la pauta: «previsto el 22 dic»', async () => {
  const pautaStore = memoryStore();
  await pautaStore.set('meses', ['2025-12', '2026-12']);
  await pautaStore.set('mes:2025-12', [{ id: '202512l', fecha: '2025-12-22', tema: 'Sorteo Lotería Navidad', inicio: '8:00' }]);
  await pautaStore.set('mes:2026-12', []);
  await pautaStore.set('historico_cargado', true);
  const lectores = { trends: async () => ({ items: [{ titulo: 'Lotería de Navidad', trafico: 500000, noticias: [] }] }), organico: async () => ({ items: [] }), marfeel: async () => ({ items: [] }), x: async () => ({ items: [] }), sitemap: async () => ({ items: [] }) };
  const { handle } = createHoyHandler({ store: memoryStore(), pautaStore, now: () => Date.parse('2026-12-05T16:00:00Z'), lectores, gsc: () => false });
  const html = await (await handle(new Request('http://x/hoy-interesa'))).text();
  assert.match(html, /previsto el 22 dic\.? · dentro de 17 días · aún no está en la pauta/);
});
