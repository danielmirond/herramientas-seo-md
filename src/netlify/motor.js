/**
 * Motor de alertas de afiliación sin servidor (Netlify Functions + Blobs).
 *
 * Todo el estado vive en tres claves:
 *   estado      URLs revisadas, alertas, revisión en curso, ejecuciones e informes diarios
 *   normas      tipos de contenido editables desde la pestaña
 *   decisiones  cambios hechos a mano (resolver / ignorar / reabrir), que se reaplican
 *               siempre al guardar para que una revisión en curso no los pise
 *
 * Las funciones programadas del plan gratuito duran como mucho 30 s, así que la
 * revisión se hace por lotes: cada ejecución procesa las URLs que le caben y deja
 * el resto en la cola para la siguiente.
 */
import { maxSeverity, isExcluded } from '../analyzer.js';
import { inspectUrl } from '../checker.js';
import { collectUrls } from '../sources/index.js';
import { notifyTeams, post } from '../notifier/teams.js';
import { zonedMidnight, localDate, localHour, addDays, reportConfig, buildDailyCard } from '../reports.js';

const H = 3600e3;
const iso = (t = Date.now()) => new Date(t).toISOString();

export const emptyState = () => ({
  version: 1, next_id: 1, urls: {}, alertas: [], cola: null,
  ejecuciones: [], informes: {}, ultima_revision: null,
});

const SEMILLA_INICIAL = ['guia-compra', 'review', 'ofertas'];

export class Afiliacion {
  constructor({ cfg, store, log = console, user = 'web' }) {
    this.cfg = cfg;
    this.store = store;
    this.log = log;
    this.user = user;
    this._yamlTypes = cfg.content_types;
  }

  /* ------------------------------ Normas ------------------------------ */
  async normas() {
    let list = await this.store.get('normas');
    const seed = (t, position) => ({ ...t, position, active: t.active !== false, updated_by: 'configuración' });
    if (!Array.isArray(list)) {
      list = this._yamlTypes.map((t, i) => seed(t, (i + 1) * 10));
      await this.store.set('normas', list);
      await this.store.set('normas_semilla', this._yamlTypes.map((t) => t.id));
    } else {
      // Normas nuevas de la configuración (p. ej. tras una actualización): se añaden
      // una sola vez, arriba del todo. Las que el equipo borró no vuelven.
      const known = (await this.store.get('normas_semilla')) || [...new Set([...list.map((r) => r.id), ...SEMILLA_INICIAL])];
      const nuevas = this._yamlTypes.filter((t) => !known.includes(t.id) && !list.some((r) => r.id === t.id));
      if (nuevas.length || !(await this.store.get('normas_semilla'))) {
        const top = Math.min(0, ...list.map((r) => r.position));
        nuevas.forEach((t, i) => list.push(seed(t, top - (nuevas.length - i) * 10)));
        await this.store.set('normas', list);
        await this.store.set('normas_semilla', [...new Set([...known, ...this._yamlTypes.map((t) => t.id)])]);
      }
    }
    list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    this.cfg.content_types = list.filter((r) => r.active !== false);
    this.cfg._all_rules = list;
    return list;
  }

  async guardarNorma(rule) {
    const list = await this.normas();
    const i = list.findIndex((r) => r.id === rule.id);
    const row = { ...rule, updated_at: iso(), updated_by: this.user };
    if (i >= 0) list[i] = row; else list.push(row);
    await this.store.set('normas', list);
    return this.normas();
  }

  async borrarNorma(id) {
    const list = (await this.normas()).filter((r) => r.id !== id);
    await this.store.set('normas', list);
    return this.normas();
  }

  async moverNorma(id, dir) {
    const list = await this.normas();
    const i = list.findIndex((r) => r.id === id);
    const j = i + (dir === 'up' ? -1 : 1);
    if (i < 0 || j < 0 || j >= list.length) return list;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((r, k) => { r.position = (k + 1) * 10; });
    await this.store.set('normas', list);
    return this.normas();
  }

