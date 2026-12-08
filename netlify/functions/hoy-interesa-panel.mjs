// Hoy interesa: propuesta de entradas para el módulo de la cabecera de MD, montado en /hoy-interesa.
//   GET /hoy-interesa/                         página
//   GET /hoy-interesa/api/propuesta?horas=12   propuesta (JSON); se guarda 10 min en Blobs por ventana; &refrescar=1 la rehace
//   GET /hoy-interesa/api/propuesta.md         la misma propuesta en Markdown
// Acceso: las claves del hub (PANEL_USER / PANEL_PASS). Las rutas llegan por los redirects de netlify.toml.
import { getStore } from "@netlify/blobs";
import { autorizado, denegado } from "../../herramientas/comun/acceso.mjs";
import { propuesta, markdownPropuesta } from "../../herramientas/hoy-interesa/lib/propuesta.mjs";
import { pagina } from "../../herramientas/hoy-interesa/lib/pagina.mjs";

const BASE = "/hoy-interesa";
const CACHE_MIN = 10;
const HORAS = new Set([4, 12, 24, 48]);
const CAB = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...CAB, "content-type": "application/json; charset=utf-8" } });
const texto = (t, tipo = "text/plain") => new Response(t, { headers: { ...CAB, "content-type": `${tipo}; charset=utf-8` } });

// Caché en Blobs (store «hoy-interesa»); si Blobs no está disponible (p. ej. fuera de Netlify), se recalcula siempre.
const almacen = () => { try { return getStore({ name: "hoy-interesa", consistency: "strong" }); } catch { return null; } };
async function propuestaCacheada(horas, refrescar) {
  const store = almacen(), clave = `propuesta-${horas}`;
  if (store && !refrescar) {
    const guardada = await store.get(clave, { type: "json" }).catch(() => null);
    if (guardada && Date.now() - Date.parse(guardada.generado) < CACHE_MIN * 60_000) return { ...guardada, cache: true };
  }
  const p = await propuesta({ horas });
  if (store) await store.setJSON(clave, p).catch(() => {});
  return p;
}

export default async (req) => {
  if (!autorizado(req)) return denegado();
  const url = new URL(req.url);
  const ruta = url.pathname.replace(/\/+$/, "").replace(new RegExp(`^${BASE}`), "") || "/";
  if (req.method !== "GET") return new Response("No encontrado", { status: 404, headers: CAB });
  if (ruta === "/") return texto(pagina(BASE), "text/html");
  const m = ruta.match(/^\/api\/propuesta(\.md)?$/);
  if (m) {
    const horas = Number(url.searchParams.get("horas")) || 12;
    if (!HORAS.has(horas)) return json({ error: "horas debe ser 4, 12, 24 o 48" }, 400);
    try {
      const p = await propuestaCacheada(horas, url.searchParams.has("refrescar"));
      return m[1] ? texto(markdownPropuesta(p), "text/markdown") : json(p);
    } catch (e) { return json({ error: String(e?.message || e).slice(0, 300) }, 502); }
  }
  return new Response("No encontrado", { status: 404, headers: CAB });
};
