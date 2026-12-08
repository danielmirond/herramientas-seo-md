// Títulos de los artículos: la Reporting API solo da la URL, así que se lee el headline del JSON-LD
// (o el og:title) de cada página, a ≤2 peticiones a la vez para no molestar al origen. Caché en .cache/titulos.json.
import fs from "node:fs/promises";
import path from "node:path";

const FILE = path.join(process.cwd(), ".cache", "titulos.json");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

// Los headline del JSON-LD y el og:title pueden traer entidades HTML («&#039;looks&#039;»): se decodifican.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", hellip: "…", ndash: "–", mdash: "—", iexcl: "¡", iquest: "¿" };
export const decodificar = (s) => typeof s !== "string" ? s : s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const limpio = (t) => (t ? { ...t, titulo: decodificar(t.titulo), autor: decodificar(t.autor) } : t);

const desdeSlug = (url) => {
  const slug = url.split("/").pop()?.replace(/\.html$/, "").replace(/-(dct|cmt|ext|pau|smd|dml)\b/g, "") || url;
  const t = slug.replace(/-/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : url;
};

async function titulo(url) {
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 10_000);
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: ctl.signal, redirect: "follow" });
    clearTimeout(to);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 400_000);
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      try {
        const j = JSON.parse(m[1]);
        const nodos = Array.isArray(j) ? j : j["@graph"] || [j];
        for (const n of nodos) if (n?.headline) return { titulo: String(n.headline).trim(), tipo: Array.isArray(n["@type"]) ? n["@type"][0] : n["@type"], autor: n.author?.name || (Array.isArray(n.author) ? n.author[0]?.name : undefined), publicado: n.datePublished };
      } catch {}
    }
    const og = html.match(/property="og:title"\s+content="([^"]+)"/) || html.match(/<title>([^<]+)<\/title>/);
    return og ? { titulo: og[1].replace(/\s*[|·-]\s*Mundo Deportivo\s*$/i, "").trim() } : null;
  } catch {
    return null;
  }
}

const enDisco = {
  leer: async () => { try { return JSON.parse(await fs.readFile(FILE, "utf8")); } catch { return {}; } },
  guardar: async (c) => { await fs.mkdir(path.dirname(FILE), { recursive: true }); await fs.writeFile(FILE, JSON.stringify(c)); },
};

/**
 * Devuelve Map url → {titulo, tipo, autor, publicado}. Lo que no se consigue sale con el título derivado del slug.
 * `almacen` = {leer() → objeto, guardar(objeto)}; por defecto .cache/titulos.json (en Netlify, un blob).
 */
export async function titulos(urls, concurrencia = 2, almacen = enDisco) {
  const cache = (await almacen.leer()) || {};
  const pendientes = [...new Set(urls)].filter((u) => !cache[u] && /\/\d{8}\/\d+\//.test(u));
  let i = 0;
  await Promise.all(Array.from({ length: concurrencia }, async () => {
    while (i < pendientes.length) {
      const u = pendientes[i++];
      const t = await titulo(u);
      if (t) cache[u] = t;
      await new Promise((r) => setTimeout(r, 400));
    }
  }));
  await almacen.guardar(cache);
  return new Map(urls.map((u) => [u, limpio(cache[u]) || { titulo: desdeSlug(u), tipo: undefined }]));
}