  /* ------------------------------ Estado ------------------------------ */
  async estado() {
    return (await this.store.get('estado')) || emptyState();
  }

  /** Guarda reaplicando las decisiones manuales (gana siempre la persona). */
  async guardar(st) {
    const dec = (await this.store.get('decisiones')) || {};
    for (const [id, d] of Object.entries(dec)) {
      const a = st.alertas.find((x) => x.id === Number(id));
      if (!a || (a.decision_at && a.decision_at >= d.at)) continue;
      // Si tras la decisión el sistema la reabrió por incidencias nuevas, respeta la reapertura
      if (d.status === 'resolved' && a.status === 'open' && a.created_at > d.at) continue;
      Object.assign(a, {
        status: d.status, decision_at: d.at, resolved_by: d.by, updated_at: d.at,
        resolved_at: d.status === 'open' ? null : d.at, note: d.note ?? a.note,
      });
    }
    // Poda: decisiones de más de 14 días, URLs sin actividad en 45 días, alertas cerradas de más de 90
    const limDec = iso(Date.now() - 14 * 24 * H);
    for (const id of Object.keys(dec)) if (dec[id].at < limDec) delete dec[id];
    const abiertas = new Set(st.alertas.filter((a) => a.status === 'open').map((a) => a.url));
    const limUrl = iso(Date.now() - 45 * 24 * H);
    for (const [u, r] of Object.entries(st.urls)) if (r.last_checked < limUrl && !abiertas.has(u)) delete st.urls[u];
    const limAl = iso(Date.now() - 90 * 24 * H);
    st.alertas = st.alertas.filter((a) => a.status === 'open' || (a.updated_at || a.created_at) >= limAl);
    st.ejecuciones = st.ejecuciones.slice(0, 60);
    const fechas = Object.keys(st.informes).sort().reverse();
    for (const f of fechas.slice(120)) delete st.informes[f];
    await this.store.set('decisiones', dec);
    await this.store.set('estado', st);
    return st;
  }

  /** Resolver / ignorar / reabrir a mano. */
  async decidir(id, status, note = null) {
    if (!['open', 'resolved', 'ignored'].includes(status)) throw new Error('Estado no válido');
    const dec = (await this.store.get('decisiones')) || {};
    dec[id] = { status, by: this.user, note, at: iso() };
    await this.store.set('decisiones', dec);
    const st = await this.estado();
    return this.guardar(st);
  }

  /* ------------------------------ Revisión ------------------------------ */
  /** Aplica el resultado de revisar una URL sobre el estado. */
  aplicar(st, r, meta = {}) {
    const now = iso();
    const rec = st.urls[r.url] || { first_seen: now };
    Object.assign(rec, {
      title: r.page?.title ?? rec.title ?? null,
      section: r.page?.section ?? rec.section ?? null,
      content_type: r.error ? rec.content_type ?? null : r.type?.id || null,
      matched_by: r.matched_by?.join(',') || null,
      sources: meta.sources || rec.sources || [],
      lastmod: meta.lastmod || rec.lastmod || null,
      pageviews: meta.pageviews ?? rec.pageviews ?? null,
      status_code: r.status_code, error: r.error,
      affiliate_count: r.page?.affiliate_count ?? rec.affiliate_count ?? 0,
      by_network: r.page?.by_network ?? rec.by_network ?? {},
      links: r.page?.affiliate_links ?? rec.links ?? [],
      last_checked: now,
    });
    const codes = r.issues.map((i) => i.code).join(',');
    if (!r.error && rec.first_checked == null) { rec.first_checked = now; rec.first_issues = codes; }
    st.urls[r.url] = rec;
    if (r.error) return { action: 'error' };

    const open = st.alertas.find((a) => a.url === r.url && a.status === 'open');
    if (r.issues.length) {
      const data = { content_type: r.type?.id || null, severity: maxSeverity(r.issues.map((i) => i.severity)), issues: r.issues, issue_codes: codes };
      if (open) { Object.assign(open, data, { updated_at: now }); return { action: 'updated', id: open.id }; }
      const ignored = [...st.alertas].reverse().find((a) => a.url === r.url && a.status === 'ignored');
      if (ignored && ignored.issue_codes === codes) return { action: 'ignored' };
      const id = st.next_id++;
      st.alertas.push({ id, url: r.url, ...data, status: 'open', created_at: now, updated_at: now });
      return { action: 'opened', id };
    }
    if (open) {
      Object.assign(open, { status: 'resolved', resolved_at: now, resolved_by: 'sistema', updated_at: now });
      return { action: 'resolved', id: open.id };
    }
    return { action: 'ok' };
  }

