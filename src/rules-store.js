/**
 * Reglas por tipo de contenido editables desde el panel.
 * Se guardan en SQLite; la primera vez se cargan desde rules.yaml (content_types).
 */
const now = () => new Date().toISOString();
const SEVERITIES = ['alta', 'media', 'baja'];

export function ensureRulesTable(db) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS content_rules (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 100,
    active INTEGER NOT NULL DEFAULT 1, detect TEXT NOT NULL, rules TEXT NOT NULL,
    updated_at TEXT, updated_by TEXT
  )`);
}

const rowToRule = (r) => ({ id: r.id, name: r.name, position: r.position, active: !!r.active, detect: JSON.parse(r.detect), rules: JSON.parse(r.rules), updated_at: r.updated_at, updated_by: r.updated_by });

export function listRules(db) {
  ensureRulesTable(db);
  return db.raw.prepare('SELECT * FROM content_rules ORDER BY position, name').all().map(rowToRule);
}
export const getRule = (db, id) => {
  const r = db.raw.prepare('SELECT * FROM content_rules WHERE id = ?').get(id);
  return r ? rowToRule(r) : null;
};

export function seedRulesIfEmpty(db, yamlTypes = []) {
  ensureRulesTable(db);
  if (db.raw.prepare('SELECT COUNT(*) n FROM content_rules').get().n) return false;
  yamlTypes.forEach((t, i) => upsertRule(db, { ...t, position: (i + 1) * 10, active: true }, 'rules.yaml'));
  return true;
}

/** Carga las reglas activas en cfg.content_types (lo que usan el analizador, el panel y los informes). */
export function applyRules(cfg, db) {
  if (!cfg._yaml_content_types) cfg._yaml_content_types = cfg.content_types;
  seedRulesIfEmpty(db, cfg._yaml_content_types);
  const all = listRules(db);
  cfg.content_types = all.filter((r) => r.active);
  cfg._all_rules = all;
  return cfg.content_types;
}

export function upsertRule(db, rule, user = 'panel') {
  ensureRulesTable(db);
  db.raw.prepare(`INSERT INTO content_rules (id, name, position, active, detect, rules, updated_at, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, position=excluded.position, active=excluded.active,
      detect=excluded.detect, rules=excluded.rules, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
    .run(rule.id, rule.name, rule.position ?? 100, rule.active === false ? 0 : 1, JSON.stringify(rule.detect || {}), JSON.stringify(rule.rules || {}), now(), user);
}

export const deleteRule = (db, id) => db.raw.prepare('DELETE FROM content_rules WHERE id = ?').run(id);

/** Sube o baja una regla una posición (las reglas se evalúan en orden). */
export function moveRule(db, id, dir) {
  const all = listRules(db);
  const i = all.findIndex((r) => r.id === id);
  const j = i + (dir === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j], all[i]];
  const upd = db.raw.prepare('UPDATE content_rules SET position = ? WHERE id = ?');
  all.forEach((r, k) => upd.run((k + 1) * 10, r.id));
}

export const slugify = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'regla';

const lines = (v) => String(v || '').split(/\r?\n|,(?![^{]*})/).map((x) => x.trim()).filter(Boolean);

/**
 * Convierte el formulario del panel en una regla. Devuelve { rule, errors }.
 * `params` es un URLSearchParams.
 */
export function formToRule(params, networks, existingIds = []) {
  const errors = [];
  const name = (params.get('name') || '').trim();
  if (!name) errors.push('El nombre es obligatorio.');
  let id = (params.get('id') || '').trim();
  if (!id) {
    id = slugify(name);
    let k = 2; const base = id;
    while (existingIds.includes(id)) id = `${base}-${k++}`;
  }
  const detect = {
    mode: params.get('mode') === 'all' ? 'all' : 'any',
    url_patterns: params.get('url_patterns') != null ? String(params.get('url_patterns')).split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [],
    sections: lines(params.get('sections')),
    title_keywords: lines(params.get('title_keywords')),
    schema_types: lines(params.get('schema_types')),
    selectors: String(params.get('selectors') || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
  };
  for (const p of detect.url_patterns) { try { new RegExp(p); } catch { errors.push(`Patrón de URL no válido: ${p}`); } }
  for (const k of Object.keys(detect)) if (Array.isArray(detect[k]) && !detect[k].length) delete detect[k];
  if (!['url_patterns', 'sections', 'title_keywords', 'schema_types', 'selectors'].some((k) => detect[k])) {
    errors.push('Indica al menos una forma de reconocer el tipo de contenido (URL, sección, título, schema o elemento).');
  }
  const netIds = networks.map((n) => n.id);
  const int = (v) => (v === '' || v == null ? null : Number.parseInt(v, 10));
  const min = int(params.get('min_affiliate_links'));
  const max = int(params.get('max_affiliate_links'));
  if (min == null || Number.isNaN(min) || min < 0) errors.push('El mínimo de enlaces debe ser un número (0 o más).');
  if (max != null && (Number.isNaN(max) || max < (min ?? 0))) errors.push('El máximo debe ser mayor o igual que el mínimo.');
  const rules = {
    min_affiliate_links: min ?? 1,
    ...(max != null && !Number.isNaN(max) ? { max_affiliate_links: max } : {}),
    networks_any: params.getAll('networks_any').filter((x) => netIds.includes(x)),
    networks_all: params.getAll('networks_all').filter((x) => netIds.includes(x)),
    severity: SEVERITIES.includes(params.get('severity')) ? params.get('severity') : 'media',
    message: (params.get('message') || '').trim(),
  };
  const rh = int(params.get('recheck_hours'));
  if (rh != null && !Number.isNaN(rh) && rh > 0) rules.recheck_hours = rh;
  if (!rules.networks_any.length) delete rules.networks_any;
  if (!rules.networks_all.length) delete rules.networks_all;
  if (!rules.message) delete rules.message;
  const position = int(params.get('position'));
  return { rule: { id, name, position: Number.isNaN(position) || position == null ? 100 : position, active: params.get('active') === '1', detect, rules }, errors };
}
