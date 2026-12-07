// Función programada: cada hora (a y 20) encola una revisión en segundo plano.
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

export const config = { schedule: '20 * * * *' };
