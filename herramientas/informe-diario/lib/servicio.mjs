// Lógica de la web sobre el almacén: archivo de informes, cola de capturas y exclusiones de directos.
// Marfeel solo admite 1 consulta/min para toda la cuenta, así que nunca corren dos capturas a la vez:
// las peticiones entran en una cola y la función en segundo plano las procesa de una en una.
import { leer, guardar, borrar, claves } from "./almacen.mjs";
import { capturar, resumen, ayerMadrid, hoyMadrid, esFecha, sumar } from "./captura.mjs";
import { guardarTokenEn } from "./marfeel.mjs";
import { cabeceraInterna } from "./acceso.mjs";
import SEMILLA_EXCLUIR from "../excluir.json" with { type: "json" };

const LATIDO_MUERTO = 4 * 60_000; // sin señales en 4 min (las consultas van cada 61 s) = captura caída
const ESPERA_MARFEEL = 61_000;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- estado y cola ----------
export async function estado() {
  const e = (await leer("estado")) || {};
  e.cola ||= [];
  if (e.activo && Date.now() - e.activo.latido > LATIDO_MUERTO) {
    e.ultimo = { fecha: e.activo.fecha, ok: false, error: "La captura se cortó (sin señales durante 4 minutos). Vuelve a generarla: continúa donde se quedó.", fin: Date.now() };
    e.activo = null;
    await guardar("estado", e);
  }
  return e;
}

const lanzar = (origen) => fetch(`${origen}/.netlify/functions/informe-capturar-background`, { method: "POST", headers: cabeceraInterna() }).catch(() => {});

/** Pone un día en la cola y arranca la función en segundo plano si no hay captura en marcha. */
export async function encolar(fecha, origen, { forzar = false } = {}) {
  if (!esFecha(fecha)) return { error: "Fecha no válida (AAAA-MM-DD)." };
  if (fecha >= hoyMadrid()) return { error: "Solo se pueden generar días ya cerrados (hasta ayer)." };
  const e = await estado();
  if (e.activo?.fecha === fecha || e.cola.includes(fecha)) return { estado: e, aviso: "Ese día ya está en marcha o en cola." };
  if (await leer(`datos/${fecha}`)) {
    if (!forzar) return { error: "Ese día ya tiene informe. Marca «Volver a capturar» para rehacerlo.", existe: true };
    for (const k of await claves(`cache/${fecha}/`)) await borrar(k); // rehacer = volver a preguntar a Marfeel
  }
  e.cola.push(fecha);
  await guardar("estado", e);
  if (!e.activo) await lanzar(origen);
  return { estado: e };
}

