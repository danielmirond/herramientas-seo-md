// Recalcula la marca «MD en top» de las tendencias sobre un datos.json ya capturado (sin volver a consultar nada).
// Uso: node recobertura.mjs AAAA-MM-DD
import fs from "node:fs/promises";
import path from "node:path";
import { cobertura } from "./lib/cobertura.mjs";

const fecha = process.argv[2];
if (!fecha) throw new Error("Uso: node recobertura.mjs AAAA-MM-DD");
const file = path.join("data", fecha, "datos.json");
const d = JSON.parse(await fs.readFile(file, "utf8"));
const cubierta = cobertura([...d.top, ...d.directos].flatMap((x) => (x.urls?.length ? x.urls : [x]).map((u) => u.url)));
const antes = d.trends.filter((t) => t.cubierta).map((t) => t.termino);
for (const t of d.trends) t.cubierta = cubierta(t);
const ahora = d.trends.filter((t) => t.cubierta).map((t) => t.termino);
await fs.writeFile(file, JSON.stringify(d, null, 1));
console.log(`${fecha}: ${antes.length} → ${ahora.length} tendencias con pieza de MD`);
console.log("  quitadas:", antes.filter((t) => !ahora.includes(t)).join(" · ") || "ninguna");
console.log("  añadidas:", ahora.filter((t) => !antes.includes(t)).join(" · ") || "ninguna");
