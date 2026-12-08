# Informe diario de audiencia · Mundo Deportivo

Resume cada mañana el dashboard de Marfeel «SEO reunión» (workspace 30095) más las tendencias de Google Trends y de X en España:

**UU / PV · YoY · evolutivo del mes · noticias · directos · tendencias deportivas / entretenimiento / no deportivas**

## Uso

```bash
npm run informe            # captura (≈9 min por el límite de 1 consulta/min de Marfeel) + informe de ayer
node captura.mjs 2026-11-05 && node render.mjs 2026-11-05   # otro día
```

Salida en la carpeta superior (`~/Desktop/informes`):

- `informe-AAAA-MM-DD.html` — página completa (abrir en local o adjuntar).
- `artefacto-AAAA-MM-DD.html` — misma página sin `<html>/<head>/<body>`, para publicarla como artefacto de Claude.
- `informe-AAAA-MM-DD.md` — resumen en texto para pegar en correo o Teams.
- `informe-AAAA-MM-DD-correo.txt` — extracto en texto plano para el cuerpo de un correo.
- `informe-AAAA-MM-DD-datos.txt` — el informe que se canta en la reunión, en el formato de la redacción: cifras redondeadas (usuarios y páginas global y España, PV de Discover, portada como «tráfico directo», acumulados del mes en %), lo más visto y los directos por usuarios, y las tendencias.
- `informe-AAAA-MM-DD.pdf` — con `node pdf.mjs`.

Datos brutos en `data/AAAA-MM-DD/` (una respuesta JSON por consulta + `datos.json` consolidado). Si una ejecución se corta, al relanzarla solo se piden las consultas que falten.

## Credenciales

- **Marfeel**: `MARFEEL_EMAIL` y `MARFEEL_PASSWORD` (cuenta de Compass con rol API). Si no están en el entorno se leen de `~/seo-optimizer/.env.local`. El token (14 días) se guarda en `.cache/marfeel-token.json`, atado al site 846 (MD). En la web se guarda en Blobs (`marfeel-token`) y se reutiliza hasta que caduca, como pide la documentación de Marfeel: solo se inicia sesión cuando no hay token en vigor o Marfeel lo rechaza.
- **Google Trends**: sin credenciales. Se lee la página «Tendencias ahora» con `hours=12` (variable `TRENDS_HORAS`), que lleva embebidos término, inicio, volumen, búsquedas relacionadas y categoría de Google; el RSS solo aporta titulares. `lib/clasificador-modelo.mjs` (clasificación con Claude) queda como alternativa no usada.
- **Tendencias de X**: sin credenciales (`lib/trends-x.mjs`). X no las da sin cuenta de pago, así que se leen de webs públicas, probadas en cadena: trends24.in (lista de España hora a hora; rechaza con 403 a los servidores de Netlify), getdaytrends.com (una página por hora) y xtrends.iamrohit.in (solo la lista del momento) y se ordenan por el tiempo que cada término ha estado arriba en la misma ventana de horas. Llegan sin categoría, así que van en un bloque aparte («En X»); los días capturados antes del 23-nov-2026 no las tienen. Si la fuente falla, el informe sale sin ellas y con un aviso.

## Qué consulta (mismos filtros que el dashboard)

| id | Widget de Marfeel | Consulta |
|---|---|---|
| ayer_global | UU y PV global ayer | ayer, por horas, país ≠ Singapur, fuente ≠ bookmark |
| ayer_es | UU y PV España ayer | ayer, por horas, país = España, fuente ≠ bookmark |
| fuentes_es | UU y PV tráfico directo · PV Discover España | ayer, España, por fuente (top 25) |
| top_es | Top noticias ayer España | ayer, España, por URL (top 100) |
| directos_es | Directos de ayer España | ayer, España, URL contiene «directo» (top 30) |
| mes_es / mes_global | Evolutivo UU y PV | mes en curso hasta ayer, diario, `compare: precedingYear` |
| yoy_es / yoy_global | (añadido) | mismo día de la semana del año anterior (hace 364 días) |

