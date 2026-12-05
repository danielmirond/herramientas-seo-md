/** Configuración sin acceso a disco (válida en Node y en Netlify Functions). */
export function interpolate(value) {
  if (typeof value === 'string') {
    return value.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => process.env[k] ?? '');
  }
  if (Array.isArray(value)) return value.map(interpolate);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolate(v)]));
  }
  return value;
}

export const DEFAULTS = {
  site: { name: 'Medio', base_url: '', panel_url: '', user_agent: 'AffiliateLinkMonitor/1.0' },
  sources: { sitemaps: [], rss: [], marfeel: { enabled: false } },
  crawl: {
    concurrency: 4, timeout_ms: 15000, max_urls_per_run: 300,
    recheck_after_hours: 24, recheck_open_alerts_hours: 3,
    content_selectors: ['article', 'main'], ignore_selectors: ['nav', 'footer', 'aside'],
  },
  affiliate: { networks: [], require_rel: [] },
  content_types: [],
  exclude: { url_patterns: [] },
  teams: {
    enabled: false, webhook_url: '', format: 'messagecard', min_severity: 'media',
    notify_resolved: true, max_items_per_message: 15, mention_text: '',
  },
};

export function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

export function validate(cfg) {
  const errors = [];
  const ids = new Set(cfg.affiliate.networks.map((n) => n.id));
  for (const n of cfg.affiliate.networks) {
    if (!n.id || !Array.isArray(n.match) || !n.match.length) errors.push(`Red de afiliación sin id o sin match: ${JSON.stringify(n)}`);
  }
  for (const t of cfg.content_types) {
    if (!t.id || !t.detect || !t.rules) errors.push(`Tipo de contenido incompleto: ${t.id ?? '(sin id)'}`);
    for (const id of t.rules?.networks_any ?? []) if (!ids.has(id)) errors.push(`${t.id}: red desconocida "${id}" en networks_any`);
    for (const id of t.rules?.networks_all ?? []) if (!ids.has(id)) errors.push(`${t.id}: red desconocida "${id}" en networks_all`);
    for (const p of t.detect?.url_patterns ?? []) { try { new RegExp(p); } catch { errors.push(`${t.id}: regex inválida ${p}`); } }
  }
  return errors;
}

/** Normaliza un objeto de configuración (mismo esquema que rules.yaml). Sin acceso a disco: apto para Netlify. */
export function normalizeConfig(raw, source = '(objeto)') {
  const cfg = merge(DEFAULTS, interpolate(raw || {}));
  cfg._file = source;
  const errors = validate(cfg);
  if (errors.length) throw new Error(`Errores en ${source}:\n- ${errors.join('\n- ')}`);
  return cfg;
}

