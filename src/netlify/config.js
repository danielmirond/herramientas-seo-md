/**
 * Configuración de la pestaña «Afiliación» del Informe diario de MD.
 * Las normas por tipo de contenido se editan en la propia pestaña (Normas);
 * lo que hay aquí en content_types solo se usa la primera vez.
 *
 * Variables de entorno en Netlify (Site configuration → Environment variables):
 *   AFILIACION_SITEMAPS   URLs de sitemaps separadas por comas (si no hay ni sitemaps ni RSS, se usa el
 *                         sitemap de noticias del robots.txt de MD o, si no, los RSS de la portada)
 *   AFILIACION_RSS        URLs de feeds RSS separadas por comas (opcional)
 *   AMAZON_TAG            tags de Amazon válidos separados por comas (p. ej. mundodeportivo-21)
 *   TEAMS_WEBHOOK_URL     webhook del canal de Teams para las alertas
 *   TEAMS_REPORT_WEBHOOK_URL  (opcional) otro canal para el informe diario
 *   INFORME_URL           URL pública del informe (por defecto https://informe-diario-md.netlify.app)
 */
export const DIRECTO_MOTOR = '/motor/(?:f1|motogp)/\\d{8}/\\d+/(?=(?:[^/]*-)?(?:en-)?directo[-.])(?=[^/]*(?:f1|formula-1|motogp|moto2|moto3|gp|gran-premio|libres|clasificacion|carrera|sprint|practica|test))';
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
    sitemaps: lista(process.env.AFILIACION_SITEMAPS || process.env.HOY_SITEMAPS).map((url) => ({ url, max_age_hours: 72 })),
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
    recheck_live_days: 3,         // piezas con «revisar cada» en su norma: durante cuántos días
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
  // Gana la primera que coincide: las más específicas, arriba.
  content_types: [
    {
      id: 'directo-f1-motogp', name: 'Directo de F1 / MotoGP',
      // /motor/f1|motogp/… con «directo» en el slug y una palabra de sesión o carrera.
      // Deja fuera entrevistas como «…vemos-cosas-directo…».
      detect: { mode: 'any', url_patterns: [DIRECTO_MOTOR] },
      rules: { min_affiliate_links: 1, severity: 'alta', recheck_hours: 1,
        message: 'Directo de F1/MotoGP: debe llevar el enlace de afiliación a la plataforma que lo emite (DAZN, Movistar Plus+…) con rel="sponsored".' },
    },
    {
      id: 'horarios', name: 'Horarios / Dónde ver',
      detect: { mode: 'any', url_patterns: ['/horarios/'],
        title_keywords: ['dónde ver', 'dónde verlo', 'dónde verla', 'dónde seguir', 'a qué hora empieza', 'a qué hora juega', 'a qué hora es', 'horario y canal', 'horario, canal', 'canal y horario', 'por TV'] },
      rules: { min_affiliate_links: 1, severity: 'alta', recheck_hours: 6,
        message: 'Pieza de horarios: debe llevar el enlace de afiliación de la plataforma que emite el evento con rel="sponsored".' },
    },
    {
      // Pausada: activarla en Normas si también se exige en el resto de directos
      id: 'directo-otros', name: 'Directo (resto de deportes)', active: false,
      detect: { mode: 'any', url_patterns: ['/\\d{8}/\\d+/(?:[^/]*-)?(?:en-)?directo[-.]'], schema_types: ['LiveBlogPosting'] },
      rules: { min_affiliate_links: 1, severity: 'media', recheck_hours: 2 },
    },
    { id: 'guia-compra', name: 'Guía de compra / Comparativa', detect: { mode: 'any', url_patterns: ['/mejores-(?![^/]*(?:galeria|looks|imagenes|fotos))', 'comparativa'], title_keywords: ['comparativa', 'guía de compra', 'cuál comprar', 'calidad-precio', 'calidad precio'] }, rules: { min_affiliate_links: 3, severity: 'alta' } },
    { id: 'review', name: 'Review / Análisis de producto', detect: { mode: 'any', url_patterns: ['/analisis/', '/review/'], schema_types: ['Review', 'Product'] }, rules: { min_affiliate_links: 1, severity: 'alta' } },
    { id: 'ofertas', name: 'Ofertas / Chollos', detect: { mode: 'any', title_keywords: ['ofertas de', 'en oferta', 'chollo', 'black friday', 'cyber monday', 'rebajas', 'prime day'] }, rules: { min_affiliate_links: 2, severity: 'alta' } },
  ],
  exclude: { url_patterns: ['/tag/', '/autor/'] },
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
