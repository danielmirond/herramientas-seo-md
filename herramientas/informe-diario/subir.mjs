// Sube a la web los informes capturados en local (data/<fecha>/datos.json) para que aparezcan en el archivo.
// Uso: node subir.mjs <URL del hub> [AAAA-MM-DD ...]     (sin fechas, sube todos los días que haya en data/)
// Acceso: PANEL_USER y PANEL_PASS del entorno (las claves del hub). La herramienta cuelga de <hub>/informe-diario/.
import fs from "node:fs/promises";
import path from "node:path";

const [url, ...pedidas] = process.argv.slice(2);
const u = process.env.PANEL_USER || process.env.BASIC_AUTH_USER, p = process.env.PANEL_PASS || process.env.BASIC_AUTH_PASS;
if (!url || !u || !p) { console.error("Uso: PANEL_USER=… PANEL_PASS=… node subir.mjs <URL del hub> [fechas]"); process.exit(1); }
const destino = url.replace(/\/+$/, "").replace(/\/informe-diario$/, "") + "/informe-diario/api/importar";
const fechas = pedidas.length ? pedidas : (await fs.readdir("data")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
const authorization = "Basic " + Buffer.from(`${u}:${p}`).toString("base64");

for (const f of fechas) {
  const cuerpo = await fs.readFile(path.join("data", f, "datos.json"), "utf8").catch(() => null);
  if (!cuerpo) { console.log(`${f}: sin datos.json, se salta`); continue; }
  const res = await fetch(destino, { method: "POST", headers: { "content-type": "application/json", authorization }, body: cuerpo });
  console.log(`${f}: ${res.status} ${(await res.text()).slice(0, 120)}`);
}
