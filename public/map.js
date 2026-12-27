let geography;
export async function showMap(box, events, pick) {
  const panel = document.createElement('div');
  box.replaceChildren(panel);
  const get = async (name) => (await fetch(name + '.json', { signal: AbortSignal.timeout(8000) })).json();
  const counts = new Map();
  for (const e of events)
    for (const city of new Set(e.cities)) {
      const key = city + '|' + e.region;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  const note = document.createElement('p');
  panel.append(note);
  let points = {},
    border = [];
  try {
    [points, border] = geography ??= await Promise.all([get('cities'), get('border')]);
  } catch {
    note.textContent = 'Mapa niedostępna. Wybierz miejscowość poniżej. ';
  }
  const ns = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }
  const canvas = svg('svg', {
    viewBox: '0 0 640 640',
    'aria-label': 'Miejscowości w Polsce. Lista poniżej.',
  });
  const xy = (lon, lat) => [(lon - 13.7) * 60, (55.2 - lat) * 96];
  if (border.length) {
    canvas.append(svg('polygon', { points: border.map((p) => xy(...p).join(',')).join(' ') }));
    panel.append(canvas);
  }
  const links = document.createElement('div');
  links.className = 'actions';
  let missing = 0;
  const placed = [];
  const labels = [];
  for (const [key, n] of [...counts].sort(([a], [b]) => a.localeCompare(b, 'pl'))) {
    const [city, region] = key.split('|');
    const btn = document.createElement('button');
    btn.textContent = city + ' · ' + n;
    btn.title = region;
    btn.onclick = () => pick(city, region);
    links.append(btn);
    const pos = points[key];
    if (!pos) {
      missing++;
      continue;
    }
    const [lat, lon] = pos;
    let [x, y] = xy(lon, lat);
    const [cx, cy] = [x, y];
    for (let i = 1; i <= 200 && placed.some(([a, b]) => Math.hypot(a - x, b - y) < 30); i++) {
      x = cx + Math.cos(i * 2.4) * 5 * Math.sqrt(i);
      y = cy + Math.sin(i * 2.4) * 5 * Math.sqrt(i);
    }
    placed.push([x, y]);
    const g = svg('g', {
      transform: 'translate(' + x + ' ' + y + ')',
      role: 'button',
      tabindex: '0',
      'aria-label': btn.textContent,
    });
    const text = svg('text', { 'text-anchor': 'middle', y: 5 });
    text.textContent = n;
    const title = svg('title', {});
    title.textContent = btn.textContent;
    g.append(title, svg('line', { x2: cx - x, y2: cy - y }), svg('circle', { r: 14 }), text);
    g.onclick = btn.onclick;
    g.onkeydown = (ev) => {
      if (['Enter', ' '].includes(ev.key)) {
        ev.preventDefault();
        btn.click();
      }
    };
    g.onfocus = g.onmouseenter = () => {
      note.textContent = btn.textContent + ' • ' + region;
    };
    canvas.append(g);
    labels.push({ city, n, x, y });
  }
  const used = [];
  for (const { city, n, x, y } of labels.sort((a, b) => b.n - a.n)) {
    const half = city.length * 4.4 + 4;
    for (const dy of [-24, 26]) {
      const cy = y + dy;
      if (x - half < 0 || x + half > 640 || cy < 10 || cy > 630) continue;
      if (placed.some(([a, b]) => Math.abs(a - x) < half + 15 && Math.abs(b - cy) < 23)) continue;
      if (used.some(([a, b, w]) => Math.abs(a - x) < half + w && Math.abs(b - cy) < 20)) continue;
      const label = svg('text', { x, y: cy + 5, 'text-anchor': 'middle', class: 'town' });
      label.textContent = city;
      canvas.append(label);
      used.push([x, cy, half]);
      break;
    }
  }
  note.textContent += 'Wybierz liczbę lub nazwę miasta, aby zobaczyć wydarzenia.';
  const info = document.createElement('p');
  info.textContent =
    'Przybliżone środki miast. Poza mapą jest ' +
    missing +
    ' miejscowości. Granice © Natural Earth. Współrzędne © współtwórcy OpenStreetMap, GUS, polish-cities. ';
  const license = document.createElement('a');
  license.href = 'https://www.openstreetmap.org/copyright';
  license.textContent = 'ODbL 1.0';
  info.append(license);
  panel.append(links, info);
}
