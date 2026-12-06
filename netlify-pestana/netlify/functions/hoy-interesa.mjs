// Pestaña «Hoy interesa»: candidatos según pauta, Google Trends, Search Console y Marfeel
import { handle } from '../../herramientas-seo/hoy/handler.js';

export default handle;
export const config = { path: ['/hoy-interesa', '/hoy-interesa/*', '/api/hoy-interesa', '/api/hoy-interesa/*'] };
