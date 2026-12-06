/**
 * Acceso con usuario y contraseña (Basic Auth) para el sitio independiente de Netlify.
 * Con HERRAMIENTAS_USER y HERRAMIENTAS_PASS definidos, pide credenciales; si no, queda abierto.
 * (Dentro del Informe diario no hace falta: allí ya protege el propio sitio.)
 */
import { timingSafeEqual } from 'node:crypto';

const igual = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export function sinAcceso(req, env = process.env) {
  const user = env.HERRAMIENTAS_USER; const pass = env.HERRAMIENTAS_PASS;
  if (!user || !pass) return null;
  const [tipo, valor] = (req.headers.get('authorization') || '').split(' ');
  if (tipo === 'Basic' && valor) {
    const [u, ...p] = Buffer.from(valor, 'base64').toString().split(':');
    if (igual(u, user) && igual(p.join(':'), pass)) return null;
  }
  return new Response('Acceso restringido', { status: 401, headers: { 'www-authenticate': 'Basic realm="Herramientas SEO MD", charset="UTF-8"', 'content-type': 'text/plain; charset=utf-8' } });
}

/** Envuelve un handler (req) => Response con la comprobación de acceso. */
export const protegido = (handle) => (req, ctx) => sinAcceso(req) || handle(req, ctx);
