# Plan: our own Wyoming address search

Replace most Google calls with an address list we build and host ourselves. The
list combines the National Address Database (NAD) and OpenAddresses. Each
address has its House and Senate districts worked out in advance. The search
handles typos, abbreviations and missing pieces as the visitor types. Google
stays as the backup for anything the list doesn't have.

## Why

- **Cost:** most searches would no longer use any Google requests.
- **Compliance:** the public-data sources don't have Google's attribution,
  caching or "point-in-polygon" restrictions. Their own licenses still need
  checking (Phase 0).
- **Speed:** a lookup becomes a database read. There's no geocoding, and no
  district calculation while the visitor waits.

## What we know so far (coverage check, 2026-12-08)

| | NAD alone | NAD + OpenAddresses |
| --- | --- | --- |
| Address records | 233,314 | 565,725 (about 300k once duplicates are removed) |
| House districts with no addresses | 10 of 62 | 0 (minimum 5,155 per district) |
| Test addresses found (10 urban and rural) | 4 | 9, plus a same-road neighbor for the 10th |

Sources in OpenAddresses for Wyoming:
- **County and city address points** from 20 places: Albany, Big Horn, Campbell,
  Carbon, Converse, Crook, Fremont, Goshen, Hot Springs, Laramie, Lincoln,
  Natrona, Niobrara, Park, Sublette, Sweetwater, Teton, Weston, and the cities of
  Gillette, Sheridan and Wright.
- **The statewide 2026 parcel map** (`us/wy/statewide`), which gives each parcel's
  physical address.

Known problems with the data:
- The same address appears in different forms: "West 24TH Street" and "W 24TH ST".
- Many records have no town.
- Parcel street labels can be messy: "CR 754 (82332)", "C E HIGHWAY 16".
- Parcel points sit at the middle of the property, not the house.
- Counties with no address-point file rely on the parcel map alone: Johnson,
  Platte, Washakie, Uinta, and rural Sheridan.

## Phase 0: Licensing (do first; it can stop the project)

1. List the license for every source we'd use. The OpenAddresses source files
   (`sources/us/wy/*.json`) record each source's license or website.
2. The NAD is public domain. Confirm the terms of the Wyoming statewide parcel
   service and of each county source.
3. Record each license, its required attribution text and any "no
   redistribution" terms in `data/SOURCES.md`.
4. Drop or replace any source whose terms don't allow this use. Add any required
   credits to the demo page and the README.

**Done when:** every source in the build is cleared, with its attribution noted.

## Phase 1: Data pipeline

A build script, `scripts/build-addresses.mjs`, run on a computer or in CI, never
inside the Worker:

1. **Download:**
   - NAD for Wyoming, via the latest Overture release using DuckDB
     (`@duckdb/node-api`), or the NAD text file.
   - Every OpenAddresses `us/wy/*` address layer, from
     `v2.openaddresses.io/batch-prod/job/<job>/source.geojson.gz`.
2. **Normalize** each record into separate fields:
   - house number and suffix (`12B`, `40 1/2`)
   - directionals before and after the street (N, S, E, W, NE…)
   - street name, and street type using USPS Publication 28 abbreviations
   - unit
   - ZIP code
3. **Rural and highway names** are rewritten to one standard form:
   - `County Road 754`, `Co Rd 754`, `CR 754` and `Road 754` all become `CR 754`.
   - `US-16`, `US Hwy 16`, `Highway 16` and `C E HIGHWAY 16` all become `US HWY 16`.
   - The parcel map's leftover junk, such as `(82332)`, is removed.
4. **Fill in the town:**
   - The postal city comes from the ZIP code.
   - The place name comes from Census place boundaries. People type either one,
     so both are kept.
5. **Remove duplicates.** Records with the same normalized number, street and town
   within about 75 m of each other become one address. The most precise
   location wins: county address point, then NAD, then parcel middle.
6. **Districts:** run every address through the existing `findDistricts()`.
   Mark parcel-middle addresses within about 150 m of a district line as
   `uncertain`; those fall back to Google at lookup time.
7. **Sanity checks.** The build fails if:
   - any district has under 3,000 addresses
   - the total drops by more than 5% from the last build
   - more than 1% of addresses fall outside every district
8. **Output:**
   - `addresses.sqlite`, or SQL files ready for D1
   - a compact street list, about 15–30k entries, with token and trigram data
     for fuzzy matching

**Done when:** one command produces a clean, deduplicated statewide list and a
per-district coverage report.

## Phase 2: Accuracy check against Google (before building any search)

1. **District agreement:** pick 500 random addresses, weighted toward rural
   areas and district edges. Compare our stored districts with Google
   geocoding's result through the current lookup.
   - **Target:** at least 99.5% agreement.
   - Every mismatch gets examined. Most will likely be parcel-middle points near
     district lines.
2. **Completeness:** take addresses that don't come from our data sources, for
   example a few hundred Google-confirmed addresses spread across every county,
   with extra weight on rural ones. Measure the share found exactly or with a
   same-street neighbor.
   - **Target:** at least 95% overall, reported separately for rural areas.

