# Alertas de afiliación

Detecta URLs publicadas que **no cumplen las normas de enlaces de afiliación** según su **tipo de contenido** y avisa en el **panel** y en **Microsoft Teams**.

```
Sitemaps / RSS / Marfeel ──► URLs nuevas o actualizadas
        │
        ▼
Descarga ► cuerpo del artículo ► clasifica tipo de contenido ► aplica la norma
        │
        ├─► Panel: alertas abiertas, filtros, detalle, resolver / ignorar, CSV
        └─► Teams: resumen por ejecución (nuevas) + aviso de corregidas
```

## Qué comprueba

Para cada URL se detecta el tipo de contenido (guía de compra, review, ofertas…) por **URL, sección, palabras del título, schema JSON-LD, elementos HTML o metaetiquetas**. Después se aplica la norma de ese tipo:

| Incidencia | Código | Ejemplo |
|---|---|---|
| Sin enlaces de afiliación | `sin_afiliacion` | Guía de compra con 0 enlaces |
| Por debajo del mínimo | `pocos_enlaces` | 1 enlace cuando se exigen 3 |
| Por encima del máximo | `exceso_enlaces` | si se define `max_affiliate_links` |
| Ninguna red permitida | `red_no_permitida` | Ofertas sin enlaces de Amazon/Awin/… |
| Falta red obligatoria | `falta_red` | si se define `networks_all` |
| Tag de afiliado incorrecto | `tag_incorrecto` | `tag=otromedio-21` → comisión perdida |
| Falta `rel="sponsored"` | `rel_faltante` | requisito de Google para enlaces de afiliación |

Solo se cuentan enlaces **dentro del cuerpo del artículo** (`content_selectors`), sin módulos de relacionados, newsletter, etc. (`ignore_selectors`).

Ciclo de vida de una alerta:
- Se **abre** la primera vez que una URL incumple y se avisa en Teams una sola vez.
- Las alertas abiertas se **revisan más a menudo** (`recheck_open_alerts_hours`). Cuando la URL ya cumple, la alerta se **resuelve sola** y se avisa en Teams.
- **Ignorar** sirve para excepciones (con motivo). No se vuelve a abrir mientras las incidencias sean las mismas.
- Si falla la descarga de una URL (404, timeout), no se abre ni se cierra ninguna alerta. El fallo queda en *Ejecuciones*.

## Puesta en marcha

Requiere Node 22.5 o superior (usa el SQLite incluido en Node, sin base de datos externa).

```bash
npm install
cp config/rules.example.yaml config/rules.yaml   # ← aquí van vuestras normas
cp .env.example .env                              # ← webhook de Teams, usuario del panel…
npm run check:url https://www.tumedio.com/una-guia-de-compra   # probar normas con una URL
npm run test:teams                                # mensaje de prueba en el canal
npm start                                         # panel en http://localhost:3000 + revisión cada hora
```

Con Docker:

```bash
docker build -t alertas-afiliacion .
docker run -d -p 3000:3000 --env-file .env \
  -v $PWD/config/rules.yaml:/app/config/rules.yaml -v alertas-data:/app/data alertas-afiliacion
```

### Teams (Incoming Webhook clásico)
1. En el canal: **··· → Gestionar canal → Conectores → Incoming Webhook → Configurar**.
2. Copia la URL en `TEAMS_WEBHOOK_URL`.
3. `npm run test:teams`.

> Microsoft está retirando los conectores de Office 365. Si el webhook clásico deja de funcionar, crea en el canal un flujo de **Workflows**, *"Publicar en un canal cuando se recibe una solicitud de webhook"*, pon su URL en `TEAMS_WEBHOOK_URL` y cambia `teams.format: adaptivecard`. No hay que tocar el código.

Opciones en `rules.yaml → teams`: `min_severity` (qué se manda a Teams; en el panel aparece todo), `notify_resolved`, `max_items_per_message`, `mention_text`.

### Marfeel
Activa `sources.marfeel` para:
- añadir a la revisión las URLs con más tráfico, aunque ya no estén en el sitemap;
- **ordenar las alertas por páginas vistas**, para atacar primero lo que más comisión pierde.

El adaptador es genérico: indica el endpoint JSON de tu informe en Marfeel y las rutas de los campos (`items_path`, `url_field`, `pageviews_field`).

## Panel

- **Alertas**: KPIs, reparto por tipo y filtros por estado, severidad, tipo y texto. Desde cada fila se puede volver a revisar (↻), marcar como resuelta (✓) o ignorar (✕). Exporta a CSV (Excel en español, separado por `;`).
- **Detalle**: incidencias y cada enlace de afiliación encontrado (red, texto, destino, `rel` y tag).
- **Revisar URL**: comprueba cualquier URL al momento, sin esperar a la siguiente ejecución.
- **Normas**: alta, edición, orden y prueba de reglas por tipo de contenido (ver abajo).
- **Informes**: informe diario con histórico, gráficos y exportación.
- **Ejecuciones**: historial y errores.
- **Avisos dentro del panel**: el contador de la pestaña y un aviso emergente muestran las alertas nuevas desde la última visita. Opcionalmente, notificaciones del navegador.

## Integraciones

