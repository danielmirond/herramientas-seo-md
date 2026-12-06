/**
 * Pestaña «Planificación de directos» (Herramientas del equipo SEO · MD).
 * Mismo sistema visual que el Informe diario y la pestaña Afiliación.
 */
import { CSS, tabs } from '../netlify/ui.js';
import { ESTADOS, RETRANSMISIONES, COMPETICIONES, diasSemana, nombreSemana, sumarDias, horasEstimadas, requiereAfiliacion, enCurso, hoy } from './modelo.js';

export const P = '/pauta';
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 1) => (v == null ? '–' : Number(v).toLocaleString('es-ES', { maximumFractionDigits: d }));
const largo = (f) => { const t = new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); return t[0].toUpperCase() + t.slice(1); };
const mesLargo = (m) => { const t = new Date(`${m}-15T12:00:00Z`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }); return t[0].toUpperCase() + t.slice(1); };
const corto = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });

const CSS_P = `
.dia{margin-top:6px}
.dia h3{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.dia h3 .sub{font-family:var(--font-b);font-size:13px;font-weight:400;color:var(--muted)}
.dia h3 a.btn{margin-left:auto;font-size:13px;padding:3px 9px}
.dia.hoy h3{color:var(--accent)}
tr.ev td:first-child{border-left:4px solid var(--line)}
tr.ev.pend td:first-child{border-left-color:#e3b505}tr.ev.nopl td:first-child{border-left-color:#e07b39}tr.ev.conf td:first-child{border-left-color:var(--pos)}
tr.ev.actual td{background:var(--accent-soft)}
.pill.pend{background:#fbf3d0;color:#7a5d00}.pill.nopl{background:#fbe5d6;color:#9a4513}.pill.conf{background:var(--ok-bg);color:var(--ok-fg)}
@media (prefers-color-scheme: dark){.pill.pend{background:#3a3210;color:#f0d77a}.pill.nopl{background:#3d2414;color:#f4b48a}}
.pill.hist{background:var(--chip);color:var(--muted)}tr.ev.hist td:first-child{border-left-color:var(--line)}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;border:1px solid rgba(0,0,0,.15);margin-right:6px;vertical-align:baseline}
.sr{position:absolute;left:-9999px}.ir-mes{margin:0 0 0 auto}.ir-mes select{font-size:13px;min-height:0;padding:4px 8px}
.pill.vivo{background:var(--neg);color:#fff}
.tv{font-weight:600}.tv .af{color:var(--accent);font-size:12px;font-weight:600;margin-left:4px}
.leyenda{display:flex;gap:8px;flex-wrap:wrap;font-size:13px;align-items:center}
.est select{font-size:12.5px;min-height:0;padding:3px 4px;max-width:150px}
td.tv,td.est{white-space:nowrap}.ev td{padding:9px 8px}
.acc a.btn{font-size:13px;padding:4px 9px}
.form-ev{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px 16px}
.form-ev label.campo input,.form-ev label.campo select,.form-ev label.campo textarea{width:100%}
.form-ev .ancho{grid-column:1/-1}
.semana-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.semana-nav .tit{font-family:var(--font-d);font-size:24px;font-weight:600;margin:0 6px}
.semana-nav .der{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
td.hora{white-space:nowrap;font-variant-numeric:tabular-nums}.dia td.tit{min-width:220px}
@media print{nav.tabs,nav.sub,.semana-nav .der,.acc,.dia h3 a.btn,.est select{display:none}body{background:#fff}}
`;

