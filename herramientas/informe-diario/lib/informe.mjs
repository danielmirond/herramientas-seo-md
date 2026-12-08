// Render del informe diario a partir del objeto de datos (el datos.json de la captura). Función pura, sin disco:
// la usan el CLI (render.mjs), que escribe los ficheros en informes/, y la web de Netlify, que lo sirve al vuelo.
//   render(datos, exclusiones) → { html, artefacto, md, correo, claves }
//   html       página completa · artefacto  la misma sin <html>/<head>/<body> (artefacto de Claude)
//   md         resumen en Markdown · correo  extracto en texto plano para el cuerpo de un correo
//   claves     informe cantado: cifras del día, lo más visto, directos y tendencias en el formato de la redacción

import { CSS_IMPRESION } from "./impresion.mjs";

// «directo» como palabra del slug: «director», «directora» o «directiva» no cuentan.
const esDirecto = (u) => /(^|[^a-z])directo([^a-z]|$)/.test(u.toLowerCase());
const idDe = (u) => (u.match(/\/\d{8}\/(\d+)\//) || [])[1];

/** Directos del día sin las exclusiones manuales (piezas con «directo» en la URL que no son un directo). */
export function directosDe(datos, exclusiones = {}) {
  return datos.directos.filter(piezaDirecto(exclusiones));
}
/** ¿La pieza es un directo? «directo» en alguna de sus URL y no excluida a mano. */
function piezaDirecto(exclusiones = {}) {
  const fuera = new Set((exclusiones.directos || []).map((x) => String(x.id ?? x)));
  return (x) => !fuera.has(idDe(x.url)) && (x.urls?.length ? x.urls : [x]).some((u) => esDirecto(u.url));
}

export function render(datos, exclusiones = {}) {
// Noticias y directos van siempre ordenados por usuarios únicos (así los quiere la redacción), no por páginas vistas.
const D = { ...datos, directos: directosDe(datos, exclusiones).sort((a, b) => b.uu - a.uu) };
const fecha = D.fecha;

// ---------- utilidades ----------
const nf = new Intl.NumberFormat("es-ES", { useGrouping: "always" }); // «4.863», no «4863»: en español Intl no agrupa las cifras de cuatro dígitos
const n = (x) => (x == null ? "–" : nf.format(Math.round(x)));
const compacto = (x) => (x >= 1e6 ? (x / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " M" : x >= 1e3 ? (x / 1e3).toLocaleString("es-ES", { maximumFractionDigits: 0 }) + " k" : n(x));
const pct = (a, b) => (b ? ((a - b) / b) * 100 : null);
const delta = (a, b) => { const p = pct(a, b); if (p == null) return { txt: "–", cls: "neu" }; return { txt: (p > 0 ? "+" : "") + p.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " %", cls: p > 0.5 ? "pos" : p < -0.5 ? "neg" : "neu" }; };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ayerMadrid = (() => { const d = new Date(new Date(D.generado).getTime() - 864e5); return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }); })();
const trendsDesfasadas = fecha !== ayerMadrid;
const fechaLarga = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fechaCorta = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const avisoTrends = trendsDesfasadas ? `<p class="aviso">Google Trends no expone ventanas pasadas: estas tendencias son las de las ${D.trends_horas || 24} h previas a generar el informe (${new Date(D.generado).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" })}), no las del ${fechaCorta(fecha)}.</p>` : "";
const diaMes = (iso) => Number(iso.slice(8, 10));
const mesNombre = new Date(fecha + "T12:00:00Z").toLocaleDateString("es-ES", { month: "long", timeZone: "UTC" });
const ano = fecha.slice(0, 4), anoPrev = String(Number(ano) - 1);

// ---------- cálculos ----------
const A = D.ayer;
const semanaAntes = (() => { const d = new Date(fecha + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 7); const iso = d.toISOString().slice(0, 10); return { es: D.mes.es.dias.find((x) => x.dia === iso), global: D.mes.global.dias.find((x) => x.dia === iso), iso }; })();
const pvuu = (k) => (k.uu ? (k.pv / k.uu).toLocaleString("es-ES", { maximumFractionDigits: 2 }) : "–");
// Lo más visto: artículos (los directos no cuentan: tienen su propia lista) y páginas de los subdominios
// (loterías: nacionalloteria, primitivacomprobar…), que no son artículos pero sí de lo más visto.
// De cada subdominio entra una sola página, la de más usuarios: los usuarios de sus páginas se solapan y no se pueden sumar.
const esUnDirecto = piezaDirecto(exclusiones);
const SUBDOMINIOS = { nacionalloteria: "Lotería Nacional", primitivacomprobar: "Primitiva" };
const DIAS = { lunes: "lunes", martes: "martes", miercoles: "miércoles", jueves: "jueves", viernes: "viernes", sabado: "sábado", domingo: "domingo" };
const subdominioDe = (u) => { const h = (u.match(/^https?:\/\/([^/]+)/) || [])[1] || ""; return h.endsWith(".mundodeportivo.com") && h !== "www.mundodeportivo.com" ? h.split(".")[0] : null; };
const nombreSubdominio = (x, sub) => {
  if (!SUBDOMINIOS[sub]) return x.titulo && !/^https?:|\.php$/i.test(x.titulo) ? x.titulo : sub;
  const ruta = x.url.replace(/^https?:\/\/[^/]+\/?/, "").toLowerCase();
  const dia = Object.keys(DIAS).find((d) => ruta.includes(d));
  return `${SUBDOMINIOS[sub]}${dia ? ` del ${DIAS[dia]}` : ""}: comprobar resultados`;
};
const servicios = Object.values(D.top.reduce((m, x) => { const s = subdominioDe(x.url); if (s && (!m[s] || x.uu > m[s].uu)) m[s] = { ...x, titulo: nombreSubdominio(x, s), carpeta: s, autor: undefined, urls: undefined }; return m; }, {}));
const articulos = [...D.top.filter((x) => x.articulo && !esUnDirecto(x)), ...servicios].sort((a, b) => b.uu - a.uu);
const trendsPor = (c) => D.trends.filter((t) => t.categoria === c);
const mejorDia = D.mes.es.dias.reduce((m, d) => (d.uu > m.uu ? d : m), D.mes.es.dias[0] || { uu: 0 });

// ---------- gráfico de líneas (SVG) ----------
function grafico(dias, { id }) {
  const W = 560, H = 230, m = { t: 18, r: 18, b: 30, l: 52 };
  const xs = dias.map((d) => diaMes(d.dia));
  const vals = dias.flatMap((d) => [d.uu, d.uu_2025].filter((v) => v != null));
  const max = Math.max(...vals) * 1.08, min = 0;
  const x = (dd) => m.l + ((dd - 1) / Math.max(1, xs[xs.length - 1] - 1 || 1)) * (W - m.l - m.r);
  const y = (v) => m.t + (1 - (v - min) / (max - min)) * (H - m.t - m.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + f * (max - min));
  const linea = (k) => dias.filter((d) => d[k] != null).map((d, i) => `${i ? "L" : "M"}${x(diaMes(d.dia)).toFixed(1)},${y(d[k]).toFixed(1)}`).join(" ");
  const ult = dias[dias.length - 1];
  const puntos = (k, cls) => dias.filter((d) => d[k] != null).map((d) => `<circle class="${cls}" cx="${x(diaMes(d.dia)).toFixed(1)}" cy="${y(d[k]).toFixed(1)}" r="3"/>`).join("");
  const hits = dias.map((d, i) => { const cx = x(diaMes(d.dia)); const w = (W - m.l - m.r) / Math.max(1, dias.length - 1); return `<rect class="hit" data-i="${i}" x="${(cx - w / 2).toFixed(1)}" y="${m.t}" width="${w.toFixed(1)}" height="${H - m.t - m.b}"/>`; }).join("");
  return `<div class="chart" id="${id}" data-dias='${esc(JSON.stringify(dias))}'>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Usuarios únicos por día, ${ano} frente a ${anoPrev}">
${ticks.map((t) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text class="tick" x="${m.l - 6}" y="${(y(t) + 3).toFixed(1)}" text-anchor="end">${compacto(t)}</text>`).join("")}
${xs.map((dd) => `<text class="tick" x="${x(dd).toFixed(1)}" y="${H - 10}" text-anchor="middle">${dd}</text>`).join("")}
<path class="s2025" d="${linea("uu_2025")}"/><path class="s2026" d="${linea("uu")}"/>
${puntos("uu_2025", "p2025")}${puntos("uu", "p2026")}
<line class="cursor" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" style="display:none"/>
${hits}
</svg>
<div class="tip" hidden></div>
<div class="leyenda"><span><i class="sw s2026"></i>${ano}</span><span><i class="sw s2025"></i>${anoPrev} (mismos días)</span></div>
</div>`;
}

// ---------- barras horarias ----------

// ---------- tablas ----------
const chip = (c) => `<span class="chip">${esc(c)}</span>`;
const filaArt = (x, i) => `<tr><td class="num">${i + 1}</td><td class="tit"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.titulo)}</a><div class="meta">${chip(x.carpeta)}${x.autor ? `<span class="autor">${esc(x.autor)}</span>` : ""}${x.urls?.length > 1 ? `<span class="chip agr" title="${esc(x.urls.map((u) => `${u.url.split("/").pop()} · ${n(u.pv)} PV`).join("\n"))}">${x.urls.length} URL agrupadas</span>` : ""}</div></td><td class="num">${n(x.uu)}</td><td class="num">${n(x.pv)}</td></tr>`;
const tabla = (filas, cab = ["#", "Pieza", "UU", "PV"]) => `<div class="tw"><table><thead><tr>${cab.map((c, i) => `<th class="${i ? (i === 1 ? "" : "num") : "num"}">${c}</th>`).join("")}</tr></thead><tbody>${Array.isArray(filas) ? filas.join("") : filas}</tbody></table></div>`;

const TOP_TRENDS = 12;
const haceTxt = (h) => (h < 1 ? "ahora" : h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`);
// Tendencias de X: sin categoría (X no la da). Los días capturados antes de añadirlas no las tienen y el bloque no sale.
const TOP_X = 20;
const enX = D.trends_x || [];
const miles = (v) => (v >= 1e6 ? `${nf.format(Math.round(v / 1e5) / 10)} M` : v >= 1e3 ? `${Math.round(v / 1e3)} K` : String(v));
const bloqueX = D.trends_x ? `<h2 class="equis">Tendencias en X <span class="sub">España, últimas ${D.trends_horas || 24} h · ordenadas por el tiempo que han estado arriba · sin categoría: X no las clasifica · fuente: ${esc(D.trends_x_fuente || "trends24.in")}</span></h2>
  ${enX.length ? `<ol class="equis">${enX.slice(0, TOP_X).map((t) => `<li><strong>${esc(t.termino)}</strong>${t.tuits ? `<span class="traf">${miles(t.tuits)} publicaciones</span>` : ""}${t.ahora ? "" : '<span class="traf">ya no está en la lista</span>'}</li>`).join("")}</ol>` : '<p class="vacio">Sin tendencias de X en la ventana.</p>'}` : D.trends_x_error ? `<p class="aviso">No se han podido leer las tendencias de X al generar el informe (${esc(D.trends_x_error)}).</p>` : "";
