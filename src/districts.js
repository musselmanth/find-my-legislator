// Point-in-district lookup against the compact boundary file built by
// scripts/build-districts.mjs (official Census TIGER/Line boundaries).

let cached; // parsed once per Worker instance

export function setDistrictData(data) {
  cached = data;
}

export async function loadDistricts(env) {
  if (!cached) {
    const res = await env.ASSETS.fetch(new Request('https://assets.invalid/data/districts.json'));
    if (!res.ok) throw new Error(`district data unavailable (HTTP ${res.status})`);
    cached = await res.json();
  }
  return cached;
}

// Even-odd ray casting over every ring of the district, so holes and
// multi-part districts are both handled.
function contains(district, lng, lat) {
  const [minX, minY, maxX, maxY] = district.b;
  if (lng < minX || lng > maxX || lat < minY || lat > maxY) return false;
  let inside = false;
  for (const ring of district.r) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
  }
  return inside;
}

export function findDistricts(data, lng, lat) {
  const house = data.house.find((d) => contains(d, lng, lat));
  const senate = data.senate.find((d) => contains(d, lng, lat));
  return { house: house ? house.n : null, senate: senate ? senate.n : null };
}
