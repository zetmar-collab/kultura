import { safeUrl } from '../public/data.js';
// Czyste funkcje: z kodu strony gov.pl robią listę wydarzeń.

export function parseCsv(text) {
  const rows = [];
  let row = [],
    field = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ';') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (quoted) throw Error('Niedomknięty cudzysłów CSV');
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [head = [], ...body] = rows;
  if (body.some((r) => r.some(Boolean) && r.length !== head.length)) throw Error('Niepełny wiersz CSV');
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function parseDate(text) {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{4})\s*$/.exec(text ?? '');
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const ENTITIES = {
  amp: '&',
  quot: '"',
  lt: '<',
  gt: '>',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  bdquo: '„',
  rdquo: '”',
};
const decode = (s) =>
  (s ?? '')
    .replace(/&#(\d+);/g, (_, n) => (Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : '�'))
    .replace(/&([a-z]+);/g, (all, name) => ENTITIES[name] ?? all)
    .trim();

export function parseUrl(text) {
  const first = decode((text ?? '').replace(/^\{|\}$/g, '').split('|')[0]);
  return safeUrl(first);
}

const WYSTAWA = /wystaw(a|y|ie|ę|ą)(?![a-ząćęłńóśźż])|wernisa|finisa|ekspozycj/;
const KONCERT = /koncert|recital|filharmon|kolędowanie|festiwal kolęd/;
const TEATR = /spektakl|teatr|\bopera\b|\bopery\b|operetk|balet|przedstawieni|monodram|kabaret|musical/;
const ZAJECIA = /warsztat|wykład|spotkanie|lekcj|zajęci|konkurs|kiermasz|jarmark/;

// Nazwy miejsc wpisywane w źródle w polu „Miejscowość”.
const NOT_CITY = new Set(['Cricoteka']);

export function categorize(title, description, organizer = '') {
  const t = title.toLowerCase();
  if (WYSTAWA.test(t)) return 'wystawa';
  if (KONCERT.test(t)) return 'koncert';
  if (ZAJECIA.test(t)) return 'inne';
  if (TEATR.test(t)) return 'teatr';
  const o = organizer.toLowerCase();
  if (/filharmoni/.test(o)) return 'koncert';
  if (/teatr|\bopera\b/.test(o)) return 'teatr';
  const d = description.toLowerCase();
  if (WYSTAWA.test(d)) return 'wystawa';
  if (/spektakl|przedstawieni|monodram/.test(d)) return 'teatr';
  if (KONCERT.test(d)) return 'koncert';
  return 'inne';
}

export function extractEvents(html, today) {
  const m = /<pre id="registerData"[^>]*>([\s\S]*?)<\/pre>/.exec(html);
  if (!m) throw new Error('Nie znaleziono tabeli wydarzeń na stronie (gov.pl mógł zmienić układ).');
  const events = [];
  const rows = parseCsv(JSON.parse(m[1]).data.replace(/^\uFEFF/, ''));
  for (const key of [
    'Nazwa wydarzenia',
    'Data / od',
    'Data do',
    'Godzina',
    'Miejscowość',
    'Województwo',
    'Opis wydarzenia',
    'www',
    'Organizator',
  ]) {
    if (!Object.hasOwn(rows[0] ?? {}, key)) throw Error('Brak kolumny ' + key);
  }
  for (const [i, row] of rows.entries()) {
    const title = decode(row['Nazwa wydarzenia']);
    const from = parseDate(row['Data / od']);
    const to = parseDate(row['Data do']);
    if ((from && to && from > to) || (row['Data / od'].trim() && !from) || (row['Data do'].trim() && !to)) {
      console.warn('Pominięto błędną datę w rekordzie', i + 2);
      continue;
    }
    const start = from ?? to;
    if (!title || !start) continue;
    const end = to && to > start ? to : start;
    if (end < today) continue;
    const description = decode(row['Opis wydarzenia']);
    events.push({
      audience: decode(row['Grupa docelowa']),
      title,
      start,
      end,
      time: decode(row['Godzina']),
      cities: decode(row['Miejscowość'])
        .replace(/^ICE Kraków$/, 'Kraków')
        .replace(/^Palladium$/, '')
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c && !NOT_CITY.has(c)),
      region: decode(row['Województwo']).toLowerCase(),
      category: categorize(title, description, decode(row['Organizator'])),
      description,
      url: parseUrl(row['www']),
      organizer: decode(row['Organizator']),
    });
  }
  return events.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'pl'));
}
