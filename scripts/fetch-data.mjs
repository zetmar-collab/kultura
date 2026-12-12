// Pobiera wydarzenia z gov.pl i zapisuje public/data/events.json.
import { writeFile, mkdir } from 'node:fs/promises';
import { extractEvents } from './parse.mjs';

const SOURCE = 'https://www.gov.pl/web/kultura/odkryj-kulture';
const OUT = new URL('../public/data/events.json', import.meta.url);

const res = await fetch(SOURCE, { signal: AbortSignal.timeout(60_000) });
if (!res.ok) throw new Error(`gov.pl odpowiedział kodem ${res.status}`);

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const events = extractEvents(await res.text(), today);
// Pusta lista oznacza błąd źródła: nie nadpisujemy dobrych danych.
if (events.length === 0) throw new Error('Brak nadchodzących wydarzeń; poprzedni plik zostaje.');

await mkdir(new URL('.', OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), source: SOURCE, events }));
console.log(`Zapisano ${events.length} wydarzeń.`);
