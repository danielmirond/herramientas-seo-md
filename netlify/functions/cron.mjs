// Función programada: cada 3 horas (a y 20) encola una revisión en segundo plano. Era cada hora; se bajó el 8-dic-2026
// porque las dos cuentas de Netlify agotaron sus 300 créditos mensuales y la función de fondo (hasta 15 min) es lo que más consume.
// Las funciones programadas tienen 10 s; la revisión completa va en revisar-background (hasta 15 min).
export default async () => {
  const origen = process.env.URL;
  if (!origen) return new Response('sin URL');
  const r = await fetch(`${origen}/.netlify/functions/revisar-background`, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RUN_TOKEN || ''}`, 'x-trigger': 'programada' },
  });
  console.log('revisión encolada', r.status);
  return new Response('ok');
};

export const config = { schedule: '20 */3 * * *' };
