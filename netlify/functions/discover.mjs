// Pestaña «Discover»: embebe la app de Discover Analytics (DISCOVER_URL)
import { handle } from '../../src/discover/handler.js';
import { protegido } from '../../src/netlify/acceso.js';

export default protegido(handle);
export const config = { path: ['/discover', '/discover/*'] };
