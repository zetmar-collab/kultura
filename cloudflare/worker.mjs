import { dispatch, enabled, subscription } from './push.mjs';
import { readData } from '../public/data.js';
export async function upstream() {
  return readData(
    await fetch('https://raw.githubusercontent.com/zetmar-collab/kultura/data/events.json', {
      signal: AbortSignal.timeout(6500),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 900, '400-599': 0 } },
    }),
  );
}
async function latest(env) {
  const [online, backup] = await Promise.all([
    upstream().catch(() => null),
    env.ASSETS.fetch(new Request('https://kultura.zetmar.com.pl/data/events.json')).then(readData).catch(() => null),
  ]);
  if (backup && (!online || Date.parse(backup.updated) > Date.parse(online.updated))) {
    return { data: backup, origin: 'backup' };
  }
  return { data: online, origin: 'online' };
}
// Zapasowe źródło dla importera CI. Zwracamy tylko pole tabeli z jednego stałego adresu.
async function sourceTable() {
  try {
    const res = await fetch('https://www.gov.pl/web/kultura/odkryj-kulture', {
      signal: AbortSignal.timeout(15000),
      cf: { cacheEverything: true, cacheTtlByStatus: { '200': 1800, '400-599': 0 } },
    });
    if (!res.ok) throw Error();
    const match = /<pre id="registerData"[^>]*>([\s\S]*?)<\/pre>/.exec(await res.text());
    const { data } = JSON.parse(match[1]);
    if (typeof data !== 'string' || !data.includes('Nazwa wydarzenia')) throw Error();
    return Response.json({ data }, { headers: { 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return new Response('Tabela niedostępna', { status: 502 });
  }
}
export default {
  async scheduled(_event, env) {
    if (enabled(env)) {
      const { data } = await latest(env);
      if (data) await dispatch(env, data);
    }
  },
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/source' && request.method === 'GET') return sourceTable();
    if (path === '/api/push') return subscription(request, env, async () => (await latest(env)).data);
    if (path !== '/data/events.json') return env.ASSETS.fetch(request);
    const { data, origin } = await latest(env);
    if (!data) return new Response('Brak danych', { status: 503 });
    return Response.json(data, {
      headers: { 'X-Kultura': origin, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' },
    });
  },
};