export function layout({ title, body, sub = '', msg, err, meses = [] }) {
  const subs = [['', 'Semana'], ['/buscar', 'Buscar en el histórico'], ['/importar', 'Importar de la hoja'], ['/nuevo', '+ Añadir directo']];
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${h(title)} · Planificación de directos · Herramientas del equipo SEO · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">
<style>${CSS}${CSS_P}</style></head><body><div class="wrap">
<header>
  <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Planificación de directos</h1>
  <p>Pauta semanal de directos: qué se cubre, a qué hora, quién lo lleva y dónde se emite. Los directos de plataformas con afiliación (Movistar, DAZN) se marcan con ★.</p>
  ${tabs(P)}
</header>
<nav class="sub" aria-label="Planificación de directos">${subs.map(([p, l]) => `<a href="${P}${p}"${sub === p ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}
${meses.length ? `<form method="get" action="${P}" class="ir-mes"><label class="sr" for="ir-mes">Ir a un mes</label><select id="ir-mes" name="mes" onchange="this.form.submit()"><option value="">Ir a un mes…</option>${[...meses].reverse().map((m) => `<option value="${m}">${mesLargo(m)}</option>`).join('')}</select><noscript><button>Ir</button></noscript></form>` : ''}</nav>
${msg ? `<p class="aviso" role="status">${h(msg)}</p>` : ''}${err ? `<p class="aviso err" role="alert">${h(err)}</p>` : ''}
${body}
</div></body></html>`;
}

const estadoPill = (e) => `<span class="pill ${ESTADOS[e]?.clase || ''}">${h(ESTADOS[e]?.label || e)}</span>`;

export function semanaPage({ ini, eventos, res, ahora = Date.now() }) {
  const hoyF = hoy(ahora);
  const porDia = Object.fromEntries(diasSemana(ini).map((d) => [d, []]));
  for (const e of eventos) porDia[e.fecha]?.push(e);
  const tvs = res.por_tv.slice(0, 4).map(([k, v]) => `${h(k)} ${v}`).join(' · ');
  const fila = (e) => {
    const { horas, estimada } = horasEstimadas(e);
    const vivo = enCurso(e, ahora);
    return `<tr class="ev ${ESTADOS[e.estado]?.clase || ''}${vivo ? ' actual' : ''}">
<td class="tit">${vivo ? '<span class="pill vivo">En directo</span> ' : ''}${e.color_hoja ? `<span class="dot" style="background:${h(e.color_hoja)}" title="Color en la hoja original"></span>` : ''}<a href="${P}/${h(e.id)}">${h(e.tema)}</a>${e.notas ? `<div class="url">${h(e.notas)}</div>` : ''}</td>
<td class="hora">${h(e.inicio) || '–'}</td><td class="hora">${h(e.hora) || '–'}</td>
<td class="tv">${h(e.retransmision) || '<span class="muted">–</span>'}${requiereAfiliacion(e) ? '<span class="af" title="Debe llevar enlace de afiliación de la plataforma">★</span>' : ''}</td>
<td>${h(e.seccion) || '<span class="muted">sin asignar</span>'}</td>
<td class="num">${horas == null ? '–' : `${estimada ? '≈' : ''}${nf(horas, 2)}`}</td>
<td>${e.url ? `<a href="${h(e.url)}" target="_blank" rel="noopener">Abrir</a>${requiereAfiliacion(e) ? ` · <a href="/afiliacion/revisar?url=${encodeURIComponent(e.url)}">Revisar afiliación</a>` : ''}` : (e.fecha <= hoyF && e.fecha >= sumarDias(hoyF, -14) && !/^actualidad/i.test(e.tema) ? '<span class="muted" style="white-space:nowrap">falta URL</span>' : '')}</td>
<td class="est"><form method="post" action="${P}/${h(e.id)}/estado"><select name="estado" aria-label="Estado" onchange="this.form.submit()">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}"${k === e.estado ? ' selected' : ''}>${v.label}</option>`).join('')}</select><noscript><button>OK</button></noscript></form></td>
<td><div class="acc"><form method="post" action="${P}/${h(e.id)}/duplicar"><button title="Duplicar" aria-label="Duplicar">⧉</button></form></div></td></tr>`;
  };
  return `<section>
<div class="semana-nav"><a class="btn" href="${P}?semana=${sumarDias(ini, -7)}" aria-label="Semana anterior">←</a><span class="tit">${nombreSemana(ini)}</span><a class="btn" href="${P}?semana=${sumarDias(ini, 7)}" aria-label="Semana siguiente">→</a><a class="btn" href="${P}">Esta semana</a>
<div class="der"><a class="btn" href="${P}/semana.csv?semana=${ini}">CSV</a><a class="btn" href="${P}/semana.ics?semana=${ini}" title="Añadir al calendario de Outlook/Teams">Calendario</a><a class="btn" href="javascript:print()">Imprimir</a>
${eventos.length ? '' : `<form method="post" action="${P}/copiar-semana" style="margin:0"><input type="hidden" name="semana" value="${ini}"><button title="Copia la semana anterior como pendiente de confirmación">Copiar semana anterior</button></form>`}</div></div>
</section>
<div class="grid kpis">
  <div class="kpi"><div class="kl">Directos</div><div class="kv">${nf(res.directos)}</div><div class="ks">${tvs || 'sin retransmisiones'}</div></div>
  <div class="kpi"><div class="kl">Horas de cobertura</div><div class="kv">${nf(res.horas)}</div><div class="ks">${res.estimadas ? '≈ incluye estimaciones' : 'introducidas a mano'}</div></div>
  <div class="kpi"><div class="kl">Confirmados</div><div class="kv">${nf(res.por_estado.confirmado)}</div><div class="ks">${nf(res.por_estado.pendiente)} pendientes · ${nf(res.por_estado.no_planificado)} no planificados</div></div>
  <div class="kpi"><div class="kl">Con afiliación ★</div><div class="kv">${nf(res.con_afiliacion)}</div><div class="ks">Movistar y DAZN · ${nf(res.sin_responsable)} sin responsable${res.sin_url ? ` · ${nf(res.sin_url)} sin URL` : ''}</div></div>
</div>
<div class="leyenda">${Object.keys(ESTADOS).filter((k) => k !== 'historico' || eventos.some((e) => e.estado === k)).map(estadoPill).join('')}${eventos.some((e) => e.color_hoja) ? '<span class="muted">· <span class="dot" style="background:#e06666"></span>color que tenía la fila en la hoja</span>' : ''}<span class="muted">· ≈ horas estimadas (inicio del directo → evento + duración típica)</span></div>
${Object.entries(porDia).map(([d, evs]) => `<section class="dia${d === hoyF ? ' hoy' : ''}"><h3>${largo(d)}${d === hoyF ? ' <span class="sub">hoy</span>' : ''}<span class="sub">${evs.length ? `${evs.length} ${evs.length === 1 ? 'fila' : 'filas'} · ${nf(evs.reduce((s, e) => s + (horasEstimadas(e).horas || 0), 0))} h` : ''}</span><a class="btn" href="${P}/nuevo?fecha=${d}">+ Añadir</a></h3>
${evs.length ? `<div class="panel tw" style="padding:0 6px"><table><thead><tr><th>Tema</th><th title="Hora de inicio del directo">Inicio</th><th title="Hora del evento">Evento</th><th>Retransmisión</th><th>Responsable</th><th class="num">Horas</th><th>URL</th><th>Estado</th><th><span class="sr" style="position:absolute;left:-9999px">Acciones</span></th></tr></thead><tbody>${evs.map(fila).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">Sin directos planificados.</p>'}</section>`).join('')}
<footer class="pie"><p>Pulsa en un tema para editarlo. ★ = emite Movistar o DAZN: el directo debe llevar enlace de afiliación de la plataforma. Los cambios se guardan al momento y los ve todo el equipo. «Copiar semana anterior» copia las filas como pendientes de confirmación, sin URL. Para pasar la hoja actual a la herramienta, usa «Importar de la hoja».</p></footer>`;
}

export function formPage({ ev, isNew, errores = [], responsables = [] }) {
  const v = (k) => h(ev?.[k] ?? '');
  const partes = String(ev?.tema || '').split('|').map((s) => s.trim());
  const comp = COMPETICIONES.includes(partes[0]) ? partes[0] : '';
  const sel = (name, val, opts, vacio) => `<select name="${name}">${vacio != null ? `<option value="">${vacio}</option>` : ''}${opts.map((o) => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${h(k)}"${k === val ? ' selected' : ''}>${h(l)}</option>`; }).join('')}</select>`;
  return `<section><h2>${isNew ? 'Añadir directo' : 'Editar directo'}${!isNew && ev?.actualizado_por ? ` <span class="sub">última edición: ${h(ev.actualizado_por)}, ${new Date(ev.actualizado).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' })}</span>` : ''}</h2>
${errores.length ? `<p class="aviso err" role="alert">${errores.map(h).join('<br>')}</p>` : ''}
<form method="post" action="${P}/guardar" class="panel">
${ev?.id && !isNew ? `<input type="hidden" name="id" value="${v('id')}">` : ''}
<div class="form-ev">
  <label class="campo">Fecha<input type="date" name="fecha" value="${v('fecha')}" required></label>
  <label class="campo">Competición / tipo<input type="text" name="competicion" list="comps" value="${h(comp)}" placeholder="LaLiga, F1, Actualidad…"></label>
  <label class="campo">Partido / evento<input type="text" name="partido" value="${h(comp ? partes.slice(1).join(' | ') : ev?.tema || '')}" placeholder="Barcelona - Atlético · GP Abu Dhabi | Qualy"></label>
  <label class="campo">H. inicio directo<input type="text" name="inicio" value="${v('inicio')}" placeholder="18:30 o 9:00 - 21:00" inputmode="numeric"></label>
  <label class="campo">Hora evento<input type="text" name="hora" value="${v('hora')}" placeholder="19:00" inputmode="numeric"></label>
  <label class="campo">Retransmisión<input type="text" name="retransmision" list="tvs" value="${v('retransmision')}" placeholder="Movistar, DAZN…"></label>
  <label class="campo">Responsable (sección)<input type="text" name="seccion" list="resp" value="${v('seccion')}"></label>
  <label class="campo">Horas<input type="text" name="horas" value="${v('horas')}" placeholder="vacío = estimar" inputmode="decimal"></label>
  <label class="campo">Estado${sel('estado', ev?.estado || 'pendiente', Object.entries(ESTADOS).map(([k, x]) => [k, x.label]))}</label>
  <label class="campo ancho">URL del directo<input type="url" name="url" value="${v('url')}" placeholder="https://www.mundodeportivo.com/…"></label>
  <label class="campo">Uuid<input type="text" name="uuid" value="${v('uuid')}" placeholder="se rellena con la URL"></label>
  <label class="campo ancho">Notas<textarea name="notas" rows="2">${v('notas')}</textarea></label>
</div>
<datalist id="comps">${COMPETICIONES.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
<datalist id="tvs">${RETRANSMISIONES.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
<datalist id="resp">${responsables.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
<div class="form" style="margin-top:14px"><button class="pri">Guardar</button><a class="btn" href="${P}${ev?.fecha ? `?semana=${h(ev.fecha)}` : ''}">Cancelar</a></div>
</form>
${ev?.id && !isNew ? `<form method="post" action="${P}/${v('id')}/borrar" onsubmit="return confirm('¿Borrar este directo de la pauta?')" style="margin-top:10px"><button class="peligro">Borrar directo</button></form>` : ''}
</section>`;
}

export function importarPage({ texto = '', previa = null, error = null, historico = null }) {
  return `<section><h2>Importar de la hoja <span class="sub">pasa la pestaña de una semana de «Planificación semanal de directos - Pauta» a la herramienta</span></h2>
${historico ? `<p class="aviso">El histórico de la hoja ya está cargado (${Number(historico.filas).toLocaleString('es-ES')} filas, de agosto de 2022 a diciembre de 2026). Usa esto solo para semanas nuevas que se sigan rellenando en la hoja.</p>` : ''}
<form method="post" action="${P}/importar" class="panel">
<ol style="margin:0 0 12px;padding-left:20px;font-size:14px"><li>En la hoja, selecciona desde la fila de cabecera (<b>Tema · H. inicio directo · Hora evento · Retransmisión…</b>) hasta el último directo de la semana, incluidas las filas de día («martes, 1 de diciembre»).</li><li>Cópialo (Ctrl/Cmd + C) y pégalo aquí. También vale un CSV descargado de la hoja.</li></ol>
<textarea name="texto" rows="12" placeholder="Tema&#9;H. inicio directo&#9;Hora evento&#9;Retransmisión&#9;SECCION…" required>${h(texto)}</textarea>
<div class="form" style="margin-top:12px">
  <label class="campo">Estado de las filas importadas<select name="estado">${Object.entries(ESTADOS).map(([k, x]) => `<option value="${k}"${k === 'confirmado' ? ' selected' : ''}>${x.label}</option>`).join('')}</select></label>
  <label style="font-size:14px;display:flex;gap:6px;align-items:center"><input type="checkbox" name="reemplazar" value="1"> Sustituir las filas existentes de esos días</label>
  <button name="accion" value="previa">Vista previa</button><button class="pri" name="accion" value="importar">Importar</button>
</div></form>
${error ? `<p class="aviso err" role="alert">${h(error)}</p>` : ''}
${previa ? `<section class="panel"><h3>Vista previa: ${previa.eventos.length} filas · ${previa.nuevos} nuevas · ${previa.duplicados} ya estaban</h3><div class="tw"><table><thead><tr><th>Fecha</th><th>Tema</th><th>Inicio</th><th>Evento</th><th>Retransmisión</th><th>Responsable</th></tr></thead><tbody>
${previa.eventos.slice(0, 200).map((e) => `<tr><td>${corto(e.fecha)}</td><td>${h(e.tema)}${e.dup ? ' <span class="chip">ya estaba</span>' : ''}</td><td class="hora">${h(e.inicio)}</td><td class="hora">${h(e.hora)}</td><td>${h(e.retransmision)}${requiereAfiliacion(e) ? ' <span class="chip">★</span>' : ''}</td><td>${h(e.seccion)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
</section>`;
}

export function buscarPage({ filtros, res }) {
  const f = filtros;
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const porAnio = res ? Object.entries(res.reduce((a, e) => { const y = e.fecha.slice(0, 4); a[y] = (a[y] || 0) + 1; return a; }, {})).sort() : [];
  return `<section><h2>Buscar en el histórico <span class="sub">todos los directos desde agosto de 2022</span></h2>
<form method="get" action="${P}/buscar" class="panel form">
  <label class="campo" style="flex:1 1 260px">Equipo, competición, responsable…<input type="text" name="q" value="${h(f.q)}" placeholder="Barcelona Real Madrid · F1 Abu Dhabi · Helena" autofocus></label>
  <label class="campo">Retransmisión<input type="text" name="tv" list="tvs" value="${h(f.tv)}" style="width:140px"></label>
  <label class="campo">Estado<select name="estado"><option value="">Todos</option>${Object.entries(ESTADOS).map(([k, x]) => `<option value="${k}"${k === f.estado ? ' selected' : ''}>${x.label}</option>`).join('')}</select></label>
  <label class="campo">Desde<input type="date" name="desde" value="${h(f.desde)}"></label>
  <label class="campo">Hasta<input type="date" name="hasta" value="${h(f.hasta)}"></label>
  <button class="pri">Buscar</button>
  <datalist id="tvs">${RETRANSMISIONES.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
</form>
${res == null ? '<p class="muted">Escribe un equipo, una competición o un responsable. Todas las palabras deben aparecer (p. ej. «barcelona madrid»).</p>' : `
<div class="linea"><b>${res.length.toLocaleString('es-ES')} directos</b>${porAnio.map(([y, c]) => `<span class="chip">${y}: ${c}</span>`).join('')}${res.length ? `<a class="btn" href="${P}/buscar?${qs}&formato=csv" style="margin-left:auto">CSV</a>` : ''}</div>
<div class="panel tw" style="padding:0 6px"><table><thead><tr><th>Fecha</th><th>Tema</th><th>Inicio</th><th>Evento</th><th>Retransmisión</th><th>Responsable</th><th>Estado</th></tr></thead><tbody>
${res.slice(0, 500).map((e) => `<tr class="ev ${ESTADOS[e.estado]?.clase || ''}"><td style="white-space:nowrap"><a href="${P}?semana=${e.fecha}">${corto(e.fecha)} ${e.fecha.slice(0, 4)}</a></td><td class="tit">${e.color_hoja ? `<span class="dot" style="background:${h(e.color_hoja)}"></span>` : ''}<a href="${P}/${h(e.id)}">${h(e.tema)}</a></td><td class="hora">${h(e.inicio)}</td><td class="hora">${h(e.hora)}</td><td>${h(e.retransmision)}${requiereAfiliacion(e) ? ' <span class="af">★</span>' : ''}</td><td>${h(e.seccion)}</td><td>${estadoPill(e.estado)}</td></tr>`).join('') || '<tr><td colspan="7"><p class="vacio">Sin resultados.</p></td></tr>'}
</tbody></table></div>${res.length > 500 ? `<p class="muted">Se muestran los 500 más recientes. Descarga el CSV para verlos todos.</p>` : ''}`}
</section>`;
}
