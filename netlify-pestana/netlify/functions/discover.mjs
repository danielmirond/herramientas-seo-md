// Pestaña «Discover»: embebe la app de Discover Analytics de Vercel (DISCOVER_URL)
import { handle } from '../../herramientas-seo/discover/handler.js';

export default handle;
export const config = { path: ['/discover', '/discover/*'] };
