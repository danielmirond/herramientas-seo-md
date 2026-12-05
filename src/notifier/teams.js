import { SEVERITY_RANK } from '../analyzer.js';

const COLORS = { alta: 'D7263D', media: 'F49D37', baja: '3F88C5', ok: '2E933C' };
const EMOJI = { alta: '🔴', media: '🟠', baja: '🔵' };
const fmtPv = (n) => (n ? `${Number(n).toLocaleString('es-ES')} PV` : '');
const esc = (s) => String(s ?? '').replace(/[[\]]/g, '').replace(/\|/g, '/');
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

const panelLink = (cfg, id) => (cfg.site.panel_url ? `${cfg.site.panel_url.replace(/\/$/, '')}/alert/${id}` : null);

/* ------------------------- Incoming Webhook (MessageCard) ------------------------- */
function messageCard(cfg, { title, color, intro, items, resolved }) {
  const sections = items.map((a) => ({
    activityTitle: `${resolved ? '✅' : EMOJI[a.severity] || ''} [${esc(a.title || a.url)}](${a.url})`,
    activitySubtitle: [a.content_type_name, a.section, fmtPv(a.pageviews)].filter(Boolean).join(' · '),
    text: resolved ? 'Corregida: ya cumple la norma.' : a.issues.map((i) => `• ${esc(i.message)}`).join('<br>'),
    ...(panelLink(cfg, a.id) ? { potentialAction: [{ '@type': 'OpenUri', name: 'Ver en el panel', targets: [{ os: 'default', uri: panelLink(cfg, a.id) }] }] } : {}),
    markdown: true,
  }));
  return {
    '@type': 'MessageCard',
    '@context': 'http://schema.org/extensions',
    themeColor: color,
    summary: title,
    title,
    text: intro,
    sections,
    ...(cfg.site.panel_url ? { potentialAction: [{ '@type': 'OpenUri', name: 'Abrir panel de alertas', targets: [{ os: 'default', uri: cfg.site.panel_url }] }] } : {}),
  };
}

/* ------------------------- Workflows (Adaptive Card) ------------------------- */
function adaptiveCard(cfg, { title, intro, items, resolved }) {
  const body = [
    { type: 'TextBlock', text: title, weight: 'Bolder', size: 'Medium', wrap: true },
    ...(intro ? [{ type: 'TextBlock', text: intro, wrap: true, isSubtle: true }] : []),
  ];
  for (const a of items) {
    body.push({
      type: 'Container', separator: true, spacing: 'Medium',
      items: [
        { type: 'TextBlock', text: `${resolved ? '✅' : EMOJI[a.severity] || ''} [${esc(a.title || a.url)}](${a.url})`, wrap: true, weight: 'Bolder' },
        { type: 'TextBlock', text: [a.content_type_name, a.section, fmtPv(a.pageviews)].filter(Boolean).join(' · '), wrap: true, isSubtle: true, spacing: 'None' },
        { type: 'TextBlock', text: resolved ? 'Corregida: ya cumple la norma.' : a.issues.map((i) => `- ${esc(i.message)}`).join('\n'), wrap: true },
      ],
    });
  }
  const actions = cfg.site.panel_url ? [{ type: 'Action.OpenUrl', title: 'Abrir panel de alertas', url: cfg.site.panel_url }] : [];
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      content: { $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', msteams: { width: 'Full' }, body, actions },
    }],
  };
}

export async function post(cfg, payload, url = cfg.teams.webhook_url) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await res.text().catch(() => '');
  // El Incoming Webhook clásico responde 200 con "1"; con errores puede devolver 200 + texto de error.
  if (!res.ok || /error|failed/i.test(text)) throw new Error(`Teams HTTP ${res.status}: ${text.slice(0, 200)}`);
}

export function buildPayloads(cfg, { opened = [], resolved = [] }) {
  const t = cfg.teams;
  const min = SEVERITY_RANK[t.min_severity] || 1;
  const toSend = opened.filter((a) => (SEVERITY_RANK[a.severity] || 1) >= min);
  const build = t.format === 'adaptivecard' ? adaptiveCard : messageCard;
  const per = Math.max(1, t.max_items_per_message || 15);
  const payloads = [];

  const groups = chunk(toSend, per);
  groups.forEach((items, i) => {
    const counts = ['alta', 'media', 'baja'].map((s) => [s, toSend.filter((a) => a.severity === s).length]).filter(([, n]) => n);
    payloads.push({
      ids: items.map((a) => a.id), kind: 'opened',
      body: build(cfg, {
        title: `${cfg.site.name}: ${toSend.length} URL(s) incumplen la norma de afiliación${groups.length > 1 ? ` (${i + 1}/${groups.length})` : ''}`,
        color: COLORS[items.some((a) => a.severity === 'alta') ? 'alta' : 'media'],
        intro: [t.mention_text, counts.map(([s, n]) => `${EMOJI[s]} ${n} ${s}`).join('  ')].filter(Boolean).join(' '),
        items,
      }),
    });
  });

  if (t.notify_resolved && resolved.length) {
    chunk(resolved, per).forEach((items) => payloads.push({
      ids: items.map((a) => a.id), kind: 'resolved',
      body: build(cfg, { title: `${cfg.site.name}: ${resolved.length} URL(s) corregida(s)`, color: COLORS.ok, intro: '', items, resolved: true }),
    }));
  }
  return payloads;
}

/** Envía las alertas nuevas y las resueltas. Devuelve ids notificados por tipo. */
export async function notifyTeams(cfg, data, log = console) {
  const out = { opened: [], resolved: [], errors: [] };
  if (!cfg.teams.enabled) return out;
  if (!cfg.teams.webhook_url) { out.errors.push('Teams: falta TEAMS_WEBHOOK_URL'); return out; }
  for (const p of buildPayloads(cfg, data)) {
    try {
      await post(cfg, p.body);
      out[p.kind].push(...p.ids);
    } catch (e) {
      out.errors.push(e.message);
      log.warn?.(`[teams] ${e.message}`);
    }
  }
  return out;
}

export async function sendTestMessage(cfg) {
  const body = cfg.teams.format === 'adaptivecard'
    ? adaptiveCard(cfg, { title: `✅ ${cfg.site.name}: conexión con Teams correcta`, intro: 'Mensaje de prueba del monitor de enlaces de afiliación.', items: [] })
    : messageCard(cfg, { title: `✅ ${cfg.site.name}: conexión con Teams correcta`, color: COLORS.ok, intro: 'Mensaje de prueba del monitor de enlaces de afiliación.', items: [] });
  await post(cfg, body);
}