/** Cuerpo de la función en segundo plano: captura el siguiente día de la cola y, si quedan más, se relanza. */
export async function procesar(origen) {
  let e = await estado();
  if (e.activo) return "ya hay una captura en marcha";
  const fecha = e.cola.shift();
  if (!fecha) return "cola vacía";
  const inicio = Date.now();
  let activo = { fecha, paso: 0, total: 9, texto: "Preparando", inicio, latido: inicio };
  e.activo = activo;
  await guardar("estado", e);
  // Se relee el estado en cada latido para no pisar la cola si alguien encola otro día mientras tanto.
  const latir = async (cambios) => {
    activo = { ...activo, ...cambios, latido: Date.now() };
    const actual = (await leer("estado")) || {};
    await guardar("estado", { ...actual, cola: actual.cola || [], activo });
  };
  let fin;
  try {
    // Deja pasar un minuto desde la última consulta de la captura anterior.
    const espera = ESPERA_MARFEEL - (Date.now() - (e.ultimo?.fin || 0));
    if (espera > 0) { await latir({ texto: "Esperando el turno de Marfeel" }); await dormir(espera); }
    // El token de Marfeel (14 días) se guarda en el almacén para no iniciar sesión en cada captura.
    guardarTokenEn({ leer: () => leer("marfeel-token"), guardar: (t) => guardar("marfeel-token", t) });
    const datos = await capturar(fecha, {
      cacheMarfeel: { leer: (id) => leer(`cache/${fecha}/${id}`), guardar: (id, json) => guardar(`cache/${fecha}/${id}`, json) },
      cacheTitulos: { leer: () => leer(`cache/${fecha}/titulos`), guardar: (obj) => guardar(`cache/${fecha}/titulos`, obj) },
      paso: (texto, i, n) => latir(i ? { texto, paso: 9 - n + i, total: 9 } : { texto, paso: 9, total: 9 }),
    });
    await guardar(`datos/${fecha}`, datos);
    await anotar(datos);
    fin = { fecha, ok: true, fin: Date.now(), segundos: Math.round((Date.now() - inicio) / 1000), ...(datos.trends_error ? { aviso: `Sin tendencias: ${datos.trends_error}` } : !datos.trends_x ? { aviso: `Sin tendencias de X: ${datos.trends_x_error || "sin respuesta"}`.slice(0, 300) } : {}) };
  } catch (err) {
    fin = { fecha, ok: false, error: String(err?.message || err).slice(0, 300), fin: Date.now() };
  }
  e = (await leer("estado")) || {};
  e.cola ||= [];
  e.activo = null;
  e.ultimo = fin;
  await guardar("estado", e);
  if (e.cola.length) await lanzar(origen);
  return fin.ok ? `${fecha}: listo` : `${fecha}: ${fin.error}`;
}

// ---------- archivo ----------
async function anotar(datos) {
  const indice = (await leer("indice")) || {};
  indice[datos.fecha] = resumen(datos);
  await guardar("indice", indice);
}

/** Resúmenes de todos los días guardados, del más reciente al más antiguo. El índice se repara solo si falta alguno. */
export async function archivo() {
  const indice = (await leer("indice")) || {};
  const fechas = (await claves("datos/")).map((k) => k.slice(6));
  let cambiado = false;
  for (const f of fechas) if (!indice[f]) { const d = await leer(`datos/${f}`); if (d) { indice[f] = resumen(d); cambiado = true; } }
  for (const f of Object.keys(indice)) if (!fechas.includes(f)) { delete indice[f]; cambiado = true; }
  if (cambiado) await guardar("indice", indice);
  return Object.values(indice).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** Días sin informe en las dos últimas semanas (hasta ayer). */
export function huecos(informes, dias = 14) {
  const hay = new Set(informes.map((x) => x.fecha));
  const out = [];
  for (let i = 1; i <= dias; i++) { const f = sumar(hoyMadrid(), -i); if (!hay.has(f)) out.push(f); }
  return out;
}

export const datosDe = (fecha) => (esFecha(fecha) ? leer(`datos/${fecha}`) : null);

/** Guarda un datos.json capturado en local (subida del histórico). */
export async function importar(datos) {
  if (!esFecha(datos?.fecha) || !datos.ayer?.es || !Array.isArray(datos.top) || !Array.isArray(datos.directos)) return { error: "No parece un datos.json del informe." };
  datos.trends ||= [];
  await guardar(`datos/${datos.fecha}`, datos);
  await anotar(datos);
  return { ok: true, fecha: datos.fecha };
}

// ---------- exclusiones de directos ----------
export async function exclusiones() {
  return (await leer("excluir")) || { directos: SEMILLA_EXCLUIR.directos || [] };
}
export async function excluir(id, motivo, quitar = false) {
  if (!/^\d+$/.test(String(id || ""))) return { error: "Falta el id numérico de la pieza." };
  const ex = await exclusiones();
  ex.directos = ex.directos.filter((x) => String(x.id) !== String(id));
  if (!quitar) ex.directos.push({ id: String(id), motivo: String(motivo || "Marcado en la web como «no es un directo»").slice(0, 200) });
  await guardar("excluir", ex);
  return { ok: true, directos: ex.directos.length };
}

export { ayerMadrid };
