import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { isAllowedOrigin } from '../src/index.js';
import { setDistrictData } from '../src/districts.js';

setDistrictData(JSON.parse(readFileSync(new URL('../public/data/districts.json', import.meta.url))));
const roster = {
  year: 2026,
  updatedAt: '2026-12-01T00:00:00Z',
  checkedAt: '2026-12-06T00:00:00Z',
  house: { 11: { name: 'Rep Eleven', party: 'R', photo: null, url: 'https://www.wyoleg.gov/Legislators/2026/H/1' } },
  senate: {}, // Senate 8 deliberately missing -> reported as vacant
};
const env = {
  GOOGLE_MAPS_API_KEY: 'test-key',
  ALLOWED_DOMAINS: 'example.org, example.com',
  ROSTER: { get: async () => roster, put: async () => {} },
  ASSETS: { fetch: async () => new Response('asset') },
};
const ctx = { waitUntil() {} };
const realFetch = globalThis.fetch;
let google; // the fake Geocoding API response
let places = {}; // fake Places API responses
let calls = [];

function geocodeResult({ lat, lng, types = ['street_address'], locationType = 'ROOFTOP', state = 'WY', partial = false }) {
  return {
    status: 'OK',
    results: [{
      formatted_address: `Somewhere, ${state}, USA`,
      types,
      ...(partial ? { partial_match: true } : {}),
      geometry: { location: { lat, lng }, location_type: locationType },
      address_components: [{ short_name: state, types: ['administrative_area_level_1', 'political'] }],
    }],
  };
}

beforeEach(() => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    if (url.startsWith('https://places.googleapis.com/v1/places:autocomplete')) {
      calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
      return new Response(JSON.stringify(places.autocomplete));
    }
    if (url.startsWith('https://places.googleapis.com/v1/places/')) {
      calls.push({ url, headers: init.headers });
      return new Response(JSON.stringify(places.details), { status: places.detailsStatus || 200 });
    }
    assert.match(url, /components=country%3AUS%7Cadministrative_area%3AWY/);
    return new Response(JSON.stringify(google));
  };
  calls = [];
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const get = (q, headers = {}) =>
  worker.fetch(new Request(`https://fml.example/api/lookup?${q}`, { headers }), env, ctx);

test('a street address returns both legislators', async () => {
  google = geocodeResult({ lat: 41.14, lng: -104.8202 }); // State Capitol
  const res = await get('address=200+W+24th+St+Cheyenne', { Origin: 'https://example.org' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://example.org');
  const body = await res.json();
  assert.equal(body.approximate, false);
  assert.equal(body.house.district, 11);
  assert.equal(body.house.name, 'Rep Eleven');
  assert.equal(body.senate.district, 8);
  assert.equal(body.senate.vacant, true);
});

test('a town-only match is flagged as approximate', async () => {
  google = geocodeResult({ lat: 41.14, lng: -104.8202, types: ['locality', 'political'], locationType: 'APPROXIMATE' });
  const body = await (await get('address=Cheyenne')).json();
  assert.equal(body.approximate, true);
});

test('an out-of-state address is rejected', async () => {
  google = geocodeResult({ lat: 39.74, lng: -104.99, state: 'CO' });
  const res = await get('address=1600+Broadway+Denver');
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /Wyoming/);
});

test('Google falling back to "Wyoming" as a whole is rejected', async () => {
  google = geocodeResult({ lat: 43.07, lng: -107.29, types: ['administrative_area_level_1', 'political'], locationType: 'APPROXIMATE' });
  assert.equal((await get('address=asdfgh+qwerty')).status, 404);
});

test('no results gives a friendly message', async () => {
  google = { status: 'ZERO_RESULTS', results: [] };
  const res = await get('address=zzzzzz');
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /couldn't find that address/);
});

test('other websites cannot use the lookup', async () => {
  const res = await get('address=200+W+24th+St+Cheyenne', { Origin: 'https://someone-else.example' });
  assert.equal(res.status, 403);
});

test('the rate limit is enforced per visitor', async () => {
  google = geocodeResult({ lat: 41.14, lng: -104.8202 });
  const limited = { ...env, LOOKUP_LIMITER: { limit: async () => ({ success: false }) } };
  const res = await worker.fetch(new Request('https://fml.example/api/lookup?address=200+W+24th+St'), limited, ctx);
  assert.equal(res.status, 429);
});

test('an address naming another state is turned away without calling Google', async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response('{}');
  };
  const res = await get('address=' + encodeURIComponent('1600 Broadway, Denver, CO 80202'));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /outside Wyoming/);
  assert.equal(called, false);
});

