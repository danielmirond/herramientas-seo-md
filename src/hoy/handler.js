/**
 * Pestaña «Hoy interesa» (Herramientas del equipo SEO · MD).
 *   /hoy-interesa             candidatos del momento + selección del día
 *   /api/hoy-interesa         JSON con candidatos y selección
 * Candidatos a partir de Google Trends, Search Console (orgánico), Marfeel y la pauta de directos.
 * Datos en Netlify Blobs (almacén «hoy»): selección por día y caché de fuentes (10 min).
 */
import { CSS, tabs } from '../netlify/ui.js';
import { blobsStore, fileStore } from '../netlify/store.js';
import { Pauta } from '../planificacion/handler.js';
import { hoy as hoyMadrid, sumarDias } from '../planificacion/modelo.js';
import * as F from './fuentes.js';
import * as C from './motor.js';

export const HI = '/hoy-interesa';
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const redirect = (to) => new Response(null, { status: 303, headers: { location: to } });
const CACHE_MS = 10 * 60e3;

function usuario(req) {
  const [t, v] = (req?.headers.get('authorization') || '').split(' ');
  if (t !== 'Basic' || !v) return 'web';
  try { return Buffer.from(v, 'base64').toString().split(':')[0] || 'web'; } catch { return 'web'; }
}
const minutosMadrid = (t) => { const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'Europe/Madrid' })); return d.getHours() * 60 + d.getMinutes(); };

