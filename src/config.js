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

import { normalizeConfig, validate } from './config-core.js';

export function loadConfig(file) {
  loadDotEnv();
  const candidates = [file, process.env.RULES_FILE, path.join(ROOT, 'config/rules.yaml'), path.join(ROOT, 'config/rules.example.yaml')].filter(Boolean);
  const found = candidates.find((f) => fs.existsSync(f));
  if (!found) throw new Error('No se encuentra config/rules.yaml');
  const raw = YAML.parse(fs.readFileSync(found, 'utf8')) ?? {};
  return normalizeConfig(raw, found);
}

export { ROOT, normalizeConfig, validate };
