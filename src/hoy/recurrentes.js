/**
 * Citas NO deportivas que vuelven cada año en España (lotería, festivos, consumo, TV y premios,
 * tradiciones, ciencia…) con la regla para calcular su fecha. Anticipar las cruza con la pauta
 * y propone las que no estén planificadas.
 *
 * Reglas:
 *  - { m, d }                 fecha fija
 *  - { pascua: n }            n días desde el Domingo de Resurrección
 *  - { m, wd, n }             n-ésimo día de la semana del mes (wd 0 = domingo; n = -1, el último)
 *  - { fechas: {año: 'MM-DD'} } fechas anunciadas (o calendario lunar); para los años que faltan
 *                             se usa la regla, si la hay, marcada como aproximada
 *  - aprox: true              la regla da una fecha aproximada: hay que confirmarla
 * «antes»: días de antelación orientativos para empezar a publicar (lo afina Search Console).
 */
export const CITAS = [
  // Lotería y sorteos
  { tema: 'Lotería de Navidad', cat: 'Lotería', m: 12, d: 22, antes: 30, claves: ['loteria navidad', 'gordo navidad', 'sorteo navidad'] },
  { tema: 'Lotería del Niño', cat: 'Lotería', m: 1, d: 6, antes: 10, claves: ['loteria nino', 'sorteo nino'] },
  // Festivos y tradiciones
  { tema: 'Campanadas de Nochevieja', cat: 'Tradiciones', m: 12, d: 31, antes: 10, claves: ['campanadas', 'nochevieja'] },
  { tema: 'Cabalgata de Reyes', cat: 'Tradiciones', m: 1, d: 5, antes: 5, claves: ['cabalgata', 'reyes magos'] },
  { tema: 'Blue Monday', cat: 'Sociedad', m: 1, wd: 1, n: 3, antes: 3, claves: ['blue monday'] },
  { tema: 'Año Nuevo chino', cat: 'Tradiciones', fechas: { 2026: '02-17', 2027: '02-06', 2028: '01-26', 2029: '02-13', 2030: '02-03' }, antes: 5, claves: ['ano nuevo chino'] },
  { tema: 'San Valentín', cat: 'Consumo', m: 2, d: 14, antes: 10, claves: ['san valentin'] },
  { tema: 'Martes de Carnaval', cat: 'Tradiciones', pascua: -47, antes: 10, claves: ['carnaval'] },
  { tema: 'Día de la Mujer (8M)', cat: 'Sociedad', m: 3, d: 8, antes: 3, claves: ['dia mujer', '8m'] },
  { tema: 'Fallas: la Cremà', cat: 'Tradiciones', m: 3, d: 19, antes: 7, claves: ['fallas', 'la crema'] },
  { tema: 'Día del Padre', cat: 'Consumo', m: 3, d: 19, antes: 10, claves: ['dia padre'] },
  { tema: 'Cambio de hora (horario de verano)', cat: 'Sociedad', m: 3, wd: 0, n: -1, antes: 5, claves: ['cambio hora'] },
  { tema: 'Semana Santa: Domingo de Ramos', cat: 'Festivos', pascua: -7, antes: 14, claves: ['semana santa', 'domingo ramos'] },
  { tema: 'Semana Santa: Jueves y Viernes Santo', cat: 'Festivos', pascua: -3, antes: 10, claves: ['jueves santo', 'viernes santo', 'procesiones'] },
  { tema: 'Feria de Abril de Sevilla', cat: 'Tradiciones', pascua: 13, antes: 7, claves: ['feria abril'] },
  { tema: 'Campaña de la Renta: inicio', cat: 'Sociedad', m: 4, wd: 3, n: 1, aprox: true, antes: 7, claves: ['renta', 'declaracion renta'] },
  { tema: 'Sant Jordi / Día del Libro', cat: 'Tradiciones', m: 4, d: 23, antes: 5, claves: ['sant jordi', 'dia libro'] },
  { tema: 'Día de la Madre', cat: 'Consumo', m: 5, wd: 0, n: 1, antes: 14, claves: ['dia madre'] },
  { tema: 'Met Gala', cat: 'TV y premios', m: 5, wd: 1, n: 1, antes: 3, claves: ['met gala'] },
  { tema: 'San Isidro', cat: 'Tradiciones', m: 5, d: 15, antes: 3, claves: ['san isidro'] },
  { tema: 'Selectividad (PAU)', cat: 'Sociedad', m: 6, wd: 2, n: 1, aprox: true, antes: 7, claves: ['selectividad', 'ebau', 'notas pau', 'examenes pau'] },
  { tema: 'Noche de San Juan', cat: 'Tradiciones', m: 6, d: 23, antes: 7, claves: ['san juan'] },
  { tema: 'Rebajas de verano', cat: 'Consumo', m: 7, d: 1, antes: 5, claves: ['rebajas'] },
  { tema: 'Orgullo (Madrid)', cat: 'Sociedad', m: 7, wd: 6, n: 1, aprox: true, antes: 7, claves: ['orgullo'] },
  { tema: 'San Fermín: chupinazo', cat: 'Tradiciones', m: 7, d: 6, antes: 7, claves: ['san fermin', 'chupinazo', 'encierro'] },
  { tema: 'Amazon Prime Day', cat: 'Consumo', m: 7, wd: 2, n: 2, aprox: true, antes: 7, claves: ['prime day'] },
  { tema: 'Perseidas', cat: 'Ciencia', m: 8, d: 12, antes: 5, claves: ['perseidas', 'lagrimas san lorenzo'] },
  { tema: 'La Tomatina', cat: 'Tradiciones', m: 8, wd: 3, n: -1, antes: 3, claves: ['tomatina'] },
  { tema: 'Vuelta al cole', cat: 'Consumo', m: 9, d: 8, aprox: true, antes: 14, claves: ['vuelta cole'] },
  { tema: 'Premios Nobel', cat: 'Ciencia', m: 10, wd: 1, n: 1, aprox: true, antes: 2, claves: ['nobel'] },
  { tema: 'Fiesta Nacional: desfile del 12 de octubre', cat: 'Festivos', m: 10, d: 12, antes: 3, claves: ['desfile 12 octubre', 'desfile fuerzas armadas', 'dia hispanidad'] },
  { tema: 'Premios Princesa de Asturias', cat: 'TV y premios', m: 10, wd: 5, n: -1, aprox: true, antes: 3, claves: ['princesa asturias'] },
  { tema: 'Cambio de hora (horario de invierno)', cat: 'Sociedad', m: 10, wd: 0, n: -1, antes: 5, claves: ['cambio hora'] },
  { tema: 'Halloween', cat: 'Tradiciones', m: 10, d: 31, antes: 10, claves: ['halloween'] },
  { tema: 'Black Friday', cat: 'Consumo', m: 11, wd: 4, n: 4, mas: 1, antes: 14, claves: ['black friday'] },
  { tema: 'Cyber Monday', cat: 'Consumo', m: 11, wd: 4, n: 4, mas: 4, antes: 3, claves: ['cyber monday'] },
  { tema: 'Spotify Wrapped', cat: 'Sociedad', m: 12, wd: 3, n: 1, aprox: true, antes: 2, claves: ['wrapped'] },
  { tema: 'Puente de la Constitución', cat: 'Festivos', m: 12, d: 6, antes: 7, claves: ['puente diciembre', 'constitucion'] },
  { tema: 'Discurso de Navidad del Rey', cat: 'TV y premios', m: 12, d: 24, antes: 2, claves: ['discurso rey'] },
  { tema: 'Día de los Inocentes', cat: 'Tradiciones', m: 12, d: 28, antes: 2, claves: ['inocentes'] },
  { tema: 'Mobile World Congress', cat: 'Ciencia', m: 3, wd: 1, n: 1, aprox: true, antes: 5, claves: ['mobile world congress', 'mwc'] },
  // Eurovisión, Óscar y Goya: fechas anunciadas cuando se conocen; si no, la regla (aproximada)
  { tema: 'Benidorm Fest: final', cat: 'TV y premios', m: 2, wd: 6, n: 1, aprox: true, antes: 14, claves: ['benidorm fest'] },
  { tema: 'Eurovisión: semifinales', cat: 'TV y premios', fechas: { 2025: '05-13', 2026: '05-12' }, m: 5, wd: 6, n: 3, mas: -4, aprox: true, antes: 7, claves: ['eurovision semifinal'] },
  { tema: 'Eurovisión: final', cat: 'TV y premios', fechas: { 2025: '05-17', 2026: '05-16' }, m: 5, wd: 6, n: 3, aprox: true, antes: 21, claves: ['eurovision'] },
  { tema: 'Premios Goya: nominaciones', cat: 'TV y premios', fechas: { 2025: '12-03' }, m: 12, wd: 3, n: 1, aprox: true, antes: 2, claves: ['goya nominaciones', 'nominados goya'] },
  { tema: 'Premios Goya: gala', cat: 'TV y premios', fechas: { 2025: '02-08', 2026: '02-28' }, m: 2, wd: 6, n: 2, aprox: true, antes: 10, claves: ['goya'] },
  { tema: 'Premios Óscar: nominaciones', cat: 'TV y premios', fechas: { 2026: '01-22' }, m: 1, wd: 4, n: 4, aprox: true, antes: 3, claves: ['oscar nominaciones', 'nominados oscar', 'nominaciones oscar'] },
  { tema: 'Premios Óscar: gala', cat: 'TV y premios', fechas: { 2025: '03-02', 2026: '03-15', 2027: '03-14' }, m: 3, wd: 0, n: 2, aprox: true, antes: 10, claves: ['oscar', 'oscars'] },
  // Más galas y citas con mucha búsqueda en España
  { tema: 'Premios Grammy', cat: 'TV y premios', m: 2, wd: 0, n: 1, aprox: true, antes: 3, claves: ['grammy', 'grammys'] },
  { tema: 'Super Bowl: espectáculo del descanso', cat: 'TV y premios', m: 2, wd: 0, n: 2, aprox: true, antes: 7, claves: ['super bowl descanso', 'halftime show', 'medio tiempo super bowl'] },
  { tema: 'Premios Emmy', cat: 'TV y premios', m: 9, wd: 0, n: 3, aprox: true, antes: 3, claves: ['emmy', 'emmys'] },
  { tema: 'Festival de Cannes: inauguración', cat: 'TV y premios', m: 5, wd: 2, n: 2, aprox: true, antes: 3, claves: ['cannes'] },
  { tema: 'Festival de San Sebastián: inauguración', cat: 'TV y premios', m: 9, wd: 5, n: 3, aprox: true, antes: 3, claves: ['festival san sebastian', 'zinemaldia'] },
  { tema: 'Premios Ondas', cat: 'TV y premios', m: 11, wd: 4, n: 1, aprox: true, antes: 2, claves: ['premios ondas'] },
  { tema: 'Ramadán: inicio', cat: 'Tradiciones', fechas: { 2026: '02-18', 2027: '02-08', 2028: '01-28', 2029: '01-16', 2030: '01-06' }, antes: 3, claves: ['ramadan'] },
  { tema: 'Día de Todos los Santos', cat: 'Festivos', m: 11, d: 1, antes: 3, claves: ['todos santos'] },
  { tema: 'Día de Andalucía', cat: 'Festivos', m: 2, d: 28, antes: 2, claves: ['dia andalucia'] },
  { tema: 'Puente de mayo (Día del Trabajador)', cat: 'Festivos', m: 5, d: 1, antes: 5, claves: ['puente mayo', 'dia trabajador'] },
  { tema: 'Día del Orgullo Friki / Star Wars Day', cat: 'Sociedad', m: 5, d: 4, antes: 1, claves: ['star wars day'] },
  { tema: 'Eclipse / superluna', cat: 'Ciencia', fechas: { 2026: '08-12', 2027: '08-02', 2028: '01-26' }, antes: 30, claves: ['eclipse'] },
];

