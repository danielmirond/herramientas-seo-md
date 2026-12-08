// Top de un periodo de varios días (p. ej. el fin de semana) en una sola consulta a Marfeel:
// los usuarios únicos son únicos del periodo, no la suma de cada día.
// Uso: node finde.mjs 2026-11-27 2026-11-29   → ../finde-<ini>_<fin>.txt y data/finde-<ini>_<fin>/
import fs from "node:fs/promises";
import path from "node:path";
import { ejecutar, ESPANA, desglose } from "./lib/marfeel.mjs";
import { titulos } from "./lib/titulos.mjs";

const [ini, fin] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(ini || "") || !/^\d{4}-\d{2}-\d{2}$/.test(fin || "")) { console.error("Uso: node finde.mjs AAAA-MM-DD AAAA-MM-DD"); process.exit(1); }
const dir = path.join("data", `finde-${ini}_${fin}`);
const rango = { range: { start: ini, end: fin } };
const M = ["pageViewsTotal", "uniqueUsers"];
const r = await ejecutar({
  top: { dates: rango, granularity: "daily", filters: [ESPANA], groupBy: ["url"], metrics: M, limit: 150 },
  directos: { dates: rango, granularity: "daily", filters: [ESPANA, { filter: "url", op: "like", value: ["directo"] }], groupBy: ["url"], metrics: M, limit: 50 },
}, dir, (id, i, n) => console.log(`  [${i}/${n}] ${id}`));

const idDe = (u) => (u.match(/\/\d{8}\/(\d+)\//) || [])[1];
const esArticulo = (u) => /\/\d{8}\/\d+\//.test(u);
const esDirecto = (u) => /(^|[^a-z])directo([^a-z]|$)/.test(u.toLowerCase());
const sub = (u) => { const h = (u.match(/^https?:\/\/([^/]+)/) || [])[1] || ""; return h.endsWith(".mundodeportivo.com") && h !== "www.mundodeportivo.com" ? h.split(".")[0] : null; };
const fila = (f) => ({ url: f.name, pv: f.pageViewsTotal, uu: f.uniqueUsers });
const top = desglose(r.top, M).map(fila), dirs = desglose(r.directos, M).map(fila);
const tit = await titulos([...top, ...dirs].map((x) => x.url));
for (const x of [...top, ...dirs]) Object.assign(x, tit.get(x.url));
function agrupar(lista) {
  const g = new Map();
  for (const x of lista) { const k = idDe(x.url) || x.url; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
  return [...g.values()].map((v) => { v.sort((a, b) => b.uu - a.uu); return { ...v[0], pv: v.reduce((s, x) => s + x.pv, 0), uu: v.reduce((s, x) => s + x.uu, 0), n: v.length }; });
}
const fuera = new Set((JSON.parse(await fs.readFile("excluir.json", "utf8")).directos || []).map((x) => String(x.id ?? x)));
const esUnDirecto = (x) => esDirecto(x.url) && !fuera.has(idDe(x.url));
const limpio = (x) => (x.titulo && !/^https?:/i.test(x.titulo) ? x.titulo : x.url).replace(/\s+/g, " ").trim();
// Noticias: artículos y servicios de subdominio (loterías…), sin directos. Directos: «directo» como palabra del slug, sin exclusiones.
// Como en el informe diario: de cada subdominio, la página con más usuarios y un nombre legible.
const SUBS = { nacionalloteria: "Lotería Nacional", primitivacomprobar: "Primitiva" };
const DIAS = { lunes: "lunes", martes: "martes", miercoles: "miércoles", jueves: "jueves", viernes: "viernes", sabado: "sábado", domingo: "domingo" };
const nombreSub = (x, s) => { const ruta = x.url.replace(/^https?:\/\/[^/]+\/?/, "").toLowerCase(); const d = Object.keys(DIAS).find((k) => ruta.includes(k)); return SUBS[s] ? `${SUBS[s]}${d ? ` del ${DIAS[d]}` : ""}: comprobar resultados` : limpio(x); };
const servicios = Object.values(top.filter((x) => sub(x.url)).reduce((m, x) => { const s = sub(x.url); if (!m[s] || x.uu > m[s].uu) m[s] = x; return m; }, {}))
  .map((x) => ({ ...x, titulo: nombreSub(x, sub(x.url)) }));
const noticias = [...agrupar(top.filter((x) => esArticulo(x.url))).filter((x) => !esUnDirecto(x)), ...servicios].sort((a, b) => b.uu - a.uu);
const directos = agrupar(dirs.filter(esUnDirecto)).sort((a, b) => b.uu - a.uu);
const nf = new Intl.NumberFormat("es-ES");
const linea = (x, i) => `${i + 1}. ${limpio(x)} (${nf.format(x.uu)} UU · ${nf.format(x.pv)} PV)`;
const txt = `LO MÁS VISTO DEL FIN DE SEMANA EN ESPAÑA (${ini} a ${fin}, por usuarios únicos)
${noticias.slice(0, 10).map(linea).join("\n")}

DIRECTOS CON MÁS TRÁFICO DEL FIN DE SEMANA
${directos.slice(0, 10).map(linea).join("\n")}
`;
await fs.writeFile(path.join(dir, "finde.json"), JSON.stringify({ ini, fin, noticias: noticias.slice(0, 30), directos: directos.slice(0, 30) }, null, 1));
await fs.writeFile(path.join("..", `finde-${ini}_${fin}-top.txt`), txt);
console.log(txt);
