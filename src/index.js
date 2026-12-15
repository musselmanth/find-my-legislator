import { loadDistricts, findDistricts } from './districts.js';
import { getRoster, refreshRoster } from './roster.js';
import { outsideWyoming } from './address.js';

// Esri's World Geocoding Service, non-stored geocoding: results are used for
// this one lookup and never saved (storing them needs Esri's paid "stored" tier).
const ESRI_URL = 'https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer';
// Result types precise enough to pin one house (not a whole street, town or ZIP code).
const PRECISE_TYPES = ['PointAddress', 'Subaddress', 'StreetAddress', 'StreetAddressExt', 'POI'];
const WY_BOUNDS = { minLat: 40.99, maxLat: 45.01, minLng: -111.06, maxLng: -104.05 };
const WY_EXTENT = JSON.stringify({
  xmin: WY_BOUNDS.minLng, ymin: WY_BOUNDS.minLat, xmax: WY_BOUNDS.maxLng, ymax: WY_BOUNDS.maxLat,
  spatialReference: { wkid: 4326 },
});
const NOT_FOUND = "We couldn't find that address. Please check it, include the town, and try again.";

class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// ALLOWED_DOMAINS is a comma-separated list of domains, e.g. "example.org, example.com".
// Each one also covers its subdomains (www., staging., ...). "*" allows any site.
export function isAllowedOrigin(origin, allowedDomains, selfOrigin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (origin === selfOrigin) return true;
  if (/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return true; // local testing
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return String(allowedDomains || '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*?\./, ''))
    .filter(Boolean)
    .some((d) => d === '*' || host === d || host.endsWith('.' + d));
}

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return { ok: true, origin: null }; // same-origin GETs and server-side calls
  return { ok: isAllowedOrigin(origin, env.ALLOWED_DOMAINS, new URL(request.url).origin), origin };
}

function json(body, status, origin, extraHeaders = {}) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  };
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['vary'] = 'Origin';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

// Esri access. With OAuth credentials (ESRI_CLIENT_ID + ESRI_CLIENT_SECRET), the
// Worker gets its own access token, good for 2 weeks, and renews it before it
// runs out, so nothing ever needs renewing by hand. Otherwise it uses
// ESRI_API_KEY, which Esri caps at one year.
const ESRI_TOKEN_URL = 'https://www.arcgis.com/sharing/rest/oauth2/token';
const TOKEN_KV_KEY = 'esri-token'; // shared by every Worker instance
const RENEW_BEFORE_MS = 24 * 60 * 60 * 1000; // get a new token a day before expiry
let memoToken = null; // { token, expires }

async function esriToken(env, { renew = false } = {}) {
  if (!env.ESRI_CLIENT_ID || !env.ESRI_CLIENT_SECRET) {
    if (!env.ESRI_API_KEY) throw new Error('Set ESRI_CLIENT_ID and ESRI_CLIENT_SECRET, or ESRI_API_KEY');
    return env.ESRI_API_KEY;
  }
  const fresh = (t) => t && t.token && t.expires - Date.now() > RENEW_BEFORE_MS;
  if (!renew) {
    if (fresh(memoToken)) return memoToken.token;
    const saved = await env.ROSTER.get(TOKEN_KV_KEY, 'json');
    if (fresh(saved)) return (memoToken = saved).token;
  }
  const res = await fetch(ESRI_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.ESRI_CLIENT_ID,
      client_secret: env.ESRI_CLIENT_SECRET,
      grant_type: 'client_credentials',
      expiration: '20160', // minutes: 2 weeks, the longest Esri allows
      f: 'json',
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    throw new Error(`Esri token: ${res.status} ${data?.error ? `${data.error.code} ${data.error.message}` : ''}`);
  }
  memoToken = { token: data.access_token, expires: Date.now() + (data.expires_in || 7200) * 1000 };
  await env.ROSTER.put(TOKEN_KV_KEY, JSON.stringify(memoToken));
  return memoToken.token;
}

