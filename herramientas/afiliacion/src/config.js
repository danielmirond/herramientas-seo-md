import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Carga .env sencillo (KEY=VALUE) sin dependencias. No pisa variables ya definidas. */
export function loadDotEnv(file = path.join(ROOT, '.env')) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

function interpolate(value) {
  if (typeof value === 'string') {
    return value.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => process.env[k] ?? '');
  }
  if (Array.isArray(value)) return value.map(interpolate);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolate(v)]));
  }
  return value;
}

const DEFAULTS = {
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

function merge(base, over) {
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

export function loadConfig(file) {
  loadDotEnv();
  const rel = (f) => (f ? [path.resolve(ROOT, f), path.resolve(process.cwd(), f)] : []);
  const candidates = [
    ...rel(file), ...rel(process.env.RULES_FILE),
    ...rel('config/rules.yaml'), ...rel('config/rules.example.yaml'),
  ];
  const found = candidates.find((f) => fs.existsSync(f));
  if (!found) throw new Error('No se encuentra config/rules.yaml');
  const raw = YAML.parse(fs.readFileSync(found, 'utf8')) ?? {};
  const cfg = merge(DEFAULTS, interpolate(raw));
  cfg._file = found;
  const errors = validate(cfg);
  if (errors.length) throw new Error(`Errores en ${found}:\n- ${errors.join('\n- ')}`);
  return cfg;
}

export { ROOT };
