// Captura de un día: consultas a Marfeel (1/min), títulos de las piezas y Google Trends → objeto de datos del informe.
// La usan el CLI (captura.mjs, con caché en disco) y la función en segundo plano de Netlify (caché en Blobs).
import { ejecutar, ESPANA, SIN_SINGAPUR, SIN_BOOKMARK, total, totalComparado, serie, desglose } from "./marfeel.mjs";
import { titulos } from "./titulos.mjs";
import { trendsEspana } from "./trends.mjs";
import { tendenciasXConFuente } from "./trends-x.mjs";
import { cobertura } from "./cobertura.mjs";

const TZ = "Europe/Madrid";
export const hoyMadrid = () => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date()); // AAAA-MM-DD
export const sumar = (iso, dias) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };
export const ayerMadrid = () => sumar(hoyMadrid(), -1);
export const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !Number.isNaN(Date.parse(s + "T12:00:00Z"));

const UUPV = ["uniqueUsers", "pageViewsTotal"];
const rango = (a, b) => ({ range: { start: a, end: b } });

/** Mismas consultas que los widgets del workspace «SEO reunión» (30095) de Marfeel, más el YoY del día. */
export function consultas(fecha) {
  const esAyer = fecha === ayerMadrid();
  const hace1a = sumar(fecha, -364); // mismo día de la semana del año pasado
  // «yesterday» se usa solo si la fecha es ayer; si no, el rango explícito (mismo resultado).
  const ayer = esAyer ? { period: "preset", preset: "yesterday" } : rango(fecha, fecha);
  const mes = esAyer ? { period: "preset", preset: "thisMonthExcludingToday" } : rango(fecha.slice(0, 8) + "01", fecha);
  return {
    ayer_global: { dates: ayer, granularity: "hourly", filters: [SIN_SINGAPUR, SIN_BOOKMARK], metrics: UUPV },
    ayer_es: { dates: ayer, granularity: "hourly", filters: [ESPANA, SIN_BOOKMARK], metrics: UUPV },
    fuentes_es: { dates: ayer, granularity: "daily", filters: [ESPANA], groupBy: ["source"], metrics: UUPV, limit: 25 },
    top_es: { dates: ayer, granularity: "daily", filters: [ESPANA], groupBy: ["url"], metrics: ["pageViewsTotal", "uniqueUsers"], limit: 100 },
    directos_es: { dates: ayer, granularity: "daily", filters: [ESPANA, { filter: "url", op: "like", value: ["directo"] }], groupBy: ["url"], metrics: ["pageViewsTotal", "uniqueUsers"], limit: 30 },
    mes_es: { dates: mes, granularity: "daily", compare: "precedingYear", filters: [ESPANA, SIN_BOOKMARK], metrics: UUPV },
    mes_global: { dates: mes, granularity: "daily", compare: "precedingYear", filters: [SIN_BOOKMARK], metrics: UUPV },
    yoy_es: { dates: rango(hace1a, hace1a), granularity: "daily", filters: [ESPANA, SIN_BOOKMARK], metrics: UUPV },
    yoy_global: { dates: rango(hace1a, hace1a), granularity: "daily", filters: [SIN_SINGAPUR, SIN_BOOKMARK], metrics: UUPV },
  };
}

