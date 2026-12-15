import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { isAllowedOrigin, resetEsriToken } from '../src/index.js';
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
  ESRI_API_KEY: 'test-key',
  ALLOWED_DOMAINS: 'example.org, example.com',
  ROSTER: { get: async () => roster, put: async () => {} },
  ASSETS: { fetch: async () => new Response('asset') },
};
const ctx = { waitUntil() {} };
const realFetch = globalThis.fetch;
let esri = {}; // fake Esri responses: esri.candidates (findAddressCandidates), esri.suggest
let calls = [];

function candidate({ lat, lng, type = 'PointAddress', state = 'WY', score = 100 }) {
  return {
    candidates: [{
      address: `200 W 24th St, Cheyenne, ${state === 'WY' ? 'Wyoming' : state}, 82001`,
      location: { x: lng, y: lat },
      score,
      attributes: { Addr_type: type, RegionAbbr: state, StAddr: type === 'Locality' ? '' : '200 W 24th St', City: 'Cheyenne', Postal: '82001' },
    }],
  };
}

beforeEach(() => {
  globalThis.fetch = async (url) => {
    url = new URL(String(url));
    calls.push(url);
    assert.equal(url.searchParams.get('token'), 'test-key');
    assert.ok(JSON.parse(url.searchParams.get('searchExtent')).xmin < -110, 'limited to Wyoming');
    if (url.pathname.endsWith('/suggest')) return new Response(JSON.stringify(esri.suggest));
    assert.ok(url.pathname.endsWith('/findAddressCandidates'));
    assert.equal(url.searchParams.get('maxLocations'), '1');
    assert.equal(url.searchParams.get('forStorage'), null, 'never stored');
    return new Response(JSON.stringify(esri.candidates));
  };
  calls = [];
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const get = (q, headers = {}) =>
  worker.fetch(new Request(`https://fml.example/api/lookup?${q}`, { headers }), env, ctx);

test('a street address returns both legislators', async () => {
  esri.candidates = candidate({ lat: 41.14, lng: -104.8202 }); // State Capitol
  const res = await get('address=200+W+24th+St+Cheyenne', { Origin: 'https://example.org' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://example.org');
  const body = await res.json();
  assert.equal(body.approximate, false);
  assert.equal(body.address, '200 W 24th St, Cheyenne, WY 82001');
  assert.equal(calls[0].searchParams.get('SingleLine'), '200 W 24th St Cheyenne');
  assert.equal(body.house.district, 11);
  assert.equal(body.house.name, 'Rep Eleven');
  assert.equal(body.senate.district, 8);
  assert.equal(body.senate.vacant, true);
});

test('a town-only match is flagged as approximate', async () => {
  esri.candidates = candidate({ lat: 41.14, lng: -104.8202, type: 'Locality' });
  const body = await (await get('address=Cheyenne')).json();
  assert.equal(body.approximate, true);
});

test('an out-of-state address is rejected', async () => {
  esri.candidates = candidate({ lat: 39.74, lng: -104.99, state: 'CO' });
  const res = await get('address=1600+Broadway+Denver');
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /Wyoming/);
});

test('no results gives a friendly message', async () => {
  esri.candidates = { candidates: [] };
  const res = await get('address=zzzzzz');
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /couldn't find that address/);
});

test('other websites cannot use the lookup', async () => {
  const res = await get('address=200+W+24th+St+Cheyenne', { Origin: 'https://someone-else.example' });
  assert.equal(res.status, 403);
});

test('the rate limit is enforced per visitor', async () => {
  esri.candidates = candidate({ lat: 41.14, lng: -104.8202 });
  const limited = { ...env, LOOKUP_LIMITER: { limit: async () => ({ success: false }) } };
  const res = await worker.fetch(new Request('https://fml.example/api/lookup?address=200+W+24th+St'), limited, ctx);
  assert.equal(res.status, 429);
});

test('an address naming another state is turned away without calling Esri', async () => {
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

test('unsure matches are flagged so the visitor can check them', async () => {
  esri.candidates = candidate({ lat: 41.14, lng: -104.8202, score: 82 });
  const body = await (await get('address=123+Main+St+Springfield')).json();
  assert.equal(body.partialMatch, true);

  esri.candidates = candidate({ lat: 41.14, lng: -104.8202 });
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

test('Esri errors are reported as a general failure, not shown to visitors', async () => {
  esri.candidates = { error: { code: 498, message: 'Invalid token' } };
  const res = await get('address=200+W+24th+St+Cheyenne');
  assert.equal(res.status, 500);
  assert.doesNotMatch((await res.json()).error, /token/i);
});

test('address suggestions are limited to Wyoming', async () => {
  esri.suggest = {
    suggestions: [
      { text: '200 W 24th St, Cheyenne, WY, 82001, USA', magicKey: 'dHA9MCN0dj02M2EzYmQ0NA==', isCollection: false },
      { text: '200 W 24th St, Scottsbluff, NE, 69361, USA', magicKey: 'bmViMQ==', isCollection: false },
      { text: 'Cheyenne, WY, USA', magicKey: 'Y2l0eQ==', isCollection: true },
    ],
  };
  const res = await worker.fetch(new Request('https://fml.example/api/suggest?q=200+W+24th', { headers: { Origin: 'https://example.org' } }), env, ctx);
  assert.equal(res.status, 200);
  const { suggestions } = await res.json();
  assert.equal(suggestions.length, 1);
  assert.deepEqual({ ...suggestions[0], placeId: undefined }, {
    placeId: undefined, text: '200 W 24th St, Cheyenne, WY 82001', main: '200 W 24th St', secondary: 'Cheyenne, WY 82001',
  });
  assert.match(suggestions[0].placeId, /^[A-Za-z0-9_-]+$/);
  assert.equal(calls[0].searchParams.get('category'), 'Address');
});

test('other websites are refused suggestions', async () => {
  const res = await worker.fetch(new Request('https://fml.example/api/suggest?q=200+W+24th', { headers: { Origin: 'https://someone-else.example' } }), env, ctx);
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('an address naming another state gets no suggestions and no Esri call', async () => {
  const res = await worker.fetch(new Request(`https://fml.example/api/suggest?q=${encodeURIComponent('1600 Broadway, Denver, CO')}`), env, ctx);
  assert.deepEqual(await res.json(), { suggestions: [] });
  assert.equal(calls.length, 0);
});

test('a picked suggestion is looked up with its magicKey and text', async () => {
  esri.suggest = { suggestions: [{ text: '200 W 24th St, Cheyenne, WY, 82001, USA', magicKey: 'dHA9MCN0dj02M2EzYmQ0NA==', isCollection: false }] };
  const { suggestions } = await (await worker.fetch(new Request('https://fml.example/api/suggest?q=200+W+24th'), env, ctx)).json();
  esri.candidates = candidate({ lat: 41.14, lng: -104.8202 });
  calls = [];
  const res = await get(`placeId=${suggestions[0].placeId}`, { Origin: 'https://example.org' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.address, '200 W 24th St, Cheyenne, WY 82001');
  assert.equal(body.house.district, 11);
  assert.equal(calls[0].searchParams.get('magicKey'), 'dHA9MCN0dj02M2EzYmQ0NA==');
  assert.equal(calls[0].searchParams.get('SingleLine'), '200 W 24th St, Cheyenne, WY, 82001, USA');
});

test('a made-up place id is refused without calling Esri', async () => {
  const res = await get('placeId=ChIJnotarealid0001');
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

test('with OAuth credentials, one access token is fetched, shared and reused', async () => {
  resetEsriToken();
  const kv = {};
  const oauthEnv = {
    ...env, ESRI_API_KEY: undefined, ESRI_CLIENT_ID: 'id', ESRI_CLIENT_SECRET: 'secret',
    ROSTER: { get: async (k, type) => (k === 'roster' ? roster : kv[k] ? JSON.parse(kv[k]) : null), put: async (k, v) => { kv[k] = v; } },
  };
  let tokenRequests = 0;
  let accepted = 'tok-1';
  const used = [];
  globalThis.fetch = async (url, init) => {
    url = new URL(String(url));
    if (url.pathname.endsWith('/oauth2/token')) {
      tokenRequests++;
      const body = new URLSearchParams(init.body);
      assert.equal(body.get('grant_type'), 'client_credentials');
      assert.equal(body.get('client_secret'), 'secret');
      return new Response(JSON.stringify({ access_token: `tok-${tokenRequests}`, expires_in: 1209600 }));
    }
    used.push(url.searchParams.get('token'));
    if (url.searchParams.get('token') !== accepted) return new Response(JSON.stringify({ error: { code: 498, message: 'Invalid token' } }));
    return new Response(JSON.stringify(candidate({ lat: 41.14, lng: -104.8202 })));
  };
  const look = () => worker.fetch(new Request('https://fml.example/api/lookup?address=200+W+24th+St+Cheyenne'), oauthEnv, ctx);

  assert.equal((await look()).status, 200);
  assert.equal((await look()).status, 200);
  assert.equal(tokenRequests, 1, 'reused from memory');
  assert.equal(JSON.parse(kv['esri-token']).token, 'tok-1', 'shared through KV');

  resetEsriToken(); // a new Worker instance picks the token up from KV
  assert.equal((await look()).status, 200);
  assert.equal(tokenRequests, 1);

  accepted = 'tok-2'; // Esri stops accepting the old token: renew once and retry
  assert.equal((await look()).status, 200);
  assert.equal(tokenRequests, 2);
  assert.deepEqual(used, ['tok-1', 'tok-1', 'tok-1', 'tok-1', 'tok-2']);
});

test('an expiring token is renewed ahead of time', async () => {
  resetEsriToken();
  const kv = { 'esri-token': JSON.stringify({ token: 'old', expires: Date.now() + 60 * 60 * 1000 }) }; // 1 hour left
  const oauthEnv = {
    ...env, ESRI_CLIENT_ID: 'id', ESRI_CLIENT_SECRET: 'secret',
    ROSTER: { get: async (k) => (k === 'roster' ? roster : kv[k] ? JSON.parse(kv[k]) : null), put: async (k, v) => { kv[k] = v; } },
  };
  let token;
  globalThis.fetch = async (url) => {
    url = new URL(String(url));
    if (url.pathname.endsWith('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'new', expires_in: 1209600 }));
    token = url.searchParams.get('token');
    return new Response(JSON.stringify(candidate({ lat: 41.14, lng: -104.8202 })));
  };
  await worker.fetch(new Request('https://fml.example/api/lookup?address=200+W+24th+St+Cheyenne'), oauthEnv, ctx);
  assert.equal(token, 'new');
  resetEsriToken();
});
