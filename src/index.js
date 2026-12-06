import { loadDistricts, findDistricts } from './districts.js';
import { getRoster, refreshRoster } from './roster.js';
import { outsideWyoming } from './address.js';

const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
// Result types precise enough to pin one house (not a whole town or road).
const PRECISE_TYPES = ['street_address', 'premise', 'subpremise', 'establishment', 'point_of_interest'];
const PRECISE_LOCATIONS = ['ROOFTOP', 'RANGE_INTERPOLATED'];
const WY_BOUNDS = { minLat: 40.99, maxLat: 45.01, minLng: -111.06, maxLng: -104.05 };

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

async function geocode(address, env, ctx) {
  if (!env.GOOGLE_MAPS_API_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');

  // Google allows caching geocodes for up to 30 days. (The Cache API only
  // takes effect on a custom domain, not on *.workers.dev.)
  const normalized = address.toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim();
  const cacheKey = new Request(`https://geocode-cache.invalid/?a=${encodeURIComponent(normalized)}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit.json();

  const url = new URL(GEOCODE_URL);
  url.searchParams.set('address', address);
  url.searchParams.set('components', 'country:US|administrative_area:WY');
  url.searchParams.set('key', env.GOOGLE_MAPS_API_KEY);
  const res = await fetch(url);
  const data = await res.json();
  if (data.status === 'ZERO_RESULTS') throw new UserError("We couldn't find that address. Please check it and try again.", 404);
  if (data.status !== 'OK') throw new Error(`Google geocoding: ${data.status} ${data.error_message || ''}`);

  const r = data.results[0];
  const state = r.address_components.find((c) => c.types.includes('administrative_area_level_1'));
  const wholeArea = r.types.some((t) => t === 'administrative_area_level_1' || t === 'country');
  if (wholeArea || (state && state.short_name !== 'WY')) {
    throw new UserError("We couldn't find that address in Wyoming. Please enter a Wyoming street address.", 404);
  }
  const result = {
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    formattedAddress: r.formatted_address,
    approximate:
      !r.types.some((t) => PRECISE_TYPES.includes(t)) && !PRECISE_LOCATIONS.includes(r.geometry.location_type),
    // Google couldn't match everything typed and picked its closest guess,
    // which may be a same-named street in a different Wyoming town.
    partialMatch: Boolean(r.partial_match),
  };
  ctx.waitUntil(
    cache.put(cacheKey, new Response(JSON.stringify(result), { headers: { 'cache-control': 'max-age=2592000' } })),
  );
  return result;
}

function seat(roster, chamber, n) {
  if (!n) return null;
  const person = roster && roster[chamber === 'H' ? 'house' : 'senate'][n];
  return { district: n, ...(person || { name: null, party: null, photo: null, url: null, vacant: true }) };
}

async function lookup(request, env, ctx) {
  const params = new URL(request.url).searchParams;
  let point;
  // Coordinates typed into the box ("41.14, -104.82") skip Google entirely.
  const typed = (params.get('address') || '').match(/^\s*(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
  const lat = parseFloat(typed ? typed[1] : params.get('lat'));
  const lng = parseFloat(typed ? typed[2] : params.get('lng'));
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    point = { lat, lng, formattedAddress: null, approximate: false, partialMatch: false };
  } else {
    const address = (params.get('address') || '').trim();
    if (address.length < 4) throw new UserError('Please enter your street address.');
    if (address.length > 200) throw new UserError('That address is too long.');
    if (outsideWyoming(address)) {
      throw new UserError('That address looks like it is outside Wyoming. This lookup only covers Wyoming legislators.');
    }
    if (env.LOOKUP_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.LOOKUP_LIMITER.limit({ key: ip });
      if (!success) throw new UserError('Too many searches. Please wait a minute and try again.', 429);
    }
    point = await geocode(address, env, ctx);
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
        return json(await lookup(request, env, ctx), 200, corsOrigin);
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
