// Revisión completa en segundo plano (fuentes -> alertas -> Teams), hasta 15 min.
// Solo con RUN_TOKEN (lo envían cron.mjs y el panel). Marca "en curso" en el estado para que el panel lo sepa.
import { loadConfig } from '../../herramientas/afiliacion/src/config.js';
import { openStore } from '../../herramientas/afiliacion/src/store.js';
import { runCheck } from '../../herramientas/afiliacion/src/checker.js';
import { bearerOk } from '../../herramientas/afiliacion/src/app.js';

const log = { info: (...a) => console.log(...a), warn: (...a) => console.warn(...a) };

export default async (req) => {
  if (!bearerOk(req)) return new Response('No autorizado', { status: 401 });
  const cfg = loadConfig();
  const db = await openStore();
  if (db.isRunning()) return new Response('Ya hay una revisión en curso');
  // Bloqueo con doble comprobación: dos disparos casi simultáneos (cron + panel) pasan ambos el isRunning();
  // tras marcar y esperar, solo sigue el que ve su propia marca en el estado guardado.
  const mine = new Date().toISOString();
  db.setRunning(mine);
  await db.save();
  await new Promise((r) => setTimeout(r, 1500));
  const fresh = await db.adapter.load();
  if (fresh?.running_since !== mine) return new Response('Otra revisión acaba de empezar');
  try {
    const s = await runCheck(cfg, db, { trigger: req.headers.get('x-trigger') || 'programada', log });
    log.info('[background] fin', JSON.stringify({ checked: s.checked, new_alerts: s.new_alerts, resolved: s.resolved, errors: s.errors.length }));
  } catch (e) {
    log.warn('[background] fallo', e);
  } finally {
    db.setRunning(null);
    await db.save({ merge: true });
  }
  return new Response('ok');
};
