// «Hoy interesa»: cada hora guarda la foto de candidatos (histórico para anticiparse) y,
// si Search Console está configurado, avanza el relleno de 16 meses de consultas orgánicas.
import { programado } from '../../herramientas-seo/hoy/handler.js';

export default async () => {
  await programado();
};
export const config = { schedule: '7 * * * *' };