const esArticulo = (u) => /\/\d{8}\/\d+\//.test(u);
const carpeta = (u) => (u.match(/mundodeportivo\.com\/([^/]+)\/([^/]+)?/) || []).slice(1).filter((s) => s && !/^\d{8}$/.test(s)).join("/") || "portada";
const idDe = (u) => (u.match(/\/\d{8}\/(\d+)\//) || [])[1];

// Una misma pieza puede tener varias URL (los directos cambian de slug con el partido en marcha; el id numérico
// de la URL se mantiene). Se agrupan por ese id: PV y UU sumados, y como principal la URL con más PV.
// Los UU de las variantes pueden solaparse (un usuario que pasó por dos URL cuenta dos veces).
function agrupar(lista) {
  const g = new Map();
  for (const x of lista) { const k = idDe(x.url) || x.url; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  return [...g.values()].map((v) => {
    v.sort((a, b) => b.pv - a.pv);
    return { ...v[0], pv: v.reduce((s, x) => s + x.pv, 0), uu: v.reduce((s, x) => s + x.uu, 0), urls: v.map((x) => ({ url: x.url, pv: x.pv, uu: x.uu })) };
  }).sort((a, b) => b.pv - a.pv);
}

/**
 * Captura completa de un día.
 *   cacheMarfeel   carpeta, o {leer(id), guardar(id, json)}, donde guardar cada respuesta (si se corta, se reanuda)
 *   cacheTitulos   {leer(), guardar(obj)} opcional (por defecto .cache/titulos.json)
 *   paso(texto, i, n)  aviso de progreso; puede ser async
 */
export async function capturar(fecha, { cacheMarfeel, cacheTitulos, paso = () => {}, trendsHoras = Number(process.env.TRENDS_HORAS) || 12 } = {}) {
  const Q = consultas(fecha);
  const r = await ejecutar(Q, cacheMarfeel, (id, i, n) => paso(`Marfeel: ${id}`, i, n));

  const top = desglose(r.top_es, ["pageViewsTotal", "uniqueUsers"]).map((f) => ({ url: f.name, pv: f.pageViewsTotal, uu: f.uniqueUsers, carpeta: carpeta(f.name), articulo: esArticulo(f.name) }));
  const directos = desglose(r.directos_es, ["pageViewsTotal", "uniqueUsers"]).map((f) => ({ url: f.name, pv: f.pageViewsTotal, uu: f.uniqueUsers, carpeta: carpeta(f.name) }));

  await paso("Títulos de los artículos");
  const tit = await titulos([...top, ...directos].map((x) => x.url), 2, cacheTitulos);
  for (const x of [...top, ...directos]) Object.assign(x, tit.get(x.url));

  await paso(`Google Trends España (últimas ${trendsHoras} h)`);
  let trends = [], trends_error;
  try { trends = await trendsEspana("ES", trendsHoras); } catch (e) { trends_error = e.message; }
  // ¿MD tiene pieza sobre la tendencia entre lo más visto de ayer o en los directos? Solo se marca cuando sí.
  const cubierta = cobertura([...top, ...directos].map((x) => x.url));
  for (const t of trends) t.cubierta = cubierta(t);

  // X no clasifica sus tendencias: van aparte, sin categoría. Si la fuente falla, el informe sale sin ellas.
  await paso(`Tendencias de X España (últimas ${trendsHoras} h)`);
  let trends_x, trends_x_fuente, trends_x_error;
  try { const x = await tendenciasXConFuente(trendsHoras); trends_x = x.terminos; trends_x_fuente = x.fuente; trends_x_error = x.fallos?.join(" · "); } catch (e) { trends_x_error = e.message; }

  const fuentes = desglose(r.fuentes_es, UUPV).map((f) => ({ fuente: f.name, uu: f.uniqueUsers, pv: f.pageViewsTotal }));
  const fuente = (n) => fuentes.find((f) => f.fuente.toLowerCase() === n.toLowerCase()) || { uu: 0, pv: 0 };
  const kpis = (resp) => ({ uu: total(resp, "uniqueUsers"), pv: total(resp, "pageViewsTotal") });
  const mes = (resp) => {
    const uu = serie(resp, "uniqueUsers"), pv = serie(resp, "pageViewsTotal"), uu0 = serie(resp, "uniqueUsers", true), pv0 = serie(resp, "pageViewsTotal", true);
    return {
      uu: total(resp, "uniqueUsers"), pv: total(resp, "pageViewsTotal"), uu_2025: totalComparado(resp, "uniqueUsers"), pv_2025: totalComparado(resp, "pageViewsTotal"),
      dias: uu.map((p, i) => ({ dia: p.label.slice(0, 10), uu: p.value, pv: pv[i]?.value, uu_2025: uu0[i]?.value, pv_2025: pv0[i]?.value })),
    };
  };
  return {
    fecha, generado: new Date().toISOString(), hace1a: sumar(fecha, -364), trends_horas: trendsHoras, ...(trends_error ? { trends_error } : {}), ...(trends_x ? { trends_x, trends_x_fuente } : {}), ...(trends_x_error ? { trends_x_error } : {}),
    ayer: { global: kpis(r.ayer_global), es: kpis(r.ayer_es), hace1a: { global: kpis(r.yoy_global), es: kpis(r.yoy_es) } },
    horas_es: serie(r.ayer_es, "uniqueUsers").map((p) => ({ hora: p.label.slice(11, 13), uu: p.value })),
    horas_es_pv: serie(r.ayer_es, "pageViewsTotal").map((p) => ({ hora: p.label.slice(11, 13), pv: p.value })),
    fuentes, discover_es: fuente("Google Discover"), google_es: fuente("Google"), directo_es: fuente("direct"),
    mes: { es: mes(r.mes_es), global: mes(r.mes_global) },
    top: agrupar(top), directos: agrupar(directos), trends,
    _urls: { top: top.length, directos: directos.length },
  };
}

/** Resumen de un día para el índice del archivo. */
export function resumen(d) {
  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
  const A = d.ayer;
  return {
    fecha: d.fecha, generado: d.generado,
    uu_es: A.es.uu, pv_es: A.es.pv, uu_es_yoy: pct(A.es.uu, A.hace1a.es.uu), pv_es_yoy: pct(A.es.pv, A.hace1a.es.pv),
    uu_global: A.global.uu, pv_global: A.global.pv,
    noticia: d.top.find((x) => x.articulo)?.titulo || "", tendencias: d.trends.length,
  };
}
