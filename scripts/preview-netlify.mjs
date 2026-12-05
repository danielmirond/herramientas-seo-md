// Previsualiza la pestaña en local: npm run preview:netlify  ->  http://localhost:8888/afiliacion
import http from 'node:http';
process.env.AFILIACION_STORE_DIR ||= new URL('../data/netlify-local', import.meta.url).pathname;
const { handle: afiliacion, tickProgramado } = await import('../src/netlify/handler.js');
const { handle: pauta } = await import('../src/planificacion/handler.js');
const { handle: hoy } = await import('../src/hoy/handler.js');
const { handle: discover } = await import('../src/discover/handler.js');
const { handle: hoy } = await import('../src/hoy/handler.js');
const { handle: discover } = await import('../src/discover/handler.js');
const PORT = Number(process.env.PORT || 8888);
http.createServer(async (req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end('<p>Aquí va el archivo de Informes de audiencia. <a href="/afiliacion">Afiliación</a> · <a href="/pauta">Planificación de directos</a></p>'); }
  const chunks = []; for await (const c of req) chunks.push(c);
  const handle = /^\/(api\/)?pauta(\/|\?|$)/.test(req.url) ? pauta : /^\/(api\/)?hoy-interesa/.test(req.url) ? hoy : /^\/discover/.test(req.url) ? discover : afiliacion;
  const r = await handle(new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }));
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log(`Herramientas en http://localhost:${PORT}/afiliacion y /pauta`));
if (process.argv.includes('--tick')) setInterval(() => tickProgramado().catch(console.error), 60e3);