async function esri(operation, params, env, retry = true) {
  const token = await esriToken(env);
  const url = new URL(`${ESRI_URL}/${operation}`);
  for (const [k, v] of Object.entries({ f: 'json', ...params, token })) url.searchParams.set(k, v);
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  const code = data?.error?.code;
  // A rejected token (for example, after the client secret was regenerated):
  // get a new one and try once more.
  if ((code === 498 || code === 499) && retry && env.ESRI_CLIENT_ID) {
    memoToken = null;
    await esriToken(env, { renew: true });
    return esri(operation, params, env, false);
  }
  if (!res.ok || !data || data.error) {
    throw new Error(`Esri ${operation}: ${res.status} ${data?.error ? `${code} ${data.error.message}` : ''}`);
  }
  return data;
}

export function resetEsriToken() {
  memoToken = null; // for tests
}

// The address typed into the box, or a suggestion the visitor picked (magicKey).
async function geocode(address, magicKey, env) {
  const data = await esri('findAddressCandidates', {
    SingleLine: address,
    ...(magicKey ? { magicKey } : {}),
    sourceCountry: 'USA',
    searchExtent: WY_EXTENT,
    maxLocations: 1, // Esri bills per result returned
    outFields: 'Addr_type,RegionAbbr,StAddr,City,Postal',
  }, env);
  const c = data.candidates?.[0];
  if (!c) throw new UserError(NOT_FOUND, 404);
  const a = c.attributes || {};
  if (a.RegionAbbr && a.RegionAbbr !== 'WY') {
    throw new UserError("We couldn't find that address in Wyoming. Please enter a Wyoming street address.", 404);
  }
  const precise = PRECISE_TYPES.includes(a.Addr_type);
  return {
    lat: c.location.y,
    lng: c.location.x,
    formattedAddress: a.StAddr && a.City ? `${a.StAddr}, ${a.City}, WY${a.Postal ? ' ' + a.Postal : ''}` : c.address,
    approximate: !precise,
    // Esri wasn't sure of the match (a typo, or a same-named street elsewhere).
    partialMatch: precise && c.score < 90,
  };
}

