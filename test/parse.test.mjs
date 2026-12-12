import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseDate, parseUrl, categorize, extractEvents } from '../scripts/parse.mjs';

test('CSV: średniki, cudzysłowy i nowe linie w polu', () => {
  const rows = parseCsv('a;b\r\n"x;""y""\nz";2\r\n');
  assert.deepEqual(rows, [{ a: 'x;"y"\nz', b: '2' }]);
});

test('data: dzień i miesiąc z jedną lub dwiema cyframi', () => {
  assert.equal(parseDate('1.01.2027'), '2027-01-01');
  assert.equal(parseDate('12.12.2026'), '2026-12-12');
  assert.equal(parseDate(''), null);
  assert.equal(parseDate('31.02.2027'), null);
});

test('adres: format {url|url}, encje i tylko http(s)', () => {
  assert.equal(parseUrl('{https://a.pl/?x=1&amp;y=2 |https://a.pl/?x=1&amp;y=2 }'), 'https://a.pl/?x=1&y=2');
  assert.equal(parseUrl('{javascript:alert(1)|x}'), null);
  assert.equal(parseUrl(''), null);
});

test('kategorie', () => {
  assert.equal(categorize('Salon Gorlicki - wystawa', ''), 'wystawa');
  assert.equal(categorize('Wernisaż malarstwa', ''), 'wystawa');
  assert.equal(categorize('Koncert kolęd', ''), 'koncert');
  assert.equal(categorize('Mała Syrenka', 'Spektakl dla dzieci.'), 'teatr');
  assert.equal(categorize('Warsztaty ceramiczne', 'Spotkanie w teatrze.'), 'inne');
  assert.equal(categorize('Operacja Ksiądz', 'Wykład.'), 'inne');
});

test('kategorie: organizator rozstrzyga, gdy tytuł nic nie mówi', () => {
  assert.equal(categorize('La Traviata', '', 'Opera Lubelska'), 'teatr');
  assert.equal(categorize('Sex dla opornych', 'W tle koncert życzeń.', 'Teatr Nowy'), 'teatr');
  assert.equal(categorize('Wieczór z Bachem', '', 'Filharmonia Łódzka'), 'koncert');
  assert.equal(categorize('Festiwal Kolęd i Pastorałek', ''), 'koncert');
});

const HEAD = 'Nazwa wydarzenia;Data / od;Data do;Godzina;Miejscowość;Województwo;Opis wydarzenia;www;Organizator;Grupa docelowa';
const page = (csv) => `<html><pre id="registerData" class="hide">${JSON.stringify({ sourceType: 'FILE', data: csv })}</pre></html>`;

test('wydarzenia z kodu strony: czyszczenie pól, pomijanie minionych i bez daty', () => {
  const csv = [
    HEAD,
    'Koncert A;20.12.2026;;19:00;Kraków , Cricoteka;małopolskie;Opis;{https://a.pl|https://a.pl};Org;wszyscy',
    'Wystawa B;1.11.2026;31.01.2027;;Bielsko-Biała, Katowice;śląskie;;;Org;',
    'Minione;1.12.2026;;;Łódź;łódzkie;;;;',
    'Bez daty;;;;Łódź;łódzkie;;;;',
  ].join('\r\n');
  const events = extractEvents(page(csv), '2026-12-12');
  assert.deepEqual(events.map((e) => e.title), ['Wystawa B', 'Koncert A']);
  assert.deepEqual(events[0].cities, ['Bielsko-Biała', 'Katowice']);
  assert.equal(events[0].end, '2027-01-31');
  assert.deepEqual(events[1].cities, ['Kraków']);
  assert.equal(events[1].end, '2026-12-20');
  assert.equal(events[1].url, 'https://a.pl/');
});

test('brak tabeli na stronie to błąd, nie pusta lista', () => {
  assert.throws(() => extractEvents('<html></html>', '2026-12-12'), /tabeli/);
});
