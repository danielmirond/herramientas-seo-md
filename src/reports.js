import { post } from './notifier/teams.js';

/* ----------------------------- Fechas en zona horaria ----------------------------- */
const tzOffsetMs = (t, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
};
/** Instante UTC de las 00:00 de `date` (YYYY-MM-DD) en la zona `tz`. */
export function zonedMidnight(date, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - tzOffsetMs(guess, tz);
  t = guess - tzOffsetMs(t, tz); // corrige cambios de hora
  return new Date(t);
}
export const localDate = (d, tz) => new Date(d).toLocaleDateString('sv-SE', { timeZone: tz });
export const localHour = (d, tz) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(d)));
export const addDays = (date, n) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

export function reportConfig(cfg) {
  const r = cfg.reports?.daily || {};
  return {
    enabled: r.enabled ?? true,
    hour: r.hour ?? 9,
    timezone: r.timezone || 'Europe/Madrid',
    teams: r.teams ?? true,
    webhook_url: r.webhook_url || cfg.teams.webhook_url,
    top_n: r.top_n ?? 10,
    stale_hours: r.stale_hours ?? 72,
  };
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const median = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10;
};

/* ----------------------------- Cálculo del informe ----------------------------- */
/**
 * Informe del día `date` (zona del informe). Métricas de actividad del día +
 * foto de las alertas pendientes en el momento de generarlo.
 */
