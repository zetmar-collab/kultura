// Jednorazowe ustawienie sekretów po wdrożeniu. Nie wypisuj kluczy ani nie zapisuj ich w public/.
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../cloudflare/', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'secret', 'list', '--format', 'json'], {
  cwd,
  encoding: 'utf8',
});
if (result.status !== 0) throw Error('Sprawdź logowanie do Wranglera i wdrożenie Workera.');
if (JSON.parse(result.stdout).some((s) => s.name.startsWith('VAPID_')))
  throw Error('Klucze już istnieją. Przerwano, aby zachować subskrypcje.');
const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({
  format: 'jwk',
});
const pub = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(x, 'base64url'),
  Buffer.from(y, 'base64url'),
]).toString('base64url');
const upload = spawnSync(process.execPath, [cli, 'secret', 'bulk'], {
  cwd,
  input: JSON.stringify({ VAPID_PRIVATE: d, VAPID_PUBLIC: pub }),
  stdio: ['pipe', 'inherit', 'inherit'],
});
process.exitCode = upload.status ?? 1;
