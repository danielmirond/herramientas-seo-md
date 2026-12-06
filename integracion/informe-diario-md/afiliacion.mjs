/**
 * Sección «Afiliación» para el Informe diario de audiencia de MD.
 *
 * Copia este fichero en el repo del informe (p. ej. netlify/functions/lib/afiliacion.mjs)
 * y define en Netlify:
 *   AFILIACION_URL    URL base del monitor de afiliación (p. ej. https://alertas-afiliacion.midominio.com)
 *   AFILIACION_TOKEN  el mismo valor que INFORME_TOKEN en el monitor
 *
 * Nunca rompe el informe: si el monitor no responde, devuelve null y el informe sale sin la sección.
 */
export async function obtenerAfiliacion(fecha, {
  url = process.env.AFILIACION_URL,
  token = process.env.AFILIACION_TOKEN,
  timeoutMs = 8000,
} = {}) {
  if (!url || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/informe-diario/${fecha}`, {
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: ctrl.signal,
    });
    if (!res.ok) { console.warn(`[afiliacion] HTTP ${res.status}`); return null; }
    const j = await res.json();
    // { datos, html, md, txt, datos_txt }
    return j && typeof j.html === 'string' ? j : null;
  } catch (e) {
    console.warn(`[afiliacion] ${e.name === 'AbortError' ? 'timeout' : e.message}`);
    return null;
  } finally {
    clearTimeout(t);
  }
}