function colTrends(cat, titulo) {
  const todas = trendsPor(cat);
  const ts = todas.slice(0, TOP_TRENDS);
  const fila = (t) => `<li><div class="tt"><strong>${esc(t.termino)}</strong><span class="traf">${esc(t.trafico)} · ${haceTxt(t.hace_h)}</span>${t.cubierta ? '<span class="chip ok">MD en top</span>' : ""}</div>${t.relacionadas?.length ? `<div class="motivo">${t.relacionadas.map(esc).join(" · ")}</div>` : ""}${t.noticias?.[0] ? `<div class="meta"><a href="${esc(t.noticias[0].url)}" target="_blank" rel="noopener">${esc(t.noticias[0].titulo)}</a> · ${esc(t.noticias[0].medio)}</div>` : cat === "no_deportiva" && t.categorias?.length ? `<div class="meta">${esc(t.categorias.join(" · "))}</div>` : ""}</li>`;
  return `<section class="tcol"><h3>${titulo} <span class="cnt">${todas.length} tendencias${todas.length > TOP_TRENDS ? ` · se muestran ${TOP_TRENDS}` : ""}</span></h3>${ts.length ? `<ol>${ts.map(fila).join("")}</ol>` : '<p class="vacio">Ninguna tendencia en esta categoría en la ventana.</p>'}</section>`;
}

