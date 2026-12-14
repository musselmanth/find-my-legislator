// Keeps the list of current legislators in KV, refreshed on a schedule from
// the same public API that www.wyoleg.gov uses for its own pages.
//
// Safety rules, so a bad day on wyoleg.gov never breaks the widget:
//  - a roster is only saved if it fills nearly every district;
//  - if a refresh fails, the last good roster stays in place.

const API = 'https://api.wyoleg.gov/v1/Legislator';
const SITE = 'https://www.wyoleg.gov';
const SEATS = { H: 62, S: 31 };
const MIN_FILLED = 0.9; // allow a few vacancies, reject anything emptier
const KV_KEY = 'roster';

function clean(s) {
  return typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
}

// Official contact details as wyoleg.gov publishes them. Anything that doesn't
// look like a real email address or 10-digit US phone number is left out.
function email(s) {
  const v = clean(s);
  return /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(v) ? v : null;
}
function phone(number, areaCode) {
  let digits = clean(number).replace(/\D/g, '');
  if (digits.length === 7 && /^\d{3}$/.test(clean(String(areaCode || '')))) digits = clean(String(areaCode)) + digits;
  if (digits.length === 11 && digits[0] === '1') digits = digits.slice(1);
  if (digits.length !== 10) return null;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function toLegislator(m, year, chamber) {
  return {
    name: clean(m.name) || `${clean(m.firstName)} ${clean(m.lastName)}`.trim(),
    party: clean(m.party) || null,
    photo: m.legPhoto ? `${SITE}/${clean(m.legPhoto).replace(/^\/+/, '')}` : null,
    url: `${SITE}/Legislators/${year}/${chamber}/${m.legID}`,
    email: email(m.eMail),
    phone: phone(m.phone, m.areaCode),
  };
}

async function fetchChamber(year, chamber) {
  const res = await fetch(`${API}/${year}/${chamber}`, {
    headers: { accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`wyoleg ${year}/${chamber}: HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error(`wyoleg ${year}/${chamber}: unexpected response`);

  // District "H58" -> 58. When a seat changed hands mid-term, wyoleg lists both
  // people; the current one has legStatus "C" (the former one "F").
  const byDistrict = {};
  for (const m of list) {
    const n = parseInt(String(m.district || '').replace(/^\D+/, ''), 10);
    if (!n || n > SEATS[chamber] || !m.legID) continue;
    const current = !m.legStatus || m.legStatus === 'C';
    if (byDistrict[n] && !current) continue;
    byDistrict[n] = toLegislator(m, year, chamber);
  }
  return byDistrict;
}

function filledEnough(byDistrict, chamber) {
  return Object.keys(byDistrict).length >= Math.ceil(SEATS[chamber] * MIN_FILLED);
}

// Which legislature is in office right now. Legislators' terms begin on the
// first Monday in January after the November election (Wyoming Constitution,
// Art. 3 Sec. 1), so in an odd year the outgoing members serve until then.
export function legislatureYear(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  );
  const { year, month, day } = parts;
  if (year % 2 === 1 && month === 1) {
    const jan1 = new Date(Date.UTC(year, 0, 1)).getUTCDay(); // 0 = Sunday
    const firstMonday = 1 + ((8 - jan1) % 7);
    if (day < firstMonday) return year - 1;
  }
  return year;
}

// Picks the roster to show. By default that is the legislature in office now
// (see legislatureYear), falling back to the year before if wyoleg has not
// published that year's list yet. Set ROSTER_YEAR to a number to pin a year instead.
export async function fetchRoster(env, now = new Date()) {
  const pinned = parseInt(env.ROSTER_YEAR, 10);
  const years = pinned ? [pinned] : [legislatureYear(now), legislatureYear(now) - 1];
  const errors = [];
  for (const year of years) {
    try {
      const [house, senate] = await Promise.all([fetchChamber(year, 'H'), fetchChamber(year, 'S')]);
      if (filledEnough(house, 'H') && filledEnough(senate, 'S')) return { year, house, senate };
      errors.push(`${year}: only ${Object.keys(house).length} House / ${Object.keys(senate).length} Senate seats listed`);
    } catch (err) {
      errors.push(String(err.message || err));
    }
  }
  throw new Error(`No usable roster. ${errors.join('; ')}`);
}

function sameRoster(a, b) {
  return a && b && a.year === b.year && JSON.stringify([a.house, a.senate]) === JSON.stringify([b.house, b.senate]);
}

// Called by the cron trigger (and on first use if KV is empty).
export async function refreshRoster(env) {
  const previous = await env.ROSTER.get(KV_KEY, 'json');
  let fresh;
  try {
    fresh = await fetchRoster(env);
  } catch (err) {
    console.error(`Roster refresh failed; keeping the saved roster. ${err.message}`);
    return previous;
  }
  const checkedAt = new Date().toISOString();
  const changed = !sameRoster(previous, fresh);
  const roster = { ...fresh, updatedAt: changed ? checkedAt : previous.updatedAt, checkedAt };
  await env.ROSTER.put(KV_KEY, JSON.stringify(roster));
  console.log(changed ? `Roster updated (${fresh.year}).` : `Roster unchanged (${fresh.year}).`);
  return roster;
}

let memo; // short in-memory copy so busy pages don't read KV on every lookup
export async function getRoster(env) {
  if (memo && Date.now() - memo.at < 5 * 60 * 1000) return memo.roster;
  const roster = (await env.ROSTER.get(KV_KEY, 'json')) || (await refreshRoster(env));
  if (roster) memo = { roster, at: Date.now() };
  return roster;
}
