// Monta dist/informe-diario-md/: lo que hay que copiar en el repo del Informe diario de MD.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist/informe-diario-md');
const LIB = [
  'analyzer.js', 'checker.js', 'fetcher.js', 'config-core.js', 'rules-store.js', 'reports.js',
  'sources/index.js', 'sources/sitemap.js', 'sources/rss.js', 'sources/marfeel.js', 'notifier/teams.js',
  'netlify/motor.js', 'netlify/store.js', 'netlify/ui.js', 'netlify/handler.js', 'netlify/config.js',
  'pauta.js', 'planificacion/modelo.js', 'planificacion/ui.js', 'planificacion/handler.js', 'planificacion/historico.json', 'discover/handler.js', 'hoy/fuentes.js', 'hoy/motor.js', 'hoy/handler.js', 'hoy/historico.js', 'hoy/sc-historico.js', 'hoy/tracker.js', 'hoy/recurrentes.js',
];
fs.rmSync(OUT, { recursive: true, force: true });
for (const f of LIB) {
  const dst = path.join(OUT, 'herramientas-seo', f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'src', f), dst);
}
fs.cpSync(path.join(ROOT, 'netlify-pestana/netlify'), path.join(OUT, 'netlify'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'netlify-pestana/README.md'), path.join(OUT, 'LEEME-herramientas-seo.md'));
console.log(`Paquete listo en ${path.relative(ROOT, OUT)}/`);