// Palabras sueltas que bastan para reconocer la cita en una tendencia (las demás claves necesitan 2+ palabras)
const DISTINTIVAS = new Set(['eurovision', 'halloween', 'goya', 'oscar', 'oscars', 'grammy', 'grammys', 'emmy', 'emmys', 'nobel', 'perseidas', 'tomatina', 'wrapped', 'inocentes', 'campanadas', 'nochevieja', 'cabalgata', 'carnaval', 'fallas', 'chupinazo', 'selectividad', 'ebau', 'rebajas', 'cannes', 'zinemaldia', 'ramadan', 'eclipse']);

/** Textos con los que reconocer la cita en una tendencia de hoy (evita palabras ambiguas como «pau» o «renta»). */
export const clavesSeñal = (c) => c.claves.filter((k) => k.split(' ').length >= 2 || DISTINTIVAS.has(k));

const P2 = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

/** Domingo de Resurrección (algoritmo anónimo gregoriano). */
export function pascua(y) {
  const a = y % 19; const b = Math.floor(y / 100); const c = y % 100;
  const d = Math.floor(b / 4); const e = b % 4; const f = Math.floor((b + 8) / 25); const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30; const i = Math.floor(c / 4); const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7; const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31); const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, mes, dia);
}

function nesimo(y, m, wd, n) {
  if (n > 0) { const pri = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return 1 + ((wd - pri + 7) % 7) + (n - 1) * 7; }
  const ult = new Date(Date.UTC(y, m, 0)); return ult.getUTCDate() - ((ult.getUTCDay() - wd + 7) % 7);
}

