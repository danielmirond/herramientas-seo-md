# Herramientas SEO · Mundo Deportivo

Hub de utilidades del equipo SEO de MD. Un solo site en Netlify (https://herramientas-seo-md.netlify.app) sirve la portada con la lista de herramientas y monta cada una en su ruta. Todas piden el mismo usuario y contraseña (`PANEL_USER` / `PANEL_PASS`, auth básica con el mismo «realm», así el navegador los reutiliza al pasar de una a otra).

| Herramienta | Ruta | Carpeta | Estado |
|---|---|---|---|
| [Alertas de afiliación](herramientas/afiliacion/README.md) | `/afiliacion/` | `herramientas/afiliacion` | activa |
| [Informe diario de audiencia](herramientas/informe-diario/README.md) | `/informe-diario/` | `herramientas/informe-diario` | activa |
| [Hoy interesa](herramientas/hoy-interesa/README.md) | `/hoy-interesa/` | `herramientas/hoy-interesa` | activa |

## Estructura

```
public/                 portada del hub (estática)
netlify/functions/      funciones de Netlify de todas las herramientas (panel, cron, revisar-background → afiliación;
                        informe-panel, informe-cron, informe-capturar-background → informe diario; hoy-interesa-panel)
herramientas/comun/     código compartido por las herramientas (acceso.mjs: la autenticación básica común)
netlify.toml            redirects: una ruta por herramienta
netlify-claves.sh       copia a Netlify las claves (Marfeel; con --acceso, usuario y contraseña del hub) sin imprimirlas
herramientas/<nombre>/  cada herramienta, con su README, tests, config y scripts de línea de comandos
```

Las dependencias de todas las herramientas se declaran en el `package.json` de la raíz y se instalan con `npm install` desde ahí (sin workspaces: con varios paquetes el CLI de Netlify pide elegir uno y pierde la raíz). `npm test` pasa los tests de todas las herramientas. `npm run dev` levanta el hub completo en http://localhost:8899 con `netlify dev` (funciones y Blobs emulados).

## Añadir una herramienta

1. Crea `herramientas/<nombre>/` con su `README.md` (y su `package.json` solo como documentación y scripts; las dependencias van al `package.json` de la raíz).
2. Si tiene parte servidor, añade sus funciones en `netlify/functions/` (prefijo del nombre de la herramienta si hay varias) importando desde `../../herramientas/<nombre>/src/…`. Si lee ficheros en tiempo de ejecución, decláralos en `included_files`.
3. Añade en `netlify.toml` el redirect de `/<nombre>/*` a su función y, si el panel genera enlaces, móntalo con su ruta base (ver `setBase` en afiliación).
4. Añade la tarjeta en `public/index.html`.
5. Acceso: importa `herramientas/comun/acceso.mjs` (`autorizado`, `denegado`), que usa `PANEL_USER` / `PANEL_PASS` y el realm `Herramientas SEO MD`; no inventes otras claves.
6. Variables de entorno: `netlify env:set NOMBRE valor` (secretos con `--secret --context production`), y `netlify deploy --prod`.

## Despliegue

```bash
netlify switch         # cuenta dmiron.md (equipo «MD»); la personal es la de los otros proyectos
netlify link           # una vez, al site herramientas-seo-md
./netlify-claves.sh    # claves de Marfeel (y --acceso para cambiar usuario y contraseña del hub)
netlify deploy --prod
```

El site `herramientas-seo-md` está en el equipo «MD» de Netlify (cuenta dmiron.md, plan Free, 300 créditos al mes, periodo del 11 al 11). Cuando se agotan, Netlify sigue sirviendo el site y las funciones programadas, pero rechaza los deploys de producción con «Forbidden» hasta el siguiente periodo (o hasta añadir créditos). Por eso la revisión de afiliación va cada 3 horas y no cada hora. El site anterior, `alertas-afiliacion-md` (equipo Foodie), y el del informe antiguo, `informe-diario-md`, se apagan cuando este esté publicado.
