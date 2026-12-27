import { shift } from './logic.js';
import { safeUrl } from './data.js';
const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
function warsaw(day, time) {
  const local = Date.parse(day + 'T' + time + ':00Z');
  for (const hours of [1, 2]) {
    const d = new Date(local - hours * 3600000);
    if (
      d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }) ===
      time
    )
      return d;
  }
}
function escape(s) {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[,;]/g, '\\$&');
}
function wrap(line) {
  let bytes = 0,
    out = '';
  for (const c of line) {
    const n = new TextEncoder().encode(c).length;
    if (bytes + n > 75) {
      out += '\r\n ';
      bytes = 1;
    }
    out += c;
    bytes += n;
  }
  return out;
}
export function calendar(e, alarm = false) {
  const time = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(e.time);
  const start = time && e.start === e.end && warsaw(e.start, time[1].padStart(2, '0') + ':' + time[2]);
  const end = start && new Date(+start + 3600000);
  const dates = start
    ? [stamp(start), stamp(end)]
    : [e.start, shift(e.end, 1)].map((s) => s.replaceAll('-', ''));
  const loc = e.cities.join(', ') || e.region;
  const details = [
    e.organizer,
    e.time,
    start ? 'Zarezerwowano 1 godzinę. Sprawdź czas trwania u organizatora.' : '',
    safeUrl(e.url),
  ]
    .filter(Boolean)
    .join('\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kultura w Polsce//PL',
    'BEGIN:VEVENT',
    'UID:' + e.id + '@kultura.zetmar.com.pl',
    'DTSTAMP:' + stamp(new Date()),
    ...dates.map((d, i) => (i ? 'DTEND' : 'DTSTART') + (start ? ':' : ';VALUE=DATE:') + d),
    'SUMMARY:' + escape(e.title),
    'LOCATION:' + escape(loc),
    'DESCRIPTION:' + escape(details),
    ...(alarm
      ? ['BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escape(e.title), 'END:VALARM']
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return {
    ics: lines.map(wrap).join('\r\n'),
    google:
      'https://calendar.google.com/calendar/render?' +
      new URLSearchParams({
        action: 'TEMPLATE',
        text: e.title,
        dates: dates.join('/'),
        location: loc,
        details,
      }),
    outlook:
      'https://outlook.live.com/calendar/0/deeplink/compose?' +
      new URLSearchParams({
        path: '/calendar/action/compose',
        rru: 'addevent',
        subject: e.title,
        location: loc,
        body: details,
        allday: String(!start),
        startdt: start ? start.toISOString() : e.start,
        enddt: end ? end.toISOString() : shift(e.end, 1),
      }),
  };
}
