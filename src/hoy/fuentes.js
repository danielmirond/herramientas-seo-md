/**
 * Fuentes de «Hoy interesa»: Google Trends, Search Console, Marfeel y la pauta de directos.
 * Cada lector devuelve { items, error } y nunca lanza: si una fuente falla, el resto sigue.
 *
 * Variables de entorno:
 *   HOY_TRENDS_GEO          país de Google Trends (ES)
 *   GSC_SERVICE_ACCOUNT     JSON de la cuenta de servicio con acceso de lectura a la propiedad
 *   GSC_SITE                propiedad de Search Console (sc-domain:mundodeportivo.com)
 *   MARFEEL_ENDPOINT        endpoint JSON con lo más visto ahora (Compass / Data API)
 *   MARFEEL_HEADERS         cabeceras en JSON, p. ej. {"Authorization":"Bearer …"}
 *   MARFEEL_ITEMS_PATH, MARFEEL_URL_FIELD, MARFEEL_TITLE_FIELD, MARFEEL_PV_FIELD  rutas de los campos
 *   HOY_SITEMAPS            sitemaps de noticias de MD (por comas). Si no, los «Sitemap:» con «news» del robots.txt
 *   X_BEARER_TOKEN          token de la API de X (tendencias por ubicación: GET /2/trends/by/woeid/:id)
 *   X_WOEID                 ubicación de las tendencias (España: 23424950)
 *   X_TRENDS_URL            alternativa: endpoint JSON propio o de un proveedor con las tendencias de X
 *   X_TRENDS_HEADERS, X_ITEMS_PATH, X_NAME_FIELD, X_COUNT_FIELD  cabeceras y rutas de los campos
 */
import crypto from 'node:crypto';

const UA = 'MD-HerramientasSEO/1.0 (+audiencias)';
const pick = (obj, path) => (path ? path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj) : obj);
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`)); return m ? decode(m[1].trim()) : ''; };
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

/* ------------------------------- Google Trends ------------------------------- */

export function parseTrendsRss(xml) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    titulo: tag(it, 'title'),
    trafico: Number(tag(it, 'ht:approx_traffic').replace(/[^0-9]/g, '')) || 0,
    fecha: tag(it, 'pubDate'),
    noticias: [...it.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].map(([, n]) => ({
      titulo: tag(n, 'ht:news_item_title'), fuente: tag(n, 'ht:news_item_source'), url: tag(n, 'ht:news_item_url'),
    })),
  })).filter((t) => t.titulo);
}

export async function leerTrends({ geo = process.env.HOY_TRENDS_GEO || 'ES', fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { items: [], error: `Google Trends: HTTP ${res.status}` };
    return { items: parseTrendsRss(await res.text()), error: null };
  } catch (e) { return { items: [], error: `Google Trends: ${e.message}` }; }
}

/* ------------------------------- Search Console ------------------------------ */

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

const tokens = new Map();
async function tokenGoogle(sa, fetchImpl) {
  const c = tokens.get(sa.client_email);
  if (c && c.exp > Date.now() + 60e3) return c.token;
  const t = await pedirToken(sa, fetchImpl);
  tokens.set(sa.client_email, { token: t, exp: Date.now() + 3300e3 });
  return t;
}

/** Consulta genérica a la API de Search Console (searchAnalytics.query). */
export async function consultaSC({ startDate, endDate, dimensions = ['query'], rowLimit = 1000, type = 'web', sa = process.env.GSC_SERVICE_ACCOUNT, site = process.env.GSC_SITE, fetchImpl = fetch }) {
  if (!sa || !site) throw new Error('Falta GSC_SERVICE_ACCOUNT / GSC_SITE');
  const cuenta = typeof sa === 'string' ? JSON.parse(sa) : sa;
  const token = await tokenGoogle(cuenta, fetchImpl);
  const r = await fetchImpl(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, dimensions, type, dataState: 'all', rowLimit }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
  return j.rows || [];
}

async function pedirToken(sa, fetchImpl) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const firma = crypto.createSign('RSA-SHA256').update(`${head}.${claims}`).sign(sa.private_key);
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(firma)}` }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`token: ${j.error_description || j.error || res.status}`);
  return j.access_token;
}

/**
 * Consultas que suben: clics de hoy y ayer (datos frescos) frente a la media diaria de los
 * 7 días anteriores. Devuelve [{consulta, clics, previo, crecimiento, url}].
 */
