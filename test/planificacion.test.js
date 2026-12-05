import test from 'node:test';
import assert from 'node:assert/strict';
import { createPautaHandler } from '../src/planificacion/handler.js';
import { memoryStore } from '../src/netlify/store.js';
import * as M from '../src/planificacion/modelo.js';

// Extracto real de la hoja (copiar celdas de Google Sheets = TSV)
const HOJA = [
  ['', '', 'Pendientes de confirmación', 'No planificados anteriormente', 'Confirmados'],
  ['Tema', 'H. inicio directo', 'Hora evento', 'Retransmisión', 'SECCION', '', 'Horas', 'Uuid', 'URL'],
  ['viernes, 4 de diciembre'],
  ['Actualidad', '9:00 - 21:00', '', 'PAUTA'],
  ['Sorteo Copa del Rey', '12:30', '13:00', ''],
  ['LaLiga | Alavés - Espanyol', '20:30', '21:00', 'Movistar'],
  ['F1 | GP Abu Dhabi | Practice 1', '10:00', '10:30', 'DAZN'],
  ['sábado, 5 de diciembre'],
  ['LaLiga | Barcelona - Celta', '19:00', '21:00', 'Movistar', 'Helena'],
  ['TOTAL HORAS SEMANA'],
].map((r) => r.join('\t')).join('\n');

const NOW = Date.parse('2026-12-04T20:00:00Z'); // viernes 4, 21:00 en Madrid

test('modelo: semanas como la hoja (martes a lunes), horas e importación', () => {
  assert.equal(M.inicioSemana('2026-12-05'), '2026-12-01');
  assert.equal(M.nombreSemana('2026-12-01'), '1/12 - 7/12');
  assert.equal(M.horasEstimadas({ inicio: '9:00 - 21:00' }).horas, 12);
  assert.equal(M.horasEstimadas({ inicio: '19:00', hora: '21:00', tema: 'LaLiga | Barcelona - Celta' }).horas, 4);
  assert.equal(M.horasEstimadas({ inicio: '19:00', horas: '2,5' }).horas, 2.5);
  const { eventos } = M.importar(HOJA, { ref: NOW });
  assert.equal(eventos.length, 5);
  assert.deepEqual(eventos.map((e) => e.fecha), ['2026-12-04', '2026-12-04', '2026-12-04', '2026-12-04', '2026-12-05']);
  assert.equal(eventos[0].retransmision, '', 'PAUTA no es una retransmisión');
  assert.equal(eventos.find((e) => e.tema.includes('Celta')).seccion, 'Helena');
  assert.ok(M.requiereAfiliacion(eventos.find((e) => e.tema.includes('Alavés'))));
  assert.ok(!M.requiereAfiliacion(eventos.find((e) => e.tema.includes('Sorteo'))));
  assert.ok(M.enCurso(eventos.find((e) => e.tema.includes('Alavés')), NOW));
  assert.match(M.aIcs(eventos), /DTSTART;TZID=Europe\/Madrid:20261204T203000/);
});

test('pestaña de planificación: importar, ver semana, editar, estado, copiar semana, CSV y API', async () => {
  const store = memoryStore();
  const { handle } = createPautaHandler({ store, now: () => NOW });
  const S = 'https://informe-diario-md.netlify.app';
  const auth = { authorization: `Basic ${Buffer.from('ana:x').toString('base64')}` };
  const get = (p) => handle(new Request(S + p, { headers: auth }));
  const post = (p, body) => handle(new Request(S + p, { method: 'POST', body: new URLSearchParams(body).toString(), headers: { ...auth, 'content-type': 'application/x-www-form-urlencoded' } }));

  let r = await post('/pauta/importar', { texto: HOJA, estado: 'confirmado', accion: 'previa' });
  assert.match(await r.text(), /5 filas · 5 nuevas/);
  r = await post('/pauta/importar', { texto: HOJA, estado: 'confirmado', accion: 'importar' });
  assert.equal(r.status, 303);
  r = await post('/pauta/importar', { texto: HOJA, estado: 'confirmado', accion: 'importar' });
  assert.match(decodeURIComponent(r.headers.get('location')), /Importadas 0 filas \(5 ya estaban\)/);

  let page = await (await get('/pauta')).text();
  assert.match(page, /Planificación de directos/);
  assert.match(page, /1\/12 - 7\/12/);
  assert.match(page, /En directo<\/span> <a[^>]*>LaLiga \| Alavés - Espanyol/);
  assert.match(page, /class="af"[^>]*>★/);
  assert.match(page, /href="\/afiliacion"/, 'pestañas comunes');

  r = await post('/pauta/guardar', { fecha: '2026-12-06', competicion: 'F1', partido: 'GP Abu Dhabi | Carrera', inicio: '13:00', hora: '14:00', retransmision: 'DAZN', estado: 'no_planificado' });
  assert.equal(r.status, 303);
  r = await post('/pauta/guardar', { fecha: '2026-12-06', partido: '', inicio: '25' });
  assert.match(await r.text(), /Indica el tema/);

  let api = await (await get('/api/pauta?semana=2026-12-04')).json();
  assert.equal(api.directos.length, 6);
  const carrera = api.directos.find((e) => e.tema === 'F1 | GP Abu Dhabi | Carrera');
  assert.equal(carrera.creado_por, 'ana');
  assert.equal(carrera.afiliacion, true);
  assert.equal(api.resumen.por_estado.no_planificado, 1);

  await post(`/pauta/${carrera.id}/estado`, { estado: 'confirmado' });
  await post('/pauta/guardar', { id: carrera.id, fecha: '2026-12-06', tema: 'F1 | GP Abu Dhabi | Carrera', inicio: '13:00', retransmision: 'DAZN', estado: 'confirmado', url: 'https://www.mundodeportivo.com/motor/f1/20261206/1004259999/f1-gp-abu-dhabi-directo-carrera.html' });
  api = await (await get('/api/pauta?semana=2026-12-04')).json();
  const c2 = api.directos.find((e) => e.id === carrera.id);
  assert.equal(c2.estado, 'confirmado');
  assert.equal(c2.uuid, '1004259999');

  r = await post('/pauta/copiar-semana', { semana: '2026-12-08' });
  assert.match(decodeURIComponent(r.headers.get('location')), /Copiadas 6 filas/);
  api = await (await get('/api/pauta?semana=2026-12-08')).json();
  assert.ok(api.directos.every((e) => e.estado === 'pendiente' && !e.url));

  const csv = await (await get('/pauta/semana.csv?semana=2026-12-01')).text();
  assert.match(csv, /Fecha;Tema;H\. inicio directo/);
  r = await post(`/pauta/${carrera.id}/borrar`, {});
  api = await (await get('/api/pauta?semana=2026-12-04')).json();
  assert.equal(api.directos.length, 5);
});
