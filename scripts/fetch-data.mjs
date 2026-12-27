// Pobiera wydarzenia z gov.pl i zapisuje public/data/events.json.
import { writeFile, mkdir, rename, readFile } from 'node:fs/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { extractEvents } from './parse.mjs';

import { check, activeCount, readData } from '../public/data.js';
const SOURCE = 'https://www.gov.pl/web/kultura/odkryj-kulture';
const OUT = new URL('../public/data/events.json', import.meta.url);

setDefaultAutoSelectFamilyAttemptTimeout(8000);
let res;
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    res = await fetch(SOURCE, { signal: AbortSignal.timeout(25000) });
    if (res.status < 500) break;
  } catch (error) {
    if (attempt === 3) throw error;
  }
  await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
}
if (!res.ok) throw new Error(`gov.pl odpowiedział kodem ${res.status}`);

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const events = extractEvents(await res.text(), today);
// Pusta lista oznacza błąd źródła: nie nadpisujemy dobrych danych.
if (events.length === 0) throw new Error('Brak nadchodzących wydarzeń; poprzedni plik zostaje.');

await mkdir(new URL('.', OUT), { recursive: true });
let previous;
try {
  previous = check(JSON.parse(await readFile(OUT, 'utf8')));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}
if (!previous && process.env.GITHUB_ACTIONS) {
  const prior = await fetch(
    'https://raw.githubusercontent.com/' + process.env.GITHUB_REPOSITORY + '/data/events.json',
    { signal: AbortSignal.timeout(15000) },
  );
  if (prior.status !== 404) previous = await readData(prior);
}
const data = check(
  { updated: new Date().toISOString(), source: SOURCE, events },
  activeCount(previous, today),
);
const tmp = new URL('events-' + crypto.randomUUID() + '.tmp', OUT);
await writeFile(tmp, JSON.stringify(data));
await rename(tmp, OUT);
console.log(`Zapisano ${events.length} wydarzeń.`);