export function buildDailyReport(cfg, db, date) {
  const rc = reportConfig(cfg);
  const from = zonedMidnight(date, rc.timezone).toISOString();
  const to = zonedMidnight(addDays(date, 1), rc.timezone).toISOString();
  const q = (sql, ...p) => db.raw.prepare(sql).all(...p);
  const one = (sql, ...p) => db.raw.prepare(sql).get(...p);
  const typeName = (id) => cfg.content_types.find((t) => t.id === id)?.name || id || 'Sin norma';

  // URLs vistas por primera vez en el día y resultado de su PRIMERA revisión
  const fresh = q(`
    WITH first AS (
      SELECT c.* FROM checks c JOIN (SELECT url, MIN(id) mid FROM checks WHERE error IS NULL GROUP BY url) f ON c.id = f.mid
    )
    SELECT u.url, u.content_type, u.section, first.id first_id, first.issue_codes first_issues,
           EXISTS(SELECT 1 FROM alerts a WHERE a.url = u.url AND a.status = 'open') still_open
    FROM urls u LEFT JOIN first ON first.url = u.url
    WHERE u.first_seen >= ? AND u.first_seen < ?`, from, to);
  // Solo cuentan las URLs con norma y con una primera revisión registrada
  const withRule = fresh.filter((r) => r.content_type && r.first_id != null);
  const okFirst = withRule.filter((r) => !r.first_issues);
  const okNow = withRule.filter((r) => !r.still_open);

  const checked = one('SELECT COUNT(*) n, COUNT(DISTINCT url) urls FROM checks WHERE at >= ? AND at < ?', from, to);
  const fetchErrors = one('SELECT COUNT(DISTINCT url) n FROM checks WHERE at >= ? AND at < ? AND error IS NOT NULL', from, to).n;
  const opened = q('SELECT id, severity, content_type, issue_codes FROM alerts WHERE created_at >= ? AND created_at < ?', from, to);
  const resolved = q("SELECT created_at, resolved_at, resolved_by FROM alerts WHERE status = 'resolved' AND resolved_at >= ? AND resolved_at < ?", from, to);
  const ignored = one("SELECT COUNT(*) n FROM alerts WHERE status = 'ignored' AND resolved_at >= ? AND resolved_at < ?", from, to).n;
  const hoursToFix = resolved.map((r) => (new Date(r.resolved_at) - new Date(r.created_at)) / 36e5);

  // Por tipo de contenido
  const types = new Map();
  const T = (id) => {
    if (!types.has(id)) types.set(id, { id, name: typeName(id), new_urls: 0, ok_first_check: 0, opened: 0, open_now: 0 });
    return types.get(id);
  };
  cfg.content_types.forEach((t) => T(t.id));
  withRule.forEach((r) => { T(r.content_type).new_urls++; if (!r.first_issues) T(r.content_type).ok_first_check++; });
  opened.forEach((a) => T(a.content_type).opened++);

  // Pendientes ahora
  const nowIso = new Date().toISOString();
  const open = q(`SELECT a.id, a.url, a.severity, a.content_type, a.issue_codes, a.issues, a.created_at, u.title, u.section, u.pageviews
                  FROM alerts a LEFT JOIN urls u ON u.url = a.url WHERE a.status = 'open'`);
  open.forEach((a) => T(a.content_type).open_now++);
  const ageH = (a) => (new Date(nowIso) - new Date(a.created_at)) / 36e5;
  const age = { lt24: 0, d1_3: 0, gt3: 0 };
  open.forEach((a) => { const h = ageH(a); if (h < 24) age.lt24++; else if (h < 72) age.d1_3++; else age.gt3++; });

  const count = (rows, key, split = false) => {
    const m = {};
    rows.forEach((r) => (split ? (r[key] || '').split(',').filter(Boolean) : [r[key] || '—']).forEach((k) => { m[k] = (m[k] || 0) + 1; }));
    return Object.entries(m).map(([k, n]) => ({ key: k, n })).sort((a, b) => b.n - a.n);
  };

  const sevOrder = { alta: 0, media: 1, baja: 2 };
  const top = [...open]
    .sort((a, b) => (b.pageviews || 0) - (a.pageviews || 0) || sevOrder[a.severity] - sevOrder[b.severity] || a.created_at.localeCompare(b.created_at))
    .slice(0, rc.top_n)
    .map((a) => ({ id: a.id, url: a.url, title: a.title, section: a.section, severity: a.severity, content_type: typeName(a.content_type), pageviews: a.pageviews, age_hours: Math.round(ageH(a)), issues: JSON.parse(a.issues || '[]').map((i) => i.message) }));
  const stale = open.filter((a) => ageH(a) >= rc.stale_hours).length;

  return {
    date,
    timezone: rc.timezone,
    window: { from, to },
    generated_at: nowIso,
    activity: {
      urls_checked: checked.urls,
      checks: checked.n,
      fetch_errors: fetchErrors,
      new_urls: fresh.length,
      new_urls_with_rule: withRule.length,
      ok_first_check: okFirst.length,
      ok_now: okNow.length,
      compliance_first_check_pct: pct(okFirst.length, withRule.length),
      compliance_now_pct: pct(okNow.length, withRule.length),
      alerts_opened: opened.length,
      alerts_resolved: resolved.length,
      alerts_resolved_by_system: resolved.filter((r) => r.resolved_by === 'sistema').length,
      alerts_ignored: ignored,
      median_hours_to_fix: median(hoursToFix),
    },
    backlog: {
      open: open.length,
      by_severity: { alta: open.filter((a) => a.severity === 'alta').length, media: open.filter((a) => a.severity === 'media').length, baja: open.filter((a) => a.severity === 'baja').length },
      by_age: age,
      stale,
      stale_hours: rc.stale_hours,
      pageviews_at_risk: open.reduce((s, a) => s + (a.pageviews || 0), 0),
    },
    by_content_type: [...types.values()].filter((t) => t.new_urls || t.opened || t.open_now)
      .map((t) => ({ ...t, compliance_first_check_pct: pct(t.ok_first_check, t.new_urls) })),
    by_section_open: count(open, 'section').slice(0, 10),
    by_issue_opened: count(opened, 'issue_codes', true),
    top_open: top,
  };
}

/** Añade la comparación con el informe del día anterior. */
export function withTrend(db, rep) {
  const prev = db.getReport(addDays(rep.date, -1))?.data;
  if (!prev) return { ...rep, previous: null };
  const d = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 10) / 10);
  return {
    ...rep,
    previous: {
      date: prev.date,
      delta: {
        new_urls_with_rule: d(rep.activity.new_urls_with_rule, prev.activity.new_urls_with_rule),
        compliance_first_check_pct: d(rep.activity.compliance_first_check_pct, prev.activity.compliance_first_check_pct),
        alerts_opened: d(rep.activity.alerts_opened, prev.activity.alerts_opened),
        alerts_resolved: d(rep.activity.alerts_resolved, prev.activity.alerts_resolved),
        backlog_open: d(rep.backlog.open, prev.backlog.open),
      },
    },
  };
}