/** Fecha de una cita en un año (o null si no se conoce). */
export function fechaCita(c, y) {
  return fechaYPrecision(c, y)?.fecha || null;
}

/** { fecha, aprox }: la fecha anunciada si está en «fechas»; si no, la de la regla. */
export function fechaYPrecision(c, y) {
  if (c.fechas?.[y]) return { fecha: `${y}-${c.fechas[y]}`, aprox: false };
  if (c.pascua != null) { const p = Date.parse(pascua(y)); return { fecha: new Date(p + c.pascua * 864e5).toISOString().slice(0, 10), aprox: Boolean(c.aprox) }; }
  if (c.wd != null) return { fecha: iso(y, c.m, nesimo(y, c.m, c.wd, c.n) + (c.mas || 0)), aprox: Boolean(c.aprox) };
  if (c.m && c.d) return { fecha: `${y}-${P2(c.m)}-${P2(c.d)}`, aprox: Boolean(c.aprox) };
  return null;
}

/** Citas entre dos fechas (ISO), con la fecha en la que conviene empezar a publicar. */
export function citasEntre(desde, hasta, citas = CITAS) {
  const out = [];
  for (let y = Number(desde.slice(0, 4)); y <= Number(hasta.slice(0, 4)); y++) {
    for (const c of citas) {
      const { fecha, aprox } = fechaYPrecision(c, y) || {};
      if (fecha && fecha >= desde && fecha <= hasta) {
        out.push({ ...c, fecha, aprox, publicar_desde: new Date(Date.parse(fecha) - c.antes * 864e5).toISOString().slice(0, 10) });
      }
    }
  }
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** ¿El texto nombra la cita? (todas las palabras de alguna de sus claves, como palabras enteras) */
export function enTema(tema, claves) {
  const t = ` ${String(tema ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return claves.some((k) => k.split(' ').every((w) => t.includes(` ${w} `)));
}

/** La cita del calendario a la que se refiere un tema (o null). */
export const citaDe = (tema, citas = CITAS) => citas.find((c) => enTema(tema, c.claves)) || null;
