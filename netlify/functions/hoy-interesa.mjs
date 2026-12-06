// Pestaña «Hoy interesa»
import { handle } from '../../src/hoy/handler.js';
import { protegido } from '../../src/netlify/acceso.js';

export default protegido(handle);
export const config = { path: ['/hoy-interesa', '/hoy-interesa/*', '/api/hoy-interesa', '/api/hoy-interesa/*'] };
