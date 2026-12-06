import test from 'node:test';
import assert from 'node:assert/strict';
import { zonedMidnight, addDays, localDate, localHour } from '../src/reports.js';

test('medianoche en Madrid, invierno y verano', () => {
  assert.equal(zonedMidnight('2026-01-15', 'Europe/Madrid').toISOString(), '2026-01-14T23:00:00.000Z');
  assert.equal(zonedMidnight('2026-07-15', 'Europe/Madrid').toISOString(), '2026-07-14T22:00:00.000Z');
  // día del cambio de hora (29 marzo 2026): la medianoche aún es UTC+1
  assert.equal(zonedMidnight('2026-03-29', 'Europe/Madrid').toISOString(), '2026-03-28T23:00:00.000Z');
  assert.equal(zonedMidnight('2026-10-25', 'Europe/Madrid').toISOString(), '2026-10-24T22:00:00.000Z');
});

test('utilidades de fecha', () => {
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(localDate('2026-07-14T22:30:00Z', 'Europe/Madrid'), '2026-07-15');
  assert.equal(localHour('2026-07-15T07:00:00Z', 'Europe/Madrid'), 9);
});
