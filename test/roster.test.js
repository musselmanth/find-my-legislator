import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchRoster, refreshRoster, legislatureYear } from '../src/roster.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const realFetch = globalThis.fetch;
let responses; // { '2027/H': body | Error }

function fakeKV() {
  const store = new Map();
  return {
    store,
    async get(k, type) {
      const v = store.get(k);
      return v == null ? null : type === 'json' ? JSON.parse(v) : v;
    },
    async put(k, v) {
      store.set(k, v);
    },
  };
}

beforeEach(() => {
  responses = {};
  globalThis.fetch = async (url) => {
    const key = String(url).replace('https://api.wyoleg.gov/v1/Legislator/', '');
    const body = responses[key];
    if (body instanceof Error) throw body;
    if (body === undefined) return new Response('[]', { status: 200 });
    return new Response(JSON.stringify(body), { status: 200 });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const DEC_2026 = new Date('2026-12-06T12:00:00-07:00');
const JAN_2027 = new Date('2027-01-04T12:00:00-07:00'); // first Monday: new terms begin

test('auto year falls back to last year until the new roster is published', async () => {
  responses['2026/H'] = fixture('leg_2025_H');
  responses['2026/S'] = fixture('leg_2025_S');
  const r = await fetchRoster({ ROSTER_YEAR: 'auto' }, JAN_2027); // 2027 returns []
  assert.equal(r.year, 2026);
});

test('auto year switches to the new legislature on the first Monday in January', async () => {
  responses['2027/H'] = fixture('leg_2027_H');
  responses['2027/S'] = fixture('leg_2027_S');
  const r = await fetchRoster({ ROSTER_YEAR: 'auto' }, JAN_2027);
  assert.equal(r.year, 2027);
  assert.equal(Object.keys(r.house).length, 62);
  assert.equal(Object.keys(r.senate).length, 31);
});

test('pinned year is used as-is', async () => {
  responses['2027/H'] = fixture('leg_2027_H');
  responses['2027/S'] = fixture('leg_2027_S');
  const r = await fetchRoster({ ROSTER_YEAR: '2027' }, DEC_2026);
  assert.equal(r.year, 2027);
});

test('a mid-term replacement shows the current member, not the former one', async () => {
  responses['2025/H'] = fixture('leg_2025_H');
  responses['2025/S'] = fixture('leg_2025_S');
  const r = await fetchRoster({ ROSTER_YEAR: '2025' });
  assert.equal(r.house[10].name, 'Justin Fornstrom'); // replaced John Eklund
  assert.equal(r.senate[6].name, 'Taft Love'); // replaced Darin Smith
});

test('legislator fields are cleaned up and links are absolute', async () => {
  responses['2027/H'] = fixture('leg_2027_H');
  responses['2027/S'] = fixture('leg_2027_S');
  const r = await fetchRoster({ ROSTER_YEAR: '2027' });
  assert.equal(r.house[60].name, 'Tony Niemiec'); // source has a trailing space
  assert.match(r.house[60].photo, /^https:\/\/www\.wyoleg\.gov\/LegislatorSummary\/Photos\/.+\.jpg$/);
  assert.match(r.house[60].url, /^https:\/\/www\.wyoleg\.gov\/Legislators\/2027\/H\/\d+$/);
  assert.match(r.house[60].email, /^[^@\s]+@wyoleg\.gov$/i);
  assert.match(r.house[60].phone, /^\(\d{3}\) \d{3}-\d{4}$/);
  const noPhoto = Object.values(r.house).filter((m) => m.photo === null);
  assert.ok(noPhoto.length > 0, 'new members without photos get photo: null');
});

test('a half-empty roster is rejected', async () => {
  responses['2027/H'] = fixture('leg_2027_H').slice(0, 30);
  responses['2027/S'] = fixture('leg_2027_S');
  await assert.rejects(fetchRoster({ ROSTER_YEAR: '2027' }), /only 30 House/);
});

test('a failed refresh keeps the last good roster', async () => {
  const env = { ROSTER_YEAR: '2027', ROSTER: fakeKV() };
  responses['2027/H'] = fixture('leg_2027_H');
  responses['2027/S'] = fixture('leg_2027_S');
  const good = await refreshRoster(env);
  assert.equal(good.year, 2027);

  responses['2027/H'] = new Error('network down');
  const kept = await refreshRoster(env);
  assert.deepEqual(kept, good);
  assert.deepEqual(await env.ROSTER.get('roster', 'json'), good);
});

test('updatedAt only changes when the roster really changes (e.g. a new photo)', async () => {
  const env = { ROSTER_YEAR: '2027', ROSTER: fakeKV() };
  responses['2027/H'] = fixture('leg_2027_H');
  responses['2027/S'] = fixture('leg_2027_S');
  const first = await refreshRoster(env);
  await new Promise((r) => setTimeout(r, 5));

  const second = await refreshRoster(env);
  assert.equal(second.updatedAt, first.updatedAt);
  assert.notEqual(second.checkedAt, first.checkedAt);

  const withPhoto = fixture('leg_2027_H');
  const newbie = withPhoto.find((m) => !m.legPhoto);
  newbie.legPhoto = 'LegislatorSummary/Photos/69th-New.jpg';
  responses['2027/H'] = withPhoto;
  await new Promise((r) => setTimeout(r, 5));
  const third = await refreshRoster(env);
  assert.notEqual(third.updatedAt, first.updatedAt);
});

test('new terms begin on the first Monday in January after an election', () => {
  const at = (iso) => legislatureYear(new Date(iso));
  assert.equal(at('2026-12-31T23:00:00-07:00'), 2026);
  assert.equal(at('2027-01-01T12:00:00-07:00'), 2026);
  assert.equal(at('2027-01-03T23:59:00-07:00'), 2026); // Sunday: outgoing members still serve
  assert.equal(at('2027-01-04T00:01:00-07:00'), 2027); // Monday Jan 4, 2027
  assert.equal(at('2027-01-04T06:30:00Z'), 2026); // still Jan 3 in Wyoming
  assert.equal(at('2029-01-01T12:00:00-07:00'), 2029); // Jan 1, 2029 is itself a Monday
  assert.equal(at('2031-01-05T12:00:00-07:00'), 2030); // first Monday of 2031 is Jan 6
  assert.equal(at('2031-01-06T12:00:00-07:00'), 2031);
  assert.equal(at('2028-01-02T12:00:00-07:00'), 2028); // even years: same legislature, no switch
});

test('contact details are kept only when they look valid', async () => {
  const one = (overrides) => [{ legID: 1, district: 'H01', name: 'A Person', legStatus: 'C', ...overrides }];
  const fill = (m) => Array.from({ length: 62 }, (_, i) => ({ ...m[0], legID: i + 1, district: `H${String(i + 1).padStart(2, '0')}` }));
  const senate = Array.from({ length: 31 }, (_, i) => ({ legID: 100 + i, district: `S${i + 1}`, name: 'S Person' }));
  const cases = [
    [{ eMail: ' Ann.Lucas@wyoleg.gov ', phone: '(307) 214-9199' }, 'Ann.Lucas@wyoleg.gov', '(307) 214-9199'],
    [{ eMail: 'not an email', phone: '214-9199', areaCode: '307' }, null, '(307) 214-9199'],
    [{ eMail: null, phone: '1-307-214-9199' }, null, '(307) 214-9199'],
    [{ eMail: '', phone: '214-9199' }, null, null], // no area code: can't dial it
  ];
  for (const [fields, wantEmail, wantPhone] of cases) {
    responses['2027/H'] = fill(one(fields));
    responses['2027/S'] = senate;
    const r = await fetchRoster({ ROSTER_YEAR: '2027' });
    assert.equal(r.house[1].email, wantEmail, JSON.stringify(fields));
    assert.equal(r.house[1].phone, wantPhone, JSON.stringify(fields));
  }
});