export async function leerSearchConsole({ hoy, sa = process.env.GSC_SERVICE_ACCOUNT, site = process.env.GSC_SITE, fetchImpl = fetch } = {}) {
  if (!sa || !site) return { items: [], error: null, desactivada: 'Falta GSC_SERVICE_ACCOUNT / GSC_SITE' };
  try {
    const cuenta = typeof sa === 'string' ? JSON.parse(sa) : sa;
    const token = await tokenGoogle(cuenta, fetchImpl);
    const dia = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    const q = async (startDate, endDate, dimensions = ['query']) => {
      const r = await fetchImpl(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ startDate, endDate, dimensions, type: 'web', dataState: 'all', rowLimit: 500 }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
      return j.rows || [];
    };
    const [ahora, antes, paginas] = await Promise.all([q(dia(-1), hoy), q(dia(-8), dia(-2)), q(dia(-1), hoy, ['query', 'page'])]);
    const previo = new Map(antes.map((r) => [r.keys[0], r.clicks / 7]));
    const urlDe = new Map();
    for (const r of paginas) if (!urlDe.has(r.keys[0])) urlDe.set(r.keys[0], r.keys[1]);
    const items = ahora.map((r) => {
      const consulta = r.keys[0]; const clics = r.clicks / 2; const p = previo.get(consulta) || 0;
      return { consulta, clics: Math.round(clics), previo: Math.round(p), crecimiento: p ? clics / p : null, url: urlDe.get(consulta) || null };
    }).filter((x) => x.clics >= 20 && (x.crecimiento == null || x.crecimiento >= 1.5))
      .sort((a, b) => b.clics * (b.crecimiento || 3) - a.clics * (a.crecimiento || 3)).slice(0, 60);
    return { items, error: null };
  } catch (e) { return { items: [], error: `Search Console: ${e.message}` }; }
}

/* ----------------------------------- Marfeel ---------------------------------- */

