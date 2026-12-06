// Pestaña «Afiliación»: páginas en /afiliacion y API en /api/afiliacion
import { handle } from '../../src/netlify/handler.js';
import { protegido } from '../../src/netlify/acceso.js';

export default protegido(handle);
export const config = { path: ['/afiliacion', '/afiliacion/*', '/api/afiliacion/*'] };
