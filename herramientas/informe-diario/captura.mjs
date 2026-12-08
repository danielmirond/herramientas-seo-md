// Captura los datos del informe diario (Marfeel + títulos + Google Trends) y los deja en data/<fecha>/datos.json.
// Uso: node captura.mjs [AAAA-MM-DD]   (por defecto, ayer en hora de Madrid)
// La captura en sí está en lib/captura.mjs (la comparte la función en segundo plano de Netlify).
import fs from "node:fs/promises";
import path from "node:path";
import { capturar, ayerMadrid } from "./lib/captura.mjs";

const fecha = process.argv[2] || ayerMadrid();
const dir = path.join("data", fecha);

console.log(`Informe del ${fecha} · consultas Marfeel (1/min)…`);
const datos = await capturar(fecha, {
  cacheMarfeel: dir, // una respuesta JSON por consulta: si se corta, al relanzar solo se piden las que falten
  paso: (texto, i, n) => console.log(i ? `  [${i}/${n}] ${texto.replace("Marfeel: ", "")}` : `${texto}…`),
});
if (datos.trends_error) console.error("Trends:", datos.trends_error);
await fs.mkdir(dir, { recursive: true });
await fs.writeFile(path.join(dir, "datos.json"), JSON.stringify(datos, null, 1));
console.log(`Listo: ${path.join(dir, "datos.json")} · ${datos.top.length} piezas (${datos._urls.top} URL), ${datos.directos.length} directos (${datos._urls.directos} URL), ${datos.trends.length} tendencias`);
