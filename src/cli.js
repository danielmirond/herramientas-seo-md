import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { runCheck, inspectUrl } from './checker.js';
import { sendTestMessage } from './notifier/teams.js';
import { applyRules } from './rules-store.js';
import { generateDailyReport, sendDailyReport, reportConfig, localDate, addDays, dailyFacts } from './reports.js';

const [cmd, arg] = process.argv.slice(2);
const cfg = loadConfig();
applyRules(cfg, openDb());
const log = { info: (...a) => console.log(...a), warn: (...a) => console.warn(...a) };

if (cmd === 'check') {
  const db = openDb();
  const s = await runCheck(cfg, db, { trigger: 'cli', log });
  if (s.errors.length) console.warn(`Errores:\n- ${s.errors.slice(0, 20).join('\n- ')}`);
} else if (cmd === 'url' && arg) {
  const r = await inspectUrl(arg, cfg);
  console.log(JSON.stringify({
    url: r.url, status: r.status_code, error: r.error, title: r.page?.title, section: r.page?.section,
    tipo: r.type?.name || '(no aplica ninguna norma)', detectado_por: r.matched_by,
    enlaces_afiliacion: r.page?.affiliate_count, por_red: r.page?.by_network, incidencias: r.issues,
  }, null, 2));
} else if (cmd === 'report') {
  const db = openDb();
  const date = arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : addDays(localDate(new Date(), reportConfig(cfg).timezone), -1);
  const rep = generateDailyReport(cfg, db, date);
  console.log(`Informe del ${date}`);
  for (const [k, v] of dailyFacts(rep)) console.log(`  ${k}: ${v}`);
  if (process.argv.includes('--send')) {
    const r = await sendDailyReport(cfg, db, rep);
    console.log(r.sent ? 'Enviado a Teams.' : `No enviado: ${r.reason}`);
  }
} else if (cmd === 'test-teams') {
  await sendTestMessage(cfg);
  console.log('Mensaje de prueba enviado a Teams.');
} else {
  console.log(`Uso:
  npm run check             Ejecuta una revisión completa (fuentes -> alertas -> Teams)
  npm run check:url <URL>   Revisa una URL sin guardar nada (útil para probar normas)
  npm run test:teams        Envía un mensaje de prueba al webhook de Teams
  npm run report [AAAA-MM-DD] [-- --send]   Genera el informe diario (por defecto, ayer) y opcionalmente lo envía`);
}
