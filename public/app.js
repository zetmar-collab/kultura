import { select, cityList, externalLinks, listDate, period, names, catalog } from './logic.js';
import { validEvent, readData, safeUrl, todayPL, check, activeCount } from './data.js';
import { calendar } from './calendar.js';
import { showMap } from './map.js';
import { setupAlerts } from './push.js';

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
const button = (text, onclick) => el('button', { type: 'button', textContent: text, onclick });
const link = (text, href) =>
  el('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: text });
const notice = (text) => ($('notice').textContent = text);
function get(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('kultura.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function set(key, value) {
  try {
    localStorage.setItem('kultura.' + key, JSON.stringify(value));
  } catch {
    notice('Brak miejsca na zapis ustawień lub ulubionych.');
  }
}
const format = (options) => {
  const f = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', ...options });
  return (day) => f.format(new Date(day));
};
const full = format({ day: 'numeric', month: 'long', year: 'numeric' });
const month = format({ month: 'long', year: 'numeric' });
const short = format({ month: 'short' });
const weekday = format({ weekday: 'short' });
const preferences = get('preferences', {});
const stored = get('favorites', []);
const favorites = new Map(
  catalog(Array.isArray(stored) ? stored.filter(validEvent) : []).map((e) => [e.id, e]),
);
const categories = new Set(
  (Array.isArray(preferences.categories) ? preferences.categories : []).filter((t) =>
    Object.hasOwn(names, t),
  ),
);
let today = todayPL(),
  events = [],
  view = 'all',
  limit = 40,
  loading = false,
  error = false,
  updated = '',
  origin = '';
let shared = location.hash.slice(1).match(/^event-([a-f0-9]{16})$/)?.[1];
const opened = new Set(shared ? [shared] : []);
const theme = matchMedia('(prefers-color-scheme: dark)');
$('theme').value = get('theme', 'auto');
if (!$('theme').value) $('theme').value = 'auto';
function applyTheme() {
  document.documentElement.dataset.theme =
    $('theme').value === 'auto' ? (theme.matches ? 'dark' : 'light') : $('theme').value;
}
applyTheme();
theme.onchange = applyTheme;
$('theme').onchange = () => {
  set('theme', $('theme').value);
  applyTheme();
};
function saveFavorites() {
  set(
    'favorites',
    [...favorites.values()].map(({ tags, id, search, ...raw }) => raw),
  );
  $('fav').textContent = '♡ Ulubione (' + favorites.size + ')';
}
function toggleFavorite(e, btn) {
  if (favorites.has(e.id)) favorites.delete(e.id);
  else favorites.set(e.id, e);
  saveFavorites();
  if (view === 'fav') render();
  else mark(btn, e);
}
function mark(btn, e) {
  const on = favorites.has(e.id);
  btn.textContent = on ? '♥' : '♡';
  btn.ariaPressed = String(on);
  btn.title = on ? 'Usuń z ulubionych' : 'Dodaj do ulubionych';
  btn.ariaLabel = btn.title + ' • ' + e.title;
}
async function share(e, copy = false) {
  const url = location.origin + location.pathname + '#event-' + e.id;
  try {
    if (navigator.share && !copy) await navigator.share({ title: e.title, text: e.title, url });
    else {
      await navigator.clipboard.writeText(url);
      notice('Skopiowano link do wydarzenia.');
    }
  } catch (err) {
    if (err.name !== 'AbortError') prompt('Skopiuj link', url);
  }
}
function extras(e) {
  const cal = calendar(e),
    alarm = el('input', { type: 'checkbox' });
  const download = button('Pobierz ICS', () => {
    const href = URL.createObjectURL(
      new Blob([calendar(e, alarm.checked).ics], { type: 'text/calendar;charset=utf-8' }),
    );
    el('a', { href, download: 'kultura-' + e.id + '.ics' }).click();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  });
  return el(
    'div',
    {},
    e.description && el('p', { className: 'description', textContent: e.description }),
    e.organizer && el('p', { textContent: 'Organizator: ' + e.organizer }),
    safeUrl(e.url) && link('Strona wydarzenia', safeUrl(e.url)),
    el(
      'details',
      {},
      el('summary', { textContent: 'Dodaj do kalendarza' }),
      el('p', {
        textContent:
          'Pojedyncza godzina oznacza rezerwację 1 godziny. Pozostałe terminy zapisujemy jako całodniowe.',
      }),
      el('label', {}, alarm, ' Przypomnienie dzień wcześniej (ICS)'),
      el(
        'div',
        { className: 'actions' },
        download,
        link('Google Calendar', cal.google),
        link('Outlook', cal.outlook),
      ),
    ),
    el(
      'div',
      { className: 'actions' },
      navigator.share && button('Udostępnij', () => share(e)),
      button('Kopiuj link', () => share(e, true)),
    ),
  );
}
function card(e) {
  const ended = e.end < today,
    running = !ended && e.start < today;
  const day = running || ended ? e.end : e.start;
  const save = button('', () => toggleFavorite(e, save));
  save.className = 'save';
  mark(save, e);
  const details = el('details', {}, el('summary', { textContent: 'Szczegóły' }));
  function expand() {
    if (details.childElementCount === 1) details.append(extras(e));
  }
  if (opened.has(e.id)) {
    expand();
    details.open = true;
  }
  details.ontoggle = () => {
    if (!details.isConnected) return;
    if (details.open) {
      opened.add(e.id);
      expand();
    } else opened.delete(e.id);
  };
  const place = [e.cities.join(', '), e.region === 'online' ? 'Online' : e.region && 'woj. ' + e.region]
    .filter(Boolean)
    .join(', ');
  return el(
    'article',
    { className: 'event ' + e.category, id: 'event-' + e.id },
    el(
      'div',
      { className: 'date', ariaHidden: 'true' },
      el('span', { textContent: ended ? 'minęło' : running ? 'trwa do' : weekday(day) }),
      el('strong', { textContent: String(Number(day.slice(8))) }),
      el('span', { textContent: short(day) }),
    ),
    el(
      'div',
      { className: 'body' },
      save,
      el('h3', { textContent: e.title }),
      place && el('p', { className: 'place', textContent: place }),
      el('p', {
        className: 'meta',
        textContent: [
          ended && 'Zakończone',
          e.tags.map((t) => names[t]).join(' · '),
          full(e.start) + (e.end === e.start ? '' : ' – ' + full(e.end)),
          e.time && 'godz. ' + e.time,
        ]
          .filter(Boolean)
          .join(', '),
      }),
      details,
    ),
  );
}
const tabs = document.querySelector('.tabs');
tabs.replaceChildren(
  ...Object.entries({ '': 'Wszystkie', ...names }).map(([key, label]) => {
    const btn = button(label, () => {
      if (!key) categories.clear();
      else if (categories.has(key)) categories.delete(key);
      else categories.add(key);
      changed();
    });
    btn.dataset.category = key;
    return btn;
  }),
);
function fillCities() {
  $('cities').replaceChildren(
    ...cityList(events, $('region').value, today).map((value) => el('option', { value })),
  );
}
for (const option of $('period').options) {
  if (!option.value) continue;
  const btn = button(option.textContent, () => {
    $('period').value = $('period').value === option.value ? '' : option.value;
    changed();
    if ($('period').value === 'custom') $('from').focus();
  });
  btn.dataset.range = option.value;
  $('quick').append(btn);
}
function dates() {
  for (const btn of $('quick').children) btn.ariaPressed = String(btn.dataset.range === $('period').value);
  $('from').min = today;
  if ($('period').value !== 'custom') [$('from').value, $('to').value] = period($('period').value, today);
  $('to').min = $('from').value || today;
}
function prefs() {
  return {
    city: $('city').value.trim(),
    region: $('region').value,
    categories: [...categories],
    order: $('order').value,
  };
}
function changed() {
  if (shared) {
    shared = null;
    history.replaceState(null, '', location.pathname + location.search);
  }
  limit = 40;
  dates();
  set('preferences', prefs());
  render();
}
function updateInfo() {
  const network = navigator.onLine ? 'Online' : 'Bez internetu';
  const date = updated
    ? new Date(updated).toLocaleString('pl-PL', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Europe/Warsaw',
      })
    : '';
  $('updated').textContent = [
    network,
    loading ? 'Odświeżanie…' : '',
    updated && events.filter((e) => e.end >= today).length + ' wydarzeń',
    date && 'Aktualizacja ' + date,
    origin === 'offline' ? 'Kopia offline' : origin === 'backup' ? 'Kopia z wdrożenia' : '',
    updated && Date.now() - Date.parse(updated) > 36 * 3600000 ? 'Dane mogą być nieaktualne.' : '',
    error ? 'Błąd aktualizacji.' : '',
  ]
    .filter(Boolean)
    .join(' • ');
  $('refresh').disabled = loading;
  $('refresh').textContent = error ? 'Spróbuj ponownie' : 'Odśwież teraz';
}
function render() {
  for (const id of ['all', 'mapView', 'fav']) $(id).ariaPressed = String(id === view);
  for (const btn of tabs.children)
    btn.ariaPressed = String(btn.dataset.category ? categories.has(btn.dataset.category) : !categories.size);
  $('fav').textContent = '♡ Ulubione (' + favorites.size + ')';
  $('map').hidden = view !== 'mapView';
  $('list').replaceChildren();
  $('map').replaceChildren();
  $('more').hidden = true;
  const { city, region, order } = prefs();
  $('links').replaceChildren(
    ...externalLinks(city).map((l) =>
      el('li', {}, link(l.name + ': ' + l.what + (l.inCity ? ', ' + city : ' w Polsce'), l.url)),
    ),
  );
  const status = (text) => ($('status').textContent = text);
  if (!events.length && view !== 'fav')
    return status(
      error
        ? 'Nie udało się wczytać wydarzeń. Spróbuj ponownie lub otwórz ulubione.'
        : 'Wczytuję wydarzenia…',
    );
  const from = $('from').value,
    to = $('to').value;
  const floor = from > today ? from : today;
  let found;
  if (shared) found = events.filter((e) => e.id === shared);
  else {
    if (to && to < floor) return status('Data końcowa nie może być wcześniejsza od początku zakresu.');
    const source = view === 'fav' ? [...favorites.values()] : events;
    found = select(source, {
      today: view === 'fav' && !from && !to ? '0001-01-01' : today,
      from,
      to,
      order,
      city,
      region,
      text: $('text').value,
    }).filter((e) => !categories.size || e.tags.some((t) => categories.has(t)));
  }
  if (!found.length)
    return status(
      shared
        ? 'Wydarzenie niedostępne. Wybierz Listę.'
        : view === 'fav' && !favorites.size
          ? 'Zapisz wydarzenie serduszkiem.'
          : 'Nic nie pasuje. Zmień lub wyczyść filtry.',
    );
  status(
    shared
      ? 'Udostępnione wydarzenie • kliknij Lista, aby wrócić.'
      : 'Znalezione wydarzenia: ' + found.length,
  );
  if (view === 'mapView') {
    showMap($('map'), found, (c, r) => {
      view = 'all';
      $('region').value = r;
      fillCities();
      $('city').value = c;
      changed();
      $('status').scrollIntoView();
    });
    return;
  }
  const nodes = [];
  let heading = '';
  for (const e of found.slice(0, limit)) {
    const label = e.end < today ? 'Zakończone' : month(listDate(e, floor));
    if (heading !== label) {
      heading = label;
      nodes.push(el('h2', { className: 'month', textContent: label }));
    }
    nodes.push(card(e));
  }
  $('list').replaceChildren(...nodes);
  $('more').hidden = found.length <= limit;
}
$('more').onclick = () => {
  limit += 40;
  render();
};
for (const id of ['all', 'mapView', 'fav'])
  $(id).onclick = () => {
    view = id;
    changed();
  };
$('city').value = preferences.city || '';
$('order').value = preferences.order === 'desc' ? 'desc' : 'asc';
if (preferences.region)
  $('region').append(
    el('option', { value: preferences.region, textContent: preferences.region, selected: true }),
  );
let timer;
$('filters').oninput = (ev) => {
  clearTimeout(timer);
  const id = ev.target.id;
  if (id === 'region') {
    $('city').value = '';
    fillCities();
  }
  if (['from', 'to'].includes(id)) $('period').value = 'custom';
  if (['text', 'city'].includes(id)) timer = setTimeout(changed, 200);
  else changed();
};
$('filters').onsubmit = (ev) => {
  ev.preventDefault();
  changed();
};
$('filters').onreset = () =>
  setTimeout(() => {
    categories.clear();
    $('region').value = '';
    fillCities();
    changed();
  });
window.onhashchange = () => {
  shared = location.hash.match(/^#event-([a-f0-9]{16})$/)?.[1];
  if (shared) {
    view = 'all';
    opened.add(shared);
  }
  render();
};
function tick() {
  const now = todayPL();
  if (now !== today) {
    today = now;
    dates();
    fillCities();
    render();
    refresh();
  }
  updateInfo();
}
setInterval(tick, 30000);
document.onvisibilitychange = () => {
  if (!document.hidden) tick();
};
async function refresh() {
  if (loading) return;
  loading = true;
  updateInfo();
  try {
    const res = await fetch('data/events.json', { cache: 'no-store', signal: AbortSignal.timeout(14000) });
    const data = await readData(res);
    if ('caches' in window && !res.headers.has('X-Kultura-Cached')) {
      const cache = await caches.open('kultura-v2').catch(() => null);
      const old = await cache?.match('data/events.json').then(r => r && readData(r)).catch(() => null);
      check(data, activeCount(old));
      if (!old || Date.parse(old.updated) <= Date.parse(data.updated)) {
        await cache?.put('data/events.json', Response.json(data)).catch(() => notice('Nie zapisano kopii offline.'));
      }
    }
    if (updated && Date.parse(data.updated) < Date.parse(updated)) throw Error('Starsza kopia');
    events = catalog(data.events);
    updated = data.updated;
    origin = res.headers.get('X-Kultura');
    for (const e of events) if (favorites.has(e.id)) favorites.set(e.id, e);
    if (favorites.size) saveFavorites();
    const region = $('region').value;
    const regions = [
      ...new Set([...events, ...favorites.values()].map((e) => e.region).filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b, 'pl'));
    $('region').replaceChildren(
      el('option', { value: '', textContent: 'Cała Polska' }),
      ...regions.map((value) => el('option', { value, textContent: value })),
    );
    $('region').value = regions.includes(region) ? region : '';
    fillCities();
    error = false;
  } catch {
    error = true;
  } finally {
    loading = false;
    updateInfo();
    render();
  }
}
$('refresh').onclick = refresh;
window.ononline = refresh;
window.onoffline = updateInfo;
let promptInstall;
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  promptInstall = ev;
  $('install').hidden = false;
});
$('install').onclick = async () => {
  try {
    await promptInstall.prompt();
  } catch {
    notice('Skorzystaj z menu instalacji przeglądarki.');
  }
  $('install').hidden = true;
};
dates();
render();
async function start() {
  if ('serviceWorker' in navigator) {
    try {
      const ready = navigator.serviceWorker
        .register('sw.js', { type: 'module', updateViaCache: 'none' })
        .then(() => navigator.serviceWorker.ready);
      ready
        .then((reg) => setupAlerts(reg, prefs))
        .catch(() => notice('Tryb offline lub powiadomienia są niedostępne.'));
      await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 2200))]);
    } catch {
      notice('Tryb offline niedostępny.');
    }
  } else notice('Tryb offline niedostępny.');
  await refresh();
}
start();
