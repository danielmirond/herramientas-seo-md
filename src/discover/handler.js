/**
 * Pestaña «Discover» (Herramientas del equipo SEO · MD): embebe la app de Discover
 * Analytics que está en Vercel, con las mismas pestañas y cabecera que el resto.
 *
 *   DISCOVER_URL   URL de la app en Vercel (p. ej. https://discover-md.vercel.app)
 *
 * Si la app no deja embeberse (X-Frame-Options / CSP frame-ancestors) se muestra el
 * enlace para abrirla aparte y cómo permitirlo en Vercel.
 */
import { CSS, tabs } from '../netlify/ui.js';

export const D = '/discover';
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function discoverPage({ url, ruta = '' }) {
  const src = url ? `${url.replace(/\/$/, '')}${ruta}` : null;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Discover · Herramientas del equipo SEO · Mundo Deportivo</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>${CSS}
.wrap{max-width:1400px}
.marco{border:1px solid var(--line);border-radius:6px;overflow:hidden;background:var(--panel)}
.marco iframe{display:block;width:100%;height:calc(100vh - 210px);min-height:640px;border:0}
.barra{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13.5px}.barra a.btn{margin-left:auto}
</style></head><body><div class="wrap">
<header>
  <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Discover</h1>
  ${tabs(D)}
</header>
${src ? `<div class="barra"><span class="muted">Discover Analytics</span><a class="btn" href="${h(src)}" target="_blank" rel="noopener">Abrir en una ventana ↗</a></div>
<div class="marco"><iframe src="${h(src)}" title="Discover Analytics" allow="clipboard-write; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
<p class="muted" style="margin:0;font-size:13px">¿Sale en blanco o con un error de conexión rechazada? La app de Vercel no permite embeberse: hay que añadir <code>Content-Security-Policy: frame-ancestors 'self' https://informe-diario-md.netlify.app</code> en sus cabeceras (ver guía). Mientras tanto, usa «Abrir en una ventana».</p>`
    : '<p class="aviso err">Falta la variable de entorno <code>DISCOVER_URL</code> con la dirección de la app de Discover Analytics en Vercel.</p>'}
</div></body></html>`;
}

export function handle(req) {
  const u = new URL(req.url);
  // /discover/lo-que-sea abre esa ruta dentro de la app embebida
  const ruta = u.pathname.replace(/^\/discover\/?/, '') ? `/${u.pathname.replace(/^\/discover\/?/, '')}${u.search}` : '';
  return new Response(discoverPage({ url: process.env.DISCOVER_URL, ruta }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
