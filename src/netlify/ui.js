/**
 * Pestaña «Afiliación» del Informe diario de MD. Mismo sistema visual que
 * informe-diario-md.netlify.app (Barlow Condensed + IBM Plex Sans, azul MD,
 * modo oscuro automático).
 */
export const B = '/afiliacion';
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-ES');
const n = (v) => (v == null ? '–' : nf.format(v));
const pct = (v) => (v == null ? '–' : `${v.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`);
const fecha = (d) => (d ? new Date(d).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }) : '–');
const largo = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const corto = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const SEV = { alta: 'Alta', media: 'Media', baja: 'Baja' };
const EST = { open: 'Abierta', resolved: 'Resuelta', ignored: 'Ignorada' };
const sevPill = (s) => `<span class="pill sev-${h(s)}">${SEV[s] || h(s)}</span>`;
const delta = (v, goodUp = true, unit = ' %') => (v == null ? '<span class="d neu">–</span>' : v === 0 ? '<span class="d neu">sin cambios</span>'
  : `<span class="d ${Math.abs(v) <= 0.5 ? 'neu' : (v > 0) === goodUp ? 'pos' : 'neg'}">${v > 0 ? '+' : ''}${v.toLocaleString('es-ES', { maximumFractionDigits: 1 })}${unit}</span>`);

export const CSS = `
:root{--bg:#f6f6f3;--panel:#ffffff;--fg:#17202b;--muted:#5b6673;--line:#dfe3e8;--accent:#1d4f91;--accent-soft:#e7eef9;--pos:#1e7a4a;--neg:#b42318;--warn-bg:#fdf1e3;--warn-fg:#8a4b0c;--ok-bg:#e4f4ea;--ok-fg:#1e6b43;--bad-bg:#fbe9e7;--bad-fg:#b42318;--chip:#eef1f4;--font-d:"Barlow Condensed","Arial Narrow",sans-serif;--font-b:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme: dark){:root{--bg:#121619;--panel:#1a2026;--fg:#e8ecef;--muted:#9aa5b1;--line:#2b343d;--accent:#6b96d9;--accent-soft:#1f2c3f;--pos:#5fc48b;--neg:#f0786b;--warn-bg:#3a2a14;--warn-fg:#f1c68a;--ok-bg:#163424;--ok-fg:#9ad8b3;--bad-bg:#3b1d1a;--bad-fg:#f4a197;--chip:#262e36;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--font-b);font-size:15px;line-height:1.45;padding:0 max(16px,env(safe-area-inset-right,0px)) 56px max(16px,env(safe-area-inset-left,0px))}
a{color:inherit}
.wrap{max-width:1080px;margin:0 auto;display:grid;gap:24px}.wrap>*{min-width:0}
header{padding-block:28px 0;border-bottom:3px solid var(--accent)}
h1{font-family:var(--font-d);font-weight:700;font-size:clamp(30px,5vw,44px);line-height:1;margin:0;text-wrap:balance}
h1 small{display:block;font-size:.42em;font-weight:600;color:var(--accent);letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px}
header p{margin:8px 0 0;color:var(--muted);font-size:13.5px;max-width:72ch}
nav.tabs{display:flex;gap:2px;margin-top:18px;flex-wrap:wrap}
nav.tabs a{font-family:var(--font-d);font-size:19px;font-weight:600;padding:7px 14px 6px;text-decoration:none;color:var(--muted);border-radius:6px 6px 0 0}
nav.tabs a:hover{color:var(--fg);background:var(--chip)}
nav.tabs a.on{color:#fff;background:var(--accent)}
nav.sub{display:flex;gap:6px;flex-wrap:wrap;font-size:13.5px}
nav.sub a{padding:5px 11px;border-radius:5px;text-decoration:none;color:var(--muted);border:1px solid transparent}
nav.sub a:hover{border-color:var(--line);color:var(--fg)}nav.sub a.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
h2{font-family:var(--font-d);font-weight:600;font-size:26px;margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
h2 .sub{font-family:var(--font-b);font-size:13px;font-weight:400;color:var(--muted)}
h3{font-family:var(--font-d);font-weight:600;font-size:20px;margin:0 0 8px}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:16px;min-width:0}
.grid{display:grid;gap:14px}.kpis{grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}.dos{grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:14px 16px;min-width:0}
.kl{font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
.kv{font-family:var(--font-d);font-size:38px;font-weight:700;line-height:1.05;margin:6px 0 4px;font-variant-numeric:tabular-nums}
.kv.neg{color:var(--neg)}.kv.pos{color:var(--pos)}
.ks{font-size:13px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}
.d{font-weight:600;font-size:13px;font-variant-numeric:tabular-nums}.d.pos{color:var(--pos)}.d.neg{color:var(--neg)}.d.neu{color:var(--muted)}
.muted{color:var(--muted)}.lead{font-size:16px;margin:0;max-width:72ch}.lead b{color:var(--accent)}
.form{display:flex;flex-wrap:wrap;gap:10px 12px;align-items:flex-end}
label.campo{display:grid;gap:4px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
input[type=date],input[type=text],input[type=url],input[type=number],select,textarea{font:inherit;font-size:14.5px;letter-spacing:0;text-transform:none;font-weight:400;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:7px 10px;min-height:38px}
textarea{width:100%;min-height:0;resize:vertical}
button,a.btn{font:inherit;font-size:14px;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:5px;padding:6px 11px;cursor:pointer;text-decoration:none;white-space:nowrap;display:inline-block}
button:hover,a.btn:hover{border-color:var(--accent)}
button.pri,a.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600;padding:8px 16px}
button.peligro{color:var(--neg)}
.pill{display:inline-block;font-size:12px;padding:2px 9px;border-radius:3px;font-weight:600;white-space:nowrap}
.pill.run{background:var(--accent-soft);color:var(--accent)}.pill.ok{background:var(--ok-bg);color:var(--ok-fg)}.pill.err{background:var(--warn-bg);color:var(--warn-fg)}
.pill.sev-alta{background:var(--bad-bg);color:var(--bad-fg)}.pill.sev-media{background:var(--warn-bg);color:var(--warn-fg)}.pill.sev-baja{background:var(--chip);color:var(--muted)}
.pill.st-resolved{background:var(--ok-bg);color:var(--ok-fg)}.pill.st-ignored,.pill.st-open{background:var(--chip);color:var(--muted)}
.chip{display:inline-block;background:var(--chip);color:var(--muted);font-size:11.5px;padding:1px 7px;border-radius:3px}
.linea{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}
.barra-p{height:6px;background:var(--chip);border-radius:3px;overflow:hidden;margin-top:8px}.barra-p i{display:block;height:100%;background:var(--accent);border-radius:3px}
.aviso{margin:0;padding:10px 14px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:6px;font-size:14px}
.aviso.err{border-color:var(--neg);background:var(--bad-bg)}
.tw{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:10px;border-bottom:1px solid var(--line);vertical-align:top}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;width:1%}
td.tit{min-width:260px}td.tit a{font-weight:500;text-decoration:none}td.tit a:hover{text-decoration:underline}
.url{font-size:12px;color:var(--muted);word-break:break-all}
ul.iss{margin:0;padding-left:16px}ul.iss li{margin:1px 0}
.acc{display:flex;gap:6px;justify-content:flex-end}.acc form{margin:0}.acc button{font-size:13px;padding:4px 9px}
.vacio{color:var(--muted);margin:0;padding:18px 0;text-align:center}
.fila-campo{margin-bottom:14px}.fila-campo>label{font-weight:600;display:block;margin-bottom:4px;font-size:14px}.ayuda{font-size:12.5px;color:var(--muted);margin-top:3px}
.redes label{display:inline-flex;gap:5px;margin:2px 12px 2px 0;font-size:14px}
.bar-g:hover rect.v{fill:var(--fg)}
code{background:var(--chip);padding:1px 5px;border-radius:3px;font-size:12.5px}
.pie{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px}.pie p{margin:4px 0;max-width:80ch}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:720px){.acc{justify-content:flex-start;flex-wrap:wrap}td.tit{min-width:200px}}
`;

