/**
 * Sección «Afiliación» para el Informe diario de audiencia de Mundo Deportivo
 * (informe-diario-md.netlify.app). Devuelve la sección en los mismos formatos
 * que usa ese informe: HTML (con sus clases CSS), Markdown, texto de correo y
 * texto de «Copiar datos». El informe solo tiene que pedirla e insertarla.
 */
import { buildDailyReport, withTrend } from './reports.js';

const nf = new Intl.NumberFormat('es-ES');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n, dec = 1) => (n == null ? '—' : `${n.toLocaleString('es-ES', { maximumFractionDigits: dec })} %`);
const largo = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const horas = (h) => (h == null ? '—' : `${h.toLocaleString('es-ES', { maximumFractionDigits: 1 })} h`);
/** Clase de variación con el mismo criterio que el informe (±0,5 = neutro). */
const dcls = (v, goodWhenUp = true) => (v == null || Math.abs(v) <= 0.5 ? 'neu' : (v > 0) === goodWhenUp ? 'pos' : 'neg');
const dtxt = (v, unit = '') => (v == null ? '–' : `${v > 0 ? '+' : ''}${v.toLocaleString('es-ES', { maximumFractionDigits: 1 })}${unit}`);

/** Datos de la sección para un día (genera el cálculo si no está guardado). */
export function seccionAfiliacion(cfg, db, fecha) {
  const guardado = db.getReport(fecha)?.data;
  const rep = guardado || withTrend(db, buildDailyReport(cfg, db, fecha));
  const a = rep.activity; const b = rep.backlog; const dl = rep.previous?.delta || {};
  const panel = (cfg.site.panel_url || '').replace(/\/$/, '');

  const datos = {
    fecha,
    piezas_con_norma: a.new_urls_with_rule,
    cumplen_al_publicar: a.ok_first_check,
    cumplen_al_publicar_pct: a.compliance_first_check_pct,
    cumplen_ahora_pct: a.compliance_now_pct,
    alertas_nuevas: a.alerts_opened,
    alertas_resueltas: a.alerts_resolved,
    mediana_horas_correccion: a.median_hours_to_fix,
    pendientes: b.open,
    pendientes_alta: b.by_severity.alta,
    pendientes_atascadas: b.stale,
    pv_en_pendientes: b.pageviews_at_risk,
    variacion: dl,
    por_tipo: rep.by_content_type,
    top: rep.top_open.slice(0, 5),
    panel: panel ? `${panel}/informes/${fecha}` : null,
  };

  return { datos, html: html(datos), md: md(datos), txt: txt(datos), datos_txt: datosTxt(datos) };
}

function lead(d) {
  if (!d.piezas_con_norma && !d.pendientes) return 'Ayer no se publicaron piezas sujetas a las normas de afiliación.';
  const base = d.piezas_con_norma
    ? `Ayer se publicaron <b>${nf.format(d.piezas_con_norma)} piezas con norma de afiliación</b> y el <b>${pct(d.cumplen_al_publicar_pct)}</b> salió con los enlaces correctos`
    : 'Ayer no se publicaron piezas nuevas con norma de afiliación';
  return `${base}. Quedan <b>${nf.format(d.pendientes)} URLs pendientes</b>${d.pendientes_alta ? ` (${nf.format(d.pendientes_alta)} de prioridad alta)` : ''}.`;
}

