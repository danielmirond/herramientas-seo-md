// Acceso a la web: autenticación básica con las claves del hub de herramientas (PANEL_USER / PANEL_PASS, las mismas
// que el panel de afiliación; se admiten BASIC_AUTH_USER / BASIC_AUTH_PASS por compatibilidad). Mismo «realm» en todas
// las herramientas, así el navegador reutiliza el usuario y la contraseña al pasar de una a otra.
// Sin las variables no pasa nadie: mejor cerrado que público por olvido. Los datos son internos de MD.
import { timingSafeEqual } from "node:crypto";

const igual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const esperada = () => {
  const u = process.env.PANEL_USER || process.env.BASIC_AUTH_USER;
  const p = process.env.PANEL_PASS || process.env.BASIC_AUTH_PASS;
  return u && p ? "Basic " + Buffer.from(`${u}:${p}`).toString("base64") : null;
};

export const autorizado = (req) => { const e = esperada(); return !!e && igual(req.headers.get("authorization") || "", e); };

/** Cabecera para las llamadas internas (función programada o API → función en segundo plano). */
export const cabeceraInterna = () => ({ authorization: esperada() || "" });

export const denegado = () => new Response("Acceso restringido", {
  status: 401,
  headers: { "www-authenticate": 'Basic realm="Herramientas SEO MD", charset="UTF-8"', "x-robots-tag": "noindex" },
});
