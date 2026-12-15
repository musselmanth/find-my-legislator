// Spots addresses that are clearly outside Wyoming from what the visitor typed,
// before spending a geocoding call (and before the geocoder "helpfully" matches
// a same-named street somewhere in Wyoming).
//
// Deliberately cautious: it only rejects when the state or ZIP is in the usual
// place at the end of the address, so a Wyoming address like
// "2 Colorado Ave, Laramie" or "123 Co Rd 5, Wheatland" is never turned away.
// Anything it doesn't catch still goes through the checks after geocoding.

const STATES = {
  AL: 'alabama', AK: 'alaska', AZ: 'arizona', AR: 'arkansas', CA: 'california', CO: 'colorado',
  CT: 'connecticut', DE: 'delaware', DC: 'district of columbia', FL: 'florida', GA: 'georgia',
  HI: 'hawaii', ID: 'idaho', IL: 'illinois', IN: 'indiana', IA: 'iowa', KS: 'kansas',
  KY: 'kentucky', LA: 'louisiana', ME: 'maine', MD: 'maryland', MA: 'massachusetts',
  MI: 'michigan', MN: 'minnesota', MS: 'mississippi', MO: 'missouri', MT: 'montana',
  NE: 'nebraska', NV: 'nevada', NH: 'new hampshire', NJ: 'new jersey', NM: 'new mexico',
  NY: 'new york', NC: 'north carolina', ND: 'north dakota', OH: 'ohio', OK: 'oklahoma',
  OR: 'oregon', PA: 'pennsylvania', PR: 'puerto rico', RI: 'rhode island', SC: 'south carolina',
  SD: 'south dakota', TN: 'tennessee', TX: 'texas', UT: 'utah', VT: 'vermont', VA: 'virginia',
  WA: 'washington', WV: 'west virginia', WI: 'wisconsin', WY: 'wyoming',
};
const BY_NAME = Object.fromEntries(Object.entries(STATES).map(([abbr, name]) => [name, abbr]));

// Wyoming ZIP codes run 82001–83128 (prefixes 820–831).
const isWyomingZip = (zip) => {
  const prefix = parseInt(zip.slice(0, 3), 10);
  return prefix >= 820 && prefix <= 831;
};

function stateAtEnd(text) {
  // Longest names first so "west virginia" wins over "virginia".
  const lower = text.toLowerCase();
  for (const name of Object.keys(BY_NAME).sort((a, b) => b.length - a.length)) {
    if (lower.endsWith(' ' + name) || lower.endsWith(',' + name) || lower === name) {
      return { abbr: BY_NAME[name], before: text.slice(0, text.length - name.length) };
    }
  }
  const m = text.match(/(^|[\s,])([A-Za-z]{2})$/);
  if (m && STATES[m[2].toUpperCase()]) return { abbr: m[2].toUpperCase(), before: text.slice(0, m.index + m[1].length) };
  return null;
}

/**
 * Returns the state or ZIP that shows the address is outside Wyoming, or null.
 * @param {string} address what the visitor typed
 * @returns {null | { reason: 'state' | 'zip', value: string }}
 */
export function outsideWyoming(address) {
  let text = address.trim().replace(/[.\s]+$/, '');
  text = text.replace(/[,\s]+(usa|us|u\.s\.a?|united states( of america)?)$/i, '').trim();

  // A ZIP at the very end, e.g. "..., CO 80202" or "..., 80202".
  const zipMatch = text.match(/(^|[\s,])(\d{5})(-\d{4})?$/);
  let zip = null;
  let zipAfterComma = false;
  if (zipMatch) {
    zip = zipMatch[2];
    text = text.slice(0, zipMatch.index).replace(/\s+$/, '');
    zipAfterComma = /,\s*$/.test(text) || zipMatch[1] === ',';
    text = text.replace(/[,\s]+$/, '');
  }

  // The state, if it sits right before the ZIP or after a comma at the end.
  const st = stateAtEnd(text);
  const stateCounts = st && (zip !== null || /,\s*$/.test(st.before));
  if (stateCounts && st.abbr !== 'WY') return { reason: 'state', value: st.abbr };

  // A ZIP counts if it follows a state or a comma (not a road number like "County Road 12345").
  if (zip && (stateCounts || zipAfterComma) && !isWyomingZip(zip)) return { reason: 'zip', value: zip };
  return null;
}
