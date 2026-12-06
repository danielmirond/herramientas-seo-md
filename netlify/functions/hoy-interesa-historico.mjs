// «Hoy interesa»: cada hora guarda la foto de candidatos y, con Search Console, avanza el relleno de 16 meses.
import { programado } from '../../src/hoy/handler.js';

export default async () => { await programado(); };
export const config = { schedule: '7 * * * *' };
