// Panel y API del monitor de afiliación en Netlify, montado en /afiliacion/* (netlify.toml). Estado en Netlify Blobs.
// "Revisar ahora" y POST /api/run encolan la revisión en la función de segundo plano.
import { loadConfig } from '../../herramientas/afiliacion/src/config.js';
import { openStore } from '../../herramientas/afiliacion/src/store.js';
import { handle } from '../../herramientas/afiliacion/src/app.js';
import { setBase } from '../../herramientas/afiliacion/src/views.js';

// Dentro del hub el panel cuelga de /afiliacion (ver redirects en netlify.toml)
setBase(process.env.BASE_PATH || '/afiliacion');

let cfg;

export default async (req) => {
  cfg ??= loadConfig();
  const db = await openStore();
  const runtime = {
    running: () => db.isRunning(),
    async startRun(trigger) {
      if (db.isRunning()) return { already: true };
      // La marca "en curso" la pone la propia función de fondo (con doble comprobación): si el panel la pusiera
      // aquí, la función la vería como ajena y abortaría.
      const r = await fetch(`${process.env.URL}/.netlify/functions/revisar-background`, {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.RUN_TOKEN || ''}`, 'x-trigger': trigger },
      });
      return { already: false, queued: r.status };
    },
  };
  return handle(req, { cfg, db, runtime });
};
