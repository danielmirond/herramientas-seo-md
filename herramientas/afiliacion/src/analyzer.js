import * as cheerio from 'cheerio';

export const SEVERITY_RANK = { baja: 1, media: 2, alta: 3 };
export const maxSeverity = (list) =>
  list.reduce((acc, s) => (SEVERITY_RANK[s] > SEVERITY_RANK[acc] ? s : acc), 'baja');

const hostMatches = (host, pattern) => {
  host = host.toLowerCase().replace(/^www\./, '');
  pattern = pattern.toLowerCase().replace(/^www\./, '');
  return host === pattern || host.endsWith('.' + pattern);
};

/** Devuelve { network, matcher } si la URL es de afiliación según la config. */
export function matchNetwork(url, networks) {
  let u;
  try { u = url instanceof URL ? url : new URL(url); } catch { return null; }
  for (const network of networks) {
    for (const m of network.match) {
      if (m.host && !hostMatches(u.hostname, m.host)) continue;
      if (m.param && !u.searchParams.has(m.param)) continue;
      if (m.path && !new RegExp(m.path).test(u.pathname)) continue;
      return { network, matcher: m };
    }
  }
  return null;
}

function collectSchemaTypes($) {
  const types = new Set();
  const sections = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const t = node['@type'];
    if (t) (Array.isArray(t) ? t : [t]).forEach((x) => types.add(String(x)));
    if (node.articleSection) sections.push(...[].concat(node.articleSection));
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try { walk(JSON.parse($(el).contents().text())); } catch { /* JSON-LD roto: se ignora */ }
  });
  return { types: [...types], sections };
}