function html(d) {
  const v = d.variacion || {};
  const kpi = (kl, kv, ks) => `<div class="kpi"><div class="kl">${kl}</div><div class="kv">${kv}</div><div class="ks">${ks}</div></div>`;
  const filas = d.top.map((t) => `<tr><td style="text-align:left"><a href="${esc(t.url)}">${esc(t.title || t.url)}</a></td><td style="text-align:left">${esc(t.content_type)}</td><td style="text-align:left">${esc((t.issues || []).filter((i) => !i.startsWith('Indicación')).join(' · '))}</td><td>${t.pageviews ? nf.format(t.pageviews) : '–'}</td></tr>`).join('');
  return `<section id="afiliacion">
  <h2>Afiliación <span class="sub">piezas publicadas ayer con norma de enlaces de afiliación · pendientes a la hora del informe</span></h2>
  <p class="lead">${lead(d)}</p>
  <div class="grid kpis">
    ${kpi('Cumplen al publicarse', pct(d.cumplen_al_publicar_pct), `<span class="d ${dcls(v.compliance_first_check_pct)}">${dtxt(v.compliance_first_check_pct, ' pp')}</span> <span class="dq">${nf.format(d.cumplen_al_publicar)} de ${nf.format(d.piezas_con_norma)} piezas</span>`)}
    ${kpi('Alertas nuevas', nf.format(d.alertas_nuevas), `<span class="dq">${nf.format(d.alertas_resueltas)} resueltas · mediana ${horas(d.mediana_horas_correccion)}</span>`)}
    ${kpi('Pendientes', nf.format(d.pendientes), `<span class="d ${dcls(v.backlog_open, false)}">${dtxt(v.backlog_open)}</span> <span class="dq">${nf.format(d.pendientes_alta)} alta · ${nf.format(d.pendientes_atascadas)} atascadas</span>`)}
    ${kpi('PV en pendientes', d.pv_en_pendientes ? nf.format(d.pv_en_pendientes) : '–', '<span class="dq">páginas vistas sin monetizar</span>')}
  </div>
  ${filas ? `<div class="panel" style="margin-top:14px"><h3>Pendientes con más impacto</h3><table class="mini"><thead><tr><th style="text-align:left">Pieza</th><th style="text-align:left">Tipo</th><th style="text-align:left">Incidencia</th><th>PV</th></tr></thead><tbody>${filas}</tbody></table>${d.panel ? `<p class="dq"><a href="${esc(d.panel)}">Ver todas en el panel de alertas</a></p>` : ''}</div>` : ''}
</section>`;
}

function md(d) {
  const out = ['**Afiliación (ayer)**'];
  out.push(`- Piezas con norma: ${nf.format(d.piezas_con_norma)} · cumplen al publicarse ${pct(d.cumplen_al_publicar_pct)} (${d.cumplen_al_publicar}/${d.piezas_con_norma}) · cumplen ahora ${pct(d.cumplen_ahora_pct)}`);
  out.push(`- Alertas: ${nf.format(d.alertas_nuevas)} nuevas · ${nf.format(d.alertas_resueltas)} resueltas · mediana de corrección ${horas(d.mediana_horas_correccion)}`);
  out.push(`- Pendientes: ${nf.format(d.pendientes)} (${nf.format(d.pendientes_alta)} alta, ${nf.format(d.pendientes_atascadas)} atascadas)${d.pv_en_pendientes ? ` · ${nf.format(d.pv_en_pendientes)} PV en esas URLs` : ''}`);
  if (d.top.length) {
    out.push('', '**Pendientes con más impacto**');
    d.top.forEach((t, i) => out.push(`${i + 1}. ${t.title || t.url} — ${t.content_type}${t.pageviews ? ` · ${nf.format(t.pageviews)} PV` : ''}`));
  }
  return out.join('\n');
}

function txt(d) {
  const out = ['AFILIACIÓN'];
  out.push(`Piezas con norma de afiliación: ${nf.format(d.piezas_con_norma)} (cumplen al publicarse: ${pct(d.cumplen_al_publicar_pct, 0)})`);
  out.push(`Alertas: ${nf.format(d.alertas_nuevas)} nuevas · ${nf.format(d.alertas_resueltas)} resueltas · ${nf.format(d.pendientes)} pendientes (${nf.format(d.pendientes_alta)} alta)`);
  d.top.slice(0, 3).forEach((t, i) => out.push(`${i + 1}. ${t.title || t.url} (${t.content_type}${t.pageviews ? ` · ${nf.format(t.pageviews)} PV` : ''})`));
  return out.join('\n');
}

/** Líneas con el formato de «Copiar datos» (Etiqueta: valor). */
function datosTxt(d) {
  return [
    `Piezas con norma de afiliación: ${nf.format(d.piezas_con_norma)}`,
    `Cumplen afiliación al publicarse: ${pct(d.cumplen_al_publicar_pct, 0).replace(' %', '%')}`,
    `Alertas de afiliación pendientes: ${nf.format(d.pendientes)}`,
  ].join('\n');
}

export const _test = { largo };
