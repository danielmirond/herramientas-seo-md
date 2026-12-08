// Texto del fin de semana en el formato de correo de la redacción (como informe-<fecha>-datos.txt):
// cifras de cada día por separado + lo más visto y TOP-10 directos del periodo completo (finde.mjs).
// Los directos van con el titular completo (Daniel lo pidió así el 30-nov), no con el nombre corto del texto diario.
// Uso: node finde-texto.mjs 2026-11-27 2026-11-29 [ids de directos a sumar separados por comas]
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const [ini, fin, unir = ""] = process.argv.slice(2);
const SALIDA = process.env.INFORMES_DIR || path.join(os.homedir(), "Desktop", "informes");
const sumar = (iso, d) => { const x = new Date(iso + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const dias = []; for (let d = ini; d <= fin; d = sumar(d, 1)) dias.push(d);
const nf = new Intl.NumberFormat("es-ES");
const fino = (x) => nf.format(x >= 1e4 ? Math.round(x / 500) * 500 : Math.round(x / 100) * 100).replace(/^(\d)(\d{3})$/, "$1.$2");
const nombreDirecto = (tit) => {
  const nombre = tit.split(/ \| |,? en directo|: /)[0].replace(/,? hoy$/, "").trim();
  const tras = tit.includes(" | ") ? tit.split(" | ").pop().split(":")[0].replace(/,? en (vivo|directo)$/, "").replace(/^(sigue|[úu]ltima hora de)( la| el)? /i, "").trim() : "";
  const comp = tras && tras.length <= 45 && !/^(resumen|goles|resultado|as[ií] )/i.test(tras) ? ` (${tras})` : "";
  return nombre + comp;
};
const idDe = (u) => (u.match(/\/\d{8}\/(\d+)\//) || [])[1];
// Cifras de cada día: el bloque del texto diario desde la fecha hasta «Lo más visto».
const bloques = [];
for (const d of dias) {
  const t = await fs.readFile(path.join(SALIDA, `informe-${d}-datos.txt`), "utf8");
  const ls = t.split("\n"); const i = ls.findIndex((l) => /^(LUNES|MARTES|MIÉRCOLES|JUEVES|VIERNES|SÁBADO|DOMINGO) /.test(l)); const j = ls.findIndex((l, k) => k > i && /^Lo más visto/.test(l));
  if (i < 0 || j < 0) throw new Error(`Sin cifras en informe-${d}-datos.txt`);
  bloques.push(ls.slice(i, j).join("\n").trim());
}
const F = JSON.parse(await fs.readFile(path.join("data", `finde-${ini}_${fin}`, "finde.json"), "utf8"));
const fuera = new Set((JSON.parse(await fs.readFile("excluir.json", "utf8")).directos || []).map((x) => String(x.id ?? x)));
let dirs = F.directos.filter((x) => !fuera.has(idDe(x.url)));
const ids = new Set(unir.split(",").filter(Boolean));
if (ids.size) {
  const g = dirs.filter((x) => ids.has(idDe(x.url)));
  if (g.length > 1) { const m = { ...g.sort((a, b) => b.uu - a.uu)[0] }; m.uu = g.reduce((s, x) => s + x.uu, 0); m.pv = g.reduce((s, x) => s + x.pv, 0); m.sumadas = g.length; dirs = [...dirs.filter((x) => !ids.has(idDe(x.url))), m]; }
}
dirs.sort((a, b) => b.uu - a.uu);
const txt = `Buenas,
${bloques.join("\n\n")}

Lo más visto del fin de semana

${F.noticias.slice(0, 10).map((x, i) => `${i + 1}. [${x.titulo}](${x.url}) ${fino(x.uu)} u | ${fino(x.pv)} pv`).join("\n")}

TOP-10 directos del fin de semana

${dirs.slice(0, 10).map((x, i) => `${i + 1}. ${x.titulo.replace(/\s+/g, " ").trim()}${x.sumadas ? ` (${x.sumadas} URL sumadas)` : ""} ${fino(x.uu)} u | ${fino(x.pv)} pv`).join("\n")}
`;
const destino = path.join(SALIDA, `finde-${ini}_${fin.slice(8)}.txt`);
await fs.writeFile(destino, txt);
const tam = (await fs.stat(destino)).size;
if (tam < 200) throw new Error(`El texto ha salido vacío (${tam} bytes)`);
console.log(txt + `\n→ ${destino} (${tam} bytes)`);
