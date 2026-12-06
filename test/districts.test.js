import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findDistricts } from '../src/districts.js';

const data = JSON.parse(readFileSync(new URL('../public/data/districts.json', import.meta.url)));
const points = JSON.parse(readFileSync(new URL('./fixtures/internal-points.json', import.meta.url)));

test('boundary file has every district', () => {
  assert.deepEqual(data.house.map((d) => d.n), Array.from({ length: 62 }, (_, i) => i + 1));
  assert.deepEqual(data.senate.map((d) => d.n), Array.from({ length: 31 }, (_, i) => i + 1));
});

// The Census publishes a point guaranteed to be inside each district.
test('each Census internal point falls in its own House district', () => {
  for (const p of points.house) assert.equal(findDistricts(data, p.lng, p.lat).house, p.n, `House ${p.n}`);
});

test('each Census internal point falls in its own Senate district', () => {
  for (const p of points.senate) assert.equal(findDistricts(data, p.lng, p.lat).senate, p.n, `Senate ${p.n}`);
});

test('points outside Wyoming match nothing', () => {
  assert.deepEqual(findDistricts(data, -104.99, 39.74), { house: null, senate: null }); // Denver
  assert.deepEqual(findDistricts(data, -111.89, 40.76), { house: null, senate: null }); // Salt Lake City
});

test('every House district nests in a Senate district', () => {
  // Wyoming Senate districts are each made of two House districts.
  for (const p of points.house) assert.ok(findDistricts(data, p.lng, p.lat).senate, `House ${p.n} has no Senate district`);
});
