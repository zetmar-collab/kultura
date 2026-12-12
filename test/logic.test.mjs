import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, slug, select, cityList, externalLinks } from '../public/logic.js';

const ev = (title, start, end, category, cities, region) => ({ title, start, end, category, cities, region });
const events = [
  ev('Długa wystawa', '2026-11-01', '2027-01-31', 'wystawa', ['Łódź'], 'łódzkie'),
  ev('Koncert później', '2026-12-30', '2026-12-30', 'koncert', ['Kraków'], 'małopolskie'),
  ev('Spektakl jutro', '2026-12-13', '2026-12-13', 'teatr', ['Łódź'], 'łódzkie'),
  ev('Minione', '2026-12-01', '2026-12-01', 'koncert', ['Łódź'], 'łódzkie'),
];
const titles = (q) => select(events, { today: '2026-12-12', ...q }).map((e) => e.title);

test('bez polskich znaków', () => {
  assert.equal(fold('ŁÓDŹ, Kraków'), 'lodz, krakow');
  assert.equal(slug('Bielsko-Biała'), 'bielsko-biala');
  assert.equal(slug('Zielona Góra'), 'zielona-gora');
});

test('sortowanie: trwające liczą się od dziś, minione znikają', () => {
  assert.deepEqual(titles({}), ['Długa wystawa', 'Spektakl jutro', 'Koncert później']);
  assert.deepEqual(titles({ order: 'desc' }), ['Koncert później', 'Spektakl jutro', 'Długa wystawa']);
});

test('filtry: miasto, województwo, kategoria, fraza', () => {
  assert.deepEqual(titles({ city: 'lod' }), ['Długa wystawa', 'Spektakl jutro']);
  assert.deepEqual(titles({ region: 'małopolskie' }), ['Koncert później']);
  assert.deepEqual(titles({ category: 'teatr' }), ['Spektakl jutro']);
  assert.deepEqual(titles({ text: 'POZNIEJ' }), ['Koncert później']);
});

test('filtr daty: wydarzenia trwające w wybranym dniu i później', () => {
  assert.deepEqual(titles({ from: '2026-12-20' }), ['Długa wystawa', 'Koncert później']);
});

test('lista miast bez powtórzeń, zawężona do województwa', () => {
  assert.deepEqual(cityList(events, ''), ['Kraków', 'Łódź']);
  assert.deepEqual(cityList(events, 'łódzkie'), ['Łódź']);
});

test('linki do innych serwisów prowadzą do miasta tylko, gdy mają jego stronę', () => {
  const [kk, gg] = externalLinks('Kraków');
  assert.equal(kk.url, 'https://kiedykoncert.pl/miasto/krakow');
  assert.equal(gg.url, 'https://gogiga.pl/koncerty/krakow');
  assert.equal(externalLinks('Sejny')[1].url, 'https://gogiga.pl/');
});
