// Cliente mínimo de la Marfeel Reporting API (Compass) para el informe diario.
// Límite de la API: 1 consulta/minuto → las consultas van en serie con 61 s de espera
// y cada resultado se guarda en data/<fecha>/<id>.json para no repetirla si el script se relanza.
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const API = "https://api.newsroom.bi/api";
const SITE_ID = Number(process.env.MARFEEL_SITE_ID) || 846; // Grup Godó - Mundo Deportivo
const CACHE = path.join(process.cwd(), ".cache");
export const ESPANA = { filter: "country", op: "eq", value: [2510769] };
export const SIN_SINGAPUR = { filter: "country", op: "neq", value: [1880251] };
export const SIN_BOOKMARK = { filter: "source", op: "neq", value: ["bookmark"] };

/** Credenciales: variables de entorno o, si faltan, el .env.local de ~/seo-optimizer (misma cuenta). */
function credenciales() {
  if (process.env.MARFEEL_EMAIL && process.env.MARFEEL_PASSWORD) return;
  const home = process.env.HOME || "";
  try {
    const req = createRequire(path.join(home, "seo-optimizer", "package.json"));
    req("@next/env").loadEnvConfig(path.join(home, "seo-optimizer"), true, { info() {}, error() {} });
  } catch {}
  if (!process.env.MARFEEL_EMAIL || !process.env.MARFEEL_PASSWORD) throw new Error("Faltan MARFEEL_EMAIL y MARFEEL_PASSWORD");
}

const siteDe = (jwt) => {
  try { return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString()).siteId; } catch { return undefined; }
};

// El token dura 14 días y Marfeel pide reutilizarlo en vez de iniciar sesión en cada ejecución. Se guarda en memoria,
// en .cache/ (local) y, si se indica con guardarTokenEn, en un almacén externo: en Netlify el disco es de solo lectura
// y sin almacén cada captura tendría que iniciar sesión (y un fallo puntual del inicio de sesión la tumbaría).
let enMemoria;
let almacenToken; // { leer(): {token, exp} | null, guardar({token, exp}) }
export function guardarTokenEn(almacen) { almacenToken = almacen; }
const FICHERO_TOKEN = path.join(CACHE, "marfeel-token.json");
const vale = (t) => t?.token && t.exp > Date.now() && siteDe(t.token) === SITE_ID;

export async function token({ renovar = false } = {}) {
  if (!renovar) {
    if (vale(enMemoria)) return enMemoria.token;
    for (const leer of [async () => JSON.parse(await fs.readFile(FICHERO_TOKEN, "utf8")), async () => almacenToken?.leer()]) {
      try { const t = await leer(); if (vale(t)) { enMemoria = { token: t.token, exp: t.exp }; return t.token; } } catch {}
    }
  }
  credenciales();
  const res = await fetch(`${API}/user/signin`, {
    method: "POST", headers: { "content-type": "application/json" },
    // Sin espacios a los lados: un espacio al final del correo (p. ej. copiado tal cual de un .env) da «Invalid user credentials».
    body: JSON.stringify({ email: process.env.MARFEEL_EMAIL.trim(), password: process.env.MARFEEL_PASSWORD.trim(), siteId: SITE_ID }),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.token) throw new Error(`Marfeel signin ${res.status}: ${JSON.stringify(json).slice(0, 120)}`);
  if (siteDe(json.token) !== SITE_ID) throw new Error(`El token es del site ${siteDe(json.token)}, no del ${SITE_ID}`);
  enMemoria = { token: json.token, exp: Date.now() + 13 * 86400e3 }; // dura 14 días
  try { await fs.mkdir(CACHE, { recursive: true }); await fs.writeFile(FICHERO_TOKEN, JSON.stringify(enMemoria)); } catch {}
  try { await almacenToken?.guardar(enMemoria); } catch {}
  return json.token;
}

export async function query(body) {
  const pedir = async (t) => fetch(`${API}/dashboard/query`, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` },
    body: JSON.stringify({ from: 0, limit: 50, groupBy: [], filters: [], order: { metric: body.metrics[0], sort: "DESC" }, ...body }),
  });
  let res = await pedir(await token());
  // Token guardado que Marfeel ya no acepta (revocado o caducado antes de tiempo): se renueva una vez.
  if (res.status === 401) res = await pedir(await token({ renovar: true }));
  if (res.status === 429) throw new Error("429: límite de 1 consulta por minuto");
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`Marfeel ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** Caché de respuestas en una carpeta del disco: un JSON por consulta. */
export function cacheEnDisco(dir) {
  return {
    leer: async (id) => { try { return JSON.parse(await fs.readFile(path.join(dir, `${id}.json`), "utf8")); } catch { return null; } },
    guardar: async (id, json) => { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(path.join(dir, `${id}.json`), JSON.stringify(json)); },
  };
}

/**
 * Ejecuta en serie las consultas que no estén ya guardadas. `cache` es una carpeta o un objeto {leer(id), guardar(id, json)}
 * (en Netlify, Blobs). onStep(id, i, n) para informar del progreso.
 */
export async function ejecutar(consultas, cache, onStep = () => {}) {
  if (typeof cache === "string") cache = cacheEnDisco(cache);
  const out = {};
  const pendientes = [];
  for (const [id, body] of Object.entries(consultas)) {
    const guardada = await cache.leer(id);
    if (guardada) out[id] = guardada; else pendientes.push([id, body]);
  }
  for (const [i, [id, body]] of pendientes.entries()) {
    await onStep(id, i + 1, pendientes.length);
    let intentos = 0;
    for (;;) {
      try { out[id] = await query(body); break; }
      catch (e) {
        if (!/429/.test(e.message) || ++intentos > 3) throw e;
        await new Promise((r) => setTimeout(r, 61_000));
      }
    }
    await cache.guardar(id, out[id]);
    if (i < pendientes.length - 1) await new Promise((r) => setTimeout(r, 61_000));
  }
  return out;
}

// ---------- lectura de respuestas ----------
export const metrica = (resp, m) => (resp || []).find((x) => x.metric === m);
export const total = (resp, m) => metrica(resp, m)?.total ?? 0;
export const totalComparado = (resp, m) => metrica(resp, m)?.compareData?.total ?? 0;
/** Serie temporal [{label, value}] de una métrica sin desglose (actualData o compareData). */
export function serie(resp, m, comparada = false) {
  const met = metrica(resp, m);
  const bloque = comparada ? met?.compareData : met?.actualData;
  if (!bloque) return [];
  const key = bloque.values[0]?.key;
  return bloque.data.map((d) => ({ label: String(d.label).slice(0, 13), value: Number(key ? d[key] : 0) || 0 }));
}
/** Desglose por dimensión: [{name, <métrica>: total...}] combinando varias métricas por clave. */
export function desglose(resp, metricas) {
  const filas = new Map();
  for (const m of metricas) {
    for (const v of metrica(resp, m)?.actualData?.values || []) {
      const name = v.items.map((i) => i.value).join(" · ");
      const f = filas.get(name) || { name };
      f[m] = v.total;
      filas.set(name, f);
    }
  }
  return [...filas.values()].sort((a, b) => (b[metricas[0]] || 0) - (a[metricas[0]] || 0));
}
