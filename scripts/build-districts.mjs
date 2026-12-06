// Builds public/data/districts.json from the Census Bureau's TIGER/Line
// state legislative district shapefiles for Wyoming.
//
// Usage: npm run build:districts [-- 2024]
//
// Only re-run this after Wyoming redistricts (next expected after the 2030
// census). The output is a compact format read by src/districts.js:
//   { source, house: [{ n, b: [minLng, minLat, maxLng, maxLat], r: [[lng, lat, lng, lat, ...], ...] }], senate: [...] }
// Every ring of a district (outer rings and holes) goes in `r`; the
// even-odd point-in-polygon test handles holes and multi-part districts.

import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as shapefile from 'shapefile';

const year = process.argv[2] || '2024';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'public', 'data', 'districts.json');
const work = mkdtempSync(join(tmpdir(), 'fml-tiger-'));

const round = (x) => Math.round(x * 1e6) / 1e6; // ~0.1 m

async function loadChamber(layer, field, expected) {
  const name = `tl_${year}_56_${layer}`;
  const url = `https://www2.census.gov/geo/tiger/TIGER${year}/${layer.toUpperCase()}/${name}.zip`;
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  mkdirSync(join(work, layer));
  for (const [file, bytes] of Object.entries(unzipSync(new Uint8Array(await res.arrayBuffer())))) {
    writeFileSync(join(work, layer, file), bytes);
  }

  const fc = await shapefile.read(join(work, layer, `${name}.shp`), join(work, layer, `${name}.dbf`));
  const districts = [];
  for (const f of fc.features) {
    const n = parseInt(f.properties[field], 10);
    if (!n) continue; // "ZZZ" = area not in any district (water)
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates];
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const r = [];
    for (const poly of polys) {
      for (const ring of poly) {
        const flat = [];
        for (const [lng, lat] of ring) {
          flat.push(round(lng), round(lat));
          if (lng < b[0]) b[0] = lng;
          if (lat < b[1]) b[1] = lat;
          if (lng > b[2]) b[2] = lng;
          if (lat > b[3]) b[3] = lat;
        }
        r.push(flat);
      }
    }
    districts.push({ n, b: b.map(round), r });
  }
  districts.sort((a, b) => a.n - b.n);
  if (districts.length !== expected) throw new Error(`${layer}: expected ${expected} districts, got ${districts.length}`);
  return districts;
}

try {
  const house = await loadChamber('sldl', 'SLDLST', 62);
  const senate = await loadChamber('sldu', 'SLDUST', 31);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify({ source: `US Census Bureau TIGER/Line ${year}`, house, senate }));
  console.log(`Wrote ${outFile}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
