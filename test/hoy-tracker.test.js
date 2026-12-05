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
