import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { subscription, dispatch } from '../cloudflare/push.mjs';
function keys() {
  const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({
    format: 'jwk',
  });
  return {
    priv: d,
    pub: Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString(
      'base64url',
    ),
  };
}
test('Web Push: zapis, nowy koncert, szyfrowanie, brak powtórki, usunięcie', async () => {
  const rows = new Map(),
    pair = keys();
  const env = {
    VAPID_PRIVATE: pair.priv,
    VAPID_PUBLIC: pair.pub,
    ALERTS: {
      put: (k, v) => rows.set(k, v),
      get: (k) => JSON.parse(rows.get(k) || 'null'),
      delete: (k) => rows.delete(k),
      list: () => ({ list_complete: true, keys: [...rows.keys()].map((name) => ({ name })) }),
    },
  };
  const sub = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/test',
    keys: { auth: randomBytes(16).toString('base64url'), p256dh: keys().pub },
  };
  const event = {
    title: 'Koncert',
    cities: ['Łódź'],
    category: 'koncert',
    region: 'łódzkie',
    description: '',
    start: '2099-01-01',
    end: '2099-01-01',
  };
  const data = { events: [event] };
  const request = async (method, origin = 'https://local') => {
    const body = JSON.stringify({ subscription: sub, city: 'Łódź', region: '', categories: ['koncert'] });
    return subscription(
      new Request('https://local/api/push', {
        method,
        body,
        headers: {
          Origin: origin,
          'Content-Length': String(Buffer.byteLength(body)),
          'Content-Type': 'application/json',
        },
      }),
      env,
      () => data,
    );
  };
  assert.equal((await request('POST', 'https://other')).status, 400);
  assert.equal((await request('POST')).status, 204);
  const sent = [];
  const send = async (url, payload) => {
    sent.push(payload);
    return new Response(null, { status: 201 });
  };
  data.events.push({ ...event, title: 'Inny', category: 'inne' });
  await dispatch(env, data, send);
  assert.equal(sent.length, 0);
  data.events.push({ ...event, title: 'Nowy' });
  await dispatch(env, data, send);
  await dispatch(env, data, send);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.byteLength, 4096);
  assert.equal((await request('DELETE')).status, 204);
  assert.equal(rows.size, 0);
});
