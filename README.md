# Find My Legislator

An address lookup for Wyoming legislators that you can add to any website. A visitor
enters a home address, or optionally uses their device's location, and sees their
**State House** and **State Senate** legislators with photos and links to their
wyoleg.gov profiles.

It runs as a single Cloudflare Worker that serves the lookup API, the embeddable widget,
and a demo page with instructions. There's also a WordPress plugin, with a block and a
shortcode.

```
 Any web page                       Cloudflare Worker (this repo)                    Outside services
┌───────────────────┐  address   ┌────────────────────────────────────┐  geocode  ┌──────────────────┐
│ widget.js draws   │ ─────────▶ │ /api/lookup                        │ ────────▶ │ Esri geocoding   │
│ the form + result │ ◀───────── │  • point-in-district (Census maps) │           └──────────────────┘
└───────────────────┘  reps      │  • legislators from KV              │  daily    ┌──────────────────┐
                                 │ cron: refresh roster ──────────────┼─────────▶ │ api.wyoleg.gov   │
                                 └────────────────────────────────────┘           └──────────────────┘
```

## Features

- **No database to maintain.** Once a day, just after midnight Wyoming time, the Worker
  reads the legislator list from `api.wyoleg.gov` (the public API behind wyoleg.gov) and
  saves it in Cloudflare KV. New members, mid-term replacements and new photos appear on
  their own.
- **Follows the legislative calendar.** It switches to newly elected members on the first
  Monday in January after an election, when their terms legally begin (Wyoming
  Constitution, Art. 3 §1). To show a particular year instead, set `ROSTER_YEAR`.
- **Fails safe.** A refresh is only saved if it fills nearly every seat. If wyoleg.gov is
  down or returns something odd, the last good list stays in place.