export function generateDailyReport(cfg, db, date) {
  const rep = withTrend(db, buildDailyReport(cfg, db, date));
  db.saveReport(date, rep);
  return rep;
}

/* ----------------------------- Teams ----------------------------- */
const fmtN = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'));
const fmtPct = (n) => (n == null ? '—' : `${String(n).replace('.', ',')} %`);
const arrow = (v, goodWhenUp = true) => (v == null || v === 0 ? '' : ` (${v > 0 ? '▲' : '▼'} ${String(Math.abs(v)).replace('.', ',')}${(v > 0) === goodWhenUp ? '' : ' ⚠️'})`);
const dateEs = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const EMOJI = { alta: '🔴', media: '🟠', baja: '🔵' };

export function dailyFacts(rep) {
  const a = rep.activity; const b = rep.backlog; const dl = rep.previous?.delta || {};
  return [
    ['URLs nuevas con norma', `${fmtN(a.new_urls_with_rule)}${arrow(dl.new_urls_with_rule)}`],
    ['Cumplen al publicarse', `${fmtPct(a.compliance_first_check_pct)} (${a.ok_first_check}/${a.new_urls_with_rule})${arrow(dl.compliance_first_check_pct)}`],
    ['Cumplen ahora', `${fmtPct(a.compliance_now_pct)}`],
    ['Alertas nuevas / resueltas', `${a.alerts_opened} / ${a.alerts_resolved}`],
    ['Mediana hasta corrección', a.median_hours_to_fix == null ? '—' : `${String(a.median_hours_to_fix).replace('.', ',')} h`],
    ['Pendientes', `${b.open} (🔴 ${b.by_severity.alta} · 🟠 ${b.by_severity.media} · 🔵 ${b.by_severity.baja})${arrow(dl.backlog_open, false)}`],
    [`Pendientes con más de ${b.stale_hours} h`, String(b.stale)],
    ...(b.pageviews_at_risk ? [['PV en URLs pendientes', fmtN(b.pageviews_at_risk)]] : []),
  ];
}

export function buildDailyCard(cfg, rep) {
  const panel = cfg.site.panel_url?.replace(/\/$/, '');
  const title = `📊 ${cfg.site.name} · Informe diario de afiliación · ${dateEs(rep.date)}`;
  const facts = dailyFacts(rep);
  const types = rep.by_content_type.map((t) => `${t.name}: ${t.new_urls} nuevas, ${fmtPct(t.compliance_first_check_pct)} cumplen, ${t.open_now} pendientes`);
  const top = rep.top_open.map((t) => `${EMOJI[t.severity] || ''} [${(t.title || t.url).replace(/[[\]|]/g, '')}](${t.url}) · ${t.content_type}${t.pageviews ? ` · ${fmtN(t.pageviews)} PV` : ''} · ${t.age_hours} h`);

  if (cfg.teams.format === 'adaptivecard') {
    const body = [
      { type: 'TextBlock', text: title, weight: 'Bolder', size: 'Medium', wrap: true },
      { type: 'FactSet', facts: facts.map(([title, value]) => ({ title, value })) },
    ];
    if (types.length) body.push({ type: 'TextBlock', text: '**Por tipo de contenido**', wrap: true, separator: true }, { type: 'TextBlock', text: types.map((t) => `- ${t}`).join('\n'), wrap: true });
    if (top.length) body.push({ type: 'TextBlock', text: '**Prioridad: pendientes con más impacto**', wrap: true, separator: true }, { type: 'TextBlock', text: top.map((t) => `- ${t}`).join('\n'), wrap: true });
    return { type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', content: { $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', msteams: { width: 'Full' }, body, actions: panel ? [{ type: 'Action.OpenUrl', title: 'Ver informe completo', url: `${panel}/informes/${rep.date}` }] : [] } }] };
  }
  const sections = [{ facts: facts.map(([name, value]) => ({ name, value })) }];
  if (types.length) sections.push({ activityTitle: '**Por tipo de contenido**', text: types.map((t) => `• ${t}`).join('<br>'), markdown: true });
  if (top.length) sections.push({ activityTitle: '**Prioridad: pendientes con más impacto**', text: top.map((t) => `• ${t}`).join('<br>'), markdown: true });
  return {
    '@type': 'MessageCard', '@context': 'http://schema.org/extensions',
    themeColor: rep.backlog.by_severity.alta ? 'D7263D' : '2E933C', summary: title, title, sections,
    ...(panel ? { potentialAction: [{ '@type': 'OpenUri', name: 'Ver informe completo', targets: [{ os: 'default', uri: `${panel}/informes/${rep.date}` }] }] } : {}),
  };
}

