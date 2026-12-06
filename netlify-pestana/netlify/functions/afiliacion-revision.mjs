// Revisión programada: cada 5 minutos avanza una tanda (máx. ~22 s) y genera el informe diario a su hora.
import { tickProgramado } from '../../herramientas-seo/netlify/handler.js';

export default async () => {
  await tickProgramado();
};
export const config = { schedule: '*/5 * * * *' };