const kpi = (label, val, sub = "") => `<div class="kpi"><div class="kl">${label}</div><div class="kv">${val}</div>${sub ? `<div class="ks">${sub}</div>` : ""}</div>`;
const dl = (a, b, txt) => { const d = delta(a, b); return `<span class="d ${d.cls}">${d.txt}</span> <span class="dq">${txt}</span>`; };

const cabeza = `<title>Informe diario Mundo Deportivo</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">
<style>
/* Plan: hoja de datos de redacción; una columna, cabecera con fecha, KPI arriba, detalle debajo. Azul MD como acento, naranja para el año anterior. */
:root{--bg:#f6f6f3;--panel:#ffffff;--fg:#17202b;--muted:#5b6673;--line:#dfe3e8;--accent:#1d4f91;--accent-soft:#e7eef9;--y2025:#c0702a;--pos:#1e7a4a;--neg:#b42318;--warn-bg:#fdf1e3;--warn-fg:#8a4b0c;--ok-bg:#e4f4ea;--ok-fg:#1e6b43;--chip:#eef1f4;--font-d:"Barlow Condensed","Arial Narrow",sans-serif;--font-b:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#121619;--panel:#1a2026;--fg:#e8ecef;--muted:#9aa5b1;--line:#2b343d;--accent:#6b96d9;--accent-soft:#1f2c3f;--y2025:#c47f3f;--pos:#5fc48b;--neg:#f0786b;--warn-bg:#3a2a14;--warn-fg:#f1c68a;--ok-bg:#163424;--ok-fg:#9ad8b3;--chip:#262e36;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#121619;--panel:#1a2026;--fg:#e8ecef;--muted:#9aa5b1;--line:#2b343d;--accent:#6b96d9;--accent-soft:#1f2c3f;--y2025:#c47f3f;--pos:#5fc48b;--neg:#f0786b;--warn-bg:#3a2a14;--warn-fg:#f1c68a;--ok-bg:#163424;--ok-fg:#9ad8b3;--chip:#262e36;color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--font-b);font-size:15px;line-height:1.45;padding-block:0 48px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
a{color:inherit;text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1080px;margin:0 auto;display:grid;gap:28px}.wrap>*{min-width:0}.tw,.tcol{min-width:0}
header{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:8px 24px;padding-block:28px 14px;border-bottom:3px solid var(--accent)}
header h1{font-family:var(--font-d);font-weight:700;font-size:clamp(30px,5vw,44px);line-height:1;margin:0;letter-spacing:.01em;text-wrap:balance}
header h1 small{display:block;font-size:.42em;font-weight:600;color:var(--accent);letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px}
header .fecha{font-family:var(--font-d);font-size:22px;font-weight:600;color:var(--muted);text-transform:capitalize}
header .src{font-size:12.5px;color:var(--muted);flex-basis:100%}
h2{font-family:var(--font-d);font-weight:600;font-size:26px;margin:0 0 12px;letter-spacing:.01em;display:flex;align-items:baseline;gap:12px}
h2 .sub{font-family:var(--font-b);font-size:13px;font-weight:400;color:var(--muted);letter-spacing:0}
h3{font-family:var(--font-d);font-weight:600;font-size:20px;margin:0 0 8px}
.grid{display:grid;gap:14px}
.kpis{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:14px 16px;min-width:0}
.kl{font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
.kv{font-family:var(--font-d);font-size:38px;font-weight:700;line-height:1.05;margin:6px 0 4px;font-variant-numeric:tabular-nums}
.ks{font-size:13px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}
.d{font-weight:600;font-variant-numeric:tabular-nums}.d.pos{color:var(--pos)}.d.neg{color:var(--neg)}.d.neu{color:var(--muted)}.dq{color:var(--muted)}
.dos{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:16px;min-width:0}
.panel h3{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.panel h3 .tot{font-family:var(--font-b);font-size:13px;color:var(--muted);font-weight:400}
.chart{position:relative}.chart svg{width:100%;height:auto;display:block;overflow:visible}
.grid line.grid,.chart .grid{stroke:var(--line);stroke-width:1}
.tick{fill:var(--muted);font-size:11px;font-family:var(--font-b);font-variant-numeric:tabular-nums}
.s2026{stroke:var(--accent);fill:none;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.s2025{stroke:var(--y2025);fill:none;stroke-width:2;stroke-dasharray:5 4;stroke-linejoin:round}
.p2026{fill:var(--accent);stroke:var(--panel);stroke-width:2}.p2025{fill:var(--y2025);stroke:var(--panel);stroke-width:2}
.hit{fill:transparent;cursor:crosshair}.cursor{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 3;pointer-events:none}
.tip{position:absolute;top:8px;left:8px;background:var(--fg);color:var(--bg);font-size:12.5px;padding:8px 10px;border-radius:4px;pointer-events:none;white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.4;z-index:2}
.leyenda{display:flex;gap:18px;font-size:12.5px;color:var(--muted);margin-top:6px}.sw{display:inline-block;width:18px;height:0;border-top:2.5px solid;vertical-align:middle;margin-right:6px}.sw.s2026{border-color:var(--accent)}.sw.s2025{border-color:var(--y2025);border-top-style:dashed}
.mini{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:10px}.mini th,.mini td{padding:5px 6px;border-top:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}.mini th:first-child,.mini td:first-child{text-align:left}.mini thead th{border-top:0;color:var(--muted);font-weight:500;font-size:12px}
.tw{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;text-align:left;padding:8px 10px;border-bottom:1px solid var(--line)}td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;width:1%}td.tit{min-width:260px}td.tit a{font-weight:500}
.meta{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin-top:4px;font-size:12.5px;color:var(--muted)}
.chip{display:inline-block;background:var(--chip);color:var(--muted);font-size:11px;padding:1px 7px;border-radius:3px;letter-spacing:.03em}.chip.ok{background:var(--ok-bg);color:var(--ok-fg)}.aviso{margin:0 0 12px;padding:10px 14px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:6px;font-size:13px;color:var(--fg)}
.chip.agr{background:var(--accent-soft);color:var(--accent);cursor:help}.chip.warn{background:var(--warn-bg);color:var(--warn-fg)}
.tres{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
.tcol ol{list-style:none;margin:0;padding:0;display:grid;gap:10px}.tcol li{border-top:1px solid var(--line);padding-top:8px}
.tt{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.traf{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}.motivo{font-size:13.5px;margin-top:2px}
.cnt{font-family:var(--font-b);font-size:12px;color:var(--muted);font-weight:400}
.vacio{color:var(--muted);font-size:13.5px;margin:0}
h2.equis{margin-top:26px}ol.equis{margin:0;padding:0 0 0 24px;columns:3 200px;column-gap:32px;font-size:14px}ol.equis li{break-inside:avoid;padding:3px 0}ol.equis .traf{margin-left:8px}
.notas{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px}.notas p{margin:4px 0}
.lead{font-size:16px;margin:0;max-width:70ch}.lead b{color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:560px){.kv{font-size:32px}}
@media print{${CSS_IMPRESION}}
</style>`;
const contenido = `<div class="wrap">
<header>
  <h1><small>Mundo Deportivo · SEO</small>Informe diario de audiencia</h1>
  <div class="fecha">${fechaLarga(fecha)}</div>
  <div class="src">Fuente: Marfeel (workspace «SEO reunión») y Google Trends España · generado ${new Date(D.generado).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" })}</div>
</header>

<section>
  <p class="lead">Ayer MD tuvo <b>${n(A.es.uu)} usuarios únicos</b> en España (${delta(A.es.uu, A.hace1a.es.uu).txt} interanual) y <b>${n(A.es.pv)} páginas vistas</b>${semanaAntes.es ? `, ${delta(A.es.uu, semanaAntes.es.uu).txt} en usuarios respecto al ${fechaCorta(semanaAntes.iso)}` : ""}.</p>
</section>

<section>
  <h2>Usuarios y páginas vistas <span class="sub">ayer · sin bookmark · global sin Singapur</span></h2>
  <div class="grid kpis">
    ${kpi("UU España", n(A.es.uu), dl(A.es.uu, A.hace1a.es.uu, "vs mismo día " + anoPrev) + (semanaAntes.es ? " · " + dl(A.es.uu, semanaAntes.es.uu, "vs hace 7 días") : ""))}
    ${kpi("PV España", n(A.es.pv), dl(A.es.pv, A.hace1a.es.pv, "vs mismo día " + anoPrev) + (semanaAntes.es ? " · " + dl(A.es.pv, semanaAntes.es.pv, "vs hace 7 días") : "") + ` · <span class="dq">${pvuu(A.es)} PV/UU</span>`)}
    ${kpi("UU global", n(A.global.uu), dl(A.global.uu, A.hace1a.global.uu, "vs mismo día " + anoPrev) + (semanaAntes.global ? " · " + dl(A.global.uu, semanaAntes.global.uu, "vs hace 7 días") : ""))}
    ${kpi("PV global", n(A.global.pv), dl(A.global.pv, A.hace1a.global.pv, "vs mismo día " + anoPrev) + ` · <span class="dq">${pvuu(A.global)} PV/UU</span>`)}
  </div>
</section>

<section id="evolutivo">
  <h2>Interanual y evolutivo del mes <span class="sub">${mesNombre} ${ano} hasta ayer frente a los mismos días de ${anoPrev}</span></h2>
  <div class="grid dos">
    <div class="panel">
      <h3>España <span class="tot">UU acumulados ${compacto(D.mes.es.uu)} · ${delta(D.mes.es.uu, D.mes.es.uu_2025).txt} YoY</span></h3>
      ${grafico(D.mes.es.dias, { id: "g-es" })}
      <table class="mini"><thead><tr><th></th><th>${ano}</th><th>${anoPrev}</th><th>YoY</th></tr></thead><tbody>
      <tr><td>UU (únicos del periodo)</td><td>${n(D.mes.es.uu)}</td><td>${n(D.mes.es.uu_2025)}</td><td><span class="d ${delta(D.mes.es.uu, D.mes.es.uu_2025).cls}">${delta(D.mes.es.uu, D.mes.es.uu_2025).txt}</span></td></tr>
      <tr><td>PV</td><td>${n(D.mes.es.pv)}</td><td>${n(D.mes.es.pv_2025)}</td><td><span class="d ${delta(D.mes.es.pv, D.mes.es.pv_2025).cls}">${delta(D.mes.es.pv, D.mes.es.pv_2025).txt}</span></td></tr>
      <tr><td>Media UU/día</td><td>${n(D.mes.es.dias.reduce((s, d) => s + d.uu, 0) / (D.mes.es.dias.length || 1))}</td><td>${n(D.mes.es.dias.reduce((s, d) => s + (d.uu_2025 || 0), 0) / (D.mes.es.dias.length || 1))}</td><td></td></tr>
      </tbody></table>
    </div>
    <div class="panel">
      <h3>Global <span class="tot">UU acumulados ${compacto(D.mes.global.uu)} · ${delta(D.mes.global.uu, D.mes.global.uu_2025).txt} YoY</span></h3>
      ${grafico(D.mes.global.dias, { id: "g-gl" })}
      <table class="mini"><thead><tr><th></th><th>${ano}</th><th>${anoPrev}</th><th>YoY</th></tr></thead><tbody>
      <tr><td>UU (únicos del periodo)</td><td>${n(D.mes.global.uu)}</td><td>${n(D.mes.global.uu_2025)}</td><td><span class="d ${delta(D.mes.global.uu, D.mes.global.uu_2025).cls}">${delta(D.mes.global.uu, D.mes.global.uu_2025).txt}</span></td></tr>
      <tr><td>PV</td><td>${n(D.mes.global.pv)}</td><td>${n(D.mes.global.pv_2025)}</td><td><span class="d ${delta(D.mes.global.pv, D.mes.global.pv_2025).cls}">${delta(D.mes.global.pv, D.mes.global.pv_2025).txt}</span></td></tr>
      <tr><td>Media UU/día</td><td>${n(D.mes.global.dias.reduce((s, d) => s + d.uu, 0) / (D.mes.global.dias.length || 1))}</td><td>${n(D.mes.global.dias.reduce((s, d) => s + (d.uu_2025 || 0), 0) / (D.mes.global.dias.length || 1))}</td><td></td></tr>
      </tbody></table>
    </div>
  </div>
</section>

<section id="noticias">
  <h2>Lo más visto <span class="sub">las 10 piezas con más usuarios únicos ayer en España, sin directos; incluye las loterías</span></h2>
  ${tabla(articulos.slice(0, 10).map(filaArt))}
</section>

<section id="directos">
  <h2>Directos <span class="sub">los 10 con más usuarios únicos ayer en España</span></h2>
  ${D.directos.length ? tabla(D.directos.slice(0, 10).map(filaArt)) : '<p class="vacio">Sin directos con tráfico relevante.</p>'}
</section>

<section id="tendencias">
  ${avisoTrends}
  <h2>Tendencias de búsqueda <span class="sub">Google Trends España, activas en las últimas ${D.trends_horas || 24} h · ${D.trends.length} términos ordenados por volumen · categorías de Google · «MD en top» = MD tiene pieza sobre el tema entre lo más visto de ayer</span></h2>
  <div class="grid tres">
    ${colTrends("deportiva", "Deportivas")}
    ${colTrends("entretenimiento", "Entretenimiento")}
    ${colTrends("no_deportiva", "No deportivas")}
  </div>
  ${bloqueX}
</section>

<section class="notas">
  <p><strong>Cómo se calcula.</strong> UU y PV salen de la Reporting API de Marfeel con los mismos filtros que el dashboard «SEO reunión»: España = país España; global = todo menos Singapur; en ambos se excluye la fuente «bookmark». «Mismo día ${anoPrev}» es el mismo día de la semana (hace 364 días). El evolutivo compara ${mesNombre} hasta ayer con los mismos días de ${anoPrev}; los UU del periodo son únicos del periodo, no la suma de días.</p>
  <p>Noticias y directos van sin excluir bookmark (como en el dashboard). Los títulos se leen de cada página; si falla, sale el texto de la URL. Las piezas con varias URL (los directos cambian de slug durante el partido, pero el id numérico de la URL se mantiene) se agrupan por ese id: PV y UU sumados, y como principal la URL con más PV; los UU de las variantes pueden solaparse. Las tendencias son las activas en las últimas ${D.trends_horas || 24} h al generar el informe, ordenadas por volumen de búsquedas; la categoría es la de Google Trends (Deportes → deportivas; Entretenimiento y Videojuegos → entretenimiento; el resto, no deportivas). Las de X salen de webs públicas que las recogen (trends24.in y, si no responde, getdaytrends.com o xtrends.iamrohit.in; X no las da sin cuenta de pago): lista de España hora a hora, ordenada por el tiempo que cada término ha estado en los primeros puestos; van sin categoría.</p>
</section>
</div>
<script>
(function(){
  var nf=new Intl.NumberFormat("es-ES");
  document.querySelectorAll(".chart").forEach(function(ch){
    var dias=JSON.parse(ch.getAttribute("data-dias")),svg=ch.querySelector("svg"),tip=ch.querySelector(".tip"),cur=ch.querySelector(".cursor");
    function show(i,x){var d=dias[i];var fecha=new Date(d.dia+"T12:00:00Z").toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
      tip.innerHTML="<b>"+fecha+"</b><br>${ano}: "+nf.format(d.uu)+" UU · "+nf.format(d.pv||0)+" PV"+(d.uu_2025!=null?"<br>${anoPrev}: "+nf.format(d.uu_2025)+" UU · "+nf.format(d.pv_2025||0)+" PV":"");
      tip.hidden=false;var r=svg.getBoundingClientRect(),px=x/svg.viewBox.baseVal.width*r.width;tip.style.left=Math.min(px+12,r.width-tip.offsetWidth-4)+"px";cur.setAttribute("x1",x);cur.setAttribute("x2",x);cur.style.display="";}
    ch.querySelectorAll(".hit").forEach(function(h){var i=+h.getAttribute("data-i"),x=+h.getAttribute("x")+h.getAttribute("width")/2;h.addEventListener("mouseenter",function(){show(i,x)});h.addEventListener("touchstart",function(e){show(i,x)},{passive:true});});
    svg.addEventListener("mouseleave",function(){tip.hidden=true;cur.style.display="none"});
  });
})();
</script>`;

