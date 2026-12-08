import { test } from "node:test";
import assert from "node:assert/strict";
import { palabras, palabrasPieza, casa, emparejar, enCabecera, etiqueta, seccion } from "../lib/emparejar.mjs";
import { parsearSitemap } from "../lib/sitemap.mjs";
import { parsearCabecera } from "../lib/cabecera.mjs";

const ahora = Date.parse("2026-12-08T12:00:00Z");
const piezas = [
  { url: "https://www.mundodeportivo.com/motor/motogp/20261208/1004260460/valentino-rossi-sobre-marc-marquez-no-quiero-tipo-finge-felicitarle-motogp-smd.html", titulo: "Valentino Rossi, sobre Marc Márquez", fecha: "2026-12-08T10:00:00Z", keywords: "valentino, rossi, marc, márquez" },
  { url: "https://www.mundodeportivo.com/horarios/futbol/20261206/1004259979/horario-canal-ver-tv-barca-manchester-city-uefa-champions-league.html", titulo: "Barcelona - Manchester City: horario y dónde ver", fecha: "2026-12-06T09:00:00Z", keywords: "" },
  { url: "https://www.mundodeportivo.com/futbol/fc-barcelona/20261207/1004260364/once-medita-flick-manchester-city.html", titulo: "El once que medita Flick ante el Manchester City", fecha: "2026-12-07T20:00:00Z", keywords: "once, flick, alineación" },
  { url: "https://www.mundodeportivo.com/futbol/20261208/1004260001/entrenador-nuevo-del-getafe.html", titulo: "El entrenador nuevo del Getafe", fecha: "2026-12-08T08:00:00Z", keywords: "" },
  { url: "https://www.mundodeportivo.com/actualidad/20261208/1004260449/precio-luz-hoy-martes-8-diciembre-franjas-tramos-dct.html", titulo: "Precio de la luz hoy, martes 8 de diciembre", fecha: "2026-12-08T05:00:00Z", keywords: "" },
];

test("palabras: sin artículos, sin acentos, con números", () => {
  assert.deepEqual(palabras("El precio de la luz hoy 8 diciembre"), ["precio", "luz", "8", "diciembre"]);
  assert.deepEqual(palabras("Barça - Manchester City"), ["barca", "manchester", "city"]);
});

test("casa por palabras completas con plural, no por subcadena", () => {
  const set = palabrasPieza(piezas[3]);
  assert.equal(casa("tren", set), false, "«tren» no casa con «entrenador»");
  assert.equal(casa("entrenadores getafe", set), true, "plural → singular");
  assert.equal(casa("marca", palabrasPieza({ url: "https://x/y/dinamarca-gana.html" })), false, "«marca» no casa con «dinamarca»");
});

test("emparejar: mejor pieza por término, alternativas y vía relacionada", () => {
  const r = emparejar([
    { termino: "Marc Márquez" },
    { termino: "Barcelona Manchester City" },
    { termino: "barça alineación", relacionadas: ["once flick", "alineación barcelona"] },
    { termino: "Nick Cave Barcelona" },
  ], piezas, { ahora });
  assert.equal(r[0].pieza.url, piezas[0].url); assert.equal(r[0].via, "termino"); assert.equal(r[0].etiqueta, "Marc Márquez");
  assert.equal(r[1].pieza.url, piezas[1].url, "horarios y título casan con el término completo");
  assert.equal(r[2].pieza.url, piezas[2].url); assert.equal(r[2].via, "relacionada: once flick");
  assert.equal(r[3].pieza, null); assert.deepEqual(r[3].alternativas, []); assert.equal(r[3].via, null);
});

