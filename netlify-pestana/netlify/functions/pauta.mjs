// Pestaña «Planificación de directos»: páginas en /pauta y API en /api/pauta
import { handle } from '../../herramientas-seo/planificacion/handler.js';

export default handle;
export const config = { path: ['/pauta', '/pauta/*', '/api/pauta'] };