/** Extrae metadatos y enlaces del cuerpo del artículo. */
export function analyzeHtml(html, pageUrl, cfg) {
  const $ = cheerio.load(html);
  const base = new URL(pageUrl);
  const title = ($('meta[property="og:title"]').attr('content') || $('title').first().text() || $('h1').first().text() || '').trim();
  const canonical = $('link[rel="canonical"]').attr('href') || null;
  const schema = collectSchemaTypes($);
  const firstSegment = base.pathname.split('/').filter(Boolean)[0] || '';
  const section = (
    $('meta[property="article:section"]').attr('content') || schema.sections[0] || firstSegment
  ).toString().trim();

  const selectors = cfg.crawl.content_selectors || ['body'];
  const usedSelector = selectors.find((s) => $(s).length) || 'body';
  const root = $(usedSelector).first();
  for (const sel of cfg.crawl.ignore_selectors || []) root.find(sel).remove();

  const requireRel = (cfg.affiliate.require_rel || []).map((r) => r.toLowerCase());
  const links = [];
  // Enlaces <a href> y también módulos de producto embebidos como <iframe src>
  // (p. ej. priceboxes de Monetise): cuentan como afiliación de su red, sin rel.
  root.find('a[href], iframe[src], iframe[data-src]').each((_, el) => {
    const isFrame = el.tagName?.toLowerCase() === 'iframe';
    const raw = ($(el).attr(isFrame ? 'src' : 'href') || $(el).attr('data-src') || '').trim();
    if (!raw || /^(#|mailto:|tel:|javascript:|about:)/i.test(raw)) return;
    let abs;
    try { abs = new URL(raw, base); } catch { return; }
    const hit = matchNetwork(abs, cfg.affiliate.networks);
    if (!hit) return;
    const rel = ($(el).attr('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
    const link = {
      href: abs.toString(),
      text: isFrame ? `[iframe ${$(el).attr('title') || hit.network.name || hit.network.id}]` : $(el).text().replace(/\s+/g, ' ').trim().slice(0, 120),
      network: hit.network.id,
      kind: isFrame ? 'iframe' : 'link',
      rel,
      missing_rel: isFrame ? [] : requireRel.filter((r) => !rel.includes(r)),
      wrong_param: null,
    };
    for (const [param, allowed] of Object.entries(hit.network.expected || {})) {
      const val = abs.searchParams.get(param);
      if (val !== null && !allowed.includes(val)) link.wrong_param = `${param}=${val}`;
    }
    links.push(link);
  });

  const byNetwork = {};
  for (const l of links) byNetwork[l.network] = (byNetwork[l.network] || 0) + 1;

  return {
    url: pageUrl,
    title,
    canonical,
    section,
    schema_types: schema.types,
    content_selector: usedSelector,
    has_selector: (sel) => $(sel).length > 0,
    meta: (key) => $(`meta[name="${key}"]`).attr('content') ?? $(`meta[property="${key}"]`).attr('content') ?? null,
    affiliate_links: links,
    affiliate_count: links.length,
    by_network: byNetwork,
  };
}

const norm = (s) => (s || '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Devuelve el primer tipo de contenido cuyas señales coinciden, con el motivo. */
export function classify(page, contentTypes) {
  for (const type of contentTypes) {
    const d = type.detect || {};
    const checks = [];
    if (d.url_patterns?.length) checks.push(['url', d.url_patterns.some((p) => new RegExp(p, 'i').test(page.url))]);
    if (d.sections?.length) checks.push(['sección', d.sections.some((s) => norm(s) === norm(page.section))]);
    if (d.title_keywords?.length) checks.push(['título', d.title_keywords.some((k) => norm(page.title).includes(norm(k)))]);
    if (d.schema_types?.length) checks.push(['schema', d.schema_types.some((t) => page.schema_types.includes(t))]);
    if (d.selectors?.length) checks.push(['selector', d.selectors.some((s) => page.has_selector(s))]);
    if (d.meta && Object.keys(d.meta).length) {
      checks.push(['meta', Object.entries(d.meta).some(([k, re]) => new RegExp(re, 'i').test(page.meta(k) ?? ''))]);
    }
    if (!checks.length) continue;
    const ok = (d.mode || 'any') === 'all' ? checks.every(([, v]) => v) : checks.some(([, v]) => v);
    if (ok) return { type, matched_by: checks.filter(([, v]) => v).map(([k]) => k) };
  }
  return null;
}

/** Aplica las normas del tipo de contenido. Devuelve la lista de incidencias. */
export function evaluate(page, type, cfg) {
  if (!type) return [];
  const r = type.rules || {};
  const sev = r.severity || 'media';
  const issues = [];
  const min = r.min_affiliate_links ?? 1;
  const netName = (id) => cfg.affiliate.networks.find((n) => n.id === id)?.name || id;

  if (page.affiliate_count === 0 && min > 0) {
    issues.push({ code: 'sin_afiliacion', severity: sev, message: `Sin enlaces de afiliación (mínimo ${min} para "${type.name}")` });
  } else if (page.affiliate_count < min) {
    issues.push({ code: 'pocos_enlaces', severity: sev, message: `${page.affiliate_count} enlace(s) de afiliación; mínimo ${min} para "${type.name}"` });
  }
  if (r.max_affiliate_links != null && page.affiliate_count > r.max_affiliate_links) {
    issues.push({ code: 'exceso_enlaces', severity: 'media', message: `${page.affiliate_count} enlaces; máximo ${r.max_affiliate_links}` });
  }
  if (r.networks_any?.length && page.affiliate_count > 0 && !r.networks_any.some((id) => page.by_network[id])) {
    issues.push({ code: 'red_no_permitida', severity: sev, message: `Ningún enlace de: ${r.networks_any.map(netName).join(', ')}` });
  }
  for (const id of r.networks_all || []) {
    if (!page.by_network[id]) issues.push({ code: 'falta_red', severity: sev, message: `Falta enlace de ${netName(id)}` });
  }
  const wrong = page.affiliate_links.filter((l) => l.wrong_param);
  if (wrong.length) {
    issues.push({ code: 'tag_incorrecto', severity: r.wrong_tag_severity || 'alta', message: `${wrong.length} enlace(s) con parámetro de afiliado incorrecto (${[...new Set(wrong.map((l) => l.wrong_param))].join(', ')})` });
  }
  const noRel = page.affiliate_links.filter((l) => l.missing_rel.length);
  if (noRel.length) {
    issues.push({ code: 'rel_faltante', severity: 'baja', message: `${noRel.length} enlace(s) de afiliación sin rel="${cfg.affiliate.require_rel.join(' ')}"` });
  }
  return issues;
}

export function isExcluded(url, cfg) {
  return (cfg.exclude?.url_patterns || []).some((p) => new RegExp(p, 'i').test(url));
}
