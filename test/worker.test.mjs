import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

const env = { ASSETS: { fetch: async () => new Response('kopia z wdrożenia') } };
const get = async (path, upstream) => {
  const original = globalThis.fetch;
  globalThis.fetch = upstream;
  try {
    return await worker.fetch(new Request(`https://kultura.zetmar.com.pl${path}`), env);
  } finally {
    globalThis.fetch = original;
  }
};

test('dane: świeża kopia z GitHuba', async () => {
  const res = await get('/data/events.json', async () => new Response('{"events":[1]}'));
  assert.equal(await res.text(), '{"events":[1]}');
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('dane: gdy GitHub nie odpowiada, zostaje kopia z wdrożenia', async () => {
  for (const upstream of [async () => new Response('', { status: 404 }), async () => { throw new Error('sieć'); }]) {
    const res = await get('/data/events.json', upstream);
    assert.equal(await res.text(), 'kopia z wdrożenia');
  }
});

test('reszta adresów to zwykłe pliki', async () => {
  const res = await get('/styles.css', async () => { throw new Error('nie powinno pytać'); });
  assert.equal(await res.text(), 'kopia z wdrożenia');
});
