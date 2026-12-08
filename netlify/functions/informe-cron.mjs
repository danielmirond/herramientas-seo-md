// Informe diario · función programada: cada mañana a las 08:30 (hora de Madrid) pone en cola el informe de ayer.
// El cron va en UTC y no sabe de horario de verano: se dispara a las 06:30 y a las 07:30 UTC y solo actúa
// la pasada que cae a las 8 en Madrid. Si el informe de ayer ya existe o ya está en cola, no hace nada.
import { encolar, ayerMadrid } from "../../herramientas/informe-diario/lib/servicio.mjs";

export default async () => {
  const hora = Number(new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "numeric", hour12: false }).format(new Date()));
  if (hora !== 8) return new Response("fuera de hora");
  const r = await encolar(ayerMadrid(), process.env.URL);
  console.log(ayerMadrid(), r.error || r.aviso || "en cola");
  return new Response("ok");
};

export const config = { schedule: "30 6,7 * * *" };