// ---------- Markdown ----------
const md = `# Informe diario MD · ${fechaLarga(fecha)}

**UU / PV (ayer, sin bookmark)**
- España: ${n(A.es.uu)} UU (${delta(A.es.uu, A.hace1a.es.uu).txt} vs mismo día ${anoPrev}${semanaAntes.es ? `, ${delta(A.es.uu, semanaAntes.es.uu).txt} vs hace 7 días` : ""}) · ${n(A.es.pv)} PV (${delta(A.es.pv, A.hace1a.es.pv).txt} YoY) · ${pvuu(A.es)} PV/UU
- Global: ${n(A.global.uu)} UU (${delta(A.global.uu, A.hace1a.global.uu).txt} YoY) · ${n(A.global.pv)} PV (${delta(A.global.pv, A.hace1a.global.pv).txt} YoY)${D.discover_es ? `\n- Discover (España): ${n(D.discover_es.uu)} UU · ${n(D.discover_es.pv)} PV` : ""}

**Evolutivo ${mesNombre} (1–${diaMes(fecha)}) vs mismos días ${anoPrev}**
- España: ${n(D.mes.es.uu)} UU (${delta(D.mes.es.uu, D.mes.es.uu_2025).txt}) · ${n(D.mes.es.pv)} PV (${delta(D.mes.es.pv, D.mes.es.pv_2025).txt}) · mejor día ${mejorDia.dia ? fechaCorta(mejorDia.dia) : "–"} (${n(mejorDia.uu)} UU)
- Global: ${n(D.mes.global.uu)} UU (${delta(D.mes.global.uu, D.mes.global.uu_2025).txt}) · ${n(D.mes.global.pv)} PV (${delta(D.mes.global.pv, D.mes.global.pv_2025).txt})

**Lo más visto (España)**
${articulos.slice(0, 10).map((x, i) => `${i + 1}. ${x.titulo} — ${n(x.uu)} UU · ${n(x.pv)} PV · ${x.carpeta}`).join("\n")}

**Directos**
${D.directos.slice(0, 10).map((x, i) => `${i + 1}. ${x.titulo} — ${n(x.uu)} UU · ${n(x.pv)} PV${x.urls?.length > 1 ? ` (${x.urls.length} URL)` : ""}`).join("\n") || "- Sin directos relevantes"}

**Tendencias Google España (últimas ${D.trends_horas || 24} h, top por volumen)**${trendsDesfasadas ? ` _(ventana al generar el informe, no la del día)_` : ""}
- Deportivas (${trendsPor("deportiva").length}): ${trendsPor("deportiva").slice(0, 8).map((t) => `${t.termino} (${t.trafico})${t.cubierta ? " ✓MD" : ""}`).join(" · ") || "ninguna"}
- Entretenimiento (${trendsPor("entretenimiento").length}): ${trendsPor("entretenimiento").slice(0, 8).map((t) => `${t.termino} (${t.trafico})`).join(" · ") || "ninguna"}
- No deportivas (${trendsPor("no_deportiva").length}): ${trendsPor("no_deportiva").slice(0, 8).map((t) => `${t.termino} (${t.trafico})`).join(" · ") || "ninguna"}${D.trends_x ? `\n- En X (sin categoría): ${enX.slice(0, 10).map((t) => t.termino).join(" · ") || "ninguna"}` : ""}
`;

