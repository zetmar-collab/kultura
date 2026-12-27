import { buildPushPayload } from '@block65/webcrypto-web-push';
import { catalog, names } from '../public/logic.js';
import { todayPL } from '../public/data.js';

export const enabled = (env) => !!(env.ALERTS && env.VAPID_PUBLIC && env.VAPID_PRIVATE);
function valid(sub) {
  try {
    const url = new URL(sub.endpoint);
    return (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      /^(fcm\.googleapis\.com|(?:updates\.)?push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(
        url.hostname,
      ) &&
      /^[\w-]{87}$/.test(sub.keys.p256dh) &&
      /^[\w-]{22}$/.test(sub.keys.auth)
    );
  } catch {
    return false;
  }
}
function match(events, filter) {
  const day = todayPL();
  return events.filter(
    (e) =>
      e.end >= day &&
      e.cities.includes(filter.city) &&
      (!filter.region || e.region === filter.region) &&
      (!filter.categories.length || e.tags.some((t) => filter.categories.includes(t))),
  );
}
export async function subscription(request, env, load) {
  if (!enabled(env)) return Response.json({ publicKey: null }, { status: 503 });
  if (request.method === 'GET') return Response.json({ publicKey: env.VAPID_PUBLIC });
  const bad = () => new Response(null, { status: 400 });
  if (
    !['POST', 'DELETE'].includes(request.method) ||
    request.headers.get('Origin') !== new URL(request.url).origin ||
    request.headers.get('Content-Type') !== 'application/json' ||
    Number(request.headers.get('Content-Length') || Infinity) > 8192
  )
    return bad();
  const data = await request.json().catch(() => null);
  if (!valid(data?.subscription)) return bad();
  const { subscription: sub, city, categories, region } = data;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(sub.endpoint + '|' + sub.keys.auth),
  );
  const key = 'alert:' + Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
  if (request.method === 'DELETE') await env.ALERTS.delete(key);
  else {
    if (
      !city ||
      typeof city !== 'string' ||
      typeof region !== 'string' ||
      !Array.isArray(categories) ||
      categories.length > 14 ||
      categories.some((t) => typeof t !== 'string' || !Object.hasOwn(names, t))
    )
      return bad();
    const events = catalog((await load()).events);
    if (!events.some((e) => e.cities.includes(city) && (!region || e.region === region))) return bad();
    const filter = { city, region, categories };
    await env.ALERTS.put(key, JSON.stringify({ sub, filter, ids: match(events, filter).map((e) => e.id) }));
  }
  return new Response(null, { status: 204 });
}
export async function dispatch(env, data, send = fetch) {
  const events = catalog(data.events);
  const vapid = {
    subject: 'https://kultura.zetmar.com.pl',
    publicKey: env.VAPID_PUBLIC,
    privateKey: env.VAPID_PRIVATE,
  };
  const store = env.ALERTS;
  let cursor = (await store.get('cursor')) || undefined;
  const page = await store.list({ prefix: 'alert:', cursor, limit: 20 });
  for (const { name } of page.keys) {
    const row = await store.get(name, 'json');
    if (!row || !valid(row.sub)) continue;
    const matches = match(events, row.filter);
    const known = new Set(row.ids);
    const added = matches.filter((e) => !known.has(e.id));
    if (!added.length) continue;
    const body =
      row.filter.city + ' • Nowe wydarzenia: ' + added.length + ' • ' + added[0].title.slice(0, 100);
    try {
      const payload = await buildPushPayload(
        { data: JSON.stringify({ body, id: added[0].id }), options: { ttl: 86400 } },
        row.sub,
        vapid,
      );
      const res = await send(row.sub.endpoint, {
        ...payload,
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      });
      if ([404, 410].includes(res.status)) await store.delete(name);
      else if (res.ok) await store.put(name, JSON.stringify({ ...row, ids: matches.map((e) => e.id) }));
    } catch {
      console.warn('Nie udało się dostarczyć alertu');
    }
  }
  if (!page.list_complete) await store.put('cursor', page.cursor);
  else if (cursor) await store.delete('cursor');
}
