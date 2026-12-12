// Rysuje ikony PWA (trzy kolorowe pasy kategorii na granacie) bez dodatkowych bibliotek.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const BG = [28, 20, 70];
const BARS = [[75, 92, 240], [224, 46, 120], [232, 84, 30]];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Pasy mieszczą się w bezpiecznym środku ikony maskowalnej.
      const u = x / size, v = y / size;
      const bar = Math.floor((u - 0.24) / 0.19);
      const inBar = u >= 0.24 && bar < 3 && (u - 0.24) % 0.19 < 0.14 && v >= [0.34, 0.24, 0.42][bar] && v < 0.76;
      raw.set(inBar ? BARS[bar] : BG, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const dir = new URL('../public/icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  writeFileSync(new URL(`${name}.png`, dir), png(size));
}
