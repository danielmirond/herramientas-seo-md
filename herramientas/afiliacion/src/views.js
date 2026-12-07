// Ruta base cuando el panel va montado dentro de un hub (p. ej. /afiliacion). Se fija una vez al arrancar.
let B = '';
export const setBase = (b) => { B = (b || '').replace(/\/+$/, ''); };
export const base = () => B;

export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }) : '—');
const pv = (n) => (n ? Number(n).toLocaleString('es-ES') : '—');
const SEV_LABEL = { alta: 'Alta', media: 'Media', baja: 'Baja' };
const STATUS_LABEL = { open: 'Abierta', resolved: 'Resuelta', ignored: 'Ignorada' };

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--ink:#14171c;--muted:#5f6b7a;--line:#e3e6eb;--alta:#c81e3a;--media:#c46a00;--baja:#2b6cb0;--ok:#237a3b;--accent:#1f4fd1}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink)}
header{background:#14171c;color:#fff;padding:12px 24px;display:flex;gap:24px;align-items:center}
header a{color:#cfd6e0;text-decoration:none}header a:hover,header a.on{color:#fff}header strong{font-size:15px;margin-right:12px}
header form{margin-left:auto}
main{max-width:1280px;margin:0 auto;padding:20px 24px}
h1{font-size:20px;margin:4px 0 16px}h2{font-size:15px;margin:24px 0 8px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:20px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.kpi b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.kpi span{color:var(--muted);font-size:12px}
.kpi.alta b{color:var(--alta)}.kpi.media b{color:var(--media)}.kpi.ok b{color:var(--ok)}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;overflow:hidden}
table{width:100%;border-collapse:collapse}th,td{padding:9px 12px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:12px;color:var(--muted);font-weight:600;background:#fafbfc;white-space:nowrap}tr:last-child td{border-bottom:0}
td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:600;border:1px solid currentColor;white-space:nowrap}
.pill.alta{color:var(--alta)}.pill.media{color:var(--media)}.pill.baja{color:var(--baja)}.pill.resolved{color:var(--ok)}.pill.ignored,.pill.open{color:var(--muted)}
.t{font-weight:600;color:var(--ink);text-decoration:none}.t:hover{text-decoration:underline}.u{color:var(--muted);font-size:12px;word-break:break-all}
ul.iss{margin:0;padding-left:16px}ul.iss li{margin:1px 0}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
select,input[type=text],input[type=url],textarea{font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:#fff}
button,.btn{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line);background:#fff;cursor:pointer;color:var(--ink);text-decoration:none;display:inline-block}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.row-actions{display:flex;gap:6px;flex-wrap:wrap}td .row-actions{flex-wrap:nowrap}.row-actions form{margin:0}
.muted{color:var(--muted)}.empty{padding:32px;text-align:center;color:var(--muted)}
.bar{display:flex;align-items:center;gap:8px;margin:4px 0}.bar i{display:block;height:8px;background:var(--accent);border-radius:4px}
.toast{position:fixed;right:20px;bottom:20px;background:#14171c;color:#fff;padding:12px 16px;border-radius:8px;display:none;box-shadow:0 6px 24px rgba(0,0,0,.2)}
.toast a{color:#9ec1ff}.grid2{display:grid;grid-template-columns:2fr 1fr;gap:16px}@media(max-width:900px){.grid2{grid-template-columns:1fr}}
code{background:#eef1f5;padding:1px 5px;border-radius:4px;font-size:12px}
.flash{background:#e8f1ff;border:1px solid #bcd3ff;padding:8px 12px;border-radius:6px;margin-bottom:12px}
`;

const pollJs = () => `
(function(){
  const KEY='alertas:lastSeenId';
  const base=document.body.dataset.maxid|0;
  if(!localStorage.getItem(KEY)) localStorage.setItem(KEY, base);
  function seen(){localStorage.setItem(KEY, base)}
  if(location.pathname==='${B}/'||location.pathname==='${B || '/'}') seen();
  const btn=document.getElementById('notif');
  if(btn && 'Notification' in window && Notification.permission==='default'){btn.style.display='inline-block';btn.onclick=()=>Notification.requestPermission().then(()=>btn.remove())}
  async function poll(){
    try{
      const s=await (await fetch('${B}/api/stats',{headers:{'Accept':'application/json'}})).json();
      const last=+localStorage.getItem(KEY)||0;
      document.title=(s.open?'('+s.open+') ':'')+'Alertas de afiliación';
      const n=(s.recent_ids||[]).filter(id=>id>last).length;
      if(n>0){
        const t=document.getElementById('toast'); t.innerHTML=n+' alerta(s) nueva(s) · <a href="${B}/">ver</a>'; t.style.display='block';
        if('Notification' in window && Notification.permission==='granted' && sessionStorage.getItem('notified')!=String(s.max_id)){
          new Notification('Alertas de afiliación',{body:n+' URL(s) nuevas incumplen la norma'}); sessionStorage.setItem('notified', s.max_id);
        }
      }
    }catch(e){}
  }
  poll(); setInterval(poll, 120000);
})();`;

export function layout({ title, active, body, stats, flash }) {
  const open = stats?.open ?? 0;
  const nav = [['/', 'Alertas'], ['/check', 'Revisar URL'], ['/normas', 'Normas'], ['/runs', 'Ejecuciones']]
    .map(([href, label]) => `<a href="${B}${href}" class="${active === href ? 'on' : ''}">${label}${href === '/' && open ? ` (${open})` : ''}</a>`).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${open ? `(${open}) ` : ''}${h(title)}</title><style>${CSS}</style></head>
<body data-maxid="${stats?.max_id ?? 0}">
<header>${B ? '<a href="${B}/" title="Volver al hub de herramientas" style="margin-right:10px">⌂ Herramientas SEO</a>' : ''}<strong>Afiliación · Alertas</strong>${nav}
<form method="post" action="${B}/run"><button id="notif" type="button" style="display:none;margin-right:8px">Activar avisos del navegador</button><button class="primary">Revisar ahora</button></form></header>
<main>${flash ? `<div class="flash">${h(flash)}</div>` : ''}${body}</main>
<div class="toast" id="toast"></div><script>${pollJs()}</script></body></html>`;
}

export function dashboard({ cfg, stats, alerts, filters }) {
  const sev = Object.fromEntries(stats.bySev.map((r) => [r.severity, r.n]));
  const totalOpen = stats.bySev.reduce((a, r) => a + r.n, 0);
  const typeName = (id) => cfg.content_types.find((t) => t.id === id)?.name || id || '—';
  const maxType = Math.max(1, ...stats.byType.map((r) => r.n));
  const opt = (v, cur, label) => `<option value="${h(v)}"${v === (cur || '') ? ' selected' : ''}>${h(label)}</option>`;

  const rows = alerts.map((a) => {
    const issues = JSON.parse(a.issues || '[]');
    return `<tr>
      <td><span class="pill ${a.severity}">${SEV_LABEL[a.severity] || a.severity}</span></td>
      <td><a class="t" href="${B}/alert/${a.id}">${h(a.title || a.url)}</a><div class="u"><a class="u" href="${h(a.url)}" target="_blank" rel="noopener">${h(a.url)}</a></div></td>
      <td>${h(typeName(a.content_type))}<div class="u">${h(a.section || '')}</div></td>
      <td><ul class="iss">${issues.map((i) => `<li>${h(i.message)}</li>`).join('')}</ul></td>
      <td class="num">${a.affiliate_count ?? 0}</td>
      <td class="num">${pv(a.pageviews)}</td>
      <td class="muted">${fmtDate(a.created_at)}</td>
      <td>${a.status === 'open' ? `<div class="row-actions">
        <form method="post" action="${B}/alert/${a.id}/recheck"><button title="Volver a revisar">↻</button></form>
        <form method="post" action="${B}/alert/${a.id}/status"><input type="hidden" name="status" value="resolved"><button title="Marcar como resuelta">✓</button></form>
        <form method="post" action="${B}/alert/${a.id}/status"><input type="hidden" name="status" value="ignored"><button title="Ignorar (excepción)">✕</button></form>
      </div>` : `<span class="pill ${a.status}">${STATUS_LABEL[a.status]}</span>`}</td></tr>`;
  }).join('');

  return `<h1>Alertas de URLs sin afiliación</h1>
<div class="kpis">
  <div class="kpi"><b>${totalOpen}</b><span>alertas abiertas</span></div>
  <div class="kpi alta"><b>${sev.alta || 0}</b><span>severidad alta</span></div>
  <div class="kpi media"><b>${sev.media || 0}</b><span>severidad media</span></div>
  <div class="kpi"><b>${stats.checked24}</b><span>URLs revisadas (24 h) · ${stats.typed24} con norma</span></div>
  <div class="kpi ok"><b>${stats.resolved7}</b><span>resueltas (7 días)</span></div>
  <div class="kpi"><b style="font-size:15px;padding-top:6px">${fmtDate(stats.lastRun?.finished_at || stats.lastRun?.started_at)}</b><span>última revisión</span></div>
</div>
<div class="grid2"><div>
<form class="filters" method="get" action="${B}/">
  <select name="status">${opt('open', filters.status, 'Abiertas')}${opt('resolved', filters.status, 'Resueltas')}${opt('ignored', filters.status, 'Ignoradas')}${opt('all', filters.status, 'Todas')}</select>
  <select name="severity">${opt('', filters.severity, 'Toda severidad')}${opt('alta', filters.severity, 'Alta')}${opt('media', filters.severity, 'Media')}${opt('baja', filters.severity, 'Baja')}</select>
  <select name="content_type">${opt('', filters.content_type, 'Todos los tipos')}${cfg.content_types.map((t) => opt(t.id, filters.content_type, t.name)).join('')}</select>
  <input type="text" name="q" placeholder="Buscar URL o título" value="${h(filters.q || '')}">
  <button>Filtrar</button>
  <a class="btn" href="${B}/export.csv?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString()}">Exportar CSV</a>
</form></div>
<div class="card" style="padding:10px 14px"><b style="font-size:12px" class="muted">ABIERTAS POR TIPO</b>
${stats.byType.length ? stats.byType.map((r) => `<div class="bar"><span style="flex:0 0 46%">${h(typeName(r.content_type))}</span><i style="width:${(r.n / maxType) * 45}%"></i><span class="muted">${r.n}</span></div>`).join('') : '<div class="muted">Sin alertas abiertas</div>'}
</div></div>
<div class="card" style="margin-top:12px">${alerts.length ? `<table><thead><tr><th>Sev.</th><th>URL</th><th>Tipo</th><th>Incidencias</th><th>Afil.</th><th>PV</th><th>Detectada</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="empty">No hay alertas con estos filtros. 🎉</div>'}</div>`;
}

export function alertDetail({ cfg, a }) {
  const issues = JSON.parse(a.issues || '[]');
  const links = JSON.parse(a.links || '[]');
  const byNet = JSON.parse(a.by_network || '{}');
  const netName = (id) => cfg.affiliate.networks.find((n) => n.id === id)?.name || id;
  const type = cfg.content_types.find((t) => t.id === a.content_type);
  return `<p><a href="${B}/">← Alertas</a></p>
<h1>${h(a.title || a.url)}</h1>
<p><a href="${h(a.url)}" target="_blank" rel="noopener">${h(a.url)}</a></p>
<div class="kpis">
  <div class="kpi"><b><span class="pill ${a.severity}">${SEV_LABEL[a.severity]}</span></b><span>severidad</span></div>
  <div class="kpi"><b><span class="pill ${a.status}">${STATUS_LABEL[a.status]}</span></b><span>estado${a.resolved_by ? ` · por ${h(a.resolved_by)}` : ''}</span></div>
  <div class="kpi"><b style="font-size:15px">${h(type?.name || a.content_type)}</b><span>tipo de contenido · ${h(a.section || '')}</span></div>
  <div class="kpi"><b>${a.affiliate_count ?? 0}</b><span>enlaces de afiliación (mín. ${type?.rules?.min_affiliate_links ?? '—'})</span></div>
  <div class="kpi"><b>${pv(a.pageviews)}</b><span>páginas vistas (Marfeel)</span></div>
</div>
<h2>Incidencias</h2><div class="card" style="padding:10px 14px"><ul class="iss">${issues.map((i) => `<li><span class="pill ${i.severity}">${SEV_LABEL[i.severity]}</span> ${h(i.message)} <code>${h(i.code)}</code></li>`).join('')}</ul></div>
<h2>Enlaces de afiliación detectados</h2>
<div class="card">${links.length ? `<table><thead><tr><th>Red</th><th>Texto</th><th>Destino</th><th>rel</th><th>Avisos</th></tr></thead><tbody>
${links.map((l) => `<tr><td>${h(netName(l.network))}</td><td>${h(l.text)}</td><td class="u">${h(l.href)}</td><td>${h(l.rel.join(' ') || '—')}</td>
<td>${[l.wrong_param ? `Parámetro incorrecto: <code>${h(l.wrong_param)}</code>` : '', l.missing_rel.length ? `Falta rel="${h(l.missing_rel.join(' '))}"` : ''].filter(Boolean).join('<br>') || '—'}</td></tr>`).join('')}
</tbody></table>` : '<div class="empty">Ningún enlace de afiliación en el cuerpo del artículo.</div>'}</div>
<p class="muted">Por red: ${Object.entries(byNet).map(([k, v]) => `${h(netName(k))}: ${v}`).join(' · ') || '—'} · Última revisión: ${fmtDate(a.last_checked)} · Detectada: ${fmtDate(a.created_at)} · Avisada en Teams: ${fmtDate(a.notified_at)}</p>
<h2>Acciones</h2>
<div class="row-actions">
  <form method="post" action="${B}/alert/${a.id}/recheck"><button class="primary">↻ Volver a revisar</button></form>
  ${a.status !== 'resolved' ? `<form method="post" action="${B}/alert/${a.id}/status"><input type="hidden" name="status" value="resolved"><button>✓ Marcar resuelta</button></form>` : ''}
  ${a.status !== 'ignored' ? `<form method="post" action="${B}/alert/${a.id}/status" style="display:flex;gap:6px"><input type="hidden" name="status" value="ignored"><input type="text" name="note" placeholder="Motivo de la excepción" size="30"><button>✕ Ignorar</button></form>` : ''}
  ${a.status !== 'open' ? `<form method="post" action="${B}/alert/${a.id}/status"><input type="hidden" name="status" value="open"><button>Reabrir</button></form>` : ''}
</div>${a.note ? `<p class="muted">Nota: ${h(a.note)}</p>` : ''}`;
}

export function checkPage({ url, result, cfg }) {
  let out = '';
  if (result) {
    const r = result;
    const netName = (id) => cfg.affiliate.networks.find((n) => n.id === id)?.name || id;
    out = r.error ? `<div class="card" style="padding:14px">Error al descargar: ${h(r.error)}</div>` : `
<div class="kpis">
  <div class="kpi"><b style="font-size:15px">${h(r.type?.name || 'Ninguna norma aplica')}</b><span>tipo de contenido${r.matched_by?.length ? ` (por ${h(r.matched_by.join(', '))})` : ''}</span></div>
  <div class="kpi"><b>${r.page.affiliate_count}</b><span>enlaces de afiliación</span></div>
  <div class="kpi"><b style="font-size:15px">${h(r.page.section || '—')}</b><span>sección</span></div>
  <div class="kpi ${r.issues.length ? 'alta' : 'ok'}"><b>${r.issues.length ? r.issues.length : '✓'}</b><span>${r.issues.length ? 'incidencias' : 'cumple la norma'}</span></div>
</div>
<p class="muted">Título: ${h(r.page.title)} · Cuerpo leído con <code>${h(r.page.content_selector)}</code> · Schema: ${h(r.page.schema_types.join(', ') || '—')}</p>
${r.issues.length ? `<div class="card" style="padding:10px 14px"><ul class="iss">${r.issues.map((i) => `<li><span class="pill ${i.severity}">${SEV_LABEL[i.severity]}</span> ${h(i.message)}</li>`).join('')}</ul></div>` : ''}
<h2>Enlaces de afiliación</h2><div class="card">${r.page.affiliate_links.length ? `<table><thead><tr><th>Red</th><th>Texto</th><th>Destino</th><th>Avisos</th></tr></thead><tbody>${r.page.affiliate_links.map((l) => `<tr><td>${h(netName(l.network))}</td><td>${h(l.text)}</td><td class="u">${h(l.href)}</td><td>${[l.wrong_param ? `Parámetro: ${h(l.wrong_param)}` : '', l.missing_rel.length ? `Falta rel="${h(l.missing_rel.join(' '))}"` : ''].filter(Boolean).join('<br>') || '—'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ninguno.</div>'}</div>
<form method="post" action="${B}/check/save" style="margin-top:12px"><input type="hidden" name="url" value="${h(url)}"><button>Guardar resultado y crear alerta si incumple</button></form>`;
  }
  return `<h1>Revisar una URL</h1><p class="muted">Comprueba una URL contra las normas sin esperar a la siguiente ejecución. Útil para validar antes o después de publicar.</p>
<form method="get" action="${B}/check" class="filters"><input type="url" name="url" required placeholder="https://…" value="${h(url || '')}" style="flex:1;min-width:320px"><button class="primary">Revisar</button></form>${out}`;
}

export function rulesPage({ cfg }) {
  const sig = (d) => [
    d.url_patterns?.length && `URL: ${d.url_patterns.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
    d.sections?.length && `Sección: ${d.sections.map(h).join(', ')}`,
    d.title_keywords?.length && `Título: ${d.title_keywords.map(h).join(', ')}`,
    d.schema_types?.length && `Schema: ${d.schema_types.map(h).join(', ')}`,
    d.selectors?.length && `Elemento: ${d.selectors.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
    d.meta && Object.keys(d.meta).length && `Meta: ${Object.entries(d.meta).map(([k, v]) => `<code>${h(k)}~${h(v)}</code>`).join(' ')}`,
  ].filter(Boolean).join('<br>');
  const req = (r) => [
    `Mínimo ${r.min_affiliate_links ?? 1} enlace(s)`,
    r.max_affiliate_links != null && `máximo ${r.max_affiliate_links}`,
    r.networks_any?.length && `de alguna red: ${r.networks_any.join(', ')}`,
    r.networks_all?.length && `obligatorias: ${r.networks_all.join(', ')}`,
  ].filter(Boolean).join(' · ');
  return `<h1>Normas activas</h1><p class="muted">Fichero: <code>${h(cfg._file)}</code>. Se evalúan en orden: gana el primer tipo que coincide.</p>
<h2>Tipos de contenido</h2><div class="card"><table><thead><tr><th>#</th><th>Tipo</th><th>Cómo se detecta (${'any = basta una señal'})</th><th>Norma</th><th>Sev.</th></tr></thead><tbody>
${cfg.content_types.map((t, i) => `<tr><td>${i + 1}</td><td><b>${h(t.name)}</b><div class="u">${h(t.id)}</div></td><td>${sig(t.detect)}<div class="u">modo: ${h(t.detect.mode || 'any')}</div></td><td>${req(t.rules)}</td><td><span class="pill ${t.rules.severity || 'media'}">${SEV_LABEL[t.rules.severity || 'media']}</span></td></tr>`).join('')}
</tbody></table></div>
<h2>Redes de afiliación reconocidas</h2><div class="card"><table><thead><tr><th>Red</th><th>Dominios / condiciones</th><th>Valores esperados</th></tr></thead><tbody>
${cfg.affiliate.networks.map((n) => `<tr><td><b>${h(n.name || n.id)}</b><div class="u">${h(n.id)}</div></td><td>${n.match.map((m) => `<code>${h(m.host || '*')}${m.path ? h(m.path) : ''}${m.param ? ` ?${h(m.param)}=` : ''}</code>`).join(' ')}</td><td>${Object.entries(n.expected || {}).map(([k, v]) => `${h(k)}: ${v.map(h).join(', ')}`).join('<br>') || '—'}</td></tr>`).join('')}
</tbody></table></div>
<p class="muted">rel exigido en enlaces de afiliación: ${cfg.affiliate.require_rel?.length ? cfg.affiliate.require_rel.map((r) => `<code>${h(r)}</code>`).join(' ') : 'no se comprueba'} · Exclusiones: ${(cfg.exclude.url_patterns || []).map((p) => `<code>${h(p)}</code>`).join(' ') || '—'}</p>
<p class="muted">Teams: ${cfg.teams.enabled ? `activo (${h(cfg.teams.format)}, desde severidad ${h(cfg.teams.min_severity)})${cfg.teams.webhook_url ? '' : ' — <b>falta TEAMS_WEBHOOK_URL</b>'}` : 'desactivado'}</p>`;
}

export function runsPage({ runs }) {
  return `<h1>Ejecuciones</h1><div class="card"><table><thead><tr><th>#</th><th>Inicio</th><th>Origen</th><th class="num">URLs en fuentes</th><th class="num">Revisadas</th><th class="num">Nuevas</th><th class="num">Resueltas</th><th>Errores</th></tr></thead><tbody>
${runs.map((r) => { const e = JSON.parse(r.errors || '[]'); return `<tr><td>${r.id}</td><td>${fmtDate(r.started_at)}</td><td>${h(r.trigger)}</td><td class="num">${r.candidates ?? '…'}</td><td class="num">${r.checked ?? '…'}</td><td class="num">${r.new_alerts ?? '…'}</td><td class="num">${r.resolved ?? '…'}</td><td>${e.length ? `<details><summary>${e.length}</summary><div class="u">${e.slice(0, 30).map(h).join('<br>')}</div></details>` : (r.finished_at ? '—' : 'en curso')}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Aún no hay ejecuciones.</td></tr>'}
</tbody></table></div>`;
}
