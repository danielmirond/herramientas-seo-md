# Herramientas SEO · Mundo Deportivo

Hub de utilidades del equipo SEO de MD. Un solo site en Netlify (https://alertas-afiliacion-md.netlify.app) sirve la portada con la lista de herramientas y monta cada una en su ruta.

| Herramienta | Ruta | Carpeta | Estado |
|---|---|---|---|
| [Alertas de afiliación](herramientas/afiliacion/README.md) | `/afiliacion/` | `herramientas/afiliacion` | activa |

## Estructura

```
public/                 portada del hub (estática)
netlify/functions/      funciones de Netlify de todas las herramientas
netlify.toml            redirects: una ruta por herramienta
herramientas/<nombre>/  cada herramienta es un paquete npm (workspace) con su README, tests y config
```

Las dependencias se instalan desde la raíz (`npm install`, workspaces). `npm test` pasa los tests de todas las herramientas. `npm run dev` levanta el hub completo en http://localhost:8899 con `netlify dev` (funciones y Blobs emulados).

## Añadir una herramienta

1. Crea `herramientas/<nombre>/` con su `package.json` (se instala como workspace) y su `README.md`.
2. Si tiene parte servidor, añade sus funciones en `netlify/functions/` (prefijo del nombre de la herramienta si hay varias) importando desde `../../herramientas/<nombre>/src/…`. Si lee ficheros en tiempo de ejecución, decláralos en `included_files`.
3. Añade en `netlify.toml` el redirect de `/<nombre>/*` a su función y, si el panel genera enlaces, móntalo con su ruta base (ver `setBase` en afiliación).
4. Añade la tarjeta en `public/index.html`.
5. Variables de entorno: `netlify env:set NOMBRE valor` (secretos con `--secret --context production`), y `netlify deploy --prod`.

## Despliegue

```bash
netlify link           # una vez, al site alertas-afiliacion-md
netlify deploy --prod
```
