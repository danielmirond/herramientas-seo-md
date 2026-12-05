// Pestaña «Afiliación»: páginas en /afiliacion y API en /api/afiliacion
import { handle } from '../../afiliacion/netlify/handler.js';

export default handle;
export const config = { path: ['/afiliacion', '/afiliacion/*', '/api/afiliacion/*'] };