// Informe cantado: el texto que la redacción lee en la reunión, en su formato. Cifras redondeadas
// (a 100.000 desde el millón, a 1.000 por debajo); acumulados del mes en % entero frente al año anterior.
// «Tráfico directo» = la portada (www.mundodeportivo.com) en España, lo que más se acerca a sus cifras.
// «Lo más visto» y los directos van por usuarios únicos, no por páginas (las galerías tienen muchas páginas y pocos usuarios).
const redondo = (x) => (x == null ? "–" : n(x >= 1e6 ? Math.round(x / 1e5) * 1e5 : Math.round(x / 1e3) * 1e3));
const fino = (x) => nf.format(x >= 1e4 ? Math.round(x / 500) * 500 : Math.round(x / 100) * 100).replace(/^(\d)(\d{3})$/, "$1.$2");
const acumulado = (a, b) => { const p = pct(a, b); if (p == null) return "–"; const r = Math.round(p) || 0; return (r > 0 ? "+" : "") + r + "%"; };
const portada = D.top.find((x) => /^https?:\/\/www\.mundodeportivo\.com\/?$/.test(x.url)) || {};
const diaTitulo = new Date(fecha + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "").toUpperCase();
const cifras = `${diaTitulo}
Usuarios Global: ${redondo(A.global.uu)}
Usuarios España: ${redondo(A.es.uu)}
Páginas Global: ${redondo(A.global.pv)}
Páginas España: ${redondo(A.es.pv)}
Usuarios Discover (España): ${redondo(D.discover_es?.uu)}
PV Discover (España): ${redondo(D.discover_es?.pv)}
Usuarios tráfico directo España: ${redondo(portada.uu)}
Páginas tráfico directo España: ${redondo(portada.pv)}
Usuarios acumulados: ${acumulado(D.mes.global.uu, D.mes.global.uu_2025)}
Usuarios acumulados España: ${acumulado(D.mes.es.uu, D.mes.es.uu_2025)}
Páginas acumuladas: ${acumulado(D.mes.global.pv, D.mes.global.pv_2025)}
Páginas acumuladas España: ${acumulado(D.mes.es.pv, D.mes.es.pv_2025)}
`;
const porUsuarios = (l) => [...l].sort((x, y) => y.uu - x.uu);
// Las tendencias llegan en minúsculas: se ponen en mayúscula las iniciales, salvo las partículas.
const PARTICULAS = new Set("de del la el los las y e o u a al en con por para vs the of".split(" "));
const SIGLAS = new Set("rtve tve nba atp wta fc cf ud rcd gh vip uefa fifa dgt psg boe irpf iva dni ii iii iv vi vii viii ix xi xii".split(" "));
const titular = (t) => t.split(" ").map((w, i) => (SIGLAS.has(w) ? w.toUpperCase() : i && PARTICULAS.has(w) ? w : w.charAt(0).toLocaleUpperCase("es") + w.slice(1))).join(" ");
const tendencias = (c) => trendsPor(c).slice(0, 5).map((x) => titular(x.termino)).join(", ") || "x";
const claves = `Buenas,
${cifras}Lo más visto

${porUsuarios(articulos).slice(0, 5).map((x, i) => `${i + 1}. [${x.titulo}](${x.url}) ${fino(x.uu)} u | ${fino(x.pv)} pv`).join("\n")}

TOP-10 directos

${porUsuarios(D.directos).slice(0, 10).map((x, i) => `${i + 1}. ${x.titulo.replace(/\s+/g, " ").trim()} ${fino(x.uu)} u | ${fino(x.pv)} pv`).join("\n") || "x"}

TOP-5 ahora
https://hub.marfeel.com/compass
TENDENCIAS

* Actualidad no deportiva: ${tendencias("no_deportiva")}
* Actualidad deportiva: ${tendencias("deportiva")}
* Entretenimiento y televisión: ${tendencias("entretenimiento")}
${D.trends_x ? `* En X: ${enX.slice(0, 10).map((t) => t.termino).join(", ") || "x"}\n` : ""}`;