/** Pestañas de «Herramientas del equipo SEO». Para añadir una herramienta, una línea aquí y otra en la portada. */
export const TABS = [['/', 'Informes de audiencia'], [B, 'Afiliación'], ['/pauta', 'Planificación de directos'], ['/hoy-interesa', 'Hoy interesa'], ['/discover', 'Discover']];
export const tabs = (actual, etiqueta) => `<nav class="tabs" aria-label="Herramientas del equipo SEO">${TABS.map(([href, l]) => `<a href="${href}"${href === actual ? ' class="on" aria-current="page"' : ''}>${href === actual && etiqueta ? h(etiqueta) : l}</a>`).join('')}</nav>`;

export function layout({ title, sub, body, msg, err, abiertas = 0 }) {
  const subs = [['', 'Alertas'], ['/informes', 'Informe diario'], ['/normas', 'Normas'], ['/revisar', 'Revisar URL'], ['/ejecuciones', 'Ejecuciones']];
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${abiertas ? `(${abiertas}) ` : ''}${h(title)} · Afiliación · Herramientas del equipo SEO · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">
<style>${CSS}</style></head><body><div class="wrap">
<header>
  <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Alertas de afiliación</h1>
  <p>URLs publicadas que no llevan los enlaces de afiliación que exige su tipo de contenido. Se revisan solas cada hora y los avisos llegan también a Teams.</p>
  ${tabs(B, abiertas ? `Afiliación (${abiertas})` : null)}
</header>
<nav class="sub" aria-label="Afiliación">${subs.map(([p, l]) => `<a href="${B}${p}"${sub === p ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
${msg ? `<p class="aviso" role="status">${h(msg)}</p>` : ''}${err ? `<p class="aviso err" role="alert">${h(err)}</p>` : ''}
${body}
</div></body></html>`;
}

const fuentesTxt = (f) => (f?.urls?.length ? `<p class="muted" style="font-size:13px;margin:6px 0 0">Fuentes${f.origen && f.origen !== 'configuración' ? ` (detectadas en ${h(f.origen)})` : ''}: ${f.urls.map((u) => `<a href="${h(u)}" target="_blank" rel="noopener">${h(u.replace(/^https?:\/\/(www\.)?/, ''))}</a>`).join(' · ')}</p>` : '');

function estadoRevision(st) {
  if (st.cola) {
    const c = st.cola; const p = c.total ? Math.max(4, Math.round((c.hechas / c.total) * 100)) : 4;
    return `<div class="linea"><span class="pill run">Revisando</span><span>${n(c.hechas)} de ${n(c.total)} URLs · empezó ${fecha(c.iniciada)}</span><span class="muted">avanza cada 5 minutos</span></div>${fuentesTxt(c.fuentes)}
<div class="barra-p" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}"><i style="width:${p}%"></i></div>`;
  }
  const e = st.ejecuciones[0];
  if (!e) return '<div class="linea"><span class="pill err">Sin revisiones</span><span>Todavía no se ha hecho ninguna revisión. Pulsa «Revisar ahora»: sin configurar nada, lee el sitemap de noticias de MD (o su RSS).</span></div>';
  return `<div class="linea"><span class="pill ${e.errores.length ? 'err' : 'ok'}">Última revisión</span><span>${fecha(e.terminada)} · ${n(e.candidatas)} URLs en las fuentes · ${n(e.revisadas)} revisadas · ${n(e.nuevas)} alertas nuevas · ${n(e.resueltas)} resueltas${e.errores.length ? ` · ${e.errores.length} errores` : ''}</span></div>${fuentesTxt(e.fuentes)}${e.errores.length && !e.revisadas ? `<p class="muted" style="font-size:13px;margin:6px 0 0">${h(e.errores[0])}</p>` : ''}`;
}

export function alertasPage({ m, st, filtros }) {
  const open = st.alertas.filter((a) => a.status === 'open');
  const sev = (s) => open.filter((a) => a.severity === s).length;
  const d24 = new Date(Date.now() - 864e5).toISOString();
  const revisadas = Object.values(st.urls).filter((u) => u.last_checked >= d24);
  const conNorma = revisadas.filter((u) => u.content_type).length;
  const res7 = st.alertas.filter((a) => a.status === 'resolved' && a.resolved_at >= new Date(Date.now() - 7 * 864e5).toISOString()).length;
  const tipos = m.cfg._all_rules || [];
  let rows = st.alertas.filter((a) => filtros.status === 'all' || a.status === filtros.status);
  if (filtros.severity) rows = rows.filter((a) => a.severity === filtros.severity);
  if (filtros.content_type) rows = rows.filter((a) => a.content_type === filtros.content_type);
  if (filtros.q) { const q = filtros.q.toLowerCase(); rows = rows.filter((a) => a.url.toLowerCase().includes(q) || (st.urls[a.url]?.title || '').toLowerCase().includes(q)); }
  const so = { alta: 0, media: 1, baja: 2 };
  rows.sort((a, b) => so[a.severity] - so[b.severity] || (st.urls[b.url]?.pageviews || 0) - (st.urls[a.url]?.pageviews || 0) || b.created_at.localeCompare(a.created_at));
  rows = rows.slice(0, 300);
  const opt = (v, cur, l) => `<option value="${h(v)}"${v === (cur || '') ? ' selected' : ''}>${h(l)}</option>`;
  const qs = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v)).toString();

  return `<section class="panel" aria-labelledby="t-rev">
  <h2 id="t-rev">Revisión <span class="sub">sitemaps, RSS y Marfeel · solo URLs nuevas o actualizadas</span></h2>
  <form class="form" method="post" action="${B}/revisar-ahora"><button class="pri">Revisar ahora</button><span class="muted" style="font-size:13px">Arranca una revisión completa; las URLs se procesan por tandas.</span></form>
  <div style="margin-top:12px">${estadoRevision(st)}</div>
</section>
<section>
  <div class="grid kpis">
    <div class="kpi"><div class="kl">Alertas abiertas</div><div class="kv${open.length ? ' neg' : ''}">${n(open.length)}</div><div class="ks">${sevPill('alta')} ${sev('alta')} ${sevPill('media')} ${sev('media')} ${sevPill('baja')} ${sev('baja')}</div></div>
    <div class="kpi"><div class="kl">Revisadas (24 h)</div><div class="kv">${n(revisadas.length)}</div><div class="ks">${n(conNorma)} con norma de afiliación</div></div>
    <div class="kpi"><div class="kl">Resueltas (7 días)</div><div class="kv pos">${n(res7)}</div><div class="ks">corregidas por Redacción o a mano</div></div>
    <div class="kpi"><div class="kl">PV en URLs abiertas</div><div class="kv">${n(open.reduce((s, a) => s + (st.urls[a.url]?.pageviews || 0), 0) || null)}</div><div class="ks">páginas vistas sin monetizar (Marfeel)</div></div>
  </div>
</section>
<section aria-labelledby="t-al">
  <h2 id="t-al">Alertas <span class="sub">${n(rows.length)} ${rows.length === 1 ? 'URL' : 'URLs'} · ordenadas por severidad y tráfico</span></h2>
  <form class="form" method="get" action="${B}" style="margin-bottom:10px">
    <label class="campo">Estado<select name="status">${opt('open', filtros.status, 'Abiertas')}${opt('resolved', filtros.status, 'Resueltas')}${opt('ignored', filtros.status, 'Ignoradas')}${opt('all', filtros.status, 'Todas')}</select></label>
    <label class="campo">Severidad<select name="severity">${opt('', filtros.severity, 'Todas')}${opt('alta', filtros.severity, 'Alta')}${opt('media', filtros.severity, 'Media')}${opt('baja', filtros.severity, 'Baja')}</select></label>
    <label class="campo">Tipo<select name="content_type">${opt('', filtros.content_type, 'Todos')}${tipos.map((t) => opt(t.id, filtros.content_type, t.name)).join('')}</select></label>
    <label class="campo">Buscar<input type="text" name="q" value="${h(filtros.q || '')}" placeholder="URL o título"></label>
    <button>Filtrar</button><a class="btn" href="${B}/alertas.csv?${qs}">CSV</a>
  </form>
  <div class="tw"><table><thead><tr><th>Sev.</th><th>Pieza</th><th>Tipo</th><th>Incidencias</th><th class="num">Afil.</th><th class="num">PV</th><th>Detectada</th><th></th></tr></thead><tbody>
  ${rows.map((a) => { const u = st.urls[a.url] || {}; return `<tr><td>${sevPill(a.severity)}</td>
    <td class="tit"><a href="${B}/alerta/${a.id}">${h(u.title || a.url)}</a><div class="url"><a href="${h(a.url)}" target="_blank" rel="noopener">${h(a.url)}</a></div></td>
    <td>${h(m.typeName(a.content_type))}<div class="url">${h(u.section || '')}</div></td>
    <td><ul class="iss">${a.issues.map((i) => `<li>${h(i.message)}</li>`).join('')}</ul></td>
    <td class="num">${n(u.affiliate_count ?? 0)}</td><td class="num">${n(u.pageviews)}</td><td class="muted" style="white-space:nowrap">${fecha(a.created_at)}</td>
    <td>${a.status === 'open' ? `<div class="acc">
      <form method="post" action="${B}/alerta/${a.id}/revisar"><button title="Volver a revisar" aria-label="Volver a revisar">↻</button></form>
      <form method="post" action="${B}/alerta/${a.id}/estado"><input type="hidden" name="status" value="resolved"><button title="Marcar resuelta" aria-label="Marcar resuelta">✓</button></form>
      <form method="post" action="${B}/alerta/${a.id}/estado"><input type="hidden" name="status" value="ignored"><button title="Ignorar (excepción)" aria-label="Ignorar">✕</button></form></div>`
      : `<span class="pill st-${a.status}">${EST[a.status]}</span>`}</td></tr>`; }).join('') || `<tr><td colspan="8"><p class="vacio">No hay alertas con estos filtros.</p></td></tr>`}
  </tbody></table></div>
</section>`;
}

