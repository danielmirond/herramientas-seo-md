// ¿MD tiene pieza sobre una tendencia entre lo más visto o en los directos?
// Se compara por palabras completas del slug (con plural -s/-es), no por subcadena: «tren» no casa con
// «entrenador», ni «nino» con «femenino», ni «marca» con «dinamarca».
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const palabrasDe = (frase) => norm(frase).split(/[^a-z0-9]+/).filter((p) => p.length > 3);

/** Devuelve una función (tendencia) => boolean para la lista de URL dada. */
export function cobertura(urls) {
  const slugs = urls.map((u) => new Set(norm(u).split(/[^a-z0-9]+/)));
  const esta = (slug, p) => slug.has(p) || slug.has(p + "s") || slug.has(p + "es");
  return (t) => [t.termino, ...(t.relacionadas || [])]
    .map(palabrasDe).filter((p) => p.length)
    .some((palabras) => slugs.some((slug) => palabras.every((p) => esta(slug, p))));
}
