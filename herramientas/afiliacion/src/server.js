// Servidor Node para npm start / Docker / Fly: adapta http.IncomingMessage al manejador estándar de app.js
// y lanza la revisión periódica con un temporizador. En Netlify no se usa (ver netlify/functions).
import http from 'node:http';
import { loadConfig } from './config.js';
import { openStore } from './store.js';
import { runCheck } from './checker.js';
import { handle } from './app.js';
import { setBase } from './views.js';

setBase(process.env.BASE_PATH || '');

const cfg = loadConfig();
const db = await openStore();
const PORT = Number(process.env.PORT || 3000);
const INTERVAL_MIN = Number(process.env.CHECK_INTERVAL_MINUTES ?? 60);
const log = { info: (...a) => console.log(new Date().toISOString(), ...a), warn: (...a) => console.warn(new Date().toISOString(), ...a) };

let running = null;
const runtime = {
  running: () => !!running,
  async startRun(trigger) {
    if (running) return { already: true };
    running = runCheck(cfg, db, { trigger, log }).then(() => db.save()).catch((e) => log.warn('[run] fallo', e)).finally(() => { running = null; });
    return { already: false };
  },
};

const readRaw = (req) => new Promise((ok) => { const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => ok(Buffer.concat(chunks))); });

const server = http.createServer(async (nreq, nres) => {
  const headers = Object.fromEntries(Object.entries(nreq.headers).filter(([, v]) => typeof v === 'string'));
  const body = ['GET', 'HEAD'].includes(nreq.method) ? undefined : await readRaw(nreq);
  const req = new Request(`http://${nreq.headers.host || 'localhost'}${nreq.url}`, { method: nreq.method, headers, body });
  const res = await handle(req, { cfg, db, runtime, log });
  nres.writeHead(res.status, Object.fromEntries(res.headers));
  nres.end(Buffer.from(await res.arrayBuffer()));
});

server.listen(PORT, () => {
  log.info(`Panel en http://localhost:${PORT} · normas: ${cfg._file} · datos: ${db.adapter.name} · revisión cada ${INTERVAL_MIN || '∞'} min`);
  if (INTERVAL_MIN > 0) {
    setTimeout(() => runtime.startRun('arranque'), 5000);
    setInterval(() => runtime.startRun('programada'), INTERVAL_MIN * 60e3);
  }
});
