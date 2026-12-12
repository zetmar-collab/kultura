// Czyste funkcje filtrowania i sortowania, wspólne dla aplikacji i testów.

export const fold = (s) => s.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
export const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Data, pod którą wydarzenie staje na liście: trwające liczą się od wybranego dnia.
export const listDate = (e, floor) => (e.start > floor ? e.start : floor);

export function select(events, { today, category = '', region = '', city = '', text = '', from = '', order = 'asc' }) {
  const floor = from > today ? from : today;
  const wantCity = fold(city.trim());
  const wantText = fold(text.trim());
  const found = events.filter((e) =>
    e.end >= floor &&
    (!category || e.category === category) &&
    (!region || e.region === region) &&
    (!wantCity || e.cities.some((c) => fold(c).startsWith(wantCity))) &&
    (!wantText || fold([e.title, e.organizer, e.description, ...e.cities].join(' ')).includes(wantText)));
  const sign = order === 'desc' ? -1 : 1;
  return found.sort((a, b) =>
    sign * listDate(a, floor).localeCompare(listDate(b, floor)) || a.title.localeCompare(b.title, 'pl'));
}

export function cityList(events, region) {
  const names = events.filter((e) => !region || e.region === region).flatMap((e) => e.cities);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'pl'));
}

// Miasta, dla których serwisy mają własne podstrony (sprawdzone 12.12.2026).
const KK = 'bialystok bydgoszcz gdansk katowice krakow lodz lublin poznan szczecin torun warszawa wroclaw'.split(' ');
const GG = [...KK, ...'bielsko-biala bytom chorzow gdynia kielce olsztyn rzeszow sopot'.split(' ')];
const ART = 'bydgoszcz gdansk gdynia krakow lodz poznan warszawa wroclaw'.split(' ');

export function externalLinks(city = '') {
  const s = slug(city);
  const link = (name, what, base, path, known) =>
    ({ name, what, url: known.includes(s) ? `${base}${path}${s}` : `${base}/`, inCity: known.includes(s) });
  return [
    link('KiedyKoncert.pl', 'koncerty', 'https://kiedykoncert.pl', '/miasto/', KK),
    link('GoGiga', 'koncerty', 'https://gogiga.pl', '/koncerty/', GG),
    link('GoGiga Art', 'teatr i opera', 'https://art.gogiga.pl', '/miasto/', ART),
  ];
}
