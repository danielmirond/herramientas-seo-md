# Herramientas del equipo SEO: pestañas «Afiliación» y «Planificación de directos»

Añade a `informe-diario-md.netlify.app` dos pestañas al lado del archivo de informes y con su mismo diseño:

- **Afiliación** (`/afiliacion`): alertas de URLs sin los enlaces de afiliación que exige su tipo de contenido.
- **Planificación de directos** (`/pauta`): la pauta semanal de directos, que sustituye a la hoja «Planificación semanal de directos - Pauta».

No necesitan otro servidor: todo funciona dentro de la misma app de Netlify y detrás de la misma contraseña.

## Hoy interesa (`/hoy-interesa`)

Candidatos para el bloque «Hoy interesa», ordenados por puntuación (0-100):

| Fuente | Qué aporta | Configuración |
|---|---|---|
| Pauta de directos | Partidos y eventos de hoy, con peso por competición, equipos grandes y cercanía de la hora (en juego / empieza pronto / terminado) | Ninguna: sale de «Planificación de directos» |
| Google Trends | Búsquedas en tendencia en España y si Mundo Deportivo ya sale entre las noticias | Ninguna (`HOY_TRENDS_GEO` para otro país) |
| Search Console | Consultas con más clics hoy y ayer que crecen frente a la semana anterior, con la URL de MD que posiciona | `GSC_SERVICE_ACCOUNT` (JSON de una cuenta de servicio con permiso de lectura en la propiedad) y `GSC_SITE` (`sc-domain:mundodeportivo.com`) |
| Marfeel | Lo más visto ahora | `MARFEEL_ENDPOINT`, `MARFEEL_HEADERS` y las rutas `MARFEEL_ITEMS_PATH`, `MARFEEL_URL_FIELD`, `MARFEEL_TITLE_FIELD`, `MARFEEL_PV_FIELD` |

Cuando varias fuentes hablan de lo mismo (p. ej. el Barça - Celta en la pauta, en Trends y como consulta que sube en Search Console) se juntan en un solo candidato y sube. Se marca si MD ya tiene pieza o no (oportunidad). El equipo elige, ordena, renombra y copia la **selección del día** (queda guardada con quién la editó) y puede descartar candidatos. Las fuentes se consultan como mucho cada 10 minutos («Actualizar» fuerza). JSON en `/api/hoy-interesa`.

## Discover (`/discover`)

Embebe la app de Discover Analytics que tenéis en Vercel dentro de la barra de herramientas, con un botón para abrirla aparte. `/discover/ruta` abre esa ruta de la app.

1. Variable de entorno en Netlify: `DISCOVER_URL=https://vuestra-app.vercel.app`.
2. Si sale en blanco, la app de Vercel no deja embeberse. En su proyecto, añade en `vercel.json`:
   ```json
   { "headers": [{ "source": "/(.*)", "headers": [
     { "key": "Content-Security-Policy", "value": "frame-ancestors 'self' https://informe-diario-md.netlify.app" }
   ] }] }
   ```
   y quita `X-Frame-Options: DENY` si lo tiene (en Next.js suele estar en `next.config.js → headers()`).
3. Si la app de Vercel tiene contraseña o *Vercel Authentication*, dentro del iframe puede pedir el acceso o no cargar (cookies de terceros). Lo más sencillo es un *Protection Bypass* o dejarla detrás de su propio login con `SameSite=None; Secure`.

## Planificación de directos (`/pauta`)

