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
.bar-g:hover path{fill:#173b9e}.bar{display:flex;align-items:center;gap:8px;margin:4px 0}.bar i{display:block;height:8px;background:var(--accent);border-radius:4px}
.toast{position:fixed;right:20px;bottom:20px;background:#14171c;color:#fff;padding:12px 16px;border-radius:8px;display:none;box-shadow:0 6px 24px rgba(0,0,0,.2)}
.toast a{color:#9ec1ff}.grid2{display:grid;grid-template-columns:2fr 1fr;gap:16px}@media(max-width:900px){.grid2{grid-template-columns:1fr}}
code{background:#eef1f5;padding:1px 5px;border-radius:4px;font-size:12px}
.flash{background:#e8f1ff;border:1px solid #bcd3ff;padding:8px 12px;border-radius:6px;margin-bottom:12px}
`;

const POLL_JS = `
(function(){
  const KEY='alertas:lastSeenId';
  const base=document.body.dataset.maxid|0;
  if(!localStorage.getItem(KEY)) localStorage.setItem(KEY, base);
  function seen(){localStorage.setItem(KEY, base)}
  if(location.pathname==='/') seen();
  const btn=document.getElementById('notif');
  if(btn && 'Notification' in window && Notification.permission==='default'){btn.style.display='inline-block';btn.onclick=()=>Notification.requestPermission().then(()=>btn.remove())}
  async function poll(){
    try{
      const s=await (await fetch('/api/stats',{headers:{'Accept':'application/json'}})).json();
      const last=+localStorage.getItem(KEY)||0;
      document.title=(s.open?'('+s.open+') ':'')+'Alertas de afiliación';
      const n=(s.recent_ids||[]).filter(id=>id>last).length;
      if(n>0){
        const t=document.getElementById('toast'); t.innerHTML=n+' alerta(s) nueva(s) · <a href="/">ver</a>'; t.style.display='block';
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
  const nav = [['/', 'Alertas'], ['/informes', 'Informes'], ['/check', 'Revisar URL'], ['/normas', 'Normas'], ['/runs', 'Ejecuciones']]
    .map(([href, label]) => `<a href="${href}" class="${active === href ? 'on' : ''}">${label}${href === '/' && open ? ` (${open})` : ''}</a>`).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${open ? `(${open}) ` : ''}${h(title)}</title><style>${CSS}</style></head>
<body data-maxid="${stats?.max_id ?? 0}">
<header><strong>Afiliación · Alertas</strong>${nav}
<form method="post" action="/run"><button id="notif" type="button" style="display:none;margin-right:8px">Activar avisos del navegador</button><button class="primary">Revisar ahora</button></form></header>
<main>${flash ? `<div class="flash">${h(flash)}</div>` : ''}${body}</main>
<div class="toast" id="toast"></div><script>${POLL_JS}</script></body></html>`;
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
      <td><a class="t" href="/alert/${a.id}">${h(a.title || a.url)}</a><div class="u"><a class="u" href="${h(a.url)}" target="_blank" rel="noopener">${h(a.url)}</a></div></td>
      <td>${h(typeName(a.content_type))}<div class="u">${h(a.section || '')}</div></td>
      <td><ul class="iss">${issues.map((i) => `<li>${h(i.message)}</li>`).join('')}</ul></td>
      <td class="num">${a.affiliate_count ?? 0}</td>
      <td class="num">${pv(a.pageviews)}</td>
      <td class="muted">${fmtDate(a.created_at)}</td>
      <td>${a.status === 'open' ? `<div class="row-actions">
        <form method="post" action="/alert/${a.id}/recheck"><button title="Volver a revisar">↻</button></form>
        <form method="post" action="/alert/${a.id}/status"><input type="hidden" name="status" value="resolved"><button title="Marcar como resuelta">✓</button></form>
        <form method="post" action="/alert/${a.id}/status"><input type="hidden" name="status" value="ignored"><button title="Ignorar (excepción)">✕</button></form>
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
<form class="filters" method="get" action="/">
  <select name="status">${opt('open', filters.status, 'Abiertas')}${opt('resolved', filters.status, 'Resueltas')}${opt('ignored', filters.status, 'Ignoradas')}${opt('all', filters.status, 'Todas')}</select>
  <select name="severity">${opt('', filters.severity, 'Toda severidad')}${opt('alta', filters.severity, 'Alta')}${opt('media', filters.severity, 'Media')}${opt('baja', filters.severity, 'Baja')}</select>
  <select name="content_type">${opt('', filters.content_type, 'Todos los tipos')}${cfg.content_types.map((t) => opt(t.id, filters.content_type, t.name)).join('')}</select>
  <input type="text" name="q" placeholder="Buscar URL o título" value="${h(filters.q || '')}">
  <button>Filtrar</button>
  <a class="btn" href="/export.csv?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString()}">Exportar CSV</a>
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
  return `<p><a href="/">← Alertas</a></p>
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
  <form method="post" action="/alert/${a.id}/recheck"><button class="primary">↻ Volver a revisar</button></form>
  ${a.status !== 'resolved' ? `<form method="post" action="/alert/${a.id}/status"><input type="hidden" name="status" value="resolved"><button>✓ Marcar resuelta</button></form>` : ''}
  ${a.status !== 'ignored' ? `<form method="post" action="/alert/${a.id}/status" style="display:flex;gap:6px"><input type="hidden" name="status" value="ignored"><input type="text" name="note" placeholder="Motivo de la excepción" size="30"><button>✕ Ignorar</button></form>` : ''}
  ${a.status !== 'open' ? `<form method="post" action="/alert/${a.id}/status"><input type="hidden" name="status" value="open"><button>Reabrir</button></form>` : ''}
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
<form method="post" action="/check/save" style="margin-top:12px"><input type="hidden" name="url" value="${h(url)}"><button>Guardar resultado y crear alerta si incumple</button></form>`;
  }
  return `<h1>Revisar una URL</h1><p class="muted">Comprueba una URL contra las normas sin esperar a la siguiente ejecución. Útil para validar antes o después de publicar.</p>
<form method="get" action="/check" class="filters"><input type="url" name="url" required placeholder="https://…" value="${h(url || '')}" style="flex:1;min-width:320px"><button class="primary">Revisar</button></form>${out}`;
}

export function rulesPage({ cfg, rules }) {
  const sig = (d) => [
    d.url_patterns?.length && `URL: ${d.url_patterns.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
    d.sections?.length && `Sección: ${d.sections.map(h).join(', ')}`,
    d.title_keywords?.length && `Título: ${d.title_keywords.map(h).join(', ')}`,
    d.schema_types?.length && `Schema: ${d.schema_types.map(h).join(', ')}`,
    d.selectors?.length && `Elemento: ${d.selectors.map((x) => `<code>${h(x)}</code>`).join(' ')}`,
    d.meta && Object.keys(d.meta).length && `Meta: ${Object.entries(d.meta).map(([k, v]) => `<code>${h(k)}~${h(v)}</code>`).join(' ')}`,
  ].filter(Boolean).join('<br>');
  const netName = (id) => cfg.affiliate.networks.find((n) => n.id === id)?.name || id;
  const req = (r) => [
    r.min_affiliate_links ? `Mínimo <b>${r.min_affiliate_links}</b> enlace(s)` : 'No exige enlaces',
    r.max_affiliate_links != null && `máximo ${r.max_affiliate_links}`,
    r.networks_any?.length && `de: ${r.networks_any.map(netName).map(h).join(', ')}`,
    r.networks_all?.length && `obligatorias: ${r.networks_all.map(netName).map(h).join(', ')}`,
  ].filter(Boolean).join(' · ') + (r.message ? `<div class="u">Indicación: ${h(r.message)}</div>` : '');
  const mv = (id, dir, label) => `<form method="post" action="/normas/${h(id)}/mover"><input type="hidden" name="dir" value="${dir}"><button title="${dir === 'up' ? 'Subir' : 'Bajar'} prioridad">${label}</button></form>`;
  return `<h1>Normas de afiliación</h1>
<p class="muted">Define qué tipos de URL deben llevar enlaces de afiliación y cuántos. Se evalúan <b>de arriba abajo</b>: cada URL toma la primera regla que coincide. Los cambios se aplican en la siguiente revisión; usa «Revisar ahora» para aplicarlos ya.</p>
<p><a class="btn" href="/normas/nueva" style="background:var(--accent);color:#fff;border-color:var(--accent)">+ Añadir tipo de contenido</a></p>
<div class="card"><table><thead><tr><th>Orden</th><th>Tipo de contenido</th><th>Cómo se reconoce</th><th>Qué debe llevar</th><th>Sev.</th><th>Estado</th><th></th></tr></thead><tbody>
${rules.map((t, i) => `<tr style="${t.active ? '' : 'opacity:.55'}"><td><div class="row-actions">${i > 0 ? mv(t.id, 'up', '↑') : ''}${i < rules.length - 1 ? mv(t.id, 'down', '↓') : ''}</div></td>
<td><a class="t" href="/normas/${h(t.id)}">${h(t.name)}</a><div class="u">${t.updated_by ? `editada por ${h(t.updated_by)} · ${fmtDate(t.updated_at)}` : ''}</div></td>
<td>${sig(t.detect)}<div class="u">${t.detect.mode === 'all' ? 'deben cumplirse todas' : 'basta una señal'}</div></td>
<td>${req(t.rules)}</td><td><span class="pill ${t.rules.severity || 'media'}">${SEV_LABEL[t.rules.severity || 'media']}</span></td>
<td>${t.active ? 'Activa' : 'Pausada'}</td><td><a class="btn" href="/normas/${h(t.id)}">Editar</a></td></tr>`).join('') || '<tr><td colspan="7" class="empty">No hay normas. Añade la primera.</td></tr>'}
</tbody></table></div>
<h2>Redes de afiliación reconocidas</h2><div class="card"><table><thead><tr><th>Red</th><th>Dominios / condiciones</th><th>Valores esperados</th></tr></thead><tbody>
${cfg.affiliate.networks.map((n) => `<tr><td><b>${h(n.name || n.id)}</b><div class="u">${h(n.id)}</div></td><td>${n.match.map((m) => `<code>${h(m.host || '*')}${m.path ? h(m.path) : ''}${m.param ? ` ?${h(m.param)}=` : ''}</code>`).join(' ')}</td><td>${Object.entries(n.expected || {}).map(([k, v]) => `${h(k)}: ${v.map(h).join(', ')}`).join('<br>') || '—'}</td></tr>`).join('')}
</tbody></table></div>
<p class="muted">Las redes se configuran en <code>${h(cfg._file)}</code>. rel exigido: ${cfg.affiliate.require_rel?.length ? cfg.affiliate.require_rel.map((r) => `<code>${h(r)}</code>`).join(' ') : 'no se comprueba'} · Exclusiones: ${(cfg.exclude.url_patterns || []).map((p) => `<code>${h(p)}</code>`).join(' ') || '—'}</p>
<p class="muted">Teams: ${cfg.teams.enabled ? `activo (${h(cfg.teams.format)}, desde severidad ${h(cfg.teams.min_severity)})${cfg.teams.webhook_url ? '' : ' — <b>falta TEAMS_WEBHOOK_URL</b>'}` : 'desactivado'}</p>`;
}

export function ruleForm({ cfg, rule, isNew, errors = [], test = null, testUrl = '' }) {
  const d = rule?.detect || { mode: 'any' };
  const r = rule?.rules || { min_affiliate_links: 1, severity: 'alta' };
  const ta = (name, val, rows, ph) => `<textarea name="${name}" rows="${rows}" placeholder="${h(ph)}" style="width:100%">${h((val || []).join('\n'))}</textarea>`;
  const nets = (field) => cfg.affiliate.networks.map((n) => `<label style="display:inline-flex;gap:4px;margin:2px 10px 2px 0"><input type="checkbox" name="${field}" value="${h(n.id)}"${(r[field] || []).includes(n.id) ? ' checked' : ''}> ${h(n.name || n.id)}</label>`).join('');
  const sel = (name, cur, opts) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const field = (label, help, input) => `<div style="margin-bottom:14px"><label style="font-weight:600;display:block;margin-bottom:4px">${label}</label>${input}${help ? `<div class="u" style="margin-top:3px">${help}</div>` : ''}</div>`;
  let testHtml = '';
  if (test) {
    testHtml = test.error ? `<div class="card" style="padding:12px;margin-bottom:12px">No se pudo descargar la URL: ${h(test.error)}</div>`
      : `<div class="card" style="padding:12px 14px;margin-bottom:12px"><b>Prueba con ${h(testUrl)}</b><br>
        ${test.matched ? `✅ La regla <b>se aplica</b> (por ${h(test.matched_by.join(', '))}).` : '⚪ La regla <b>no se aplica</b> a esta URL.'}
        · ${test.affiliate_count} enlace(s) de afiliación en el cuerpo.
        ${test.matched ? (test.issues.length ? `<ul class="iss">${test.issues.map((i) => `<li><span class="pill ${i.severity}">${SEV_LABEL[i.severity]}</span> ${h(i.message)}</li>`).join('')}</ul>` : '<br>✅ Cumple la norma.') : ''}</div>`;
  }
  return `<p><a href="/normas">← Normas</a></p>
<h1>${isNew ? 'Nuevo tipo de contenido' : `Editar: ${h(rule.name)}`}</h1>
${errors.length ? `<div class="flash" style="background:#fdecef;border-color:#f3b8c3"><ul class="iss">${errors.map((e) => `<li>${h(e)}</li>`).join('')}</ul></div>` : ''}
${testHtml}
<form method="post" action="/normas/guardar">
<input type="hidden" name="id" value="${h(isNew ? '' : rule.id)}">
<div class="grid2">
<div class="card" style="padding:16px">
  <h2 style="margin-top:0">1. Tipo de contenido</h2>
  ${field('Nombre *', 'Como lo llamáis en Redacción: «Guía de compra», «Review», «Ofertas»…', `<input type="text" name="name" required value="${h(rule?.name || '')}" style="width:100%">`)}
  <h2>2. ¿Cómo se reconoce?</h2>
  ${field('Combinar señales', '', sel('mode', d.mode || 'any', [['any', 'Basta con que se cumpla una señal'], ['all', 'Deben cumplirse todas las señales indicadas']]))}
  ${field('Patrones de URL', 'Uno por línea. Texto que aparece en la URL, p. ej. <code>/mejores-</code> o <code>/compras/</code>. Admite expresiones regulares (<code>-review$</code>).', ta('url_patterns', d.url_patterns, 3, '/mejores-\n/comparativa/'))}
  ${field('Secciones', 'Separadas por comas o una por línea. Se lee de <code>article:section</code>, del schema o del primer tramo de la URL.', ta('sections', d.sections, 2, 'compras, escaparate'))}
  ${field('Palabras en el título', 'Separadas por comas. No distingue mayúsculas ni tildes.', ta('title_keywords', d.title_keywords, 2, 'mejores, comparativa, oferta'))}
  ${field('Tipos de schema (JSON-LD)', 'p. ej. Review, Product, ItemList', ta('schema_types', d.schema_types, 1, 'Review'))}
  ${field('Elementos de la página (selector CSS)', 'Uno por línea. La regla se aplica si existe el elemento, p. ej. el módulo de producto.', ta('selectors', d.selectors, 2, '.product-box'))}
</div>
<div class="card" style="padding:16px">
  <h2 style="margin-top:0">3. ¿Qué debe llevar?</h2>
  ${field('Mínimo de enlaces de afiliación', '0 = esta regla no exige enlaces (útil para excluir un tipo poniéndolo arriba).', `<input type="number" name="min_affiliate_links" min="0" value="${h(r.min_affiliate_links ?? 1)}" style="width:100px">`)}
  ${field('Máximo (opcional)', '', `<input type="number" name="max_affiliate_links" min="0" value="${h(r.max_affiliate_links ?? '')}" style="width:100px">`)}
  ${field('Vale con enlaces de alguna de estas redes', 'Si no marcas ninguna, vale cualquier red.', nets('networks_any'))}
  ${field('Redes obligatorias', 'Debe haber al menos un enlace de cada una.', nets('networks_all'))}
  ${field('Severidad', 'Alta y media se avisan en Teams (según configuración).', sel('severity', r.severity || 'media', [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']]))}
  ${field('Mensaje para Redacción (opcional)', 'Se añade a la alerta y al aviso de Teams. P. ej. «Añadir módulo de Amazon con 3 productos y rel=sponsored».', `<textarea name="message" rows="2" style="width:100%">${h(r.message || '')}</textarea>`)}
  ${field('Estado', '', `<label><input type="checkbox" name="active" value="1"${rule?.active === false ? '' : ' checked'}> Activa</label>`)}
  ${field('Prioridad', 'Menor número = se evalúa antes.', `<input type="number" name="position" value="${h(rule?.position ?? 5)}" style="width:100px">`)}
  <h2>Probar antes de guardar</h2>
  ${field('URL de ejemplo', '', `<input type="url" name="test_url" value="${h(testUrl)}" placeholder="https://…" style="width:100%">`)}
  <div class="row-actions"><button name="action" value="test">Probar con esta URL</button><button class="primary" name="action" value="save">Guardar</button><a class="btn" href="/normas">Cancelar</a></div>
</div></div></form>
${isNew ? '' : `<form method="post" action="/normas/${h(rule.id)}/borrar" onsubmit="return confirm('¿Eliminar esta norma? Las alertas existentes no se borran.')" style="margin-top:16px"><button style="color:var(--alta)">Eliminar norma</button></form>`}`;
}

export function runsPage({ runs }) {
  return `<h1>Ejecuciones</h1><div class="card"><table><thead><tr><th>#</th><th>Inicio</th><th>Origen</th><th class="num">URLs en fuentes</th><th class="num">Revisadas</th><th class="num">Nuevas</th><th class="num">Resueltas</th><th>Errores</th></tr></thead><tbody>
${runs.map((r) => { const e = JSON.parse(r.errors || '[]'); return `<tr><td>${r.id}</td><td>${fmtDate(r.started_at)}</td><td>${h(r.trigger)}</td><td class="num">${r.candidates ?? '…'}</td><td class="num">${r.checked ?? '…'}</td><td class="num">${r.new_alerts ?? '…'}</td><td class="num">${r.resolved ?? '…'}</td><td>${e.length ? `<details><summary>${e.length}</summary><div class="u">${e.slice(0, 30).map(h).join('<br>')}</div></details>` : (r.finished_at ? '—' : 'en curso')}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Aún no hay ejecuciones.</td></tr>'}
</tbody></table></div>`;
}

/* ============================== Informes diarios ============================== */
const fmtPct = (n) => (n == null ? '—' : `${String(n).replace('.', ',')} %`);
const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'));
const dateEs = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const delta = (v, goodWhenUp = true, unit = '') => {
  if (v == null || v === 0) return '';
  const good = (v > 0) === goodWhenUp;
  return ` <span style="font-size:12px;color:var(--${good ? 'ok' : 'alta'})">${v > 0 ? '▲' : '▼'} ${String(Math.abs(v)).replace('.', ',')}${unit}</span>`;
};

/** Barras verticales de una sola serie (SVG), con tooltip nativo por barra. */
function barChart({ title, data, unit = '', max }) {
  const W = 640, H = 180, L = 36, B = 22, T = 14, R = 8;
  const vals = data.map((d) => d.value ?? 0);
  const top = max ?? Math.max(1, ...vals);
  const n = Math.max(data.length, 1);
  const slot = (W - L - R) / n;
  const bw = Math.max(2, slot - 2);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const grid = [0, 0.5, 1].map((f) => {
    const v = top * f; const yy = y(v);
    return `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#e3e6eb" stroke-width="1"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end" font-size="10" fill="#5f6b7a">${Math.round(v)}${unit}</text>`;
  }).join('');
  const bars = data.map((d, i) => {
    const x = L + i * slot + 1;
    if (d.value == null) return '';
    const yy = y(d.value); const bh = Math.max(0, H - B - yy); const r = Math.min(4, bh, bw / 2);
    const path = `M${x},${H - B} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + bw - r} Q${x + bw},${yy} ${x + bw},${yy + r} V${H - B} Z`;
    return `<g class="bar-g"><rect x="${L + i * slot}" y="${T}" width="${slot}" height="${H - T - B}" fill="transparent"/><path d="${path}" fill="#1f4fd1"/><title>${h(d.label)}: ${String(d.value).replace('.', ',')}${unit}</title></g>`;
  }).join('');
  const step = Math.ceil(n / 8);
  const xl = data.map((d, i) => (i % step === 0 || i === n - 1 ? `<text x="${L + i * slot + slot / 2}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#5f6b7a">${h(d.short)}</text>` : '')).join('');
  const last = data[data.length - 1];
  const lastLbl = last?.value != null ? `<text x="${L + (n - 1) * slot + slot / 2}" y="${y(last.value) - 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#14171c">${String(last.value).replace('.', ',')}${unit}</text>` : '';
  return `<div class="card" style="padding:10px 14px"><b style="font-size:12px" class="muted">${h(title.toUpperCase())}</b>
<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${h(title)}" style="display:block;margin-top:6px">${grid}${bars}${xl}${lastLbl}</svg></div>`;
}

export function reportsListPage({ reports, cfg, rc }) {
  const asc = [...reports].reverse().slice(-30);
  const short = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const charts = asc.length ? `<div class="grid2" style="grid-template-columns:1fr 1fr">
${barChart({ title: 'Cumplimiento al publicarse (%)', unit: '%', max: 100, data: asc.map((r) => ({ label: r.date, short: short(r.date), value: r.data.activity.compliance_first_check_pct })) })}
${barChart({ title: 'Alertas pendientes al generar el informe', data: asc.map((r) => ({ label: r.date, short: short(r.date), value: r.data.backlog.open })) })}
</div>` : '';
  const rows = reports.map(({ date, sent_at, data: r }) => `<tr>
<td><a class="t" href="/informes/${date}">${h(date)}</a></td>
<td class="num">${r.activity.new_urls_with_rule}</td><td class="num">${fmtPct(r.activity.compliance_first_check_pct)}</td><td class="num">${fmtPct(r.activity.compliance_now_pct)}</td>
<td class="num">${r.activity.alerts_opened}</td><td class="num">${r.activity.alerts_resolved}</td>
<td class="num">${r.activity.median_hours_to_fix == null ? '—' : String(r.activity.median_hours_to_fix).replace('.', ',') + ' h'}</td>
<td class="num">${r.backlog.open}</td><td class="num">${r.backlog.by_severity.alta}</td><td class="muted">${sent_at ? fmtDate(sent_at) : '—'}</td></tr>`).join('');
  return `<h1>Informes diarios</h1>
<p class="muted">Se generan cada día a las ${rc.hour}:00 (${h(rc.timezone)}) con los datos del día anterior${rc.teams && cfg.teams.enabled ? ' y se envían a Teams' : ''}.</p>
<div class="filters">
  <form method="post" action="/informes/generar" class="filters" style="margin:0"><input type="date" name="date" required><label><input type="checkbox" name="send" value="1"> enviar a Teams</label><button>Generar / regenerar</button></form>
  <a class="btn" href="/informes.csv">CSV histórico (formato largo)</a><a class="btn" href="/api/reports">JSON</a>
</div>
${charts}
<div class="card" style="margin-top:12px">${reports.length ? `<table><thead><tr><th>Día</th><th class="num">URLs nuevas con norma</th><th class="num">Cumplen al publicarse</th><th class="num">Cumplen ahora</th><th class="num">Alertas nuevas</th><th class="num">Resueltas</th><th class="num">Mediana corrección</th><th class="num">Pendientes</th><th class="num">Alta</th><th>Enviado</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">Aún no hay informes. Genera el primero con el formulario.</div>'}</div>`;
}

export function reportPage({ rep, sentAt }) {
  const a = rep.activity; const b = rep.backlog; const dl = rep.previous?.delta || {};
  return `<p><a href="/informes">← Informes</a></p>
<h1>Informe diario · ${h(dateEs(rep.date))}</h1>
<p class="muted">Actividad del día en ${h(rep.timezone)}. Pendientes a ${fmtDate(rep.generated_at)}.${rep.previous ? ` Variaciones frente al ${h(rep.previous.date)}.` : ''} ${sentAt ? `Enviado a Teams: ${fmtDate(sentAt)}.` : ''}
· <a href="/api/reports/${rep.date}">JSON</a></p>
<div class="kpis">
  <div class="kpi"><b>${a.new_urls_with_rule}${delta(dl.new_urls_with_rule)}</b><span>URLs nuevas con norma (de ${a.new_urls} nuevas)</span></div>
  <div class="kpi ${a.compliance_first_check_pct != null && a.compliance_first_check_pct < 80 ? 'alta' : 'ok'}"><b>${fmtPct(a.compliance_first_check_pct)}${delta(dl.compliance_first_check_pct, true, ' pp')}</b><span>cumplen al publicarse (${a.ok_first_check}/${a.new_urls_with_rule})</span></div>
  <div class="kpi"><b>${fmtPct(a.compliance_now_pct)}</b><span>cumplen ahora</span></div>
  <div class="kpi"><b>${a.alerts_opened} / ${a.alerts_resolved}</b><span>alertas nuevas / resueltas (${a.alerts_resolved_by_system} automáticas) · ${a.alerts_ignored} ignoradas</span></div>
  <div class="kpi"><b>${a.median_hours_to_fix == null ? '—' : String(a.median_hours_to_fix).replace('.', ',') + ' h'}</b><span>mediana hasta corrección</span></div>
  <div class="kpi alta"><b>${b.open}${delta(dl.backlog_open, false)}</b><span>pendientes · alta ${b.by_severity.alta} · media ${b.by_severity.media} · baja ${b.by_severity.baja}</span></div>
  <div class="kpi"><b>${b.by_age.lt24} · ${b.by_age.d1_3} · ${b.by_age.gt3}</b><span>pendientes por antigüedad: &lt;24 h · 1-3 d · &gt;3 d</span></div>
  <div class="kpi"><b>${fmtNum(b.pageviews_at_risk)}</b><span>PV en URLs pendientes (Marfeel)</span></div>
</div>
<div class="grid2"><div>
<h2>Por tipo de contenido</h2>
<div class="card">${rep.by_content_type.length ? `<table><thead><tr><th>Tipo</th><th class="num">Nuevas</th><th class="num">Cumplen al publicarse</th><th class="num">Alertas nuevas</th><th class="num">Pendientes</th></tr></thead><tbody>
${rep.by_content_type.map((t) => `<tr><td>${h(t.name)}</td><td class="num">${t.new_urls}</td><td class="num">${fmtPct(t.compliance_first_check_pct)}</td><td class="num">${t.opened}</td><td class="num">${t.open_now}</td></tr>`).join('')}
</tbody></table>` : '<div class="empty">Sin actividad.</div>'}</div>
</div><div>
<h2>Pendientes por sección</h2>
<div class="card">${rep.by_section_open.length ? `<table><tbody>${rep.by_section_open.map((s) => `<tr><td>${h(s.key)}</td><td class="num">${s.n}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ninguna.</div>'}</div>
<h2>Incidencias del día</h2>
<div class="card">${rep.by_issue_opened.length ? `<table><tbody>${rep.by_issue_opened.map((s) => `<tr><td><code>${h(s.key)}</code></td><td class="num">${s.n}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Ninguna.</div>'}</div>
</div></div>
<h2>Prioridad: pendientes con más impacto</h2>
<div class="card">${rep.top_open.length ? `<table><thead><tr><th>Sev.</th><th>URL</th><th>Tipo</th><th>Incidencias</th><th class="num">PV</th><th class="num">Antigüedad</th></tr></thead><tbody>
${rep.top_open.map((t) => `<tr><td><span class="pill ${t.severity}">${SEV_LABEL[t.severity]}</span></td><td><a class="t" href="/alert/${t.id}">${h(t.title || t.url)}</a><div class="u">${h(t.section || '')}</div></td><td>${h(t.content_type)}</td><td><ul class="iss">${t.issues.map((i) => `<li>${h(i)}</li>`).join('')}</ul></td><td class="num">${fmtNum(t.pageviews)}</td><td class="num">${t.age_hours} h</td></tr>`).join('')}
</tbody></table>` : '<div class="empty">No hay alertas pendientes. 🎉</div>'}</div>`;
}