| Endpoint | Uso |
|---|---|
| `POST /api/run` con `Authorization: Bearer $RUN_TOKEN` | Lanzar una revisión desde un cron externo o desde el CMS al publicar |
| `GET /api/alerts?status=open&severity=alta` | Alertas en JSON (Looker Studio, Power BI, Sheets…) |
| `GET /api/stats` | Contadores |
| `GET /export.csv` | Exportación |
| `GET /health` | Monitorización |

## Normas editables desde el panel

En **Normas → + Añadir tipo de contenido** cualquiera del equipo define, sin tocar ficheros:

1. **Tipo de contenido**: nombre (Guía de compra, Review, Recetas con producto…).
2. **Cómo se reconoce**: patrones de URL, secciones, palabras del título, schema o un elemento de la página (por ejemplo, el módulo de producto). Puede bastar una señal o exigirse todas.
3. **Qué debe llevar**: mínimo y máximo de enlaces de afiliación, redes válidas u obligatorias, severidad y un **mensaje para Redacción**, que se añade a la alerta y al aviso de Teams.
4. **Probar con una URL** antes de guardar, para ver si la regla se aplica y qué incidencias saldrían.

Las reglas se ordenan con ↑ ↓ (gana la primera que coincide), se pueden pausar y queda registrado quién las editó. Se guardan en la base de datos. La primera vez se cargan desde `content_types` de `rules.yaml`; a partir de ahí mandan las del panel. Las redes de afiliación siguen en `rules.yaml`.

## Informe diario

Cada día a la hora configurada (`reports.daily.hour`, por defecto a las 9:00 hora de Madrid) se genera el informe **del día anterior**. Se guarda en **Informes** y se envía a Teams, al canal de alertas o a otro (`TEAMS_REPORT_WEBHOOK_URL`).

| Métrica | Definición |
|---|---|
| URLs nuevas con norma | URLs vistas por primera vez ese día a las que se aplica alguna norma |
| **Cumplen al publicarse** | % de esas URLs sin incidencias en su primera revisión. Es el KPI editorial |
| Cumplen ahora | % de esas URLs sin alerta abierta al generar el informe |
| Alertas nuevas / resueltas | del día (las resueltas automáticamente se cuentan aparte) |
| Mediana hasta corrección | horas entre que se abre una alerta y se resuelve |
| Pendientes | alertas abiertas, por severidad, antigüedad (<24 h · 1-3 d · >3 d) y sección |
| PV en URLs pendientes | suma de páginas vistas (Marfeel) de las URLs que incumplen |
| Prioridad | top N pendientes por páginas vistas y severidad |

Incluye variaciones frente al día anterior y gráficos de los últimos 30 días.

Para integrarlo en otros informes diarios:
- `GET /informes.csv`: histórico en **formato largo** (`fecha;metrica;dimension;valor`), listo para Looker Studio, Power BI o Excel.
- `GET /api/reports` y `GET /api/reports/AAAA-MM-DD`: JSON.
- `POST /api/report?date=AAAA-MM-DD&send=1` con `Authorization: Bearer $RUN_TOKEN`: generarlo desde otro sistema.
- CLI: `npm run report` (ayer) · `npm run report 2026-12-04 -- --send`.

## Pestaña «Afiliación» en el Informe diario de MD (Netlify)

Versión sin servidor para integrarla como **pestaña aparte** en `informe-diario-md.netlify.app`: funciones de Netlify y Netlify Blobs, revisión por tandas cada 5 minutos, mismo diseño que el informe. Código en `src/netlify/` y guía en [`netlify-pestana/README.md`](netlify-pestana/README.md).

```bash
npm run build:netlify      # monta dist/informe-diario-md/ para copiar en el repo del informe
npm run preview:netlify    # previsualiza la pestaña en http://localhost:8888/afiliacion
```

### Planificación de directos

Segunda herramienta del mismo paquete: pauta semanal de directos en `/pauta` (sustituye a la hoja de planificación). Código en `src/planificacion/`; detalles en la guía de instalación.

## Sección dentro del informe (alternativa)

La sección «Afiliación» se sirve ya maquetada para el informe `informe-diario-md.netlify.app` (HTML con sus clases, Markdown, correo y «Copiar datos») en `GET /api/informe-diario/AAAA-MM-DD`. Instrucciones y módulo listo para pegar en [`integracion/informe-diario-md/`](integracion/informe-diario-md/README.md).

## Normas en YAML (carga inicial)

`config/rules.yaml` (ver los comentarios de `rules.example.yaml`):

```yaml
content_types:
  - id: guia-compra
    name: "Guía de compra / Comparativa"
    detect:
      mode: any                 # any: basta una señal · all: deben cumplirse todas
      url_patterns: ["/mejores-", "comparativa"]
      sections: ["compras"]
      title_keywords: ["mejores", "comparativa"]
      schema_types: ["ItemList"]
      selectors: [".product-box"]
      meta: { "article:tag": "afiliacion" }
    rules:
      min_affiliate_links: 3
      networks_any: [amazon, awin]
      severity: alta
```

Los tipos se evalúan **en orden** y gana el primero que coincide. Pon arriba los más específicos.

## Limitaciones conocidas

- Se lee el HTML que devuelve el servidor. Si los módulos de producto se pintan con JavaScript en el navegador (widgets), sus enlaces no se ven. En ese caso, apunta un `selector` al contenedor del widget o pide una versión con renderizado.
- Una única instancia con SQLite. Para varios medios, una instancia (y un `rules.yaml`) por cabecera.

## Tests

```bash
npm test
```
