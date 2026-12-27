import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

const fixture = (title) => ({
  updated: '2026-12-27T00:00:00Z',
  events: [
    {
      title,
      start: '2030-01-01',
      end: '2030-01-01',
      cities: [],
      region: '',
      time: '',
      organizer: '',
      description: '',
      category: 'inne',
    },
  ],
});
const env = { ASSETS: { fetch: async () => Response.json(fixture('kopia')) } };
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
  const res = await get('/data/events.json', async () => Response.json(fixture('nowe')));
  assert.deepEqual(await res.json(), fixture('nowe'));
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('dane: gdy GitHub nie odpowiada, zostaje kopia z wdrożenia', async () => {
  for (const upstream of [
    async () => new Response('bad json'),
    async () => Response.json({ events: [1] }),
    async () => new Response('', { status: 404 }),
    async () => {
      throw new Error('sieć');
    },
  ]) {
    const res = await get('/data/events.json', upstream);
    assert.deepEqual(await res.json(), fixture('kopia'));
  }
});

test('reszta adresów to zwykłe pliki', async () => {
  const res = await get('/styles.css', async () => {
    throw new Error('nie powinno pytać');
  });
  assert.deepEqual(await res.json(), fixture('kopia'));
});

test('starsza gałąź data nie zastępuje nowszej kopii wdrożeniowej', async () => {
  const res = await get('/data/events.json', async () =>
    Response.json({ ...fixture('stare'), updated: '2026-12-23T00:00:00Z' }));
  assert.deepEqual(await res.json(), fixture('kopia'));
});

test('import zapasowy publikuje tylko tabelę gov.pl', async () => {
  const data = 'Nazwa wydarzenia;Data / od';
  const page = '<pre id="registerData">' + JSON.stringify({ data, extra: true }) + '</pre>';
  const res = await get('/api/source', async () => new Response(page));
  assert.deepEqual(await res.json(), { data });
  assert.equal((await get('/api/source', async () => new Response('brak tabeli'))).status, 502);
});
