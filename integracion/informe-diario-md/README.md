# Integración con el Informe diario de audiencia (MD)

El informe (`informe-diario-md.netlify.app`) captura cada mañana a las **08:30** los datos de ayer y los guarda. Esta integración añade una sección **«Afiliación»** con el mismo formato en las cuatro salidas del informe:

| Salida del informe | Campo | Dónde va |
|---|---|---|
| Web y PDF (`/informe/AAAA-MM-DD`) | `html` | `<section id="afiliacion">` tras «Directos» y antes de «Tendencias». Usa las clases del informe: `h2 .sub`, `.lead`, `.grid.kpis`, `.kpi .kl .kv .ks`, `.d pos/neg/neu`, `.dq`, `.panel`, `table.mini`. No necesita CSS nuevo. |
| Markdown (`.md`) | `md` | bloque `**Afiliación (ayer)**` tras «Directos» |
| Correo (`.txt`) | `txt` | bloque `AFILIACIÓN` antes de «TENDENCIAS DE BÚSQUEDA» |
| Copiar datos (`.datos.txt`) | `datos_txt` | 3 líneas `Etiqueta: valor` tras «Páginas acumuladas España» |

## Pasos

1. **Monitor de afiliación**: debe estar desplegado (este repo) y generar su informe **antes** de las 08:30. En `rules.yaml`: `reports.daily.hour: 8`. Define `INFORME_TOKEN` en su `.env`.
2. **Repo del informe**: copia `afiliacion.mjs` y define en Netlify `AFILIACION_URL` y `AFILIACION_TOKEN`.
3. **En la función que genera y guarda el informe**, junto a las capturas de Marfeel y Trends:

```js
import { obtenerAfiliacion } from './lib/afiliacion.mjs';

// … dentro de la generación del informe de `fecha`
const afiliacion = await obtenerAfiliacion(fecha);   // null si no responde
informe.afiliacion = afiliacion;                    // se guarda con el resto: queda congelado como las demás cifras
```

4. **Al pintar cada salida**, inserta el campo correspondiente si existe:

```js
const secAfiliacion = informe.afiliacion?.html ?? '';      // HTML / PDF
const mdAfiliacion  = informe.afiliacion?.md   ?? '';      // Markdown
const txtAfiliacion = informe.afiliacion?.txt  ?? '';      // Correo
const datAfiliacion = informe.afiliacion?.datos_txt ?? ''; // Copiar datos
```

5. *(Opcional)* Para el **Archivo** (portada), `informe.afiliacion.datos.cumplen_al_publicar_pct` puede ir como columna «Afiliación OK».

## Endpoint

`GET {AFILIACION_URL}/api/informe-diario/AAAA-MM-DD` con `Authorization: Bearer {AFILIACION_TOKEN}`:

```json
{
  "datos": { "fecha": "2026-12-04", "piezas_con_norma": 7, "cumplen_al_publicar_pct": 14.3, "alertas_nuevas": 6,
             "alertas_resueltas": 0, "pendientes": 6, "pendientes_alta": 4, "pv_en_pendientes": 0, "top": [ … ] },
  "html": "<section id=\"afiliacion\">…</section>",
  "md": "**Afiliación (ayer)**\n- …",
  "txt": "AFILIACIÓN\n…",
  "datos_txt": "Piezas con norma de afiliación: 7\n…"
}
```

También en texto: `.html`, `.md`, `.txt`, `.datos.txt` (p. ej. `/api/informe-diario/2026-12-04.md`).

Para rehacer un día pasado, el informe puede volver a pedir la sección: se calcula con los datos guardados del monitor.
