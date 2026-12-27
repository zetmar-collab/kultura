import { readFile, writeFile } from 'node:fs/promises';
const rows = async (name) =>
  JSON.parse(
    await readFile(new URL('../node_modules/polish-cities/data/' + name + '.json', import.meta.url), 'utf8'),
  )[name];
const regions = new Map((await rows('voivodeship')).map((v) => [v.code, v.name.toLowerCase()]));
const counties = new Map((await rows('county')).map((c) => [c.code, regions.get(c.voivodeship_code)]));
const points = {};
for (const c of await rows('city')) {
  const key = c.name + '|' + counties.get(c.county_code);
  const coords = c.location.match(/[\d.]+/g).map(Number);
  points[key] = Object.hasOwn(points, key) ? null : coords;
}
await writeFile(new URL('../public/cities.json', import.meta.url), JSON.stringify(points));
