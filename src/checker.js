import { analyzeHtml, classify, evaluate, isExcluded, maxSeverity } from './analyzer.js';
import { fetchText, pool } from './fetcher.js';
import { collectUrls } from './sources/index.js';
import { notifyTeams } from './notifier/teams.js';

/** Revisa una URL: descarga, clasifica y aplica normas. No toca la BD. */
export async function inspectUrl(url, cfg) {
  const res = await fetchText(url, cfg);
  if (!res.ok) return { url, status_code: res.status, error: res.error || `HTTP ${res.status}`, page: null, type: null, issues: [] };
  const page = analyzeHtml(res.text, res.finalUrl || url, cfg);
  page.url = url; // conservamos la URL original como clave
  const cls = classify(page, cfg.content_types);
  const issues = evaluate(page, cls?.type, cfg);
  return { url, status_code: res.status, error: null, page, type: cls?.type || null, matched_by: cls?.matched_by || [], issues };
}

/** Persiste el resultado y abre/actualiza/cierra la alerta. */
export function applyResult(db, r, meta = {}) {
  db.upsertUrl({
    url: r.url,
    title: r.page?.title, section: r.page?.section,
    content_type: r.type?.id || null, matched_by: r.matched_by?.join(',') || null,
    sources: meta.sources?.join(',') || null, lastmod: meta.lastmod || null, pageviews: meta.pageviews ?? null,
    status_code: r.status_code, error: r.error,
    affiliate_count: r.page?.affiliate_count ?? 0, by_network: r.page?.by_network, links: r.page?.affiliate_links,
  });
  db.logCheck({
    url: r.url, content_type: r.type?.id, section: r.page?.section, affiliate_count: r.page?.affiliate_count,
    issue_codes: r.issues.map((i) => i.code).join(','), severity: r.issues.length ? maxSeverity(r.issues.map((i) => i.severity)) : null, error: r.error,
  });
  if (r.error) return { action: 'error' }; // un fallo de descarga no abre ni cierra alertas

  const open = db.openAlertFor(r.url);
  if (r.issues.length) {
    const data = { url: r.url, content_type: r.type?.id, severity: maxSeverity(r.issues.map((i) => i.severity)), issues: r.issues };
    if (open) { db.updateAlert(open.id, data); return { action: 'updated', id: open.id, data }; }
    const ignored = db.ignoredAlertFor(r.url);
    if (ignored && ignored.issue_codes === r.issues.map((i) => i.code).join(',')) return { action: 'ignored' };
    return { action: 'opened', id: db.createAlert(data), data };
  }
  if (open) { db.setStatus(open.id, 'resolved', 'sistema'); return { action: 'resolved', id: open.id }; }
  return { action: 'ok' };
}

function needsCheck(db, item, cfg) {
  const prev = db.getUrl(item.url);
  if (!prev) return true;
  if (item.lastmod && prev.lastmod && item.lastmod > prev.lastmod) return true; // contenido actualizado
  if (item.lastmod && !prev.lastmod) return true;
  const age = Date.now() - new Date(prev.last_checked).getTime();
  return age > (cfg.crawl.recheck_after_hours || 24) * 3600e3;
}

/** Ejecución completa: fuentes -> revisión -> alertas -> Teams. */
export async function runCheck(cfg, db, { trigger = 'manual', log = console } = {}) {
  const runId = db.startRun(trigger);
  const errors = [];
  const { items, errors: srcErrors } = await collectUrls(cfg, log);
  errors.push(...srcErrors);

  const queue = new Map();
  for (const it of items) if (!isExcluded(it.url, cfg) && needsCheck(db, it, cfg)) queue.set(it.url, it);
  for (const url of db.openAlertUrlsDue(cfg.crawl.recheck_open_alerts_hours || 3)) {
    if (!queue.has(url)) queue.set(url, { url, sources: ['recheck'] });
  }
  // Prioriza por páginas vistas (Marfeel) y luego por fecha
  const todo = [...queue.values()]
    .sort((a, b) => (b.pageviews || 0) - (a.pageviews || 0) || String(b.lastmod).localeCompare(String(a.lastmod)))
    .slice(0, cfg.crawl.max_urls_per_run || 300);
  log.info?.(`[run ${runId}] ${items.length} URLs en fuentes, ${todo.length} a revisar`);

  const opened = [];
  const resolved = [];
  await pool(todo, cfg.crawl.concurrency || 4, async (it) => {
    try {
      const r = await inspectUrl(it.url, cfg);
      const out = applyResult(db, r, it);
      if (out.action === 'error') errors.push(`${it.url}: ${r.error}`);
      if (out.action === 'opened') opened.push(out.id);
      if (out.action === 'resolved') resolved.push(out.id);
    } catch (e) {
      errors.push(`${it.url}: ${e.message}`);
    }
  });

  const enrich = (id) => {
    const a = db.getAlert(id);
    return { ...a, issues: JSON.parse(a.issues || '[]'), content_type_name: cfg.content_types.find((t) => t.id === a.content_type)?.name || a.content_type };
  };
  const sev = { alta: 0, media: 1, baja: 2 };
  const openedFull = opened.map(enrich).sort((a, b) => sev[a.severity] - sev[b.severity] || (b.pageviews || 0) - (a.pageviews || 0));
  const resolvedFull = resolved.map(enrich);
  const sent = await notifyTeams(cfg, { opened: openedFull, resolved: resolvedFull }, log);
  db.markNotified(sent.opened);
  db.markResolvedNotified(sent.resolved);
  errors.push(...sent.errors);

  const summary = { run_id: runId, candidates: items.length, checked: todo.length, new_alerts: opened.length, resolved: resolved.length, errors };
  db.finishRun(runId, summary);
  log.info?.(`[run ${runId}] revisadas ${todo.length} · nuevas ${opened.length} · resueltas ${resolved.length} · errores ${errors.length}`);
  return summary;
}
