// Informe diario de audiencia: página del archivo, informes renderizados al vuelo y API, montado en /informe-diario.
//   GET  /informe-diario/                         archivo + botón Generar
//   GET  /informe-diario/informe/<fecha>          informe completo (?imprimir=1 abre el diálogo de impresión → Guardar como PDF)
//   GET  /informe-diario/informe/<fecha>.md|.txt|.datos.txt|.json   Markdown · extracto de correo · informe cantado · datos brutos
//   GET  /informe-diario/api/informes             archivo, estado de la cola y días sin informe
//   POST /informe-diario/api/generar              {fecha, forzar}  → pone el día en cola
//   GET  /informe-diario/api/directos/<fecha>     directos del día con su marca de excluido
//   POST /informe-diario/api/excluir              {id, motivo, quitar}
//   POST /informe-diario/api/importar             datos.json capturado en local (subir.mjs)
// Acceso: las claves del hub (PANEL_USER / PANEL_PASS). Las rutas llegan por los redirects de netlify.toml.
import { autorizado, denegado } from "../../herramientas/informe-diario/lib/acceso.mjs";
import { archivo, huecos, estado, encolar, datosDe, importar, exclusiones, excluir, ayerMadrid } from "../../herramientas/informe-diario/lib/servicio.mjs";
import { render, directosDe } from "../../herramientas/informe-diario/lib/informe.mjs";
import { pagina, barraInforme } from "../../herramientas/informe-diario/lib/pagina.mjs";

const BASE = "/informe-diario";
const CAB = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...CAB, "content-type": "application/json; charset=utf-8" } });
const texto = (t, tipo = "text/plain") => new Response(t, { headers: { ...CAB, "content-type": `${tipo}; charset=utf-8` } });
const idDe = (u) => (u.match(/\/\d{8}\/(\d+)\//) || [])[1];

export default async (req) => {
  if (!autorizado(req)) return denegado();
  const url = new URL(req.url);
  // Ruta relativa a la herramienta: /informe-diario/api/x → /api/x ; /informe-diario → /
  const ruta = url.pathname.replace(/\/+$/, "").replace(new RegExp(`^${BASE}`), "") || "/";
  const origen = process.env.URL || url.origin;
  const cuerpo = async () => { try { return await req.json(); } catch { return {}; } };

  if (req.method === "GET") {
    if (ruta === "/") return texto(pagina(BASE), "text/html");

    if (ruta === "/api/informes") {
      const informes = await archivo();
      return json({ informes, estado: await estado(), faltan: huecos(informes), ayer: ayerMadrid() });
    }

    let m = ruta.match(/^\/informe\/(\d{4}-\d{2}-\d{2})(\.md|\.datos\.txt|\.txt|\.json)?$/);
    if (m) {
      const datos = await datosDe(m[1]);
      if (!datos) return new Response("No hay informe de ese día.", { status: 404, headers: CAB });
      if (m[2] === ".json") return json(datos);
      const r = render(datos, await exclusiones());
      if (m[2] === ".md") return texto(r.md, "text/markdown");
      if (m[2] === ".datos.txt") return texto(r.claves);
      if (m[2] === ".txt") return texto(r.correo);
      return texto(r.html.replace("<body>", "<body>" + barraInforme(m[1], url.searchParams.has("imprimir"), BASE)), "text/html");
    }

    m = ruta.match(/^\/api\/directos\/(\d{4}-\d{2}-\d{2})$/);
    if (m) {
      const datos = await datosDe(m[1]);
      if (!datos) return json({ error: "No hay informe de ese día." }, 404);
      const ex = await exclusiones();
      const manual = new Set(ex.directos.map((x) => String(x.id)));
      const dentro = new Set(directosDe(datos, ex).map((x) => x.url));
      // «auto»: fuera por la regla del slug («director» no es «directo»); no se puede volver a meter a mano.
      return json({ directos: datos.directos.slice(0, 20).map((x) => ({ id: idDe(x.url), titulo: x.titulo, url: x.url, pv: x.pv, excluido: !dentro.has(x.url), auto: !dentro.has(x.url) && !manual.has(idDe(x.url)) })) });
    }
  }

  // Solo JSON: un formulario de otra web no puede enviarlo sin preflight, así que nadie dispara acciones desde fuera.
  if (req.method === "POST" && (req.headers.get("content-type") || "").startsWith("application/json")) {
    if (ruta === "/api/generar") { const b = await cuerpo(); const r = await encolar(b.fecha, origen, { forzar: !!b.forzar }); return json(r, r.error ? 409 : 200); }
    if (ruta === "/api/excluir") { const b = await cuerpo(); const r = await excluir(b.id, b.motivo, !!b.quitar); return json(r, r.error ? 400 : 200); }
    if (ruta === "/api/importar") { const r = await importar(await cuerpo()); return json(r, r.error ? 400 : 200); }
  }

  return new Response("No encontrado", { status: 404, headers: CAB });
};
