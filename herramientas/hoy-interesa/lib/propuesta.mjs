// Propuesta de entradas para «Hoy interesa»: tendencias de Google España (y de X) cruzadas con las piezas publicadas
// en MD y con lo que ya hay en el módulo. Devuelve un objeto serializable (lo pintan la web y la CLI).
import { trendsEspana } from "../../informe-diario/lib/trends.mjs";
import { tendenciasXConFuente } from "../../informe-diario/lib/trends-x.mjs";
import { piezasRecientes } from "./sitemap.mjs";
import { cabeceraActual, PORTADA } from "./cabecera.mjs";
import { emparejar, enCabecera, etiqueta } from "./emparejar.mjs";

/**
 * horas: ventana de Google Trends (4, 12, 24, 48). piezasHoras: antigüedad máxima de las piezas de MD a enlazar.
 * Las fuentes que fallen no tumban la propuesta: se anotan en `avisos`.
 */
export async function propuesta({ horas = 12, piezasHoras = 48, conX = true } = {}) {
  const avisos = [];
  const seguro = (p, nombre, vacio) => p.catch((e) => { avisos.push(`${nombre}: ${String(e?.message || e).slice(0, 160)}`); return vacio; });
  const [tendencias, piezas, x] = await Promise.all([
    seguro(trendsEspana("ES", horas), "Google Trends", []),
    seguro(piezasRecientes(piezasHoras), "Sitemap de MD", []),
    conX ? seguro(tendenciasXConFuente(horas), "Tendencias de X", { terminos: [] }) : { terminos: [] },
  ]);
  // El módulo se lee de la portada; si no lo trae, de las dos piezas más recientes (sale en todas las páginas).
  const cabecera = await seguro(cabeceraActual([PORTADA, ...piezas.slice(0, 2).map((p) => p.url)]), "Cabecera de MD", []);
  const ahora = Date.now();
  const google = emparejar(tendencias, piezas, { ahora }).map((t) => ({ ...t, en_cabecera: enCabecera(t, cabecera) }));
  const enX = emparejar((x.terminos || []).slice(0, 30).map((t) => ({ termino: t.termino, tuits: t.tuits, horas_arriba: t.horas })), piezas, { ahora })
    .map((t) => ({ ...t, en_cabecera: enCabecera(t, cabecera) }));
  // Entradas del módulo actual que no corresponden a ninguna tendencia de Google: siguen ahí por decisión de la redacción.
  const cubiertas = new Set(google.filter((t) => t.en_cabecera).map((t) => t.en_cabecera.url));
  return {
    generado: new Date(ahora).toISOString(), horas, piezas_horas: piezasHoras, piezas: piezas.length,
    google, x: enX, fuente_x: x.fuente || null,
    cabecera: cabecera.map((c) => ({ ...c, etiqueta: etiqueta(c.texto), en_tendencias: cubiertas.has(c.url) })),
    resumen: {
      tendencias: google.length,
      con_pieza: google.filter((t) => t.pieza).length,
      sin_pieza: google.filter((t) => !t.pieza).length,
      ya_en_cabecera: google.filter((t) => t.en_cabecera).length,
      propuestas: google.filter((t) => t.pieza && !t.en_cabecera).length,
    },
    avisos,
  };
}

/** Texto para pegar: una línea por entrada propuesta («Etiqueta → URL»). */
export function textoPropuesta(p, { max = 12 } = {}) {
  const lineas = p.google.filter((t) => t.pieza && !t.en_cabecera).slice(0, max).map((t) => `${t.etiqueta} → ${t.pieza.url}`);
  return lineas.join("\n");
}

/** Markdown de la propuesta (CLI). */
export function markdownPropuesta(p) {
  const hora = new Date(p.generado).toLocaleString("es-ES", { timeZone: "Europe/Madrid" });
  const fila = (t) => {
    const estado = t.en_cabecera ? `ya en módulo («${t.en_cabecera.texto}»)` : t.pieza ? "propuesta" : "sin pieza";
    return `| ${t.etiqueta} | ${t.trafico || (t.tuits ? t.tuits.toLocaleString("es-ES") + " tuits" : "–")} | ${t.categoria || "X"} | ${t.pieza ? `[${(t.pieza.titulo || t.pieza.url).slice(0, 70)}](${t.pieza.url})` : "—"} | ${estado} |`;
  };
  return [
    `# Hoy interesa · propuesta ${hora}`, "",
    `Tendencias de Google España (últimas ${p.horas} h): ${p.resumen.tendencias} · con pieza ${p.resumen.con_pieza} · ya en el módulo ${p.resumen.ya_en_cabecera} · propuestas nuevas ${p.resumen.propuestas} · sin pieza ${p.resumen.sin_pieza}`, "",
    "| Etiqueta | Volumen | Categoría | Pieza de MD | Estado |", "|---|---|---|---|---|",
    ...p.google.map(fila), "",
    p.x.length ? ["## Tendencias de X" + (p.fuente_x ? ` (${p.fuente_x})` : ""), "", "| Etiqueta | Tuits | | Pieza de MD | Estado |", "|---|---|---|---|---|", ...p.x.map(fila), ""].join("\n") : "",
    "## Ahora en el módulo", "", ...p.cabecera.map((c) => `- ${c.texto} → ${c.url}${c.en_tendencias ? "" : "  _(no es tendencia ahora)_"}`), "",
    p.avisos.length ? ["## Avisos", "", ...p.avisos.map((a) => `- ${a}`)].join("\n") : "",
  ].join("\n");
}