export async function sendDailyReport(cfg, db, rep) {
  const rc = reportConfig(cfg);
  if (!rc.teams || !cfg.teams.enabled) return { sent: false, reason: 'Teams desactivado para informes' };
  if (!rc.webhook_url) return { sent: false, reason: 'Falta webhook de Teams' };
  await post(cfg, buildDailyCard(cfg, rep), rc.webhook_url);
  db.markReportSent(rep.date);
  return { sent: true };
}

/** Llamado cada minuto por el servidor: genera y envía el informe de ayer a la hora fijada. */
export async function maybeRunDailyReport(cfg, db, log = console) {
  const rc = reportConfig(cfg);
  if (!rc.enabled) return null;
  const now = new Date();
  if (localHour(now, rc.timezone) < rc.hour) return null;
  const yesterday = addDays(localDate(now, rc.timezone), -1);
  const existing = db.getReport(yesterday);
  if (existing?.sent_at || (existing && !rc.teams)) return null;
  const rep = generateDailyReport(cfg, db, yesterday);
  try {
    const r = await sendDailyReport(cfg, db, rep);
    log.info?.(`[informe] ${yesterday} generado${r.sent ? ' y enviado a Teams' : ` (${r.reason})`}`);
    if (!r.sent) db.markReportSent(yesterday); // no reintentar cada minuto si Teams no está configurado
  } catch (e) {
    log.warn?.(`[informe] ${yesterday}: error enviando a Teams: ${e.message}`);
  }
  return rep;
}

/* ----------------------------- Exportación ----------------------------- */
/** Serie temporal en formato largo (fecha;métrica;dimensión;valor), lista para Looker Studio / Power BI. */
export function reportsToCsv(reports) {
  const rows = [['fecha', 'metrica', 'dimension', 'valor']];
  for (const { data: r } of reports) {
    for (const [k, v] of Object.entries(r.activity)) rows.push([r.date, k, 'total', v]);
    rows.push([r.date, 'backlog_open', 'total', r.backlog.open]);
    for (const [k, v] of Object.entries(r.backlog.by_severity)) rows.push([r.date, 'backlog_open', `severidad:${k}`, v]);
    for (const [k, v] of Object.entries(r.backlog.by_age)) rows.push([r.date, 'backlog_open', `antiguedad:${k}`, v]);
    rows.push([r.date, 'backlog_stale', 'total', r.backlog.stale]);
    rows.push([r.date, 'pageviews_at_risk', 'total', r.backlog.pageviews_at_risk]);
    for (const t of r.by_content_type) {
      rows.push([r.date, 'new_urls_with_rule', `tipo:${t.name}`, t.new_urls]);
      rows.push([r.date, 'compliance_first_check_pct', `tipo:${t.name}`, t.compliance_first_check_pct]);
      rows.push([r.date, 'alerts_opened', `tipo:${t.name}`, t.opened]);
      rows.push([r.date, 'backlog_open', `tipo:${t.name}`, t.open_now]);
    }
    for (const s of r.by_section_open) rows.push([r.date, 'backlog_open', `seccion:${s.key}`, s.n]);
    for (const i of r.by_issue_opened) rows.push([r.date, 'alerts_opened', `incidencia:${i.key}`, i.n]);
  }
  const cell = (v) => (v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v).replace(/"/g, '""')}"`);
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\n');
}
