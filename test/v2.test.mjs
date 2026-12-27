import test from 'node:test';
import assert from 'node:assert/strict';
import { check, todayPL, safeUrl } from '../public/data.js';
import { parseCsv, extractEvents, parseUrl } from '../scripts/parse.mjs';
import { catalog, period, select, cityList } from '../public/logic.js';
import { calendar } from '../public/calendar.js';
const today = '2030-01-01';
const e = {
  title: 'Warsztaty dla dzieci',
  category: 'inne',
  start: today,
  end: today,
  cities: ['Łódź'],
  time: '19:00',
  organizer: 'A',
  region: 'łódzkie',
  description: 'Wstęp wolny.',
};
const list = catalog([e, e]);
test('niepełne dane i błędne adresy', () => {
  const data = { updated: today, events: [e] };
  assert.throws(() => check(data, 10));
  assert.throws(() => check({ ...data, events: [{ ...e, end: '2030-02-31' }] }));
  assert.equal(safeUrl('javascript:test'), null);
  assert.equal(parseUrl('&#99999999;'), null);
});
test('uszkodzone CSV, brak kolumny', () => {
  assert.throws(() => parseCsv('a;b\n1;"2'));
  assert.throws(() => parseCsv('a;b\n1'));
  assert.throws(() =>
    extractEvents('<pre id="registerData">' + JSON.stringify({ data: 'a;b\n1;2' }) + '</pre>', today),
  );
});
test('duplikaty, dodatkowe kategorie i minione miasta', () => {
  assert.equal(list.length, 1);
  assert.ok(
    catalog([{ ...e, description: 'Sala główna. Wstęp wolny. Obowiązują zapisy.' }])[0].tags.includes('free'),
  );
  assert.ok(!catalog([{ ...e, description: 'Wstęp wolny dla dzieci.' }])[0].tags.includes('free'));
  for (const category of ['dzieci', 'warsztaty', 'free'])
    assert.equal(select(list, { today, category }).length, 1);
  assert.deepEqual(cityList(list, '', '2030-01-02'), []);
});
test('zakresy, niedziela, luty przestępny, strefa Warszawy', () => {
  assert.deepEqual(period('weekend', '2026-12-27'), ['2026-12-27', '2026-12-27']);
  assert.equal(period('month', '2028-02-02')[1], '2028-02-29');
  assert.equal(select(list, { today, to: '2029-12-31' }).length, 0);
  assert.equal(todayPL(new Date('2029-12-31T23:10Z')), today);
});
test('kalendarz zimą, latem, termin wielodniowy i alarm', () => {
  assert.match(calendar(list[0], true).ics, /DTSTART:20300101T180000Z[\s\S]*BEGIN:VALARM/);
  assert.match(calendar({ ...e, start: '2030-07-01', end: '2030-07-01' }).ics, /T170000Z/);
  assert.match(calendar({ ...e, end: '2030-01-02' }).ics, /DTEND;VALUE=DATE:20300103/);
});
