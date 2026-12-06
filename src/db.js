import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';

const now = () => new Date().toISOString();

export function openDb(file = process.env.DB_FILE || path.join(ROOT, 'data/alertas.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS urls (
      url TEXT PRIMARY KEY,
      title TEXT, section TEXT, content_type TEXT, matched_by TEXT,
      sources TEXT, lastmod TEXT, pageviews INTEGER,
      status_code INTEGER, error TEXT,
      affiliate_count INTEGER DEFAULT 0, by_network TEXT, links TEXT,
      first_seen TEXT, last_checked TEXT
    );
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      content_type TEXT, severity TEXT, issues TEXT, issue_codes TEXT,
      status TEXT NOT NULL DEFAULT 'open',      -- open | resolved | ignored
      created_at TEXT, updated_at TEXT, resolved_at TEXT, resolved_by TEXT,
      notified_at TEXT, resolved_notified_at TEXT, note TEXT
    );
    CREATE INDEX IF NOT EXISTS alerts_url ON alerts(url);
    CREATE INDEX IF NOT EXISTS alerts_status ON alerts(status);
    CREATE TABLE IF NOT EXISTS checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL, at TEXT NOT NULL,
      content_type TEXT, section TEXT, affiliate_count INTEGER,
      issue_codes TEXT, severity TEXT, error TEXT
    );
    CREATE INDEX IF NOT EXISTS checks_url ON checks(url);
    CREATE INDEX IF NOT EXISTS checks_at ON checks(at);
    CREATE TABLE IF NOT EXISTS daily_reports (
      date TEXT PRIMARY KEY,           -- YYYY-MM-DD (zona horaria del informe)
      generated_at TEXT, sent_at TEXT, data TEXT
    );
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT, finished_at TEXT, trigger TEXT,
      candidates INTEGER, checked INTEGER, new_alerts INTEGER, resolved INTEGER,
      errors TEXT
    );
  `);
  return wrap(db);
}

function wrap(db) {
  const q = (sql) => db.prepare(sql);
  return {
    raw: db,
    getUrl: (url) => q('SELECT * FROM urls WHERE url = ?').get(url),
    upsertUrl(row) {
      const prev = this.getUrl(row.url);
      q(`INSERT INTO urls (url, title, section, content_type, matched_by, sources, lastmod, pageviews, status_code, error,
            affiliate_count, by_network, links, first_seen, last_checked)
         VALUES (:url, :title, :section, :content_type, :matched_by, :sources, :lastmod, :pageviews, :status_code, :error,
            :affiliate_count, :by_network, :links, :first_seen, :last_checked)
         ON CONFLICT(url) DO UPDATE SET title=excluded.title, section=excluded.section, content_type=excluded.content_type,
            matched_by=excluded.matched_by, sources=excluded.sources, lastmod=excluded.lastmod,
            pageviews=COALESCE(excluded.pageviews, urls.pageviews), status_code=excluded.status_code, error=excluded.error,
            affiliate_count=excluded.affiliate_count, by_network=excluded.by_network, links=excluded.links,
            last_checked=excluded.last_checked`).run({
        url: row.url, title: row.title ?? null, section: row.section ?? null, content_type: row.content_type ?? null,
        matched_by: row.matched_by ?? null, sources: row.sources ?? null, lastmod: row.lastmod ?? null,
        pageviews: row.pageviews ?? null, status_code: row.status_code ?? null, error: row.error ?? null,
        affiliate_count: row.affiliate_count ?? 0, by_network: JSON.stringify(row.by_network ?? {}),
        links: JSON.stringify(row.links ?? []), first_seen: prev?.first_seen ?? now(), last_checked: now(),
      });
    },
    logCheck(c) {
      q('INSERT INTO checks (url, at, content_type, section, affiliate_count, issue_codes, severity, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(c.url, now(), c.content_type ?? null, c.section ?? null, c.affiliate_count ?? 0, c.issue_codes ?? '', c.severity ?? null, c.error ?? null);
    },
    saveReport(date, data) {
      q(`INSERT INTO daily_reports (date, generated_at, data) VALUES (?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET generated_at=excluded.generated_at, data=excluded.data`).run(date, now(), JSON.stringify(data));
    },
    markReportSent: (date) => q('UPDATE daily_reports SET sent_at=? WHERE date=?').run(now(), date),
    getReport(date) {
      const r = q('SELECT * FROM daily_reports WHERE date=?').get(date);
      return r ? { ...r, data: JSON.parse(r.data) } : null;
    },
    listReports: (limit = 60) => q('SELECT date, generated_at, sent_at, data FROM daily_reports ORDER BY date DESC LIMIT ?').all(limit)
      .map((r) => ({ ...r, data: JSON.parse(r.data) })),
    openAlertFor: (url) => q("SELECT * FROM alerts WHERE url = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(url),
    ignoredAlertFor: (url) => q("SELECT * FROM alerts WHERE url = ? AND status = 'ignored' ORDER BY id DESC LIMIT 1").get(url),
    createAlert(a) {
      const r = q(`INSERT INTO alerts (url, content_type, severity, issues, issue_codes, status, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`)
        .run(a.url, a.content_type, a.severity, JSON.stringify(a.issues), a.issues.map((i) => i.code).join(','), now(), now());
      return Number(r.lastInsertRowid);
    },
    updateAlert(id, a) {
      q('UPDATE alerts SET content_type=?, severity=?, issues=?, issue_codes=?, updated_at=? WHERE id=?')
        .run(a.content_type, a.severity, JSON.stringify(a.issues), a.issues.map((i) => i.code).join(','), now(), id);
    },
    setStatus(id, status, by = 'sistema', note = null) {
      q(`UPDATE alerts SET status=?, updated_at=?, resolved_at=CASE WHEN ? IN ('resolved','ignored') THEN ? ELSE NULL END,
           resolved_by=?, note=COALESCE(?, note) WHERE id=?`).run(status, now(), status, now(), by, note, id);
    },
    markNotified: (ids) => ids.forEach((id) => q('UPDATE alerts SET notified_at=? WHERE id=?').run(now(), id)),
    markResolvedNotified: (ids) => ids.forEach((id) => q('UPDATE alerts SET resolved_notified_at=? WHERE id=?').run(now(), id)),
    getAlert: (id) => q('SELECT a.*, u.title, u.section, u.pageviews, u.affiliate_count, u.links, u.by_network, u.last_checked FROM alerts a LEFT JOIN urls u ON u.url = a.url WHERE a.id = ?').get(id),
    listAlerts({ status = 'open', severity, content_type, q: text, limit = 500 } = {}) {
      const where = [];
      const params = [];
      if (status && status !== 'all') { where.push('a.status = ?'); params.push(status); }
      if (severity) { where.push('a.severity = ?'); params.push(severity); }
      if (content_type) { where.push('a.content_type = ?'); params.push(content_type); }
      if (text) { where.push('(a.url LIKE ? OR u.title LIKE ?)'); params.push(`%${text}%`, `%${text}%`); }
      const sql = `SELECT a.*, u.title, u.section, u.pageviews, u.affiliate_count, u.last_checked
        FROM alerts a LEFT JOIN urls u ON u.url = a.url
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY CASE a.status WHEN 'open' THEN 0 ELSE 1 END,
                 CASE a.severity WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END,
                 COALESCE(u.pageviews, 0) DESC, a.created_at DESC
        LIMIT ?`;
      return q(sql).all(...params, limit);
    },
    stats() {
      const bySev = q("SELECT severity, COUNT(*) n FROM alerts WHERE status='open' GROUP BY severity").all();
      const byType = q("SELECT COALESCE(content_type,'—') content_type, COUNT(*) n FROM alerts WHERE status='open' GROUP BY content_type ORDER BY n DESC").all();
      const checked24 = q("SELECT COUNT(*) n FROM urls WHERE last_checked >= ?").get(new Date(Date.now() - 864e5).toISOString()).n;
      const typed24 = q("SELECT COUNT(*) n FROM urls WHERE last_checked >= ? AND content_type IS NOT NULL").get(new Date(Date.now() - 864e5).toISOString()).n;
      const resolved7 = q("SELECT COUNT(*) n FROM alerts WHERE status='resolved' AND resolved_at >= ?").get(new Date(Date.now() - 7 * 864e5).toISOString()).n;
      const lastRun = q('SELECT * FROM runs ORDER BY id DESC LIMIT 1').get();
      return { bySev, byType, checked24, typed24, resolved7, lastRun };
    },
    urlsDueForCheck(hours) {
      return q('SELECT url, lastmod, last_checked FROM urls WHERE last_checked < ?').all(new Date(Date.now() - hours * 3600e3).toISOString());
    },
    openAlertUrlsDue(hours) {
      return q(`SELECT a.url FROM alerts a JOIN urls u ON u.url = a.url WHERE a.status='open' AND u.last_checked < ?`)
        .all(new Date(Date.now() - hours * 3600e3).toISOString()).map((r) => r.url);
    },
    startRun: (trigger) => Number(q('INSERT INTO runs (started_at, trigger) VALUES (?, ?)').run(now(), trigger).lastInsertRowid),
    finishRun(id, r) {
      q('UPDATE runs SET finished_at=?, candidates=?, checked=?, new_alerts=?, resolved=?, errors=? WHERE id=?')
        .run(now(), r.candidates, r.checked, r.new_alerts, r.resolved, JSON.stringify(r.errors || []), id);
    },
    listRuns: (limit = 20) => q('SELECT * FROM runs ORDER BY id DESC LIMIT ?').all(limit),
  };
}
