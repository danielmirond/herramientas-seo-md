/**
 * Almacenamiento clave -> JSON.
 *  - blobsStore: Netlify Blobs (producción, dentro de la app del informe)
 *  - fileStore:  carpeta local (desarrollo)
 *  - memoryStore: pruebas
 */
import fs from 'node:fs/promises';
import path from 'node:path';

export async function blobsStore(name = 'afiliacion') {
  const { getStore } = await import('@netlify/blobs');
  const s = getStore({ name, consistency: 'strong' });
  return {
    get: async (k) => (await s.get(k, { type: 'json' })) ?? null,
    set: (k, v) => s.setJSON(k, v),
  };
}

export function fileStore(dir) {
  const f = (k) => path.join(dir, `${k.replace(/[^a-z0-9_-]/gi, '_')}.json`);
  return {
    async get(k) {
      try { return JSON.parse(await fs.readFile(f(k), 'utf8')); } catch { return null; }
    },
    async set(k, v) {
      await fs.mkdir(dir, { recursive: true });
      const tmp = `${f(k)}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(v));
      await fs.rename(tmp, f(k));
    },
  };
}

export function memoryStore() {
  const m = new Map();
  return {
    get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null),
    set: async (k, v) => { m.set(k, structuredClone(v)); },
  };
}
