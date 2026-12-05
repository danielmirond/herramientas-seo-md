/**
 * Configuración de la pestaña «Afiliación» del Informe diario de MD.
 * Las normas por tipo de contenido se editan en la propia pestaña (Normas);
 * lo que hay aquí en content_types solo se usa la primera vez.
 *
 * Variables de entorno en Netlify (Site configuration → Environment variables):
 *   AFILIACION_SITEMAPS   URLs de sitemaps separadas por comas
 *   AFILIACION_RSS        URLs de feeds RSS separadas por comas (opcional)
 *   AMAZON_TAG            tags de Amazon válidos separados por comas (p. ej. mundodeportivo-21)
 *   TEAMS_WEBHOOK_URL     webhook del canal de Teams para las alertas
 *   TEAMS_REPORT_WEBHOOK_URL  (opcional) otro canal para el informe diario
 *   INFORME_URL           URL pública del informe (por defecto https://informe-diario-md.netlify.app)
 */
const lista = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const informe = (process.env.INFORME_URL || 'https://informe-diario-md.netlify.app').replace(/\/$/, '');

export default {
  site: {
    name: 'Mundo Deportivo',
    base_url: 'https://www.mundodeportivo.com',
    panel_url: `${informe}/afiliacion`,
    user_agent: 'MD-AffiliateMonitor/1.0 (+audiencias)',
  },
  sources: {
    sitemaps: lista(process.env.AFILIACION_SITEMAPS).map((url) => ({ url, max_age_hours: 72 })),
    rss: lista(process.env.AFILIACION_RSS).map((url) => ({ url, max_age_hours: 72 })),
    marfeel: { enabled: false },
  },
  crawl: {
    concurrency: 6,
    timeout_ms: 8000,             // cada tanda tiene ~22 s: no subir mucho
    max_urls_per_run: 400,
    interval_minutes: 60,
    recheck_after_hours: 24,
    recheck_open_alerts_hours: 3,
    content_selectors: ['[itemprop=articleBody]', '.article-modules', '.article-body', 'article', 'main'],
    ignore_selectors: ['nav', 'footer', 'aside', '.related', '.newsletter', '.comments', '.outbrain', '.taboola'],
  },
  affiliate: {
    networks: [
      { id: 'amazon', name: 'Amazon Afiliados', match: [{ host: 'amazon.es', param: 'tag' }, { host: 'amazon.com', param: 'tag' }, { host: 'amzn.to' }, { host: 'amzn.eu' }],
        ...(lista(process.env.AMAZON_TAG).length ? { expected: { tag: lista(process.env.AMAZON_TAG) } } : {}) },
      { id: 'awin', name: 'Awin', match: [{ host: 'awin1.com' }, { host: 'zenaps.com' }] },
      { id: 'tradedoubler', name: 'Tradedoubler', match: [{ host: 'tradedoubler.com' }] },
      { id: 'cj', name: 'CJ Affiliate', match: [{ host: 'anrdoezrs.net' }, { host: 'dpbolvw.net' }, { host: 'jdoqocy.com' }, { host: 'kqzyfj.com' }, { host: 'tkqlhce.com' }] },
      { id: 'admitad', name: 'Admitad', match: [{ host: 'ad.admitad.com' }] },
      { id: 'aliexpress', name: 'AliExpress Portals', match: [{ host: 's.click.aliexpress.com' }] },
      { id: 'webgains', name: 'Webgains', match: [{ host: 'track.webgains.com' }] },
    ],
    require_rel: ['sponsored'],
  },
  // Punto de partida (se editan en la pestaña Normas)
  content_types: [
    { id: 'guia-compra', name: 'Guía de compra / Comparativa', detect: { mode: 'any', url_patterns: ['/mejores-', 'comparativa'], title_keywords: ['mejores', 'comparativa', 'guía de compra'], schema_types: ['ItemList'] }, rules: { min_affiliate_links: 3, severity: 'alta' } },
    { id: 'review', name: 'Review / Análisis de producto', detect: { mode: 'any', url_patterns: ['/analisis/', '/review/'], schema_types: ['Review', 'Product'] }, rules: { min_affiliate_links: 1, severity: 'alta' } },
    { id: 'ofertas', name: 'Ofertas / Chollos', detect: { mode: 'any', title_keywords: ['oferta', 'chollo', 'descuento', 'black friday', 'rebajas', 'prime day'] }, rules: { min_affiliate_links: 2, severity: 'alta' } },
  ],
  exclude: { url_patterns: ['/tag/', '/autor/', '/directo/'] },
  teams: {
    enabled: Boolean(process.env.TEAMS_WEBHOOK_URL),
    webhook_url: '${TEAMS_WEBHOOK_URL}',
    format: process.env.TEAMS_FORMAT || 'messagecard',   // 'adaptivecard' si usáis Workflows
    min_severity: 'media',
    notify_resolved: true,
    max_items_per_message: 15,
  },
  reports: { daily: { enabled: true, hour: 9, timezone: 'Europe/Madrid', teams: true, webhook_url: '${TEAMS_REPORT_WEBHOOK_URL}', top_n: 10, stale_hours: 72 } },
};
