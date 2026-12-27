// Czyste funkcje filtrowania i sortowania, wspólne dla aplikacji i testów.

export const fold = (s) => s.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
export const slug = (s) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Data, pod którą wydarzenie staje na liście: trwające liczą się od wybranego dnia.
export const listDate = (e, floor) => (e.start > floor ? e.start : floor);

export const names = {
  koncert: 'Koncerty',
  wystawa: 'Wystawy',
  teatr: 'Teatr',
  kino: 'Kino',
  warsztaty: 'Warsztaty',
  festiwal: 'Festiwale',
  opera: 'Opera i balet',
  literatura: 'Literatura',
  dzieci: 'Dla dzieci',
  spotkanie: 'Spotkania autorskie',
  online: 'Online',
  free: 'Bezpłatne',
  inne: 'Inne',
};
export function prepare(e) {
  const title = fold(e.title),
    desc = fold(e.description || '');
  const tags = new Set([e.category]);
  const patterns = {
    kino: /kino|filmow|seans|pokaz filmu/,
    warsztaty: /warsztat/,
    festiwal: /festiwal/,
    opera: /\boper(a|y|owe|owy|owa)\b|balet|operetk/,
    literatura: /literac|ksiaz|poez|czytani|spotkanie autorsk/,
    spotkanie: /spotkanie autorsk|spotkanie z autor/,
    dzieci: /dla dzieci|rodzinn|maluch|najmlodsz/,
    online: /\bonline\b|webinar|transmisja internetowa/,
  };
  for (const [tag, re] of Object.entries(patterns)) if (re.test(title)) tags.add(tag);
  if (/dziec|najmlodsz/.test(fold(e.audience || ''))) tags.add('dzieci');
  if (e.region === 'online' || e.cities.some((c) => fold(c) === 'online')) tags.add('online');
  if (
    /(?:^|[.!?\n])\s*(?:wstep (?:wolny|bezplatny)|udzial (?:jest )?bezplatny|wydarzenie bezplatne|(?:warsztaty|zajecia) (?:sa )?bezplatne)\s*(?:[.!]|$)/m.test(
      desc,
    ) ||
    /\b(wstep wolny|wstep bezplatny|bezplatny wstep)\s*[.!]*$/.test(title)
  )
    tags.add('free');
  const key = JSON.stringify([e.title, e.start, e.time, e.cities, e.organizer, e.region]);
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < key.length; i++) {
    a = Math.imul(a ^ key.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ key.charCodeAt(i);
  }
  const id = (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  return {
    ...e,
    id,
    tags: [...tags].filter((t) => Object.hasOwn(names, t)),
    search: fold([e.title, e.organizer, e.description, ...e.cities].join(' ')),
  };
}
export function catalog(events) {
  return [...new Map(events.map(prepare).map((e) => [e.id, e])).values()];
}
export function shift(day, n) {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function period(name, day) {
  const w = new Date(day).getUTCDay();
  const sat = shift(day, w === 0 ? -1 : 6 - w);
  switch (name) {
    case 'today':
      return [day, day];
    case 'tomorrow':
      return [shift(day, 1), shift(day, 1)];
    case 'weekend':
      return [sat < day ? day : sat, shift(sat, 1)];
    case 'week':
      return [day, shift(day, 6)];
    case 'month':
      return [day, shift(shift(day.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1)];
    default:
      return ['', ''];
  }
}
export function select(
  events,
  { today, category = '', region = '', city = '', text = '', from = '', to = '', order = 'asc' },
) {
  const floor = from > today ? from : today;
  const wantCity = fold(city.trim());
  const wantText = fold(text.trim());
  const found = events.filter(
    (e) =>
      e.end >= floor &&
      (!to || (floor <= to && e.start <= to)) &&
      (!category || e.category === category || e.tags?.includes(category)) &&
      (!region || e.region === region) &&
      (!wantCity || e.cities.some((c) => fold(c).startsWith(wantCity))) &&
      (!wantText || (e.search ?? prepare(e).search).includes(wantText)),
  );
  const sign = order === 'desc' ? -1 : 1;
  return found.sort(
    (a, b) =>
      sign * listDate(a, floor).localeCompare(listDate(b, floor)) || a.title.localeCompare(b.title, 'pl'),
  );
}

export function cityList(events, region, today = '') {
  const names = events
    .filter((e) => e.end >= today && (!region || e.region === region))
    .flatMap((e) => e.cities);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'pl'));
}

// Miasta, dla których serwisy mają własne podstrony (sprawdzone 12.12.2026).
const KK =
  'bialystok bydgoszcz gdansk katowice krakow lodz lublin poznan szczecin torun warszawa wroclaw'.split(' ');
const GG = [...KK, ...'bielsko-biala bytom chorzow gdynia kielce olsztyn rzeszow sopot'.split(' ')];
const ART = 'bydgoszcz gdansk gdynia krakow lodz poznan warszawa wroclaw'.split(' ');

export function externalLinks(city = '') {
  const s = slug(city);
  const link = (name, what, base, path, known) => ({
    name,
    what,
    url: known.includes(s) ? `${base}${path}${s}` : `${base}/`,
    inCity: known.includes(s),
  });
  return [
    link('KiedyKoncert.pl', 'koncerty', 'https://kiedykoncert.pl', '/miasto/', KK),
    link('GoGiga', 'koncerty', 'https://gogiga.pl', '/koncerty/', GG),
    link('GoGiga Art', 'teatr i opera', 'https://art.gogiga.pl', '/miasto/', ART),
  ];
}