  /** Horas entre revisiones de una URL: las de su norma (recheck_hours) o las generales. */
  recheckHours(rec) {
    const t = rec?.content_type && this.cfg.content_types.find((x) => x.id === rec.content_type);
    return t?.rules?.recheck_hours || this.cfg.crawl.recheck_after_hours || 24;
  }

  needsCheck(st, item) {
    const prev = st.urls[item.url];
    if (!prev) return true;
    if (item.lastmod && (!prev.lastmod || item.lastmod > prev.lastmod)) return true;
    return Date.now() - new Date(prev.last_checked).getTime() > this.recheckHours(prev) * H;
  }

  /** Recoge las fuentes y crea la cola de la revisión. */
  async iniciarRevision(st, trigger) {
    const { items, errors, fuentes } = await collectUrls(this.cfg, this.log);
    const queue = new Map();
    for (const it of items) if (!isExcluded(it.url, this.cfg) && this.needsCheck(st, it)) queue.set(it.url, it);
    const due = (this.cfg.crawl.recheck_open_alerts_hours || 3) * H;
    for (const a of st.alertas) {
      if (a.status !== 'open' || queue.has(a.url)) continue;
      const rec = st.urls[a.url];
      if (!rec || Date.now() - new Date(rec.last_checked).getTime() > due) queue.set(a.url, { url: a.url, sources: ['recheck'] });
    }
    // Piezas vivas (directos…): su norma pide revisarlas cada pocas horas mientras
    // sean recientes, aunque ya no salgan en el sitemap.
    const vivas = (this.cfg.crawl.recheck_live_days || 3) * 24 * H;
    for (const [url, rec] of Object.entries(st.urls)) {
      if (queue.has(url) || isExcluded(url, this.cfg)) continue;
      const t = rec.content_type && this.cfg.content_types.find((x) => x.id === rec.content_type);
      if (!t?.rules?.recheck_hours || Date.now() - new Date(rec.first_seen).getTime() > vivas) continue;
      if (Date.now() - new Date(rec.last_checked).getTime() > t.rules.recheck_hours * H) queue.set(url, { url, sources: ['recheck'], pageviews: rec.pageviews });
    }
    const todo = [...queue.values()]
      .sort((a, b) => (b.pageviews || 0) - (a.pageviews || 0) || String(b.lastmod).localeCompare(String(a.lastmod)))
      .slice(0, this.cfg.crawl.max_urls_per_run || 300);
    st.cola = { iniciada: iso(), trigger, fuentes, candidatas: items.length, total: todo.length, hechas: 0, items: todo, nuevas: [], resueltas: [], errores: errors.slice(0, 50) };
    return st.cola;
  }

