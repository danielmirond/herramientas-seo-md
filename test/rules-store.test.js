import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db.js';
import { applyRules, formToRule, upsertRule, moveRule, listRules, deleteRule } from '../src/rules-store.js';
import { analyzeHtml, classify, evaluate } from '../src/analyzer.js';

const cfg = loadConfig(new URL('../config/rules.example.yaml', import.meta.url).pathname);

test('las reglas del YAML se cargan una vez y luego mandan las del panel', () => {
  const db = openDb(':memory:');
  const types = applyRules(cfg, db);
  assert.deepEqual(types.map((t) => t.id), ['directo-f1-motogp', 'horarios', 'guia-compra', 'review', 'ofertas', 'noticia-producto']);

  const form = new URLSearchParams('name=Recetas con producto&mode=any&url_patterns=/recetas/&title_keywords=thermomix, airfryer&min_affiliate_links=2&networks_any=amazon&severity=media&active=1&position=1&message=Añadir enlace al robot de cocina');
  const { rule, errors } = formToRule(form, cfg.affiliate.networks, listRules(db).map((r) => r.id));
  assert.deepEqual(errors, []);
  assert.equal(rule.id, 'recetas-con-producto');
  assert.deepEqual(rule.detect.title_keywords, ['thermomix', 'airfryer']);
  upsertRule(db, rule, 'ana');
  applyRules(cfg, db);
  assert.equal(cfg.content_types[0].id, 'recetas-con-producto', 'prioridad 1 va primero');

  const page = analyzeHtml('<html><head><title>Receta en airfryer</title></head><body><article><p>x</p></article></body></html>', 'https://www.example.com/recetas/pollo', cfg);
  const c = classify(page, cfg.content_types);
  assert.equal(c.type.id, 'recetas-con-producto');
  assert.deepEqual(evaluate(page, c.type, cfg).map((i) => i.code), ['sin_afiliacion', 'indicacion']);

  moveRule(db, 'recetas-con-producto', 'down');
  applyRules(cfg, db);
  assert.equal(cfg.content_types[1].id, 'recetas-con-producto');

  // pausar
  upsertRule(db, { ...rule, active: false }, 'ana');
  applyRules(cfg, db);
  assert.ok(!cfg.content_types.some((t) => t.id === 'recetas-con-producto'));
  deleteRule(db, 'recetas-con-producto');
  applyRules(cfg, db);
  assert.equal(cfg._all_rules.length, 6, 'no se vuelve a sembrar el YAML si ya hay reglas');
});

test('validación del formulario', () => {
  const { errors } = formToRule(new URLSearchParams('name=&min_affiliate_links=-1&url_patterns=(['), cfg.affiliate.networks);
  assert.equal(errors.length, 3);
  const r2 = formToRule(new URLSearchParams('name=Sin señales&min_affiliate_links=1'), cfg.affiliate.networks);
  assert.match(r2.errors[0], /al menos una forma/);
});