test("Google's partial matches are flagged so the visitor can check them", async () => {
  google = geocodeResult({ lat: 41.14, lng: -104.8202, partial: true });
  const body = await (await get('address=123+Main+St+Springfield')).json();
  assert.equal(body.partialMatch, true);

  google = geocodeResult({ lat: 41.14, lng: -104.8202 });
  assert.equal((await (await get('address=200+W+24th+St+Cheyenne')).json()).partialMatch, false);
});

test('allowed domains cover www and other subdomains, over https only', () => {
  const domains = 'example.org, example.com';
  for (const o of ['https://example.org', 'https://www.example.org', 'https://example.com', 'https://www.example.com', 'https://staging.example.com', 'http://localhost:8080']) {
    assert.equal(isAllowedOrigin(o, domains, 'https://w.example'), true, o);
  }
  for (const o of ['https://notexample.org', 'https://example.org.evil.com', 'http://example.org', 'https://example.com.example', 'null']) {
    assert.equal(isAllowedOrigin(o, domains, 'https://w.example'), false, o);
  }
  // Pasting full addresses into the list works too.
  assert.equal(isAllowedOrigin('https://www.example.com', 'https://www.example.com/', 'https://w.example'), true);
  assert.equal(isAllowedOrigin('https://anything.example', '*', 'https://w.example'), true);
});

const SESSION = '0b7e2c1a-5d4f-4e8a-9c3b-2a1f0e9d8c7b';
const prediction = (placeId, text, main, secondary) => ({
  placePrediction: {
    placeId, text: { text },
    structuredFormat: { mainText: { text: main }, secondaryText: { text: secondary } },
  },
});

test('address suggestions are limited to Wyoming and share the session token', async () => {
  places.autocomplete = {
    suggestions: [
      prediction('ChIJcheyenne000001', '200 W 24th St, Cheyenne, WY, USA', '200 W 24th St', 'Cheyenne, WY, USA'),
      prediction('ChIJidaho00000001', '200 W 24th St, Idaho Falls, ID, USA', '200 W 24th St', 'Idaho Falls, ID, USA'),
    ],
  };
  const res = await worker.fetch(
    new Request(`https://fml.example/api/suggest?q=200+W+24th&session=${SESSION}`, { headers: { Origin: 'https://example.org' } }), env, ctx);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.suggestions, [
    { placeId: 'ChIJcheyenne000001', text: '200 W 24th St, Cheyenne, WY', main: '200 W 24th St', secondary: 'Cheyenne, WY' },
  ]);
  assert.equal(calls[0].body.sessionToken, SESSION);
  assert.ok(calls[0].body.locationRestriction.rectangle);
});

test('suggestions need a session token, and other websites are refused', async () => {
  assert.equal((await worker.fetch(new Request('https://fml.example/api/suggest?q=200+W+24th'), env, ctx)).status, 400);
  const res = await worker.fetch(
    new Request(`https://fml.example/api/suggest?q=200+W+24th&session=${SESSION}`, { headers: { Origin: 'https://someone-else.example' } }), env, ctx);
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('an address naming another state gets no suggestions and no Google call', async () => {
  const res = await worker.fetch(new Request(`https://fml.example/api/suggest?q=${encodeURIComponent('1600 Broadway, Denver, CO')}&session=${SESSION}`), env, ctx);
  assert.deepEqual(await res.json(), { suggestions: [] });
  assert.equal(calls.length, 0);
});

test('a picked suggestion is looked up with Place Details, ending the session', async () => {
  places.details = {
    location: { latitude: 41.14, longitude: -104.8202 },
    formattedAddress: '200 W 24th St, Cheyenne, WY 82001, USA',
    types: ['street_address'],
    addressComponents: [{ shortText: 'WY', types: ['administrative_area_level_1', 'political'] }],
  };
  const res = await get(`placeId=ChIJcheyenne000001&session=${SESSION}`, { Origin: 'https://example.org' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.address, '200 W 24th St, Cheyenne, WY 82001, USA');
  assert.equal(body.approximate, false);
  assert.equal(body.house.district, 11);
  assert.match(calls[0].url, new RegExp(`/places/ChIJcheyenne000001\\?sessionToken=${SESSION}$`));
  assert.equal(calls[0].headers['X-Goog-FieldMask'], 'location,formattedAddress,types,addressComponents');
});

test('a picked place outside Wyoming is rejected', async () => {
  places.details = {
    location: { latitude: 43.49, longitude: -112.03 },
    formattedAddress: '200 W 24th St, Idaho Falls, ID 83402, USA',
    types: ['street_address'],
    addressComponents: [{ shortText: 'ID', types: ['administrative_area_level_1', 'political'] }],
  };
  assert.equal((await get(`placeId=ChIJidaho00000001&session=${SESSION}`)).status, 404);
});
