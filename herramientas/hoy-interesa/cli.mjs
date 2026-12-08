// Propuesta de «Hoy interesa» en la terminal, en Markdown. Uso: node cli.mjs [horas] [--sin-x] [--texto]
import { propuesta, markdownPropuesta, textoPropuesta } from "./lib/propuesta.mjs";
const args = process.argv.slice(2);
const horas = Number(args.find((a) => /^\d+$/.test(a))) || 12;
const p = await propuesta({ horas, conX: !args.includes("--sin-x") });
console.log(args.includes("--texto") ? textoPropuesta(p) : markdownPropuesta(p));