// Extracto en texto plano para pegar en el cuerpo de un correo (sin Markdown): los datos clave y, debajo, el detalle.
const correo = `Informe diario de audiencia · Mundo Deportivo

${cifras}
LO MÁS VISTO EN ESPAÑA
${articulos.slice(0, 5).map((x, i) => `${i + 1}. ${x.titulo} (${n(x.uu)} UU · ${n(x.pv)} PV)`).join("\n")}

DIRECTOS CON MÁS TRÁFICO
${D.directos.slice(0, 10).map((x, i) => `${i + 1}. ${x.titulo} (${n(x.uu)} UU · ${n(x.pv)} PV)`).join("\n") || "Sin directos con tráfico relevante."}

TENDENCIAS DE BÚSQUEDA (Google España, activas en las ${D.trends_horas || 24} h previas al ${new Date(D.generado).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})
${[["Deportivas", "deportiva"], ["Entretenimiento", "entretenimiento"], ["No deportivas", "no_deportiva"]].map(([nom, c]) => `${nom}: ${trendsPor(c).slice(0, 5).map((t) => `${t.termino} (${t.trafico}${t.cubierta ? ", MD en top" : ""})`).join(" · ") || "ninguna"}.`).join("\n")}${D.trends_x ? `\nEn X (sin categoría): ${enX.slice(0, 10).map((t) => t.termino).join(" · ") || "ninguna"}.` : ""}

Informe completo, con las 10 noticias, los 10 directos y las tendencias por categoría, en el PDF adjunto.
`;

const sinMeta = cabeza.replace(/<meta name="claude:viewport-fit-sides"[^>]*>\n?/, "");
return {
  artefacto: cabeza + "\n" + contenido,
  html: `<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n${sinMeta}\n</head><body>\n${contenido}\n</body></html>\n`,
  md: md + "\n---\n\n**Texto para el correo**\n\n" + claves, correo, claves,
};
}
