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

Solo se cuentan enlaces **dentro del cuerpo del artículo** (`content_selectors`), sin módulos de relacionados, newsletter, etc. (`ignore_selectors`). Además de `<a href>`, cuentan los **módulos de producto embebidos como `<iframe src>`** de una red conocida (p. ej. las priceboxes de Monetise); a los iframes no se les exige `rel`.

Ciclo de vida de una alerta:
- Se **abre** la primera vez que una URL incumple y se avisa en Teams una sola vez.
- Las alertas abiertas se **revisan más a menudo** (`recheck_open_alerts_hours`). Cuando la URL ya cumple, la alerta se **resuelve sola** y se avisa en Teams.
- **Ignorar** sirve para excepciones (con motivo). No se vuelve a abrir mientras las incidencias sean las mismas.
- Si falla la descarga de una URL (404, timeout), no se abre ni se cierra ninguna alerta. El fallo queda en *Ejecuciones*.

## Puesta en marcha

Requiere Node 20 o superior. No hay base de datos externa: el estado (URLs, alertas, ejecuciones) es un documento JSON que se guarda en `data/state.json` cuando corre como servidor, y en **Netlify Blobs** cuando corre en Netlify.

```bash
npm install
cp config/rules.example.yaml config/rules.yaml   # ← aquí van vuestras normas
# Mundo Deportivo: ya hay normas listas en config/rules.mundodeportivo.yaml
# (ponlas en .env con RULES_FILE=config/rules.mundodeportivo.yaml)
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

### Netlify (sin servidor)

En el hub `herramientas-seo-md` el panel va montado en `/afiliacion/` (la función fija la ruta base con `setBase`; en el servidor Node se controla con `BASE_PATH`). El mismo código corre en Netlify Functions con el estado en Netlify Blobs: la función `panel` sirve página y API, `cron` (programada, cada 3 horas a y 20; era cada hora, se bajó por el consumo de créditos de Netlify) encola la revisión en `revisar-background` (hasta 15 min). Requiere un plan con funciones en segundo plano.

```bash
netlify link                     # o netlify sites:create
netlify env:set PANEL_USER seo
netlify env:set PANEL_PASS '…'
netlify env:set RUN_TOKEN '…'    # imprescindible: protege la función de revisión
netlify env:set RULES_FILE config/rules.mundodeportivo.yaml
netlify env:set TEAMS_WEBHOOK_URL 'https://…'
netlify deploy --prod
```

En local, `npm run dev` desde la raíz del hub levanta portada, panel y funciones en http://localhost:8899 con Blobs emulados.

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
- **Normas**: vista legible de la configuración activa, para compartir con Redacción y Commerce.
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

## Escribir normas

Todo está en `config/rules.yaml` (ver los comentarios de `rules.example.yaml`):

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

- Se lee el HTML que devuelve el servidor. Si los módulos de producto se pintan con JavaScript en el navegador (widgets sin iframe), sus enlaces no se ven. En ese caso, apunta un `selector` al contenedor del widget o pide una versión con renderizado.
- Una única instancia por medio. Para varios medios, una instancia (y un `rules.yaml`) por cabecera.
- El estado es un único documento JSON; si una revisión en segundo plano y una acción del panel coinciden, al guardar se fusionan los cambios de estado y notas de las alertas (gana el más reciente).

## Tests

```bash
npm test
```
