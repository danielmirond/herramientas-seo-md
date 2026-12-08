// Almacén de la web: Netlify Blobs, store «informes».
//   datos/<fecha>            datos del informe de ese día (lo mismo que data/<fecha>/datos.json en local)
//   cache/<fecha>/<id>       respuestas de Marfeel de una captura (para reanudarla si se corta)
//   cache/<fecha>/titulos    títulos leídos en esa captura
//   estado                   captura en marcha, cola y resultado de la última
//   indice                   resumen de cada día para pintar el archivo sin leer todos los datos
//   excluir                  piezas que no son directos (se siembra con excluir.json)
//   marfeel-token            token de Marfeel en vigor (dura 14 días), para no iniciar sesión en cada captura
import { getStore } from "@netlify/blobs";

const store = () => getStore({ name: "informes", consistency: "strong" });
export const leer = (clave) => store().get(clave, { type: "json" });
export const guardar = (clave, valor) => store().setJSON(clave, valor);
export const borrar = (clave) => store().delete(clave);
export const claves = async (prefijo) => (await store().list({ prefix: prefijo })).blobs.map((b) => b.key);
