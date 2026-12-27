// Pobiera wydarzenia z gov.pl i zapisuje public/data/events.json.
import { writeFile, mkdir, rename, readFile } from 'node:fs/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { extractEvents } from './parse.mjs';

import { check, activeCount, readData } from '../public/data.js';
const SOURCE = 'https://www.gov.pl/web/kultura/odkryj-kulture';
const OUT = new URL('../public/data/events.json', import.meta.url);

setDefaultAutoSelectFamilyAttemptTimeout(8000);
let res;
const ci = !!process.env.GITHUB_ACTIONS;
const attempts = ci ? 1 : 3;
for (let attempt = 1; attempt <= attempts; attempt++) {
  try {
    res = await fetch(SOURCE, { signal: AbortSignal.timeout(25000) });
    if (res.status < 500) break;
  } catch (error) {
    if (attempt === attempts && !ci) throw error;
  }
  await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
}
let html, sourceDate;
if (res?.ok) html = await res.text();
else if (ci) {
  console.warn('Brak bezpośredniego połączenia z gov.pl. Pobieram tabelę przez Worker.');
  const table = await fetch('https://kultura.zetmar.com.pl/api/source', { signal: AbortSignal.timeout(25000) });
  if (!table.ok) throw Error('Brak tabeli z gov.pl');
  const row = await table.json();
  sourceDate = row.updated;
  if (!Number.isFinite(Date.parse(sourceDate)) || Date.now() - Date.parse(sourceDate) > 86400000) throw Error('Tabela wygasła');
  html = '<pre id="registerData">' + JSON.stringify(row) + '</pre>';
} else throw Error('Brak danych z gov.pl');

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const events = extractEvents(html, today);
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
if (previous && sourceDate && Date.parse(sourceDate) < Date.parse(previous.updated)) throw Error('Starsza tabela');
const data = check(
  { updated: sourceDate || new Date().toISOString(), source: SOURCE, events },
  activeCount(previous, today),
);
const tmp = new URL('events-' + crypto.randomUUID() + '.tmp', OUT);
await writeFile(tmp, JSON.stringify(data));
await rename(tmp, OUT);
console.log(`Zapisano ${events.length} wydarzeń.`);
