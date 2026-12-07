import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { analyzeHtml, classify, evaluate, matchNetwork } from '../src/analyzer.js';

const cfg = loadConfig(new URL('../config/rules.example.yaml', import.meta.url).pathname);
const page = (url, body, head = '') => analyzeHtml(`<html><head>${head}</head><body><article>${body}</article><aside><a href="https://www.amazon.es/dp/X?tag=mimedio-21">lateral</a></aside></body></html>`, url, cfg);

test('reconoce redes por host y parámetro', () => {
  assert.equal(matchNetwork('https://www.amazon.es/dp/B0?tag=mimedio-21', cfg.affiliate.networks).network.id, 'amazon');
  assert.equal(matchNetwork('https://www.amazon.es/dp/B0', cfg.affiliate.networks), null, 'Amazon sin tag no es afiliación');
  assert.equal(matchNetwork('https://amzn.to/abc', cfg.affiliate.networks).network.id, 'amazon');
  assert.equal(matchNetwork('https://www.awin1.com/cread.php?x=1', cfg.affiliate.networks).network.id, 'awin');
  assert.equal(matchNetwork('https://www.example.com/go/producto', cfg.affiliate.networks).network.id, 'redirect-interno');
  assert.equal(matchNetwork('https://www.example.com/noticia', cfg.affiliate.networks), null);
});

test('guía de compra sin afiliación -> alerta alta (ignora aside)', () => {
  const p = page('https://www.example.com/tecnologia/mejores-auriculares', '<h1>Los mejores auriculares</h1><a href="/otra">interno</a>');
  const c = classify(p, cfg.content_types);
  assert.equal(c.type.id, 'guia-compra');
  const issues = evaluate(p, c.type, cfg);
  assert.equal(issues[0].code, 'sin_afiliacion');
  assert.equal(issues[0].severity, 'alta');
});

test('pocos enlaces, tag incorrecto y rel faltante', () => {
  const p = page('https://www.example.com/tecnologia/mejores-moviles',
    '<a rel="sponsored" href="https://www.amazon.es/dp/1?tag=mimedio-21">a</a><a href="https://www.amazon.es/dp/2?tag=otromedio-21">b</a>');
  const issues = evaluate(p, classify(p, cfg.content_types).type, cfg).map((i) => i.code);
  assert.deepEqual(issues, ['pocos_enlaces', 'tag_incorrecto', 'rel_faltante']);
});

test('detección por schema y por sección', () => {
  const review = page('https://www.example.com/x/algo', '<p>hola</p>', '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Review"}]}</script>');
  assert.equal(classify(review, cfg.content_types).type.id, 'review');
  const ofertas = page('https://www.example.com/ofertas/tele-barata', '<a rel="sponsored" href="https://www.elcorteingles.es/x?utm_source=a">x</a><a rel="sponsored" href="https://www.elcorteingles.es/y?utm_source=a">y</a>');
  const c = classify(ofertas, cfg.content_types);
  assert.equal(c.type.id, 'ofertas');
  assert.deepEqual(evaluate(ofertas, c.type, cfg).map((i) => i.code), ['red_no_permitida']);
});

test('contenido sin norma no genera incidencias', () => {
  const p = page('https://www.example.com/politica/pleno', '<p>texto</p>');
  assert.equal(classify(p, cfg.content_types), null);
  assert.deepEqual(evaluate(p, null, cfg), []);
});

test('cumple la norma', () => {
  const links = [1, 2, 3].map((i) => `<a rel="sponsored nofollow" href="https://amzn.to/${i}">p${i}</a>`).join('');
  const p = page('https://www.example.com/hogar/mejores-aspiradoras', links);
  assert.deepEqual(evaluate(p, classify(p, cfg.content_types).type, cfg), []);
});

test('los iframes de módulos de producto cuentan como afiliación (sin exigir rel)', () => {
  const cfgFrames = { ...cfg, affiliate: { ...cfg.affiliate, networks: [...cfg.affiliate.networks, { id: 'monetise', name: 'Monetise', match: [{ host: 'themonetise.com' }, { host: 'themonetise.es' }] }] } };
  const html = `<html><body><article>
    <iframe class="iframe-resize" src="https://priceboxes.themonetise.com/abc/1.html"></iframe>
    <iframe src="https://priceboxes.themonetise.com/abc/2.html"></iframe>
    <iframe src="https://www.youtube.com/embed/x"></iframe>
    <a class="c-button__action" href="https://redirect.prd.themonetise.es/short/x" rel="nofollow noreferrer">Activa tu cuenta</a>
  </article></body></html>`;
  const p = analyzeHtml(html, 'https://www.example.com/elrecomendador/ofertas/x.html', cfgFrames);
  assert.equal(p.affiliate_count, 3);
  assert.equal(p.by_network.monetise, 3);
  const frames = p.affiliate_links.filter((l) => l.kind === 'iframe');
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0].missing_rel, [], 'un iframe no lleva rel');
  assert.deepEqual(p.affiliate_links.find((l) => l.kind === 'link').missing_rel, ['sponsored']);
});
