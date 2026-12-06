// Pestaña «Planificación de directos»: páginas en /pauta y API en /api/pauta
import { handle } from '../../src/planificacion/handler.js';
import { protegido } from '../../src/netlify/acceso.js';

export default protegido(handle);
export const config = { path: ['/pauta', '/pauta/*', '/api/pauta'] };