export function createHoyHandler({ store: storeOpt, pautaStore, now = () => Date.now(), lectores = {} } = {}) {
  const dir = process.env.AFILIACION_STORE_DIR;
  let sp = null; let pp = null;
  const getStore = () => (sp ||= storeOpt ? Promise.resolve(storeOpt) : dir ? Promise.resolve(fileStore(`${dir}/hoy`)) : blobsStore('hoy'));
  const getPauta = () => (pp ||= pautaStore ? Promise.resolve(pautaStore) : dir ? Promise.resolve(fileStore(`${dir}/pauta`)) : blobsStore('pauta'));
  const L = { trends: F.leerTrends, organico: F.leerSearchConsole, marfeel: F.leerMarfeel, ...lectores };

  /** Fuentes externas con caché de 10 minutos (y «Actualizar» para forzar). */
  async function fuentes(store, dia, forzar) {
    const c = await store.get('cache');
    if (!forzar && c && c.dia === dia && now() - c.t < CACHE_MS) return c;
    const [trends, organico, marfeel] = await Promise.all([L.trends(), L.organico({ hoy: dia }), L.marfeel()]);
    const nuevo = { t: now(), dia, trends, organico, marfeel };
    await store.set('cache', nuevo);
    return nuevo;
  }

  async function calcular(store, dia, forzar = false) {
    const src = await fuentes(store, dia, forzar);
    const pauta = new Pauta(await getPauta(), { historico: async () => [] });
    const eventos = await pauta.leer(dia, sumarDias(dia, 1));
    const ahora = minutosMadrid(now());
    // Mañana solo cuenta la madrugada (hasta las 6:00)
    const deHoy = eventos.filter((e) => e.fecha === dia || (parseInt(e.inicio, 10) < 6));
    const sel = (await store.get(`dia:${dia}`)) || { elegidos: [], descartados: [] };
    const señales = [
      ...C.candidatosCalendario(deHoy.filter((e) => e.fecha === dia), { ahoraMin: ahora }),
      ...C.candidatosTrends(src.trends.items),
      ...C.candidatosOrganico(src.organico.items),
      ...C.candidatosMarfeel(src.marfeel.items),
    ];
    const candidatos = C.combinar(señales, { descartados: sel.descartados });
    const estado = {
      calendario: { n: deHoy.length, error: null },
      trends: { n: src.trends.items.length, error: src.trends.error },
      organico: { n: src.organico.items.length, error: src.organico.error, desactivada: src.organico.desactivada },
      marfeel: { n: src.marfeel.items.length, error: src.marfeel.error, desactivada: src.marfeel.desactivada },
    };
    return { dia, actualizado: src.t, candidatos, seleccion: sel, estado };
  }

  async function handle(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '');
    const q = url.searchParams;
    const store = await getStore();
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(q.get('dia') || '') ? q.get('dia') : hoyMadrid(now());

    if (p === '/api/hoy-interesa') {
      const r = await calcular(store, dia, q.get('actualizar') === '1');
      return new Response(JSON.stringify(r), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (p === HI && req.method === 'GET') {
      const r = await calcular(store, dia, q.get('actualizar') === '1');
      return new Response(pagina({ ...r, msg: q.get('msg') }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (p === `${HI}/seleccion` && req.method === 'POST') {
      const f = new URLSearchParams(await req.text());
      const d = /^\d{4}-\d{2}-\d{2}$/.test(f.get('dia') || '') ? f.get('dia') : dia;
      const key = `dia:${d}`;
      const sel = (await store.get(key)) || { elegidos: [], descartados: [] };
      const accion = f.get('accion'); const etiqueta = (f.get('etiqueta') || '').trim().slice(0, 80); const i = Number(f.get('i'));
      if (accion === 'elegir' && etiqueta && !sel.elegidos.some((e) => e.etiqueta === etiqueta)) sel.elegidos.push({ etiqueta, ref: f.get('ref') || null, url: f.get('url') || null, fuentes: (f.get('fuentes') || 'manual').split(','), por: usuario(req), t: new Date(now()).toISOString() });
      if (accion === 'quitar') sel.elegidos.splice(i, 1);
      if (accion === 'subir' && i > 0) [sel.elegidos[i - 1], sel.elegidos[i]] = [sel.elegidos[i], sel.elegidos[i - 1]];
      if (accion === 'bajar' && i < sel.elegidos.length - 1) [sel.elegidos[i + 1], sel.elegidos[i]] = [sel.elegidos[i], sel.elegidos[i + 1]];
      if (accion === 'renombrar' && etiqueta && sel.elegidos[i]) sel.elegidos[i].etiqueta = etiqueta;
      if (accion === 'descartar' && etiqueta) sel.descartados = [...new Set([...sel.descartados, etiqueta])];
      if (accion === 'recuperar') sel.descartados = [];
      if (accion === 'copiar-ayer') { const ayer = (await store.get(`dia:${sumarDias(d, -1)}`))?.elegidos || []; for (const e of ayer) if (!sel.elegidos.some((x) => x.etiqueta === e.etiqueta)) sel.elegidos.push({ ...e, por: usuario(req), t: new Date(now()).toISOString() }); }
      sel.actualizado = new Date(now()).toISOString(); sel.actualizado_por = usuario(req);
      await store.set(key, sel);
      return redirect(`${HI}?dia=${d}#seleccion`);
    }
    return new Response('No encontrado', { status: 404 });
  }

  return { handle, calcular };
}

const CSS_H = `
.wrap{max-width:1180px}
.cols{display:grid;grid-template-columns:minmax(0,2fr) minmax(280px,1fr);gap:20px;align-items:start}
@media (max-width:900px){.cols{grid-template-columns:1fr}}
.cand{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:12px;align-items:start;padding:12px 4px;border-bottom:1px solid var(--line)}
.cand:last-child{border-bottom:0}
.score{font-family:var(--font-d);font-size:30px;font-weight:700;line-height:1;text-align:center;font-variant-numeric:tabular-nums;color:var(--accent)}
.score small{display:block;font-family:var(--font-b);font-size:10px;font-weight:600;letter-spacing:.08em;color:var(--muted);text-transform:uppercase;margin-top:3px}
.cand .et{font-weight:600;font-size:16px}
.sen{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:3px;font-size:13px;color:var(--muted)}
.f{display:inline-block;font-size:11px;font-weight:600;padding:1px 7px;border-radius:3px;margin-right:6px}
.f.cal{background:#e7eef9;color:#1d4f91}.f.tr{background:#e8f5e9;color:#1e6b43}.f.sc{background:#fdf1e3;color:#8a4b0c}.f.mf{background:#f1e8fb;color:#6b2fa3}.f.manual{background:var(--chip);color:var(--muted)}
@media (prefers-color-scheme: dark){.f.cal{background:#1f2c3f;color:#9fc0f0}.f.tr{background:#163424;color:#9ad8b3}.f.sc{background:#3a2a14;color:#f1c68a}.f.mf{background:#2c1f3d;color:#d3b2f5}}
.md{font-size:11.5px;font-weight:600;color:var(--pos)}.nomd{font-size:11.5px;font-weight:600;color:var(--neg)}
.cand form{margin:0}.cand .acc{display:flex;gap:6px}
.sel ol{margin:0;padding:0;list-style:none;counter-reset:n}
.sel li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line);counter-increment:n}
.sel li::before{content:counter(n);font-family:var(--font-d);font-weight:700;font-size:18px;color:var(--accent)}
.sel li form{margin:0;display:inline}.sel li button{font-size:12px;padding:2px 7px}
.sel input[type=text]{width:100%;min-height:0;padding:4px 7px;font-size:14px}
.fuentes{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--muted)}
.fuentes .ko{color:var(--neg)}
.copiar{width:100%;font-family:var(--font-b);font-size:14px}
`;

function pagina({ dia, actualizado, candidatos, seleccion, estado, msg }) {
  const elegidas = new Set(seleccion.elegidos.flatMap((e) => [e.ref, C.fichas(e.etiqueta).join(' ')]).filter(Boolean));
  const esElegido = (c) => elegidas.has(c.id) || elegidas.has(C.fichas(c.etiqueta).join(' '));
  const fuenteChip = (f) => `<span class="f ${C.FUENTES[f]?.clase || 'manual'}">${h(C.FUENTES[f]?.label || 'Manual')}</span>`;
  const est = (k, l) => { const e = estado[k]; return `<span class="${e.error ? 'ko' : ''}">${l}: ${e.desactivada ? `<i>sin configurar</i>` : e.error ? h(e.error) : `${e.n}`}</span>`; };
  const fecha = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const texto = C.textoSeleccion(seleccion.elegidos);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Hoy interesa · Herramientas del equipo SEO · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>${CSS}${CSS_H}</style></head><body><div class="wrap">
<header>
  <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Hoy interesa</h1>
  <p>Candidatos para el bloque «Hoy interesa» según la pauta de directos, Google Trends, el tráfico orgánico (Search Console) y lo más visto en Marfeel. Lo que confirman varias fuentes sube arriba.</p>
  ${tabs(HI)}
</header>
${msg ? `<p class="aviso" role="status">${h(msg)}</p>` : ''}
<div class="linea"><b style="font-family:var(--font-d);font-size:22px">${fecha[0].toUpperCase() + fecha.slice(1)}</b><span class="muted">datos de las ${new Date(actualizado).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })}</span><a class="btn" href="${HI}?dia=${dia}&actualizar=1">Actualizar</a></div>
<div class="fuentes">${est('calendario', 'Directos en la pauta')}${est('trends', 'Google Trends')}${est('organico', 'Search Console')}${est('marfeel', 'Marfeel')}</div>
<div class="cols">
<section class="panel"><h2>Candidatos <span class="sub">${candidatos.length} temas · puntuación de 0 a 100</span></h2>
${candidatos.slice(0, 40).map((c) => `<div class="cand">
  <div class="score">${c.puntos}<small>${c.fuentes.length > 1 ? `${c.fuentes.length} fuentes` : 'puntos'}</small></div>
  <div><div class="et">${h(c.etiqueta)} ${c.md ? '<span class="md">● MD ya lo tiene</span>' : c.fuentes.some((f) => f === 'trends' || f === 'organico') ? '<span class="nomd">○ sin pieza de MD detectada</span>' : ''}</div>
    <ul class="sen">${c.señales.slice(0, 4).map((s) => `<li>${fuenteChip(s.fuente)}${h(s.etiqueta !== c.etiqueta ? `${s.etiqueta} · ` : '')}${h(s.detalle)}</li>`).join('')}</ul>
    ${c.url ? `<div class="url"><a href="${h(c.url)}" target="_blank" rel="noopener">${h(c.url)}</a></div>` : ''}</div>
  <div class="acc">${esElegido(c) ? '<span class="pill ok">Elegido</span>' : `<form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="elegir"><input type="hidden" name="etiqueta" value="${h(c.etiqueta)}"><input type="hidden" name="url" value="${h(c.url || '')}"><input type="hidden" name="fuentes" value="${h(c.fuentes.join(','))}"><input type="hidden" name="ref" value="${h(c.id)}"><button class="pri" style="padding:5px 11px">+ Elegir</button></form>`}
  <form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="descartar"><input type="hidden" name="etiqueta" value="${h(c.etiqueta)}"><button title="Descartar para hoy" aria-label="Descartar">✕</button></form></div>
</div>`).join('') || '<p class="vacio">Sin candidatos: revisa que haya directos en la pauta de hoy y que las fuentes estén configuradas.</p>'}
${seleccion.descartados.length ? `<form method="post" action="${HI}/seleccion" style="margin-top:10px"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="recuperar"><button>Recuperar ${seleccion.descartados.length} descartados</button></form>` : ''}
</section>
<aside class="panel sel" id="seleccion"><h2>Selección de hoy <span class="sub">${seleccion.actualizado_por ? `última edición: ${h(seleccion.actualizado_por)}` : ''}</span></h2>
<ol>${seleccion.elegidos.map((e, i) => `<li><form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="i" value="${i}"><input type="hidden" name="accion" value="renombrar"><input type="text" name="etiqueta" value="${h(e.etiqueta)}" aria-label="Texto del destacado" onchange="this.form.submit()"></form>
<span>${['subir', 'bajar', 'quitar'].map((a) => `<form method="post" action="${HI}/seleccion"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="i" value="${i}"><button name="accion" value="${a}" aria-label="${a}">${{ subir: '↑', bajar: '↓', quitar: '✕' }[a]}</button></form>`).join('')}</span></li>`).join('') || '<p class="muted" style="margin:0">Elige candidatos o añade uno a mano.</p>'}</ol>
<form method="post" action="${HI}/seleccion" class="form" style="margin-top:10px"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="elegir"><input type="text" name="etiqueta" placeholder="Añadir a mano…" style="flex:1"><button>Añadir</button></form>
${seleccion.elegidos.length ? `<h3 style="margin-top:14px">Para pegar</h3><textarea class="copiar" rows="3" readonly onclick="this.select()">${h(texto)}</textarea><button type="button" onclick="navigator.clipboard.writeText(document.querySelector('.copiar').value);this.textContent='Copiado'">Copiar</button>` : `<form method="post" action="${HI}/seleccion" style="margin-top:10px"><input type="hidden" name="dia" value="${dia}"><input type="hidden" name="accion" value="copiar-ayer"><button>Empezar con la selección de ayer</button></form>`}
</aside>
</div>
<footer class="pie"><p>Puntuación: la mejor señal, más una parte del resto y +8 por cada fuente distinta que lo confirme. Calendario: peso de la competición, equipos grandes y cercanía de la hora. Trends: búsquedas aproximadas. Search Console: clics de hoy y ayer frente a la media de la semana anterior. Marfeel: páginas vistas.</p></footer>
</div></body></html>`;
}

let instancia;
export const handle = (req) => (instancia ||= createHoyHandler()).handle(req);
