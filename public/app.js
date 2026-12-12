import { select, cityList, externalLinks, listDate } from './logic.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

const fmt = (options) => {
  const f = new Intl.DateTimeFormat('pl-PL', { timeZone: 'UTC', ...options });
  return (iso) => f.format(new Date(`${iso}T00:00:00Z`));
};
const month = fmt({ month: 'long', year: 'numeric' });
const shortMonth = fmt({ month: 'short' });
const weekday = fmt({ weekday: 'short' });
const full = fmt({ day: 'numeric', month: 'long', year: 'numeric' });

const NAMES = { koncert: 'Koncert', wystawa: 'Wystawa', teatr: 'Teatr', inne: 'Inne' };
const today = new Intl.DateTimeFormat('sv-SE').format(new Date());

let events = [];
let category = '';

function card(e, floor) {
  // Trwające wydarzenie pokazuje w kostce dzień zakończenia, nadchodzące: dzień początku.
  const running = e.start < floor;
  const shown = running ? e.end : e.start;
  const dates = e.start === e.end ? full(e.start) : `${full(e.start)} – ${full(e.end)}`;
  return el('article', { className: `event ${e.category}` },
    el('div', { className: 'date', ariaHidden: 'true' },
      el('span', { textContent: running ? 'trwa do' : weekday(shown) }),
      el('strong', { textContent: String(Number(shown.slice(8))) }),
      el('span', { textContent: shortMonth(shown) })),
    el('div', { className: 'body' },
      el('h3', { textContent: e.title }),
      el('p', { className: 'place', textContent: `${e.cities.join(', ')}${e.region && e.region !== 'online' ? `, woj. ${e.region}` : ''}` }),
      el('p', { className: 'meta', textContent: [NAMES[e.category], dates, e.time && `godz. ${e.time}`].filter(Boolean).join(', ') }),
      el('details', {},
        el('summary', { textContent: 'Szczegóły' }),
        e.description && el('p', { className: 'description', textContent: e.description }),
        e.organizer && el('p', { textContent: `Organizator: ${e.organizer}` }),
        e.url && el('a', { href: e.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Strona wydarzenia' }))));
}

function render() {
  const query = {
    today, category,
    region: $('region').value,
    city: $('city').value,
    text: $('text').value,
    from: $('from').value,
    order: $('order').value,
  };
  const found = select(events, query);
  const floor = query.from > today ? query.from : today;

  const nodes = [];
  let heading = '';
  for (const e of found) {
    const name = month(listDate(e, floor));
    if (name !== heading) {
      heading = name;
      nodes.push(el('h2', { className: 'month', textContent: name }));
    }
    nodes.push(card(e, floor));
  }
  $('list').replaceChildren(...nodes);
  $('status').textContent = found.length
    ? `Znalezione wydarzenia: ${found.length}`
    : 'Nic nie pasuje do tych filtrów. Zmień miasto lub datę albo wyczyść filtry.';

  const city = query.city.trim();
  $('links').replaceChildren(...externalLinks(city).map((l) =>
    el('li', {}, el('a', {
      href: l.url, target: '_blank', rel: 'noopener noreferrer',
      textContent: l.inCity ? `${l.name}: ${l.what}, ${city}` : `${l.name}: ${l.what} w Polsce`,
    }))));
}

function fillCities() {
  $('cities').replaceChildren(...cityList(events, $('region').value).map((c) => el('option', { value: c })));
}

$('filters').addEventListener('input', (event) => {
  if (event.target.id === 'region') { $('city').value = ''; fillCities(); }
  render();
});
$('filters').addEventListener('submit', (event) => event.preventDefault());
$('filters').addEventListener('reset', () => setTimeout(() => { fillCities(); render(); }));

for (const button of document.querySelectorAll('.tabs button')) {
  button.addEventListener('click', () => {
    category = button.dataset.category;
    for (const other of document.querySelectorAll('.tabs button')) other.ariaPressed = String(other === button);
    render();
  });
}

let installPrompt;
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('install').hidden = false;
});
$('install').addEventListener('click', async () => {
  await installPrompt.prompt();
  $('install').hidden = true;
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

try {
  const res = await fetch('data/events.json');
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();
  events = data.events;
  const regions = [...new Set(events.map((e) => e.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pl'));
  $('region').append(...regions.map((r) => el('option', { value: r, textContent: r })));
  $('from').min = today;
  $('updated').textContent = `Dane pobrano ${new Date(data.updated).toLocaleString('pl-PL', { dateStyle: 'long', timeStyle: 'short' })}.`;
  fillCities();
  render();
} catch {
  $('status').textContent = 'Nie udało się wczytać wydarzeń. Sprawdź połączenie i odśwież stronę.';
}