export function alertaPage({ m, st, a }) {
  const u = st.urls[a.url] || {};
  const tipo = (m.cfg._all_rules || []).find((t) => t.id === a.content_type);
  const net = (id) => m.cfg.affiliate.networks.find((x) => x.id === id)?.name || id;
  return `<section>
  <p style="margin:0 0 6px"><a href="${B}">← Alertas</a></p>
  <h2 style="font-size:30px">${h(u.title || a.url)}</h2>
  <p class="url" style="font-size:13.5px;margin:-6px 0 14px"><a href="${h(a.url)}" target="_blank" rel="noopener">${h(a.url)}</a></p>
  <div class="grid kpis">
    <div class="kpi"><div class="kl">Severidad</div><div class="kv" style="font-size:24px">${sevPill(a.severity)}</div><div class="ks"><span class="pill st-${a.status}">${EST[a.status]}</span>${a.resolved_by ? ` por ${h(a.resolved_by)}` : ''}</div></div>
    <div class="kpi"><div class="kl">Tipo de contenido</div><div class="kv" style="font-size:24px">${h(m.typeName(a.content_type))}</div><div class="ks">${h(u.section || '')}</div></div>
    <div class="kpi"><div class="kl">Enlaces de afiliación</div><div class="kv">${n(u.affiliate_count ?? 0)}</div><div class="ks">mínimo ${tipo?.rules?.min_affiliate_links ?? '–'}</div></div>
    <div class="kpi"><div class="kl">Páginas vistas</div><div class="kv">${n(u.pageviews)}</div><div class="ks">Marfeel</div></div>
  </div>
</section>
<section class="panel"><h3>Incidencias</h3><ul class="iss">${a.issues.map((i) => `<li>${sevPill(i.severity)} ${h(i.message)}</li>`).join('')}</ul></section>
<section><h2>Enlaces de afiliación encontrados <span class="sub">solo en el cuerpo del artículo</span></h2>
<div class="tw"><table><thead><tr><th>Red</th><th>Texto</th><th>Destino</th><th>rel</th><th>Avisos</th></tr></thead><tbody>
${(u.links || []).map((l) => `<tr><td>${h(net(l.network))}</td><td>${h(l.text)}</td><td class="url">${h(l.href)}</td><td>${h((l.rel || []).join(' ') || '–')}</td><td>${[l.wrong_param ? `Parámetro incorrecto: <code>${h(l.wrong_param)}</code>` : '', l.missing_rel?.length ? `Falta rel="${h(l.missing_rel.join(' '))}"` : ''].filter(Boolean).join('<br>') || '–'}</td></tr>`).join('') || '<tr><td colspan="5"><p class="vacio">Ningún enlace de afiliación en el cuerpo.</p></td></tr>'}
</tbody></table></div>
<p class="muted" style="font-size:13px">Detectada ${fecha(a.created_at)} · última revisión ${fecha(u.last_checked)} · avisada en Teams ${fecha(a.notified_at)}${a.note ? ` · Nota: ${h(a.note)}` : ''}</p></section>
<section class="panel"><h3>Acciones</h3><div class="form">
  <form method="post" action="${B}/alerta/${a.id}/revisar"><button class="pri">↻ Volver a revisar</button></form>
  ${a.status !== 'resolved' ? `<form method="post" action="${B}/alerta/${a.id}/estado"><input type="hidden" name="status" value="resolved"><button>✓ Marcar resuelta</button></form>` : ''}
  ${a.status !== 'ignored' ? `<form method="post" action="${B}/alerta/${a.id}/estado" class="form"><input type="hidden" name="status" value="ignored"><input type="text" name="note" placeholder="Motivo de la excepción" size="28"><button>✕ Ignorar</button></form>` : ''}
  ${a.status !== 'open' ? `<form method="post" action="${B}/alerta/${a.id}/estado"><input type="hidden" name="status" value="open"><button>Reabrir</button></form>` : ''}
</div></section>`;
}

