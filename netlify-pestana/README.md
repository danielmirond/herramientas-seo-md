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
| Tendencias de X | Lo que es tendencia en X en España (hashtags separados: «#BarçaCelta» → «Barça Celta») | **API oficial**: `X_BEARER_TOKEN` (y `X_WOEID`, España = 23424950); necesita un plan de la API de X que incluya el endpoint de tendencias, que no suele ser el gratuito: comprobadlo en developer.x.com. **Alternativa**: `X_TRENDS_URL` con cualquier endpoint JSON (proveedor externo o scraper propio), con `X_TRENDS_HEADERS`, `X_ITEMS_PATH`, `X_NAME_FIELD`, `X_COUNT_FIELD` |
| Sitemap de noticias de MD | Si MD ya tiene pieza de cada candidato (últimas 48 h; en partidos tiene que nombrar a los dos equipos), con enlace, y la URL sugerida para los temas elegidos | Ninguna: toma los `Sitemap:` con «news» del robots.txt de mundodeportivo.com. O `HOY_SITEMAPS` con las URLs |
| Marfeel | Lo más visto ahora | `MARFEEL_ENDPOINT`, `MARFEEL_HEADERS` y las rutas `MARFEEL_ITEMS_PATH`, `MARFEEL_URL_FIELD`, `MARFEEL_TITLE_FIELD`, `MARFEEL_PV_FIELD` |

Cuando varias fuentes hablan de lo mismo (p. ej. el Barça - Celta en la pauta, en Trends y como consulta que sube en Search Console) se juntan en un solo candidato y sube. Se marca si MD ya tiene pieza o no (oportunidad). El equipo elige, ordena, renombra y copia la **selección del día** (queda guardada con quién la editó) y puede descartar candidatos. Las fuentes se consultan como mucho cada 10 minutos («Actualizar» fuerza). JSON en `/api/hoy-interesa`.

### Histórico para anticiparse

- **Fotos por hora**: la función programada `hoy-interesa-historico.mjs` (minuto 7 de cada hora) guarda qué temas eran candidatos, con su puntuación y fuentes, lo que había en Trends y en Search Console, y lo que el equipo eligió (con la URL de cada tema). Así, el año que viene se sabrá qué interesó cada día.
- **Próximas**: si algo que sube hoy (Trends, X, Search Console) es de un directo de los próximos 30 días de la pauta, o de una cita que vuelve cada año, **no entra en Candidatos**: va al panel «Próximas» con «es el 22 dic · dentro de 17 días» (y «aún no está en la pauta» + «+ A la planificación» si falta). Se guarda (almacén `hoy`, clave `futuras`) con desde qué día se ve, las fuentes y lo que se buscaba, aunque deje de ser tendencia, y **el día del evento vuelve sola a Candidatos** con la fuente «Próximas». Si una no es de ese evento (coincidencia de palabras), el ✕ la quita: no vuelve a salir ni ese día; «Recuperar» las devuelve. El año siguiente Anticipar dice «fue tendencia 21 días antes», y «Ya es tendencia» lista lo que ya está subiendo.
- **Anticipar** (`/hoy-interesa/anticipar`, JSON en `/api/hoy-interesa/anticipar?dias=14`): cruza la pauta de directos de años anteriores (desde 2022) con la de este año y dice qué eventos vuelven en las próximas 1-8 semanas (GP, sorteos, finales, Vuelta, US Open…), cuáles ya están planificados y cuáles no, y en qué fecha se esperan. Los partidos que coincidieron por casualidad del calendario van aparte.
- **¿Cuándo interesa…?** (`/hoy-interesa/cuando?q=sorteo champions`): curva diaria de clics orgánicos de las consultas que contienen esas palabras en los últimos 16 meses, con cada pico, el día en que empezó a subir y cuánto duró.
- Con Search Console conectado, Anticipar añade a cada evento **cuántos días antes empezó a buscarse el año pasado** y la fecha antes de la que conviene publicar.
- **Trends Tracker** (`/hoy-interesa/tracker`): importa el histórico del repo `trends-tracker` (Google Trends de España, dos veces al día). En la pestaña «SQL» del tracker se pega la consulta que muestra la página, se descarga el CSV y se pega aquí. Agrupa cada tema en episodios (días seguidos en tendencia) y: si era un directo de la pauta, aprende cuántos días antes empezó a buscarse (alimenta Anticipar); si era deportivo, tuvo ≥2000 búsquedas y **no** estaba en la pauta, lo propone para el año que viene con un botón «+ A la planificación» que abre `/pauta/nuevo` ya rellenado. Esas propuestas salen también en Anticipar cuando caen en la ventana.
- **Citas no deportivas** (en Anticipar): calendario de lo que vuelve cada año en España aunque no sea deporte (Lotería de Navidad y del Niño, Campanadas, Reyes, Semana Santa, Feria de Abril, Fallas, San Fermín, Día de la Madre y del Padre, cambio de hora, Black Friday, rebajas, Perseidas, Selectividad…) y las galas: **Eurovisión** (Benidorm Fest, semifinales y final), **Óscar** y **Goya** (nominaciones y gala). Cada cita se calcula para cada año (fecha fija, relativa a Semana Santa o «n-ésimo domingo»). Para Eurovisión, Óscar y Goya se usa la fecha anunciada cuando se conoce; si no, la aproximada, marcada «confírmala». Sale la fecha desde la que conviene empezar a publicar, si ya está en la pauta, y el botón «+ A la planificación». La lista está en `herramientas-seo/hoy/recurrentes.js` (`CITAS`): cuando se anuncie una fecha (p. ej. la gala de los Goya 2027) se añade en `fechas`.
- Una tendencia de hoy que es de una de esas citas (p. ej. «campanadas nochevieja» el 5 de diciembre) va a **Próximas** con «es el 31 dic», igual que los directos de la pauta.
- El **Trends Tracker** también propone citas no deportivas que fueron tendencia: las de tipo EVENT o con pinta de fecha (fiestas, sorteos, galas, rebajas…) y más de 5.000 búsquedas; las noticias del día no entran.

Search Console: con `GSC_SERVICE_ACCOUNT` y `GSC_SITE`, la función programada rellena sola los 16 meses que guarda Google (unos 20 s de consultas por hora; en un día o dos está completo) y después guarda cada día nuevo. Se guardan las 400 consultas con más clics de cada día, por mes, en el almacén `hoy` de Netlify Blobs (`sc:AAAA-MM`). La cuenta de servicio se crea en Google Cloud (IAM → Cuentas de servicio → Crear clave JSON) y se añade su correo como usuario con permiso **restringido** (solo lectura) en la propiedad de Search Console.

### Afiliación funciona sin configurar

La primera vez que se abre `/afiliacion` sin ninguna revisión hecha, arranca una al momento: lee el sitemap de noticias de MD (detectado en su robots.txt) o, si no lo hay, los RSS que enlaza la portada, y revisa por tandas las piezas de las últimas 72 h. En «Revisión» se ve qué fuentes se están usando. Para fijarlas, `AFILIACION_SITEMAPS` / `AFILIACION_RSS` (o `HOY_SITEMAPS`, que comparte con Hoy interesa). `AFILIACION_PRIMERA=0` desactiva la revisión de la primera visita.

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
   netlify/functions/hoy-interesa-historico.mjs ← Hoy interesa: foto horaria e histórico de Search Console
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
   | `AFILIACION_SITEMAPS` | `https://www.mundodeportivo.com/sitemap-news.xml` (separadas por comas). **Opcional**: si no hay ni sitemaps ni `AFILIACION_RSS`, se usa el sitemap de noticias que anuncia el robots.txt de MD (o, si no hay, los RSS de la portada), y la pestaña dice qué fuentes ha detectado | no |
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

## Sitio independiente en Netlify

El repo también se despliega solo, sin el Informe diario: `netlify.toml` y `netlify/functions/` en la raíz.

1. Netlify → **Add new site → Import an existing project → GitHub** → `herramientas-seo-md`, rama `main` (o la del PR para probar). No hace falta comando de build.
2. **Site configuration → Environment variables**: `HERRAMIENTAS_USER` y `HERRAMIENTAS_PASS` (usuario y contraseña para entrar: el sitio contiene la pauta real) y las de la tabla de arriba que se quieran usar (`AMAZON_TAG`, `TEAMS_WEBHOOK_URL`, `GSC_SERVICE_ACCOUNT`, `GSC_SITE`, `X_BEARER_TOKEN`, `MARFEEL_*`, `DISCOVER_URL`…).
3. Deploy. `/` lleva a Hoy interesa; las pestañas están en `/afiliacion`, `/pauta`, `/hoy-interesa` y `/discover`. Los datos se guardan en Netlify Blobs del propio sitio y las funciones programadas (revisión de afiliación cada 5 min, foto horaria de Hoy interesa) arrancan solas.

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
