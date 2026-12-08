// Clasifica las tendencias de Google Trends con Claude (salida estructurada).
// Clave: ANTHROPIC_API_KEY en el entorno o, si falta, la del .env de ~/trends-tracker (misma cuenta).
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

function clave() {
  if (process.env.ANTHROPIC_API_KEY) return;
  try {
    const env = fs.readFileSync(path.join(process.env.HOME || "", "trends-tracker", ".env"), "utf8");
    const m = env.match(/^ANTHROPIC_API_KEY=["']?([^"'\r\n]+)/m);
    if (m) process.env.ANTHROPIC_API_KEY = m[1];
  } catch {}
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Sin ANTHROPIC_API_KEY");
}

const Salida = z.object({
  tendencias: z.array(z.object({
    n: z.number().int(),
    categoria: z.enum(["deportiva", "entretenimiento", "no_deportiva"]),
    deporte: z.string().describe("Deporte o competición si es deportiva; vacío si no"),
    motivo: z.string().describe("Por qué está en tendencia, en 8-14 palabras, en español"),
  })),
});

const SISTEMA = `Clasificas tendencias de búsqueda de Google Trends España para el equipo SEO de Mundo Deportivo, un diario deportivo que también publica actualidad y entretenimiento.
Para cada tendencia devuelve una categoría:
- "deportiva": deportes, deportistas, clubes, competiciones, motor, apuestas deportivas, eSports.
- "entretenimiento": televisión, cine, series, música, famosos y prensa rosa, videojuegos, realities, premios.
- "no_deportiva": todo lo demás (política, economía, sucesos, tiempo, loterías, salud, tecnología, educación…).
Usa las noticias asociadas para decidir. Devuelve exactamente una entrada por tendencia, con el mismo número n.`;

export async function clasificarConModelo(trends) {
  clave();
  const client = new Anthropic();
  const lista = trends.map((t, i) => `${i + 1}. "${t.termino}" (${t.trafico || "?"} búsquedas)` + (t.noticias.length ? "\n   Noticias: " + t.noticias.slice(0, 3).map((n) => `${n.titulo} [${n.medio}]`).join(" | ") : "")).join("\n");
  const res = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(Salida) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SISTEMA,
    messages: [{ role: "user", content: `Tendencias de hoy:\n${lista}` }],
  });
  if (res.stop_reason === "refusal") throw new Error("El modelo rechazó la petición");
  const texto = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const out = Salida.parse(JSON.parse(texto));
  const porN = new Map(out.tendencias.map((x) => [x.n, x]));
  return trends.map((_, i) => {
    const x = porN.get(i + 1);
    return x ? { categoria: x.categoria, deporte: x.deporte || undefined, motivo: x.motivo } : { categoria: "no_deportiva", motivo: "sin clasificar" };
  });
}
