# Pestaña «Afiliación» para el Informe diario de MD

Añade a `informe-diario-md.netlify.app` una pestaña **Afiliación** (`/afiliacion`), al lado del archivo de informes y con su mismo diseño. No necesita otro servidor: todo funciona dentro de la misma app de Netlify y detrás de la misma contraseña.

| Ruta | Qué es |
|---|---|
| `/afiliacion` | Alertas: URLs que incumplen, KPIs, filtros, resolver / ignorar / volver a revisar, CSV |
| `/afiliacion/informes` | Informe diario de afiliación (se genera solo a las 9:00 con los datos de ayer y se envía a Teams) |
| `/afiliacion/normas` | **Formulario para definir qué tipos de URL deben llevar enlaces de afiliación**: patrones de URL, sección, título, schema o elemento; mínimo y máximo de enlaces, redes, severidad y mensaje para Redacción; con prueba previa sobre una URL |
| `/afiliacion/revisar` | Revisar cualquier URL al momento |
| `/afiliacion/ejecuciones` | Historial de revisiones |
| `/api/afiliacion/estado`, `/api/afiliacion/alertas`, `/api/afiliacion/informes/AAAA-MM-DD` | JSON |

## Instalación en el repo del informe

1. **Copia** en la raíz del repo el contenido de este paquete:
   ```
   afiliacion/                          ← lógica (no hace falta tocarla)
   afiliacion/netlify/config.js         ← redes de afiliación y ajustes de MD
   netlify/functions/afiliacion.mjs           ← páginas y API
   netlify/functions/afiliacion-revision.mjs  ← revisión programada cada 5 min
   ```
   Si vuestras funciones están en otra carpeta (mirad `functions` en `netlify.toml`), poned allí los dos `.mjs` y ajustad la ruta del `import`.

2. **Dependencias** (en el `package.json` del informe):
   ```bash
   npm i cheerio @netlify/blobs
   ```

3. **Variables de entorno** en Netlify (*Site configuration → Environment variables*):

   | Variable | Ejemplo | Obligatoria |
   |---|---|---|
   | `AFILIACION_SITEMAPS` | `https://www.mundodeportivo.com/sitemap-news.xml` (separadas por comas) | sí |
   | `AFILIACION_RSS` | feeds RSS, separados por comas | no |
   | `AMAZON_TAG` | vuestros tags de Amazon, separados por comas | recomendable |
   | `TEAMS_WEBHOOK_URL` | webhook del canal de Teams | para los avisos |
   | `TEAMS_REPORT_WEBHOOK_URL` | otro canal solo para el informe diario | no |
   | `TEAMS_FORMAT` | `adaptivecard` si usáis Workflows en vez del conector clásico | no |

4. **Portada como sitio de herramientas del equipo SEO**. En el `index` del informe, cambia la línea pequeña de la cabecera y añade las pestañas justo después del `<p>`:
   ```html
   <h1><small>Mundo Deportivo · Herramientas del equipo SEO</small>Informes diarios de audiencia</h1>
   …
   <nav class="tabs" aria-label="Herramientas del equipo SEO"><a href="/" class="on" aria-current="page">Informes de audiencia</a><a href="/afiliacion">Afiliación</a></nav>
   ```
   Para añadir más herramientas en el futuro, basta con otro `<a>` en esta barra (y en la de `afiliacion/netlify/ui.js`).
   y en su `<style>`:
   ```css
   nav.tabs{display:flex;gap:2px;margin-top:18px;flex-wrap:wrap}
   nav.tabs a{font-family:var(--font-d);font-size:19px;font-weight:600;padding:7px 14px 6px;text-decoration:none;color:var(--muted);border-radius:6px 6px 0 0}
   nav.tabs a:hover{color:var(--fg);background:var(--chip)}
   nav.tabs a.on{color:#fff;background:var(--accent)}
   header{padding-bottom:0}
   ```

5. **Contraseña**: la pestaña queda detrás de la misma autenticación básica del sitio si esta cubre todas las rutas (por ejemplo, una edge function con `path: "/*"`). Comprobad que `/afiliacion` pide contraseña tras el despliegue. El usuario de esa autenticación aparece como «editada por» en las normas y en las alertas resueltas a mano.

6. **Despliega**. La función programada solo se ejecuta en el despliegue publicado. La primera revisión arranca en los primeros 5 minutos, o al pulsar «Revisar ahora».

## Cómo funciona en Netlify

- **Almacenamiento**: Netlify Blobs (almacén `afiliacion`), en tres claves: `estado` (URLs, alertas, informes), `normas` y `decisiones`. No hace falta base de datos.
- **Revisión por tandas**: las funciones programadas del plan gratuito duran 30 s como máximo. Cada 5 minutos se procesa una tanda (unas 20-25 URLs) y el resto queda en cola. Una revisión completa de 300 URLs tarda alrededor de una hora; después solo se revisan las URLs nuevas o actualizadas y las alertas abiertas.
- **Decisiones manuales**: resolver, ignorar o reabrir desde la pestaña nunca se pierde, aunque haya una revisión en curso.
- **Informe diario**: a las 9:00 (Europe/Madrid) se genera el de ayer, queda en `/afiliacion/informes` y se envía a Teams.
- **Poda automática**: URLs sin actividad en 45 días, alertas cerradas de más de 90 días e informes de más de 120 días.

## Probar en local antes de subir

Desde el repo `alertas-afiliacion`:

```bash
AFILIACION_SITEMAPS=https://… npm run preview:netlify    # http://localhost:8888/afiliacion
```