test("emparejar prefiere la pieza más reciente", () => {
  const dos = [
    { url: "https://www.mundodeportivo.com/a/20261207/1/messi-declaraciones.html", titulo: "Messi", fecha: "2026-12-07T08:00:00Z" },
    { url: "https://www.mundodeportivo.com/a/20261208/2/messi-nuevas-declaraciones.html", titulo: "Messi", fecha: "2026-12-08T08:00:00Z" },
  ];
  const [r] = emparejar([{ termino: "Messi" }], dos, { ahora });
  assert.equal(r.pieza.url, dos[1].url); assert.equal(r.alternativas.length, 1);
});

test("enCabecera: etiqueta contenida en el término, o URL que casa", () => {
  const cab = [{ texto: "Marc Márquez", url: "https://www.mundodeportivo.com/motor/x.html" }, { texto: "Barcelona alineación", url: piezas[2].url }];
  assert.equal(enCabecera({ termino: "valentino rossi marc márquez" }, cab).texto, "Marc Márquez");
  assert.equal(enCabecera({ termino: "once flick" }, cab).texto, "Barcelona alineación", "casa por la URL de la entrada");
  assert.equal(enCabecera({ termino: "precio luz" }, cab), null);
});

test("etiqueta: mayúsculas iniciales, artículos en minúscula, 4 palabras", () => {
  assert.equal(etiqueta("precio de la luz hoy martes"), "Precio de la Luz");
  assert.equal(etiqueta("marc márquez"), "Marc Márquez");
  assert.equal(etiqueta("selección de fútbol de españa"), "Selección de Fútbol", "sin preposición colgando");
  assert.equal(etiqueta("fernando grande-marlaska"), "Fernando Grande-Marlaska");
});

test("seccion de una URL", () => {
  assert.equal(seccion(piezas[1].url), "horarios/futbol");
  assert.equal(seccion(piezas[4].url), "actualidad");
});

test("parsearSitemap: titular, fecha, keywords y ventana de horas", () => {
  const xml = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
  <url><loc>https://www.mundodeportivo.com/a/20261208/1/nueva.html</loc><lastmod>2026-12-08T11:00:00Z</lastmod><news:news><news:title><![CDATA[Nueva pieza]]></news:title><news:publication_date>2026-12-08T11:00:00Z</news:publication_date><news:keywords>nueva, pieza</news:keywords></news:news></url>
  <url><loc>https://www.mundodeportivo.com/a/20261201/2/vieja.html</loc><news:news><news:title>Vieja</news:title><news:publication_date>2026-12-01T11:00:00Z</news:publication_date></news:news></url>
  <url><loc>https://www.mundodeportivo.com/videos/20261208/3/video.html</loc><news:news><news:title>Vídeo</news:title><news:publication_date>2026-12-08T11:30:00Z</news:publication_date></news:news></url>
  </urlset>`;
  const r = parsearSitemap(xml, 48, ahora);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], { url: "https://www.mundodeportivo.com/a/20261208/1/nueva.html", titulo: "Nueva pieza", fecha: "2026-12-08T11:00:00.000Z", keywords: "nueva, pieza" });
});

test("parsearCabecera: entradas del módulo con URL absoluta", () => {
  const html = `<div class="c-header__aside__container"><p class="c-header__aside__title"><span>Hoy interesa</span></p><ul class="c-header__aside__list">
  <li class="c-header__aside__item"><a class="c-header__aside__link" href="/horarios/futbol/20261206/1/barca-city.html">Barcelona Manchester City</a></li>
  <li class="c-header__aside__item"><a class="c-header__aside__link" href="https://www.mundodeportivo.com/guia-tv/futbol" title rel>Futbol hoy TV</a></li>
  </ul></div><ul><li><a class="c-header__aside__link" href="/otra.html">Fuera del bloque</a></li></ul>`;
  const r = parsearCabecera(html);
  assert.deepEqual(r, [
    { texto: "Barcelona Manchester City", url: "https://www.mundodeportivo.com/horarios/futbol/20261206/1/barca-city.html" },
    { texto: "Futbol hoy TV", url: "https://www.mundodeportivo.com/guia-tv/futbol" },
  ]);
});