| Qué | Cómo |
|---|---|
| Semana | Vista por días (de martes a lunes, como la hoja) con tema, inicio del directo, hora del evento, retransmisión, responsable, horas, URL y estado. Se navega con ← → |
| Estados | Pendiente de confirmación (amarillo) · No planificado anteriormente (naranja) · Confirmado (verde), los mismos colores que la hoja. Se cambian desde la propia fila |
| Añadir / editar | Formulario con autocompletado de competición, retransmisión y responsable. Pulsa en el tema para editar; ⧉ duplica |
| Horas | Si no se rellenan, se estiman: una franja «9:00 - 21:00» cuenta 12 h; si no, desde el inicio del directo hasta el evento más la duración típica (≈) |
| ★ Afiliación | Los directos que emiten Movistar o DAZN se marcan. Cuando se pone la URL, «Revisar afiliación» la comprueba en la pestaña Afiliación |
| En directo | Lo que está en emisión ahora se resalta |
| Importar de la hoja | Selecciona en la hoja desde la cabecera hasta el último directo, cópialo y pégalo. Vista previa, detección de duplicados y opción de sustituir los días importados |
| Copiar semana anterior | En una semana vacía, copia la anterior como pendiente de confirmación y sin URL |
| Buscar | Todo el histórico por equipo, competición o responsable, filtrando por retransmisión, estado y fechas; exporta CSV |
| Exportar | CSV (Excel en español), calendario `.ics` para Outlook/Teams, imprimir, y JSON en `/api/pauta?semana=AAAA-MM-DD` (o `?desde=…&hasta=…`) |

**Histórico**: el paquete trae toda la hoja (224 semanas, 13.907 directos desde el 1 de agosto de 2022) y se carga sola la primera vez que alguien abre `/pauta`. Se conserva el estado por color (verde → confirmado, amarillo → pendiente, naranja → no planificado); el resto queda como «Histórico» con un punto del color que tenía la fila en la hoja. Para moverse por él: «Ir a un mes…» y **Buscar en el histórico** (por equipo, competición, responsable, retransmisión, estado y fechas, con CSV).

Se guarda en Netlify Blobs (almacén `pauta`), una clave por mes. Si vuestra semana empieza otro día, define `PAUTA_INICIO_SEMANA` (0 domingo, 1 lunes, 2 martes…).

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
   herramientas-seo/                          ← lógica (no hace falta tocarla)
   herramientas-seo/netlify/config.js         ← redes de afiliación y ajustes de MD
   netlify/functions/afiliacion.mjs           ← Afiliación: páginas y API
   netlify/functions/afiliacion-revision.mjs  ← Afiliación: revisión programada cada 5 min
   netlify/functions/pauta.mjs                ← Planificación de directos
   netlify/functions/hoy-interesa.mjs         ← Hoy interesa
   netlify/functions/discover.mjs             ← Discover (embebe la app de Vercel)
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
   <nav class="tabs" aria-label="Herramientas del equipo SEO"><a href="/" class="on" aria-current="page">Informes de audiencia</a><a href="/afiliacion">Afiliación</a><a href="/pauta">Planificación de directos</a><a href="/hoy-interesa">Hoy interesa</a><a href="/discover">Discover</a></nav>
   ```
   Para añadir más herramientas en el futuro, basta con otro `<a>` en esta barra (y en `TABS` de `herramientas-seo/netlify/ui.js`, que comparten las dos pestañas).
   y en su `<style>`:
   ```css
   nav.tabs{display:flex;gap:2px;margin-top:18px;flex-wrap:wrap}
   nav.tabs a{font-family:var(--font-d);font-size:19px;font-weight:600;padding:7px 14px 6px;text-decoration:none;color:var(--muted);border-radius:6px 6px 0 0}
   nav.tabs a:hover{color:var(--fg);background:var(--chip)}
   nav.tabs a.on{color:#fff;background:var(--accent)}
   header{padding-bottom:0}
   ```

5. **Contraseña**: la pestaña queda detrás de la misma autenticación básica del sitio si esta cubre todas las rutas (por ejemplo, una edge function con `path: "/*"`). Comprobad que `/afiliacion` y `/pauta` piden contraseña tras el despliegue. El usuario de esa autenticación aparece como «editada por» en las normas y en las alertas resueltas a mano.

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
AFILIACION_SITEMAPS=https://… npm run preview:netlify    # http://localhost:8888/afiliacion y /pauta
```