export function revisarPage({ m, url, r }) {
  let out = '';
  if (r) {
    out = r.error ? `<p class="aviso err">No se pudo descargar la URL: ${h(r.error)}</p>` : `<section><div class="grid kpis">
  <div class="kpi"><div class="kl">Tipo de contenido</div><div class="kv" style="font-size:24px">${h(r.type?.name || 'Ninguna norma aplica')}</div><div class="ks">${r.matched_by?.length ? `detectado por ${h(r.matched_by.join(', '))}` : ''}</div></div>
  <div class="kpi"><div class="kl">Enlaces de afiliación</div><div class="kv">${n(r.page.affiliate_count)}</div><div class="ks">${Object.entries(r.page.by_network).map(([k, v]) => `${h(k)}: ${v}`).join(' · ') || 'ninguno'}</div></div>
  <div class="kpi"><div class="kl">Resultado</div><div class="kv ${r.issues.length ? 'neg' : 'pos'}">${r.issues.length ? `${r.issues.length} incid.` : 'Cumple'}</div><div class="ks">sección: ${h(r.page.section || '–')}</div></div>
</div></section>
${r.issues.length ? `<section class="panel"><ul class="iss">${r.issues.map((i) => `<li>${sevPill(i.severity)} ${h(i.message)}</li>`).join('')}</ul></section>` : ''}
<form method="post" action="${B}/revisar/guardar"><input type="hidden" name="url" value="${h(url)}"><button>Guardar y crear alerta si incumple</button></form>`;
  }
  return `<section class="panel"><h2>Revisar una URL <span class="sub">al momento, sin esperar a la siguiente revisión</span></h2>
<form class="form" method="get" action="${B}/revisar"><label class="campo" style="flex:1;min-width:280px">URL<input type="url" name="url" required value="${h(url || '')}" placeholder="https://www.mundodeportivo.com/…"></label><button class="pri">Revisar</button></form></section>${out}`;
}