// A picked suggestion: Esri's magicKey plus the suggestion's text, which Esri
// needs back together. Packed into one opaque id for the widget.
function packPlace(magicKey, text) {
  return btoa(unescape(encodeURIComponent(JSON.stringify([magicKey, text])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackPlace(id) {
  try {
    const [magicKey, text] = JSON.parse(decodeURIComponent(escape(atob(id.replace(/-/g, '+').replace(/_/g, '/')))));
    if (typeof magicKey === 'string' && typeof text === 'string' && magicKey && text.length <= 300) return { magicKey, text };
  } catch {}
  return null;
}
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,1200}$/;

async function limit(limiter, request) {
  if (!limiter) return;
  const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
  if (!success) throw new UserError('Too many searches. Please wait a minute and try again.', 429);
}

// Address suggestions while the visitor types.
async function suggest(request, env) {
  const q = (new URL(request.url).searchParams.get('q') || '').trim();
  if (q.length < 3 || q.length > 200 || outsideWyoming(q)) return { suggestions: [] };
  await limit(env.SUGGEST_LIMITER, request);

  const data = await esri('suggest', {
    text: q,
    category: 'Address',
    countryCode: 'USA',
    searchExtent: WY_EXTENT, // Wyoming is a rectangle; the sliver of neighbor states is dropped below
    maxSuggestions: 8,
  }, env);
  return {
    suggestions: (data.suggestions || [])
      .filter((s) => s.magicKey && !s.isCollection && /, WY, /.test(s.text || ''))
      .slice(0, 5)
      .map((s) => {
        // "200 W 24th St, Cheyenne, WY, 82001, USA"
        const [street, ...rest] = s.text.replace(/,\s*USA$/, '').split(', ');
        const secondary = rest.join(', ').replace(/, WY, (\d{5})$/, ', WY $1');
        return { placeId: packPlace(s.magicKey, s.text), text: `${street}, ${secondary}`, main: street, secondary };
      }),
  };
}

function seat(roster, chamber, n) {
  if (!n) return null;
  const person = roster && roster[chamber === 'H' ? 'house' : 'senate'][n];
  return { district: n, ...(person || { name: null, party: null, photo: null, url: null, vacant: true }) };
}

async function lookup(request, env) {
  const params = new URL(request.url).searchParams;
  let point;
  // Coordinates typed into the box ("41.14, -104.82") skip geocoding entirely.
  const typed = (params.get('address') || '').match(/^\s*(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
  const lat = parseFloat(typed ? typed[1] : params.get('lat'));
  const lng = parseFloat(typed ? typed[2] : params.get('lng'));
  const placeId = params.get('placeId');
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    point = { lat, lng, formattedAddress: null, approximate: false, partialMatch: false };
  } else if (placeId) {
    // A suggestion the visitor picked.
    const place = PLACE_ID_RE.test(placeId) && unpackPlace(placeId);
    if (!place) throw new UserError('Please enter your street address.');
    await limit(env.LOOKUP_LIMITER, request);
    point = await geocode(place.text, place.magicKey, env);
  } else {
    const address = (params.get('address') || '').trim();
    if (address.length < 4) throw new UserError('Please enter your street address.');
    if (address.length > 200) throw new UserError('That address is too long.');
    if (outsideWyoming(address)) {
      throw new UserError('That address looks like it is outside Wyoming. This lookup only covers Wyoming legislators.');
    }
    await limit(env.LOOKUP_LIMITER, request);
    point = await geocode(address, null, env);
  }

  const inWyoming =
    point.lat >= WY_BOUNDS.minLat && point.lat <= WY_BOUNDS.maxLat &&
    point.lng >= WY_BOUNDS.minLng && point.lng <= WY_BOUNDS.maxLng;
  const [data, roster] = await Promise.all([loadDistricts(env), getRoster(env)]);
  const d = inWyoming ? findDistricts(data, point.lng, point.lat) : { house: null, senate: null };
  if (!d.house && !d.senate) {
    throw new UserError("That location isn't inside a Wyoming legislative district. Please enter a Wyoming street address.", 404);
  }
  if (!roster) throw new Error('Legislator roster is not available yet');

  return {
    address: point.formattedAddress,
    approximate: point.approximate,
    partialMatch: point.partialMatch,
    house: seat(roster, 'H', d.house),
    senate: seat(roster, 'S', d.senate),
    rosterYear: roster.year,
    rosterUpdatedAt: roster.updatedAt,
  };
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const { ok, origin } = allowedOrigin(request, env);
    const corsOrigin = ok ? origin : null;

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: ok ? 204 : 403,
        headers: corsOrigin
          ? { 'access-control-allow-origin': corsOrigin, 'access-control-allow-methods': 'GET', 'access-control-max-age': '86400', vary: 'Origin' }
          : {},
      });
    }

    try {
      if (pathname === '/api/lookup' && request.method === 'GET') {
        if (!ok) throw new UserError('This site is not allowed to use the lookup.', 403);
        return json(await lookup(request, env), 200, corsOrigin);
      }

      if (pathname === '/api/suggest' && request.method === 'GET') {
        if (!ok) throw new UserError('This site is not allowed to use the lookup.', 403);
        return json(await suggest(request, env), 200, corsOrigin);
      }

      // Deployment details for the demo page (CONTACT_EMAIL is set per deployment).
      if (pathname === '/api/info' && request.method === 'GET') {
        return json({ contactEmail: env.CONTACT_EMAIL || null }, 200, corsOrigin, { 'cache-control': 'public, max-age=300' });
      }

      if (pathname === '/api/roster' && request.method === 'GET') {
        return json(await getRoster(env), 200, corsOrigin, { 'cache-control': 'public, max-age=300' });
      }

      // Force a roster refresh: curl -X POST -H "Authorization: Bearer $REFRESH_TOKEN" https://.../api/refresh
      if (pathname === '/api/refresh' && request.method === 'POST') {
        if (!env.REFRESH_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.REFRESH_TOKEN}`) {
          throw new UserError('Not authorized.', 401);
        }
        const roster = await refreshRoster(env);
        return json({ year: roster?.year, updatedAt: roster?.updatedAt, checkedAt: roster?.checkedAt }, 200, null);
      }

      if (pathname.startsWith('/api/')) throw new UserError('Not found.', 404);
      return env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof UserError) return json({ error: err.message }, err.status, corsOrigin);
      console.error(err.stack || err);
      return json({ error: 'Something went wrong looking that up. Please try again later.' }, 500, corsOrigin);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(refreshRoster(env));
  },
};
