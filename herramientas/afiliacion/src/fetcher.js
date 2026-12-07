export async function fetchText(url, cfg, { accept = 'text/html,application/xhtml+xml' } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), cfg.crawl.timeout_ms || 15000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': cfg.site.user_agent, Accept: accept, 'Accept-Language': 'es-ES,es;q=0.9' },
      redirect: 'follow',
      signal: ctrl.signal,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, finalUrl: res.url || url, text };
  } catch (err) {
    return { ok: false, status: 0, finalUrl: url, text: '', error: err.name === 'AbortError' ? 'timeout' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

/** Ejecuta fn sobre items con un máximo de `limit` tareas simultáneas. */
export async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}
