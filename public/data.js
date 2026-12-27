export const todayPL = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(date);
export function validDay(s) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export function safeUrl(s) {
  try {
    const u = new URL(s);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}
export function validEvent(e) {
  return (
    !!e &&
    typeof e.title === 'string' &&
    !!e.title.trim() &&
    validDay(e.start) &&
    validDay(e.end) &&
    e.end >= e.start &&
    Array.isArray(e.cities) &&
    e.cities.every((c) => typeof c === 'string') &&
    ['region', 'category', 'description', 'organizer', 'time'].every((k) => typeof e[k] === 'string') &&
    ['teatr', 'koncert', 'inne', 'wystawa'].includes(e.category) &&
    (e.url == null || (typeof e.url === 'string' && (!e.url || !!safeUrl(e.url)))) &&
    (e.audience == null || typeof e.audience === 'string')
  );
}
export function check(data, previous = 0) {
  if (
    typeof data?.updated !== 'string' ||
    !Number.isFinite(Date.parse(data.updated)) ||
    !Array.isArray(data.events) ||
    !data.events.length ||
    !data.events.every(validEvent) ||
    (previous > 0 && activeCount(data) < previous * 0.6)
  )
    throw Error('Niepełne lub niepoprawne dane wydarzeń');
  return data;
}
export async function readData(res) {
  if (!res.ok || !res.body) throw Error('Błąd pobierania danych');
  const reader = res.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((size += value.length) > 12582912) {
      await reader.cancel();
      throw Error('Za duży plik');
    }
    text += decoder.decode(value, { stream: true });
  }
  return check(JSON.parse(text + decoder.decode()));
}
export const activeCount = (data, day = todayPL()) => data?.events.filter((e) => e.end >= day).length ?? 0;