  /** Procesa URLs de la cola mientras quede tiempo. */
  async procesarLote(st, deadline) {
    const c = st.cola;
    const conc = this.cfg.crawl.concurrency || 4;
    const per = this.cfg.crawl.timeout_ms || 8000;
    // Cada tanda ajusta el tiempo máximo de descarga a lo que queda de presupuesto
    while (c.items.length && deadline - Date.now() > 2500) {
      const timeout = Math.min(per, deadline - Date.now() - 1000);
      const cfg = { ...this.cfg, crawl: { ...this.cfg.crawl, timeout_ms: timeout } };
      const lote = c.items.splice(0, conc);
      const res = await Promise.all(lote.map((it) => inspectUrl(it.url, cfg).catch((e) => ({ url: it.url, error: e.message, issues: [] }))));
      res.forEach((r, i) => {
        // Si se cortó por falta de presupuesto (no por la web), vuelve a la cola
        if (r.error === 'timeout' && timeout < per) { c.items.push(lote[i]); return; }
        const out = this.aplicar(st, r, lote[i]);
        c.hechas++;
        if (out.action === 'opened') c.nuevas.push(out.id);
        if (out.action === 'resolved') c.resueltas.push(out.id);
        if (out.action === 'error' && c.errores.length < 50) c.errores.push(`${r.url}: ${r.error}`);
      });
    }
    return c.items.length;
  }

  /** Avisa en Teams y cierra la revisión. */
  async cerrarRevision(st) {
    const c = st.cola;
    const enrich = (id) => {
      const a = st.alertas.find((x) => x.id === id);
      if (!a) return null;
      const u = st.urls[a.url] || {};
      return { ...a, title: u.title, section: u.section, pageviews: u.pageviews, content_type_name: this.typeName(a.content_type) };
    };
    const sev = { alta: 0, media: 1, baja: 2 };
    const opened = c.nuevas.map(enrich).filter((a) => a && a.status === 'open').sort((a, b) => sev[a.severity] - sev[b.severity] || (b.pageviews || 0) - (a.pageviews || 0));
    const resolved = c.resueltas.map(enrich).filter(Boolean);
    const sent = await notifyTeams(this.cfg, { opened, resolved }, this.log);
    const now = iso();
    for (const id of sent.opened) { const a = st.alertas.find((x) => x.id === id); if (a) a.notified_at = now; }
    st.ejecuciones.unshift({
      iniciada: c.iniciada, terminada: now, trigger: c.trigger, fuentes: c.fuentes || null, candidatas: c.candidatas, revisadas: c.hechas,
      nuevas: c.nuevas.length, resueltas: c.resueltas.length, errores: [...c.errores, ...sent.errors].slice(0, 50),
    });
    st.ultima_revision = now;
    st.cola = null;
  }

  /**
   * Un «tic»: arranca una revisión si toca, avanza la cola, la cierra si ha terminado
   * y genera el informe diario a su hora. Pensado para ejecutarse cada pocos minutos.
   */
  async tick({ budgetMs = 22000, trigger = 'programada', forzar = false } = {}) {
    const t0 = Date.now();
    const deadline = t0 + budgetMs;
    await this.normas();
    const st = await this.estado();
    const interval = Number(process.env.CHECK_INTERVAL_MINUTES ?? this.cfg.crawl.interval_minutes ?? 60) * 60e3;
    const toca = !st.ultima_revision || Date.now() - new Date(st.ultima_revision).getTime() >= interval;
    let accion = 'nada';
    if (!st.cola && (forzar || toca)) { await this.iniciarRevision(st, trigger); accion = 'iniciada'; }
    if (st.cola) {
      const quedan = await this.procesarLote(st, deadline);
      accion = accion === 'iniciada' ? 'iniciada' : 'avanzada';
      if (!quedan) { await this.cerrarRevision(st); accion = 'terminada'; }
    }
    const informe = await this.quizaInforme(st);
    await this.guardar(st);
    return { accion, cola: st.cola ? { hechas: st.cola.hechas, total: st.cola.total } : null, informe: informe?.date || null, ms: Date.now() - t0 };
  }

