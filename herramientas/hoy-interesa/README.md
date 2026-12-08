# Hoy interesa · Mundo Deportivo

Propuesta de entradas para el módulo **«Hoy interesa»** de la cabecera de MD (la barra de enlaces cortos de la portada y de todas las piezas): qué está buscando la gente ahora mismo en España y qué pieza de MD enlazar para cada tendencia.

## Qué hace

1. Lee las tendencias de **Google Trends España** de la ventana elegida (4, 12, 24 o 48 h): término, volumen de búsquedas, crecimiento, categorías de Google y búsquedas relacionadas (`lib/trends.mjs` del informe diario).
2. Lee las tendencias de **X** de fuentes públicas (`lib/trends-x.mjs` del informe diario); si ninguna responde, la propuesta sale sin ellas y con un aviso.
3. Lee las piezas publicadas en MD en las últimas 48 h del sitemap de noticias (`sitemap-news-v7.xml`: titular, fecha y keywords), sin vídeos, fotos ni temas.
4. Lee lo que hay **ahora en el módulo** (cabecera de la portada de MD).
5. Cruza cada tendencia con las piezas (`lib/emparejar.mjs`): casa cuando todas las palabras del término (sin artículos ni preposiciones) están en el slug, el titular o las keywords de una pieza, admitiendo plural/singular y comparando palabras completas (no subcadenas). Si el término no casa, prueba con cada búsqueda relacionada. Gana la pieza más reciente; las de horarios suman un poco. Marca las tendencias que ya están en el módulo.

Para cada tendencia: **etiqueta** propuesta (el término en el formato del módulo, editable), pieza a enlazar (con alternativas), estado (*ya en el módulo* · *propuesta* · *sin pieza*). Las que no tienen pieza son los huecos: temas que se buscan y sobre los que MD no ha publicado.

## Web

En el hub, `/hoy-interesa/` (función `netlify/functions/hoy-interesa-panel.mjs` en la raíz del hub, acceso común `herramientas/comun/acceso.mjs`):

- `GET /hoy-interesa/` página: filtros (ventana, mostrar todas / con pieza / nuevas / huecos / deportivas), selección con casillas, etiqueta editable, desplegable de pieza alternativa y **Copiar selección** → lista `Etiqueta → URL` para el módulo.
- `GET /hoy-interesa/api/propuesta?horas=12` JSON; `.md` en Markdown. La propuesta se guarda 10 minutos en Netlify Blobs (store `hoy-interesa`) por ventana; `&refrescar=1` la rehace (botón Actualizar).

No tiene función programada: se calcula al abrir la página (≈1-3 s).

## Línea de comandos

```bash
node cli.mjs            # propuesta en Markdown (12 h)
node cli.mjs 24         # ventana de 24 h
node cli.mjs --texto    # solo las líneas «Etiqueta → URL» de las propuestas nuevas
node cli.mjs --sin-x    # sin tendencias de X
npm test                # tests del cruce y de los parsers (sin red)
```

## Límites conocidos

- El cruce es por palabras: una tendencia de una sola palabra corriente («Navidad», «Aceite») puede casar con una pieza que solo la menciona de pasada. Por eso la pieza es un desplegable y la selección es manual.
- Google Trends devuelve el término como lo agrupa Google («Posiciones de Sevilla FC», «Selección de fútbol de España»); la etiqueta se recorta a 4 palabras sin preposición final, pero conviene retocarla.
- Las tendencias de X llegan sin categoría y de webs de terceros que a veces bloquean a los servidores de Netlify.
