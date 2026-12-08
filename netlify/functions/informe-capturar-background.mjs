// Informe diario · función en segundo plano (hasta 15 min): captura el siguiente día de la cola. Una captura son
// 9 consultas a Marfeel a 1/min (≈9 min) más títulos y tendencias. Netlify responde 202 al instante; el progreso
// se sigue en /informe-diario/api/informes. La lanzan la API (botón Generar) y la función programada informe-cron.
import { autorizado, denegado } from "../../herramientas/informe-diario/lib/acceso.mjs";
import { procesar } from "../../herramientas/informe-diario/lib/servicio.mjs";

export default async (req) => {
  if (!autorizado(req)) return denegado();
  const origen = process.env.URL || new URL(req.url).origin;
  console.log(await procesar(origen));
};