**Done when:** the numbers clear the targets, or we know which counties need
direct data, such as a county 911 address list.

## Phase 3: Search

**Storage:**
- **Streets** (about 15–30k) are bundled with the Worker as a static file and
  loaded into memory, so fuzzy matching against them is fast.
- **Addresses** (about 300k) go in **Cloudflare D1** (SQLite), indexed by
  `(street_id, number)`.

**Algorithm for each query:**
1. Normalize the input the same way as the data (Phase 1, steps 2–3).
2. Split it into parts: house number, directional, street words, town and ZIP,
   in any order, with any part missing.
3. **Find candidate streets** in memory. Each typed word must match a word of the
   street:
   - exactly, or as a beginning for the word still being typed
   - by trigram similarity, with typos allowed according to word length
     (1 for 4–7 letters, 2 for 8 or more)
   - by sound, using Double Metaphone ("Wasington" finds Washington)
4. **Look up house numbers** on the top streets in D1.
   - An exact number match ranks first.
   - Otherwise the closest numbers on the same street are offered, labeled
     "near".
5. **Rank** by:
   - match quality: exact, then beginning-of-word, then typo or sound match
   - a matching town or ZIP
   - whether a directional was given, and matches
   - the precision of the location
6. **Return** up to 5 results, each with its stored House and Senate districts.

**Edge cases to handle:**
- PO Box and Rural Route entries: explain that a home address is needed.
- A missing directional: show both W and E versions.
- Unit numbers: ignore them for districts.
- Coordinates typed into the box: keep the current behavior.

**Test set:** `test/search.test.js`, run with `npm test`. It takes about 2,000
real addresses and generates variants of each:
- typos
- abbreviations and spelled-out forms
- missing town
- missing or wrong directional
- words in a different order
- half-typed input

**Targets:** the right address first for at least 90% of variants, and in the top
5 for at least 98%. Rural and urban are reported separately.

## Phase 4: Worker and widget changes

1. `/api/suggest` answers from our own data.
   - If our search finds nothing good and the query looks complete, it can fall
     back to Google Places.
   - A setting chooses the source: `SUGGEST_SOURCE = "own" | "google" | "both"`.
2. `/api/lookup` accepts `addressId`, which returns the stored districts
   directly.
   - Typed searches without a picked suggestion run our search first, then
     Google geocoding.
   - `uncertain` addresses (step 6 of Phase 1) still go to Google.
3. **Attribution:**
   - Show the credits Phase 0 requires.
   - Show "Google Maps" only on results that actually came from Google.
4. **The widget hardly changes.** It already shows suggestions and sends an ID.
   - Suggestions might start after fewer characters, since they no longer cost
     anything.
   - The narrowing logic still keeps requests down.

## Phase 5: Keeping it current

1. A GitHub Action runs every month:
   - Phase 1 build and sanity checks
   - Phase 2's district agreement on a fresh sample of 100
2. If everything passes, it loads the new list into D1:
   - Load into a new table, then switch over, so searches never see a
     half-loaded list.
   - Then upload the new street file with a deploy.
3. If anything fails, it keeps the current data and opens a GitHub issue.
4. Rebuild immediately after any redistricting. This shares the existing
   `npm run build:districts` step.

## Phase 6: Rollout

1. **Shadow mode** (1–2 weeks):
   - Keep Google as the main source, and run our search alongside it.
   - Record only totals: how often the two agree on districts, and how often
     ours found nothing. Never record addresses.
2. Switch `SUGGEST_SOURCE` to `own`, with the Google fallback, if:
   - district agreement stays at or above 99.5%, and
   - "nothing found" stays under 5%.
3. Watch Google usage in the Cloud console. It should fall by 90% or more.
4. Update the README, the demo page's privacy line, and the plugin's "View
   details" text. Typed addresses will no longer go to Google, except as a
   fallback.

## Costs

- **D1:** about 300k rows and 30–60 MB, within the Workers Paid plan's included
  limits.
  - Each monthly reload writes about 300k rows. That's over the free plan's daily
    write limit, but small against the paid plan's 50M writes a month.
  - Reads come to a few per keystroke.
- **GitHub Actions:** a few minutes a month. Free for public repos.
- **Google:** only fallbacks, likely well inside the free 10,000 a month.

## Risks

| Risk | What we'd do |
| --- | --- |
| A source's license doesn't allow this use | Phase 0 before any building; replace it with a direct county request |
| Parcel-middle points give the wrong district near a line | Mark them `uncertain` and send them to Google; request county 911 address points for the worst counties |
| New homes missing until the next refresh | Google fallback; monthly refresh |
| A source changes format or disappears | Sanity checks block the update; keep the last good list |
| Search quality is worse than Google's | The test set and shadow mode gate the switch; `SUGGEST_SOURCE` switches back instantly |

## Open questions

- Use the NAD directly or through Overture? Overture is easier to query; the NAD
  is the original source.
- Is it worth asking Johnson, Platte, Washakie, Uinta and Sheridan counties for
  their 911 address points?
- Keep Google Places as the backup for suggestions, or only for typed searches?
- Should business and landmark names, such as "State Capitol", be searchable?
  The NAD has some landmark names.