- **Accurate boundaries.** Districts are the official US Census Bureau TIGER/Line 2024
  files (Wyoming's 2022 plan) at full detail, so addresses near a line land correctly.
- **Careful with addresses.**
  - Suggests matching Wyoming addresses as the visitor types (Esri's World Geocoding Service).
  - Addresses that name another state or ZIP are turned away before Esri is called.
  - Vague or partial matches are flagged to the visitor.
  - The cleaned-up address Esri matched is shown in the input box.
- **Fits the host site.**
  - The widget's button copies the style of the site's own buttons (the WordPress
    button block and common page builders).
  - Its Shadow DOM keeps theme CSS from breaking it.
  - It fills its container with no outer margin.
- **Protects your Esri key.**
  - The key stays in the Worker.
  - Only domains you list can use the lookup.
  - Each visitor is limited to 20 searches and 120 suggestion requests a minute.
  - Suggestions keep Esri requests down: they start only after a house number
    and 3 letters of the street, wait for a pause in typing, and narrow the list
    already showing instead of asking again while it still fits. Each search
    uses one geocode (Esri bills per result, and only one is requested).
  - Coordinates and device-location lookups never call Esri.
  - Geocodes are never stored, so Esri's free non-stored tier applies.

## Deploy your own

You need Node.js 20+, a Cloudflare account (the free Workers plan works), and an
ArcGIS Location Platform account (the free tier includes 20,000 geocodes a month).

1. **Install:** `npm install`
2. **Log in to Cloudflare:** `npx wrangler login`
3. **Create the roster storage:** `npx wrangler kv namespace create ROSTER`. Put the `id`
   it prints into `wrangler.toml` under `[[kv_namespaces]]`.
4. **Choose an address.** In `wrangler.toml`, either change `routes` to a hostname on a
   domain in your Cloudflare account (for example `legislators.example.org`) or delete
   that line to use only the `*.workers.dev` address.
5. **Connect Esri.** In ArcGIS Location Platform, create **OAuth credentials** for app
   authentication with only the Geocoding privilege (not stored geocoding). Then run
   `npx wrangler secret put ESRI_CLIENT_ID` and `npx wrangler secret put ESRI_CLIENT_SECRET`.
   The Worker gets its own 2-week access tokens and renews them, so nothing expires by
   hand. (An `ESRI_API_KEY` works instead, but Esri caps API keys at one year.) Leave
   pay-as-you-go off to stop at the free tier instead of being billed.
6. **Deploy:** `npm run deploy`
7. **Set your deployment's settings** as secrets. They stay out of the repo, and deploys
   never change them:

   | Command | Value to enter |
   | --- | --- |
   | `npx wrangler secret put ALLOWED_DOMAINS` | Websites allowed to use the lookup, e.g. `example.org, example.com` |
   | `npx wrangler secret put CONTACT_EMAIL` | Optional. Shown on the demo page as the address for requesting access |
8. **Check it:** open your Worker's address. The demo page should load, and the legislator
   list loads on the first search.
9. **Offer the WordPress plugin** (optional): copy `plugin.config.example.json` to
   `plugin.config.json` and fill in your Worker's address and contact email. Git
   ignores that file. From then on, every `npm run deploy` builds
   `find-my-legislator-<version>.zip` with those built in, and the demo page shows a
   download button with install steps. Cloudflare only uploads the zip when the plugin
   has actually changed. Without the file, deploys skip the plugin, and the demo page
   has no download.

   To build a zip without deploying: `npm run package-plugin -- --site`, or
   `npm run package-plugin -- https://your-worker-address you@example.org` for one in
   `dist/` only.

### Allowing a website

Run `npx wrangler secret put ALLOWED_DOMAINS` and enter the **full** list, including the
new domain. Secret values can't be read back, so keep your list somewhere handy. It takes
effect within a minute, without a redeploy. Each domain also covers `www.` and any other subdomain, so `example.org` allows
`www.example.org` and `staging.example.org`. Only `https://` sites are accepted, and
`localhost` is always allowed for testing.

If a site's staging copy lives on a different domain, such as `yoursite.wpengine.com`, add
that domain too.

## Adding it to a website

**WordPress.** Install the plugin zip: **Plugins → Add New Plugin → Upload Plugin**, then
**Activate**. Then:

- **Page builders** (Beaver Builder, Elementor, Divi and others): paste `[find_my_legislator]` into the builder's **Shortcode**, **HTML** or
  **Code** element.
- **Classic Editor:** type `[find_my_legislator]` on its own line.
- **Block editor:** add the **Find My Legislator** block.

Site-wide defaults (heading, intro, button text, collapsible layout, suggestions, location, link color, button style) are
under **Settings → Find My Legislator**, with a live preview. A shortcode or block can
still override them for one placement. The plugin's **View details** link, on the Plugins
screen, shows site editors the full instructions. To update the plugin, upload a new zip and choose **Replace current with
uploaded**.

**Any other site:**

```html
<script src="https://your-worker-address/widget.js" async></script>
```

The widget appears where the tag is placed. For several on one page, put
`<div data-find-my-legislator></div>` wherever you want one and load the script once.

### Options

| Shortcode | Script tag or `<div>` | What it does |
| --- | --- | --- |
| `title="..."` | `data-title="..."` | Heading text. An empty value hides it. |
| `intro="..."` | `data-intro="..."` | Sentence under the heading |
| `button="..."` | `data-button="..."` | Search button text |
| `collapsible="on"` | `data-collapsible="on"` | The heading and intro become a bar with a + that opens and closes the lookup |
| `collapsed="off"` | `data-collapsed="off"` | With `collapsible`: start open instead of closed (ignored otherwise) |
| `contact="on"` | `data-contact="on"` | Shows each legislator's official email (a mailto: link) and phone number (tap to call on phones). **Off by default.** |
| `profile="off"` | `data-profile="off"` | Hides the "View wyoleg.gov profile" link |
| `profile-text="..."` | `data-profile-text="..."` | That link's text |
| `locate="on"` | `data-locate="on"` | Adds a "Use my current location" link. **Off by default.** |
| `suggest="off"` | `data-suggest="off"` | Turns off address suggestions while typing |
| `accent="#262262"` | `data-accent="#262262"` | Link color (and button color on pages with no other buttons) |
| `match-site="off"` | `data-match-site="off"` | Don't copy the site's own button style |

The plugin passes every shortcode setting through to the widget, so new widget options
don't need a plugin update. A site's CSS can also set `--fml-max-width` and `--fml-margin`
on the widget.

## Running it

- **Roster:** `GET /api/roster` shows the year in use, every legislator, `updatedAt` (last
  real change) and `checkedAt` (last check).
- **Force a refresh:** set a secret once with `npx wrangler secret put REFRESH_TOKEN`, then
  run `curl -X POST -H "Authorization: Bearer <token>" https://your-worker-address/api/refresh`.
- **Pin a year:** set `ROSTER_YEAR` in `wrangler.toml` (for example `"2027"`) and deploy.
  `"auto"` follows the calendar described above.

### API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/lookup?address=...` | Geocode an address and return its House and Senate legislators |
| `GET /api/lookup?lat=..&lng=..` | Same, for coordinates (no Esri call) |
| `GET /api/suggest?q=...` | Wyoming address suggestions while typing |
| `GET /api/lookup?placeId=...` | Look up a picked suggestion (`placeId` from `/api/suggest`) |
| `GET /api/roster` | The saved legislator list |
| `GET /api/info` | Deployment details for the demo page (`contactEmail`) |
| `POST /api/refresh` | Refresh the roster now (needs `REFRESH_TOKEN`) |

## Development

- `npm test` covers district matching, the roster rules (mid-term replacements, missing
  photos, the January switch, rejecting bad data), address screening, allowed domains, and
  the lookup API, with Esri faked.
- `npm run dev` runs the Worker at http://localhost:8787. Put `ESRI_CLIENT_ID=...` and
  `ESRI_CLIENT_SECRET=...` (or `ESRI_API_KEY=...`) in
  a `.dev.vars` file to try real addresses. Without a key, coordinates still work, such as
  `/api/lookup?lat=41.14&lng=-104.82`.
- `npm run build:districts` rebuilds `public/data/districts.json` from the Census Bureau.
  This is only needed after Wyoming redistricts.

| Path | What it is |
| --- | --- |
| `src/index.js` | Worker: API routes, allowed domains, geocoding, cron |
| `src/roster.js` | Reads wyoleg.gov and keeps the roster in KV |
| `src/districts.js` | Finds the House and Senate districts for a point |
| `src/address.js` | Turns away addresses that are clearly outside Wyoming |
| `public/widget.js` | The embeddable widget (no dependencies) |
| `public/index.html` | Demo page and instructions, served at the Worker's address |
| `wordpress-plugin/` | Plugin source: block, shortcode, and the "View details" popup |
| `scripts/` | District builder and plugin packager |

## Data and privacy

Legislator names, photos and profile links come from the Wyoming Legislature
(wyoleg.gov). District boundaries come from the US Census Bureau. Typed addresses are sent
to Esri's World Geocoding Service. The Worker doesn't store addresses, geocoding results or
device locations.