export function normasPage({ m, rules }) {
  const net = (id) => m.cfg.affiliate.networks.find((x) => x.id === id)?.name || id;
  const sig = (d) => [
    d.url_patterns?.length && `URL: ${d.url_patterns.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
    d.sections?.length && `Sección: ${d.sections.map(h).join(', ')}`,
    d.title_keywords?.length && `Título: ${d.title_keywords.map(h).join(', ')}`,
    d.schema_types?.length && `Schema: ${d.schema_types.map(h).join(', ')}`,
    d.selectors?.length && `Elemento: ${d.selectors.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
  ].filter(Boolean).join('<br>');
  const req = (r) => [
    r.min_affiliate_links ? `Mínimo <b>${r.min_affiliate_links}</b> enlace(s)` : 'No exige enlaces',
    r.max_affiliate_links != null && `máximo ${r.max_affiliate_links}`,
    r.networks_any?.length && `de: ${r.networks_any.map(net).map(h).join(', ')}`,
    r.networks_all?.length && `obligatorias: ${r.networks_all.map(net).map(h).join(', ')}`,
    r.recheck_hours && `revisar cada ${r.recheck_hours} h`,
  ].filter(Boolean).join(' · ') + (r.message ? `<div class="url">Mensaje: ${h(r.message)}</div>` : '');
  const mv = (id, dir, l) => `<form method="post" action="${B}/normas/${h(id)}/mover"><input type="hidden" name="dir" value="${dir}"><button aria-label="${dir === 'up' ? 'Subir' : 'Bajar'}">${l}</button></form>`;
  return `<section><h2>Normas de afiliación <span class="sub">qué tipos de URL deben llevar enlaces y cuántos · se evalúan de arriba abajo y gana la primera que coincide</span></h2>
<p style="margin:0 0 12px"><a class="btn pri" href="${B}/normas/nueva">+ Añadir tipo de contenido</a></p>
<div class="tw"><table><thead><tr><th>Orden</th><th>Tipo de contenido</th><th>Cómo se reconoce</th><th>Qué debe llevar</th><th>Sev.</th><th></th></tr></thead><tbody>
${rules.map((t, i) => `<tr style="${t.active === false ? 'opacity:.55' : ''}"><td><div class="acc" style="justify-content:flex-start">${i > 0 ? mv(t.id, 'up', '↑') : ''}${i < rules.length - 1 ? mv(t.id, 'down', '↓') : ''}</div></td>
<td class="tit"><a href="${B}/normas/${h(t.id)}">${h(t.name)}</a><div class="url">${t.active === false ? 'Pausada · ' : ''}${t.updated_by ? `editada por ${h(t.updated_by)}${t.updated_at ? ` · ${fecha(t.updated_at)}` : ''}` : ''}</div></td>
<td>${sig(t.detect || {})}<div class="url">${t.detect?.mode === 'all' ? 'deben cumplirse todas' : 'basta una señal'}</div></td>
<td>${req(t.rules || {})}</td><td>${sevPill(t.rules?.severity || 'media')}</td><td><a class="btn" href="${B}/normas/${h(t.id)}">Editar</a></td></tr>`).join('') || '<tr><td colspan="6"><p class="vacio">No hay normas. Añade la primera.</p></td></tr>'}
</tbody></table></div></section>
<section class="pie"><p><strong>Redes reconocidas:</strong> ${m.cfg.affiliate.networks.map((x) => h(x.name || x.id)).join(' · ')}. Se configuran en <code>afiliacion/netlify/config.js</code>.</p></section>`;
}

export function normaForm({ m, rule, isNew, errors = [], test = null, testUrl = '' }) {
  const d = rule?.detect || { mode: 'any' };
  const r = rule?.rules || { min_affiliate_links: 1, severity: 'alta' };
  const ta = (name, val, rows, ph) => `<textarea name="${name}" rows="${rows}" placeholder="${h(ph)}">${h((val || []).join('\n'))}</textarea>`;
  const nets = (f) => `<div class="redes">${m.cfg.affiliate.networks.map((x) => `<label><input type="checkbox" name="${f}" value="${h(x.id)}"${(r[f] || []).includes(x.id) ? ' checked' : ''}> ${h(x.name || x.id)}</label>`).join('')}</div>`;
  const sel = (name, cur, opts) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const f = (label, help, input) => `<div class="fila-campo"><label>${label}</label>${input}${help ? `<div class="ayuda">${help}</div>` : ''}</div>`;
  const prueba = !test ? '' : test.error ? `<p class="aviso err">No se pudo descargar la URL: ${h(test.error)}</p>`
    : `<section class="panel"><h3>Prueba con <span class="url" style="font-size:14px">${h(testUrl)}</span></h3>
      <p style="margin:0">${test.matched ? `<span class="pill ok">Se aplica</span> detectada por ${h(test.matched_by.join(', '))}` : '<span class="pill err">No se aplica</span> esta URL no encaja en la regla'} · ${n(test.affiliate_count)} enlace(s) de afiliación en el cuerpo.</p>
      ${test.matched ? (test.issues.length ? `<ul class="iss" style="margin-top:8px">${test.issues.map((i) => `<li>${sevPill(i.severity)} ${h(i.message)}</li>`).join('')}</ul>` : '<p style="margin:8px 0 0"><span class="pill ok">Cumple la norma</span></p>') : ''}</section>`;
  return `<p style="margin:0"><a href="${B}/normas">← Normas</a></p>
<h2 style="margin:0">${isNew ? 'Nuevo tipo de contenido' : `Editar: ${h(rule.name)}`}</h2>
${errors.length ? `<div class="aviso err"><ul class="iss">${errors.map((e) => `<li>${h(e)}</li>`).join('')}</ul></div>` : ''}
${prueba}
<form method="post" action="${B}/normas/guardar"><input type="hidden" name="id" value="${h(isNew ? '' : rule.id)}">
<div class="grid dos">
<div class="panel">
  <h3>1. Tipo de contenido</h3>
  ${f('Nombre *', 'Como lo llamáis en Redacción: «Guía de compra», «Review», «Ofertas»…', `<input type="text" name="name" required value="${h(rule?.name || '')}" style="width:100%">`)}
  <h3>2. ¿Qué URLs son?</h3>
  ${f('Combinar señales', '', sel('mode', d.mode || 'any', [['any', 'Basta con una señal'], ['all', 'Deben cumplirse todas']]))}
  ${f('Patrones de URL', 'Uno por línea: texto que aparece en la URL, p. ej. <code>/mejores-</code> o <code>/escaparate/</code>. Admite expresiones regulares.', ta('url_patterns', d.url_patterns, 3, '/mejores-\n/escaparate/'))}
  ${f('Secciones', 'Separadas por comas. Se lee de <code>article:section</code>, del schema o del primer tramo de la URL.', ta('sections', d.sections, 2, 'escaparate, tecnologia'))}
  ${f('Palabras en el título', 'Separadas por comas; sin distinguir mayúsculas ni tildes.', ta('title_keywords', d.title_keywords, 2, 'mejores, comparativa, oferta'))}
  ${f('Tipos de schema (JSON-LD)', 'p. ej. Review, Product, ItemList', ta('schema_types', d.schema_types, 1, 'Review'))}
  ${f('Elementos de la página (selector CSS)', 'Uno por línea; la regla se aplica si existe, p. ej. el módulo de producto.', ta('selectors', d.selectors, 2, '.product-box'))}
</div>
<div class="panel">
  <h3>3. ¿Qué enlaces de afiliación deben llevar?</h3>
  ${f('Mínimo de enlaces', '0 = no exige (sirve para excluir un tipo poniéndolo el primero).', `<input type="number" name="min_affiliate_links" min="0" value="${h(r.min_affiliate_links ?? 1)}" style="width:110px">`)}
  ${f('Máximo (opcional)', '', `<input type="number" name="max_affiliate_links" min="0" value="${h(r.max_affiliate_links ?? '')}" style="width:110px">`)}
  ${f('Vale con alguna de estas redes', 'Sin marcar = vale cualquier red.', nets('networks_any'))}
  ${f('Redes obligatorias', 'Al menos un enlace de cada una.', nets('networks_all'))}
  ${f('Severidad', 'Alta y media se avisan en Teams.', sel('severity', r.severity || 'media', [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']]))}
  ${f('Revisar cada (horas, opcional)', 'Para piezas que cambian mucho, como los directos: se vuelven a revisar cada X horas durante sus primeros días.', `<input type="number" name="recheck_hours" min="1" value="${h(r.recheck_hours ?? '')}" style="width:110px">`)}
  ${f('Mensaje para Redacción (opcional)', 'Sale en la alerta y en Teams. P. ej. «Añadir módulo de Amazon con 3 productos y rel=sponsored».', `<textarea name="message" rows="2">${h(r.message || '')}</textarea>`)}
  ${f('Estado', '', `<label style="font-weight:400"><input type="checkbox" name="active" value="1"${rule?.active === false ? '' : ' checked'}> Activa</label>`)}
  ${f('Prioridad', 'Menor número = se evalúa antes.', `<input type="number" name="position" value="${h(rule?.position ?? 5)}" style="width:110px">`)}
  <h3>Probar antes de guardar</h3>
  ${f('URL de ejemplo', '', `<input type="url" name="test_url" value="${h(testUrl)}" placeholder="https://www.mundodeportivo.com/…" style="width:100%">`)}
  <div class="form"><button name="action" value="test">Probar con esta URL</button><button class="pri" name="action" value="save">Guardar</button><a class="btn" href="${B}/normas">Cancelar</a></div>
</div></div></form>
${isNew ? '' : `<form method="post" action="${B}/normas/${h(rule.id)}/borrar" onsubmit="return confirm('¿Eliminar esta norma? Las alertas existentes no se borran.')"><button class="peligro">Eliminar norma</button></form>`}`;
}

function barras({ title, data, unit = '', max }) {
  const W = 520, Hh = 170, L = 34, Bm = 22, T = 14, R = 6;
  const top = max ?? Math.max(1, ...data.map((d) => d.value ?? 0));
  const k = Math.max(1, data.length); const slot = (W - L - R) / k; const bw = Math.max(2, slot - 2);
  const y = (v) => T + (Hh - T - Bm) * (1 - v / top);
  const grid = [0, 0.5, 1].map((f) => { const v = top * f; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10.5" style="fill:var(--muted)">${Math.round(v)}${unit}</text>`; }).join('');
  const bars = data.map((d, i) => {
    if (d.value == null) return '';
    const x = L + i * slot + 1; const yy = y(d.value); const bh = Math.max(0, Hh - Bm - yy); const r = Math.min(4, bh, bw / 2);
    return `<g class="bar-g"><rect x="${L + i * slot}" y="${T}" width="${slot}" height="${Hh - T - Bm}" fill="transparent"/><path class="v" d="M${x},${Hh - Bm} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${Hh - Bm} Z" style="fill:var(--accent)"/><title>${h(d.label)}: ${String(d.value).replace('.', ',')}${unit}</title></g>`;
  }).join('');
  const step = Math.ceil(k / 7);
  const xl = data.map((d, i) => (i % step === 0 || i === k - 1 ? `<text x="${L + i * slot + slot / 2}" y="${Hh - 6}" text-anchor="middle" font-size="10.5" style="fill:var(--muted)">${h(d.short)}</text>` : '')).join('');
  const last = data[k - 1];
  const ll = last?.value != null ? `<text x="${L + (k - 1) * slot + slot / 2}" y="${y(last.value) - 5}" text-anchor="middle" font-size="11.5" font-weight="600" style="fill:var(--fg)">${String(last.value).replace('.', ',')}${unit}</text>` : '';
  return `<div class="panel"><h3>${h(title)}</h3><svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="${h(title)}">${grid}${bars}${xl}${ll}</svg></div>`;
}

export function informesPage({ st, rc }) {
  const list = Object.values(st.informes).sort((a, b) => b.date.localeCompare(a.date));
  const asc = [...list].reverse().slice(-30);
  const s = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  return `<section class="panel"><h2>Informe diario de afiliación <span class="sub">se genera solo a las ${rc.hour}:00 con los datos de ayer${rc.teams ? ' y se envía a Teams' : ''}</span></h2>
<form class="form" method="post" action="${B}/informes/generar"><label class="campo">Día<input type="date" name="date" required></label><label class="muted" style="display:flex;gap:6px;align-items:center;min-height:38px;font-size:13.5px"><input type="checkbox" name="send" value="1"> enviar a Teams</label><button class="pri">Generar informe</button><a class="btn" href="${B}/informes.csv">CSV histórico</a></form></section>
${asc.length > 1 ? `<section class="grid dos">${barras({ title: 'Cumplen al publicarse (%)', unit: '%', max: 100, data: asc.map((r) => ({ label: r.date, short: s(r.date), value: r.activity.compliance_first_check_pct })) })}${barras({ title: 'Alertas pendientes', data: asc.map((r) => ({ label: r.date, short: s(r.date), value: r.backlog.open })) })}</section>` : ''}
<section><h2>Archivo <span class="sub">${list.length ? `${list.length} informes` : ''}</span></h2><div class="tw"><table><thead><tr><th>Día</th><th class="num">Piezas con norma</th><th class="num">Cumplen al publicarse</th><th class="num">Alertas nuevas</th><th class="num">Resueltas</th><th class="num">Pendientes</th><th></th></tr></thead><tbody>
${list.map((r) => `<tr><td><a href="${B}/informes/${r.date}" style="font-family:var(--font-d);font-size:20px;font-weight:600;text-decoration:none;text-transform:capitalize">${h(corto(r.date))}</a></td><td class="num">${n(r.activity.new_urls_with_rule)}</td><td class="num">${pct(r.activity.compliance_first_check_pct)}</td><td class="num">${n(r.activity.alerts_opened)}</td><td class="num">${n(r.activity.alerts_resolved)}</td><td class="num">${n(r.backlog.open)}</td><td><div class="acc"><a class="btn" href="${B}/informes/${r.date}">Abrir</a></div></td></tr>`).join('') || '<tr><td colspan="7"><p class="vacio">Todavía no hay informes. El primero se genera mañana a su hora, o genéralo arriba.</p></td></tr>'}
</tbody></table></div></section>`;
}

export function informePage({ rep }) {
  const a = rep.activity; const b = rep.backlog; const dl = rep.previous?.delta || {};
  return `<p style="margin:0"><a href="${B}/informes">← Informe diario</a></p>
<section><h2 style="font-size:32px">${h(largo(rep.date).replace(/^./, (c) => c.toUpperCase()))} <span class="sub">actividad del día · pendientes a ${fecha(rep.generated_at)}${rep.sent_at ? ` · enviado a Teams ${fecha(rep.sent_at)}` : ''}</span></h2>
<p class="lead">${a.new_urls_with_rule ? `Se publicaron <b>${n(a.new_urls_with_rule)} piezas con norma de afiliación</b> y el <b>${pct(a.compliance_first_check_pct)}</b> salió con los enlaces correctos.` : 'No se publicaron piezas nuevas con norma de afiliación.'} Quedan <b>${n(b.open)} URLs pendientes</b>${b.by_severity.alta ? ` (${n(b.by_severity.alta)} de prioridad alta)` : ''}.</p></section>
<section class="grid kpis">
  <div class="kpi"><div class="kl">Cumplen al publicarse</div><div class="kv">${pct(a.compliance_first_check_pct)}</div><div class="ks">${delta(dl.compliance_first_check_pct, true, ' pp')} ${n(a.ok_first_check)} de ${n(a.new_urls_with_rule)} piezas</div></div>
  <div class="kpi"><div class="kl">Cumplen ahora</div><div class="kv">${pct(a.compliance_now_pct)}</div><div class="ks">tras las correcciones</div></div>
  <div class="kpi"><div class="kl">Alertas nuevas / resueltas</div><div class="kv">${n(a.alerts_opened)} / ${n(a.alerts_resolved)}</div><div class="ks">mediana de corrección ${a.median_hours_to_fix == null ? '–' : `${String(a.median_hours_to_fix).replace('.', ',')} h`}</div></div>
  <div class="kpi"><div class="kl">Pendientes</div><div class="kv${b.open ? ' neg' : ''}">${n(b.open)}</div><div class="ks">${delta(dl.backlog_open, false, '')} ${n(b.by_severity.alta)} alta · ${n(b.stale)} con más de ${b.stale_hours} h</div></div>
</section>
<section class="grid dos">
  <div class="panel"><h3>Por tipo de contenido</h3><table class="mini"><thead><tr><th>Tipo</th><th class="num">Nuevas</th><th class="num">Cumplen</th><th class="num">Pendientes</th></tr></thead><tbody>
  ${rep.by_content_type.map((t) => `<tr><td>${h(t.name)}</td><td class="num">${n(t.new_urls)}</td><td class="num">${pct(t.compliance_first_check_pct)}</td><td class="num">${n(t.open_now)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sin actividad</td></tr>'}</tbody></table></div>
  <div class="panel"><h3>Pendientes por sección</h3><table class="mini"><tbody>${rep.by_section_open.map((x) => `<tr><td>${h(x.key)}</td><td class="num">${n(x.n)}</td></tr>`).join('') || '<tr><td class="muted">Ninguna</td></tr>'}</tbody></table></div>
</section>
<section><h2>Prioridad <span class="sub">pendientes con más tráfico</span></h2><div class="tw"><table><thead><tr><th>Sev.</th><th>Pieza</th><th>Tipo</th><th>Incidencias</th><th class="num">PV</th><th class="num">Antigüedad</th></tr></thead><tbody>
${rep.top_open.map((t) => `<tr><td>${sevPill(t.severity)}</td><td class="tit"><a href="${B}/alerta/${t.id}">${h(t.title || t.url)}</a><div class="url">${h(t.section || '')}</div></td><td>${h(t.content_type)}</td><td><ul class="iss">${t.issues.map((i) => `<li>${h(i)}</li>`).join('')}</ul></td><td class="num">${n(t.pageviews)}</td><td class="num">${n(t.age_hours)} h</td></tr>`).join('') || '<tr><td colspan="6"><p class="vacio">No hay alertas pendientes.</p></td></tr>'}
</tbody></table></div></section>`;
}

export function ejecucionesPage({ st }) {
  return `<section><h2>Ejecuciones <span class="sub">últimas 60 revisiones completas</span></h2>${st.cola ? `<div class="panel" style="margin-bottom:12px">${estadoRevision(st)}</div>` : ''}
<div class="tw"><table><thead><tr><th>Terminada</th><th>Origen</th><th class="num">URLs en fuentes</th><th class="num">Revisadas</th><th class="num">Nuevas</th><th class="num">Resueltas</th><th>Errores</th></tr></thead><tbody>
${st.ejecuciones.map((e) => `<tr><td>${fecha(e.terminada)}</td><td>${h(e.trigger)}</td><td class="num">${n(e.candidatas)}</td><td class="num">${n(e.revisadas)}</td><td class="num">${n(e.nuevas)}</td><td class="num">${n(e.resueltas)}</td><td>${e.errores.length ? `<details><summary>${e.errores.length}</summary><div class="url">${e.errores.slice(0, 30).map(h).join('<br>')}</div></details>` : '–'}</td></tr>`).join('') || '<tr><td colspan="7"><p class="vacio">Aún no hay ejecuciones.</p></td></tr>'}
</tbody></table></div></section>`;
}
