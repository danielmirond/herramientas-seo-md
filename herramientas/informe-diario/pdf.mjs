// Imprime informes/informe-<fecha>.html a PDF con Chrome sin cabeza (playwright-core de ~/seo-optimizer, canal Chrome).
// Uso: node pdf.mjs [AAAA-MM-DD]
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { CSS_IMPRESION } from "./lib/impresion.mjs";

const SALIDA = process.env.INFORMES_DIR || path.join(os.homedir(), "Desktop", "informes"); // misma carpeta que render.mjs
const fecha = process.argv[2] || (await fs.readdir(SALIDA)).map((f) => f.match(/^informe-(\d{4}-\d{2}-\d{2})\.html$/)?.[1]).filter(Boolean).sort().pop();
const html = path.resolve(SALIDA, `informe-${fecha}.html`);
const pdf = path.resolve(SALIDA, `informe-${fecha}.pdf`);
const require = createRequire(path.join(process.env.HOME || "", "seo-optimizer", "package.json"));
const { chromium } = require("playwright-core");
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await (await b.newContext({ colorScheme: "light", viewport: { width: 1100, height: 1400 } })).newPage();
await p.goto("file://" + html, { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
// En papel: sin sombras de hover, columnas que no se corten y tablas que no partan filas.
await p.addStyleTag({ content: CSS_IMPRESION });
await p.pdf({ path: pdf, format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: `<div style="width:100%;font-size:8px;color:#777;padding:0 11mm;display:flex;justify-content:space-between;font-family:sans-serif"><span>Informe diario de audiencia · Mundo Deportivo · ${fecha}</span><span><span class="pageNumber"></span>/<span class="totalPages"></span></span></div>` });
await b.close();
const kb = Math.round((await fs.stat(pdf)).size / 1024);
console.log(`PDF: ${pdf} (${kb} KB)`);
