// Genera el informe diario a partir de data/<fecha>/datos.json:
//   informes/informe-<fecha>.html         página completa (abrir en local, adjuntar por correo)
//   informes/artefacto-<fecha>.html       misma página sin <html>/<head>/<body>, para publicarla como artefacto
//   informes/informe-<fecha>.md           resumen en texto para pegar en correo / Teams
//   informes/informe-<fecha>-correo.txt   extracto en texto plano para el cuerpo de un correo
//   informes/informe-<fecha>-datos.txt    informe cantado, en el formato de la redacción
// Uso: node render.mjs [AAAA-MM-DD]
// El render en sí está en lib/informe.mjs (lo comparte la web de Netlify).
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { render } from "./lib/informe.mjs";

// Los informes salen en ~/Desktop/informes, o en INFORMES_DIR si se define (el generador vive en el hub, no en esa carpeta).
const SALIDA = process.env.INFORMES_DIR || path.join(os.homedir(), "Desktop", "informes");
const fecha = process.argv[2] || (await fs.readdir("data")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop();
const datos = JSON.parse(await fs.readFile(path.join("data", fecha, "datos.json"), "utf8"));
// Exclusiones manuales de Directos (excluir.json): piezas con «directo» en la URL que no son un directo.
const exclusiones = await fs.readFile("excluir.json", "utf8").then(JSON.parse).catch(() => ({}));
const { html, artefacto, md, correo, claves } = render(datos, exclusiones);

await fs.mkdir(SALIDA, { recursive: true });
await fs.writeFile(path.join(SALIDA, `artefacto-${fecha}.html`), artefacto);
await fs.writeFile(path.join(SALIDA, `informe-${fecha}.html`), html);
await fs.writeFile(path.join(SALIDA, `informe-${fecha}.md`), md);
await fs.writeFile(path.join(SALIDA, `informe-${fecha}-correo.txt`), correo);
await fs.writeFile(path.join(SALIDA, `informe-${fecha}-datos.txt`), claves);
console.log(`Informe ${fecha}: ${SALIDA}/informe-${fecha}.{html,md} · artefacto-${fecha}.html · informe-${fecha}-correo.txt · informe-${fecha}-datos.txt`);
