const pick = (obj, path) => (path ? path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj) : obj);

/**
 * Adaptador genérico para Marfeel (Compass / Data API).
 * Lee un endpoint JSON con las URLs más vistas y devuelve [{url, pageviews, source}].
 * El formato exacto depende del informe configurado en tu cuenta: ajusta
 * items_path / url_field / pageviews_field en rules.yaml.
 */
export async function readMarfeel(src, cfg) {
  if (!src.endpoint) throw new Error('Marfeel: falta endpoint (MARFEEL_ENDPOINT)');
  const res = await fetch(src.endpoint, {
    method: src.method || 'GET',
    headers: { Accept: 'application/json', 'User-Agent': cfg.site.user_agent, ...(src.headers || {}) },
    body: src.body ? JSON.stringify(src.body) : undefined,
  });
  if (!res.ok) throw new Error(`Marfeel: HTTP ${res.status}`);
  const json = await res.json();
  const items = pick(json, src.items_path);
  if (!Array.isArray(items)) throw new Error(`Marfeel: "${src.items_path}" no es un array en la respuesta`);
  return items
    .map((it) => ({
      url: String(pick(it, src.url_field || 'url') || '').trim(),
      pageviews: Number(pick(it, src.pageviews_field || 'pageViews')) || 0,
      source: 'marfeel',
    }))
    .filter((it) => /^https?:\/\//.test(it.url) && it.pageviews >= (src.min_pageviews || 0))
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, src.max_items || 200);
}