El widget «Lo + visto real time» no se incluye: es una foto del momento, no del día.

## Web: generar con un botón y archivo de informes

La misma captura y el mismo render, servidos como web dentro del hub de herramientas, en `/informe-diario/`: archivo de todos los días, botón **Generar** (con cola), informe de ayer automático a las 08:30 y exclusión de directos desde la propia página. Las funciones de Netlify viven en la raíz del hub (`netlify/functions/informe-*.mjs`) e importan la lógica de `lib/`.

| Pieza | Fichero | Qué hace |
|---|---|---|
| Página y API | `netlify/functions/informe-panel.mjs` | `/informe-diario/` archivo y botón · `/informe-diario/informe/<fecha>` informe al vuelo (`.md`, `.txt` correo, `.datos.txt` informe cantado, `.json` datos brutos) · `/informe-diario/api/*` |
| Captura | `netlify/functions/informe-capturar-background.mjs` | Función en segundo plano (hasta 15 min): procesa la cola, un día cada vez |
| Diario | `netlify/functions/informe-cron.mjs` | Programada: a las 08:30 de Madrid pone en cola el día de ayer |
| Lógica | `lib/servicio.mjs`, `lib/almacen.mjs` | Cola, archivo, exclusiones; todo en Netlify Blobs (store `informes`) |
| Página | `lib/pagina.mjs` | HTML del archivo y barra de cada informe; recibe la ruta base (`/informe-diario`) |
| Acceso | `lib/acceso.mjs` | Autenticación básica con las claves del hub (`PANEL_USER` / `PANEL_PASS`); sin ellas no entra nadie |

Variables de entorno en Netlify: `MARFEEL_EMAIL`, `MARFEEL_PASSWORD` (las copia `netlify-claves.sh` desde la raíz del hub) y `PANEL_USER`, `PANEL_PASS` (comunes a todas las herramientas).

```bash
npm run dev                                   # desde la raíz del hub: http://localhost:8899/informe-diario/ (claves de prueba en el .env raíz)
PANEL_USER=… PANEL_PASS=… node subir.mjs https://alertas-afiliacion-md.netlify.app   # sube al archivo de la web los días capturados en local (data/)
```

- El informe se renderiza en cada visita a partir de los datos guardados, así que un cambio en `lib/informe.mjs` o una exclusión de directos se aplica a todos los días sin volver a capturar.
- El PDF en la web es el diálogo de impresión del navegador («Guardar como PDF»); las reglas de página (`lib/impresion.mjs`) son las mismas que usa `pdf.mjs`.
- Marfeel solo admite 1 consulta/min para toda la cuenta: nunca corren dos capturas a la vez, ni en la web ni en local. No lanzar `captura.mjs` mientras la web está capturando.

## Exclusiones de Directos

Un directo es una pieza con «directo» como palabra de su URL («director» o «directiva» ya no cuentan). Las que aun así no lo son se excluyen por su id numérico: en local, en `excluir.json`; en la web, desmarcándolas en el panel **Directos** de cada día (se guarda en Blobs; `excluir.json` es solo la semilla inicial). No hace falta volver a capturar: en local basta con `node render.mjs <fecha> && node pdf.mjs <fecha>`.

`node recobertura.mjs <fecha>` recalcula la marca «MD en top» de las tendencias sobre un día ya capturado.

## Ubicación

El generador vive en el hub, en `herramientas/informe-diario` (repositorio `herramientas-seo-md`). Los PDF, Markdown y HTML salen siempre en `~/Desktop/informes` (o en `INFORMES_DIR`). Lanzar los comandos desde esta carpeta. `data/` y `.cache/` no van al repositorio. El token de Marfeel no se copia: se regenera solo con las credenciales de `~/seo-optimizer/.env.local`.