  /** Revisa una URL al momento (botón «volver a revisar»). */
  async revisarAhora(url) {
    await this.normas();
    const r = await inspectUrl(url, this.cfg);
    const st = await this.estado();
    const out = this.aplicar(st, r, {});
    await this.guardar(st);
    return { ...out, error: r.error };
  }

  typeName(id) {
    return (this.cfg._all_rules || this.cfg.content_types).find((t) => t.id === id)?.name || id || 'Sin norma';
  }

  /* ------------------------------ Informe diario ------------------------------ */
  informe(st, date) {
    const rc = reportConfig(this.cfg);
    const from = zonedMidnight(date, rc.timezone).toISOString();
    const to = zonedMidnight(addDays(date, 1), rc.timezone).toISOString();
    const inDay = (t) => t && t >= from && t < to;
    const urls = Object.entries(st.urls).map(([url, r]) => ({ url, ...r }));
    const fresh = urls.filter((u) => inDay(u.first_seen));
    const withRule = fresh.filter((u) => u.content_type && u.first_checked);
    const openUrls = new Set(st.alertas.filter((a) => a.status === 'open').map((a) => a.url));
    const okFirst = withRule.filter((u) => !u.first_issues);
    const okNow = withRule.filter((u) => !openUrls.has(u.url));
    const opened = st.alertas.filter((a) => inDay(a.created_at));
    const resolved = st.alertas.filter((a) => a.status === 'resolved' && inDay(a.resolved_at));
    const ignored = st.alertas.filter((a) => a.status === 'ignored' && inDay(a.resolved_at)).length;
    const hrs = resolved.map((a) => (new Date(a.resolved_at) - new Date(a.created_at)) / H).sort((a, b) => a - b);
    const median = hrs.length ? Math.round((hrs.length % 2 ? hrs[(hrs.length - 1) / 2] : (hrs[hrs.length / 2 - 1] + hrs[hrs.length / 2]) / 2) * 10) / 10 : null;
    const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

    const types = new Map();
    const T = (id) => {
      if (!types.has(id)) types.set(id, { id, name: this.typeName(id), new_urls: 0, ok_first_check: 0, opened: 0, open_now: 0 });
      return types.get(id);
    };
    this.cfg.content_types.forEach((t) => T(t.id));
    withRule.forEach((u) => { T(u.content_type).new_urls++; if (!u.first_issues) T(u.content_type).ok_first_check++; });
    opened.forEach((a) => T(a.content_type).opened++);
    const now = Date.now();
    const open = st.alertas.filter((a) => a.status === 'open').map((a) => ({ ...a, ...(st.urls[a.url] ? { title: st.urls[a.url].title, section: st.urls[a.url].section, pageviews: st.urls[a.url].pageviews } : {}) }));
    open.forEach((a) => T(a.content_type).open_now++);
    const ageH = (a) => (now - new Date(a.created_at)) / H;
    const age = { lt24: 0, d1_3: 0, gt3: 0 };
    open.forEach((a) => { const h = ageH(a); if (h < 24) age.lt24++; else if (h < 72) age.d1_3++; else age.gt3++; });
    const count = (rows, fn) => {
      const m = {};
      rows.forEach((r) => fn(r).forEach((k) => { m[k] = (m[k] || 0) + 1; }));
      return Object.entries(m).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
    };
    const sevO = { alta: 0, media: 1, baja: 2 };
    const top = [...open].sort((a, b) => (b.pageviews || 0) - (a.pageviews || 0) || sevO[a.severity] - sevO[b.severity] || a.created_at.localeCompare(b.created_at))
      .slice(0, rc.top_n)
      .map((a) => ({ id: a.id, url: a.url, title: a.title, section: a.section, severity: a.severity, content_type: this.typeName(a.content_type), pageviews: a.pageviews, age_hours: Math.round(ageH(a)), issues: a.issues.map((i) => i.message) }));

    const rep = {
      date, timezone: rc.timezone, window: { from, to }, generated_at: iso(),
      activity: {
        urls_checked: urls.filter((u) => inDay(u.last_checked)).length, checks: null, fetch_errors: urls.filter((u) => inDay(u.last_checked) && u.error).length,
        new_urls: fresh.length, new_urls_with_rule: withRule.length, ok_first_check: okFirst.length, ok_now: okNow.length,
        compliance_first_check_pct: pct(okFirst.length, withRule.length), compliance_now_pct: pct(okNow.length, withRule.length),
        alerts_opened: opened.length, alerts_resolved: resolved.length,
        alerts_resolved_by_system: resolved.filter((a) => a.resolved_by === 'sistema').length, alerts_ignored: ignored,
        median_hours_to_fix: median,
      },
      backlog: {
        open: open.length,
        by_severity: { alta: open.filter((a) => a.severity === 'alta').length, media: open.filter((a) => a.severity === 'media').length, baja: open.filter((a) => a.severity === 'baja').length },
        by_age: age, stale: open.filter((a) => ageH(a) >= rc.stale_hours).length, stale_hours: rc.stale_hours,
        pageviews_at_risk: open.reduce((s, a) => s + (a.pageviews || 0), 0),
      },
      by_content_type: [...types.values()].filter((t) => t.new_urls || t.opened || t.open_now).map((t) => ({ ...t, compliance_first_check_pct: pct(t.ok_first_check, t.new_urls) })),
      by_section_open: count(open, (a) => [a.section || '—']).slice(0, 10),
      by_issue_opened: count(opened, (a) => (a.issue_codes || '').split(',').filter(Boolean)),
      top_open: top,
    };
    const prev = st.informes[addDays(date, -1)];
    const d = (a, b) => (a == null || b == null ? null : Math.round((a - b) * 10) / 10);
    rep.previous = prev ? {
      date: prev.date,
      delta: {
        new_urls_with_rule: d(rep.activity.new_urls_with_rule, prev.activity.new_urls_with_rule),
        compliance_first_check_pct: d(rep.activity.compliance_first_check_pct, prev.activity.compliance_first_check_pct),
        alerts_opened: d(rep.activity.alerts_opened, prev.activity.alerts_opened),
        alerts_resolved: d(rep.activity.alerts_resolved, prev.activity.alerts_resolved),
        backlog_open: d(rep.backlog.open, prev.backlog.open),
      },
    } : null;
    return rep;
  }