export async function leerMarfeel({ env = process.env, fetchImpl = fetch } = {}) {
  if (!env.MARFEEL_ENDPOINT) return { items: [], error: null, desactivada: 'Falta MARFEEL_ENDPOINT' };
  try {
    const headers = { accept: 'application/json', 'user-agent': UA, ...(env.MARFEEL_HEADERS ? JSON.parse(env.MARFEEL_HEADERS) : {}) };
    const res = await fetchImpl(env.MARFEEL_ENDPOINT, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { items: [], error: `Marfeel: HTTP ${res.status}` };
    const arr = pick(await res.json(), env.MARFEEL_ITEMS_PATH || '');
    if (!Array.isArray(arr)) return { items: [], error: `Marfeel: «${env.MARFEEL_ITEMS_PATH}» no es una lista` };
    const items = arr.map((it) => ({
      url: String(pick(it, env.MARFEEL_URL_FIELD || 'url') || ''),
      titulo: String(pick(it, env.MARFEEL_TITLE_FIELD || 'title') || ''),
      pv: Number(pick(it, env.MARFEEL_PV_FIELD || 'pageViews')) || 0,
    })).filter((x) => x.url || x.titulo).sort((a, b) => b.pv - a.pv).slice(0, 40);
    return { items, error: null };
  } catch (e) { return { items: [], error: `Marfeel: ${e.message}` }; }
}

/* -------------------------------- Tendencias de X -------------------------------- */

/** «#BarçaCelta» → «Barça Celta»: separa hashtags para poder juntarlos con otras fuentes. */
export const textoHashtag = (t) => String(t).replace(/^#/, '').replace(/_/g, ' ').replace(/([a-zà-ÿ])([A-ZÀ-Þ])/g, '$1 $2').replace(/([a-zA-Zà-ÿ])(\d)/g, '$1 $2').trim();

export function parseTendenciasX(json, { itemsPath = '', nameField = '', countField = '' } = {}) {
  let arr = itemsPath ? pick(json, itemsPath) : (json?.data ?? json?.trends ?? json?.[0]?.trends ?? json);
  if (!Array.isArray(arr)) return [];
  return arr.map((t, i) => {
    const nombre = String((nameField ? pick(t, nameField) : (t.trend_name ?? t.name ?? t.trend ?? t.title)) ?? '').trim();
    const n = Number(countField ? pick(t, countField) : (t.tweet_count ?? t.tweet_volume ?? t.post_count ?? t.count)) || 0;
    return { nombre, texto: textoHashtag(nombre), posts: n, posicion: i + 1 };
  }).filter((t) => t.nombre).slice(0, 50);
}

/**
 * Tendencias de X en España. Dos formas:
 *  - API oficial de X con X_BEARER_TOKEN (requiere un plan de la API que incluya «trends»);
 *  - X_TRENDS_URL: cualquier endpoint JSON (proveedor externo o scraper propio).
 */
export async function leerX({ env = process.env, fetchImpl = fetch } = {}) {
  const url = env.X_TRENDS_URL || (env.X_BEARER_TOKEN ? `https://api.x.com/2/trends/by/woeid/${env.X_WOEID || '23424950'}?max_trends=50` : null);
  if (!url) return { items: [], error: null, desactivada: 'Falta X_BEARER_TOKEN o X_TRENDS_URL' };
  try {
    const headers = { accept: 'application/json', 'user-agent': UA, ...(env.X_TRENDS_URL ? (env.X_TRENDS_HEADERS ? JSON.parse(env.X_TRENDS_HEADERS) : {}) : { authorization: `Bearer ${env.X_BEARER_TOKEN}` }) };
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { items: [], error: `X: HTTP ${res.status}${res.status === 403 ? ' (¿el plan de la API incluye tendencias?)' : ''}` };
    return { items: parseTendenciasX(await res.json(), { itemsPath: env.X_ITEMS_PATH, nameField: env.X_NAME_FIELD, countField: env.X_COUNT_FIELD }), error: null };
  } catch (e) { return { items: [], error: `X: ${e.message}` }; }
}

/* --------------------------- Sitemap de noticias de MD --------------------------- */

const MD = 'https://www.mundodeportivo.com';
const tituloDeSlug = (u) => decodeURIComponent(String(u).split('?')[0].replace(/\/$/, '').split('/').pop() || '').replace(/\.html?$/, '').replace(/[-_]+/g, ' ').trim();

/** Piezas de un sitemap de noticias (o de un índice: devuelve sus hijos en `hijos`). */
export function parseSitemapNoticias(xml) {
  const x = String(xml);
  if (/<sitemapindex/i.test(x)) return { piezas: [], hijos: [...x.matchAll(/<sitemap>[\s\S]*?<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/g)].map((m) => decode(m[1].trim())) };
  const piezas = [...x.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, u]) => {
    const url = decode((u.match(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/) || [])[1]?.trim() || '');
    return {
      url,
      titulo: tag(u, 'news:title') || tag(u, 'image:title') || tituloDeSlug(url),
      fecha: tag(u, 'news:publication_date') || tag(u, 'lastmod') || null,
      claves: tag(u, 'news:keywords'),
    };
  }).filter((p) => p.url);
  return { piezas, hijos: [] };
}

/** Lo publicado por MD en las últimas `horas` según sus sitemaps de noticias. */
export async function leerSitemapMD({ env = process.env, fetchImpl = fetch, horas = 48, ahora = Date.now() } = {}) {
  try {
    const get = async (u) => { const r = await fetchImpl(u, { headers: { 'user-agent': UA, accept: 'application/xml,text/xml,text/plain' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.text(); };
    let urls = String(env.HOY_SITEMAPS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!urls.length) {
      const robots = await get(`${MD}/robots.txt`);
      const todos = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]);
      urls = todos.filter((u) => /news|noticias/i.test(u));
      if (!urls.length) return { items: [], error: 'Sitemap MD: no hay sitemap de noticias en robots.txt (configura HOY_SITEMAPS)' };
    }
    const piezas = []; const vistos = new Set();
    const leer = async (u, nivel) => {
      if (vistos.has(u) || nivel > 2) return; vistos.add(u);
      const { piezas: p, hijos } = parseSitemapNoticias(await get(u));
      piezas.push(...p);
      for (const h of hijos.slice(0, 4)) await leer(h, nivel + 1);
    };
    for (const u of urls.slice(0, 4)) await leer(u, 0);
    const desde = ahora - horas * 3600e3;
    const unicas = new Map();
    for (const p of piezas) { const t = Date.parse(p.fecha); if (!p.fecha || Number.isNaN(t) || t >= desde) unicas.set(p.url, p); }
    return { items: [...unicas.values()].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 1500), error: null };
  } catch (e) { return { items: [], error: `Sitemap MD: ${e.message}` }; }
}