  async generarInforme(st, date, { enviar = false } = {}) {
    const rep = this.informe(st, date);
    const prev = st.informes[date];
    st.informes[date] = { ...rep, sent_at: prev?.sent_at || null };
    if (enviar) await this.enviarInforme(st, date);
    return st.informes[date];
  }

  async enviarInforme(st, date) {
    const rc = reportConfig(this.cfg);
    const rep = st.informes[date];
    if (!rep || !rc.teams || !this.cfg.teams.enabled || !rc.webhook_url) return { sent: false, reason: 'Teams no configurado para el informe' };
    // El botón «Ver informe completo» usa site.panel_url (en Netlify: …/afiliacion)
    const card = buildDailyCard(this.cfg, rep);
    await post(this.cfg, card, rc.webhook_url);
    rep.sent_at = iso();
    return { sent: true };
  }

  async quizaInforme(st) {
    const rc = reportConfig(this.cfg);
    if (!rc.enabled) return null;
    const now = new Date();
    if (localHour(now, rc.timezone) < rc.hour) return null;
    const ayer = addDays(localDate(now, rc.timezone), -1);
    if (st.informes[ayer]) return null;
    const rep = await this.generarInforme(st, ayer);
    try {
      const r = await this.enviarInforme(st, ayer);
      this.log.info?.(`[afiliacion] informe ${ayer}${r.sent ? ' enviado a Teams' : ` (${r.reason})`}`);
    } catch (e) {
      this.log.warn?.(`[afiliacion] informe ${ayer}: ${e.message}`);
    }
    return rep;
  }
}
