# Find My Legislator

A small address lookup for Wyoming. A visitor types a home address and sees their
**State House** and **State Senate** legislators, with photo and a link to their
wyoleg.gov profile. It can go on any page of betterwyo.org, as many times as you like.

```
 WordPress page                     Cloudflare Worker (this repo)                    Outside services
┌───────────────────┐  address   ┌────────────────────────────────────┐  geocode  ┌──────────────────┐
│ widget.js draws   │ ─────────▶ │ /api/lookup                        │ ────────▶ │ Google Geocoding │
│ the form + result │ ◀───────── │  • point-in-district (Census maps) │           └──────────────────┘
└───────────────────┘  reps      │  • legislators from KV              │  daily    ┌──────────────────┐
                                 │ cron: refresh roster ──────────────┼─────────▶ │ api.wyoleg.gov   │
                                 └────────────────────────────────────┘           └──────────────────┘
```

- **No database to maintain.** Once a day, just after midnight Wyoming time, the Worker reads the legislator list from
  `api.wyoleg.gov`, the same public API the wyoleg.gov website uses, and saves it in
  Cloudflare KV. New members, replacements and newly posted photos show up on their own.
- **New legislature.** By default it shows the legislature in office. It switches to the
  newly elected members on the first Monday in January after an election, the day their
  terms legally begin (Wyoming Constitution, Art. 3 §1). The next switch is January 4,
  2027. The session itself opens January 12. Until wyoleg.gov has published the new
  list, it keeps showing the previous one. To choose a year yourself,
  set `ROSTER_YEAR` in `wrangler.toml`, for example `"2027"`.
- **Never breaks on a bad day.** A refresh is only saved if it fills nearly every seat. If
  wyoleg.gov is down or returns something odd, the last good list stays in place.
- **Google key stays secret.** It lives only in the Worker. Only the websites listed in
  `ALLOWED_DOMAINS` (betterwyo.org and bwar.vote to start) can use the lookup, and each
  visitor is limited to 20 searches a minute.
- **Accurate boundaries.** District lines are the official US Census Bureau TIGER/Line 2024
  files (Wyoming's 2022 redistricting plan), at full detail.

## Setup (one time)

You need Node.js 20+ and a Cloudflare account (the free plan is enough).

1. **Install:** `npm install`
2. **Log in to Cloudflare:** `npx wrangler login`
3. **Create the storage for the legislator list:**
   `npx wrangler kv namespace create ROSTER`
   Copy the `id` it prints into `wrangler.toml`, replacing `REPLACE_WITH_KV_NAMESPACE_ID`.
4. **Add your Google key:** `npx wrangler secret put GOOGLE_MAPS_API_KEY`
   In Google Cloud Console, restrict this key to the **Geocoding API** only and set a
   daily quota cap. It's used from a server, so it can't have a website restriction.
5. **Deploy:** `npm run deploy`
   This prints your Worker's address, for example `https://find-my-legislator.<you>.workers.dev`.
   Open it to see a demo page. The legislator list loads on the first search.
6. **Build the WordPress plugin:**
   `npm run package-plugin -- https://find-my-legislator.<you>.workers.dev`
   This creates `dist/find-my-legislator.zip`.

Optional: if betterwyo.org's DNS is on Cloudflare, add a custom domain such as
`legislators.betterwyo.org` to the Worker (Workers → your Worker → Settings → Domains).
Searches for the same address are then cached, which saves Google calls. Build the plugin
with that address instead.

## Putting it on the website

**Recommended: the plugin.** In WordPress go to **Plugins → Add New → Upload Plugin**,
choose `find-my-legislator.zip`, then **Activate**. After that, anyone editing a page can:

- click **+**, search **legislator**, and add the **Find My Legislator** block, or
- type `[find_my_legislator]` anywhere (Classic editor, page builders, widget areas).

Selecting the block shows panels for the heading, intro, and the "Use my current location"
switch. The shortcode takes the same options, and the script tag takes them with `data-` in front:

| Shortcode | What it does |
| --- | --- |
| `title="..."` | Heading (`title=""` hides it) |
| `intro="..."` | Sentence under the heading |
| `locate="on"` | Adds a "Use my current location" link. **Off by default.** |
| `accent="#262262"` | Link color (and button color on pages with no other buttons) |
| `match-site="off"` | Don't copy the site's own button style |

The plugin passes every shortcode setting through to the widget, so new widget options don't
need a plugin update. The demo page at the Worker's address documents all of this for other
organizations, and says how to request access.

**Without the plugin**, an administrator can paste this into a **Custom HTML** block:

```html
<script src="https://find-my-legislator.<you>.workers.dev/widget.js" async></script>
```

WordPress removes `<script>` tags typed by Editors and Authors (only Administrators may
add them), so the plugin is the safer choice for a team.

## Adding another website

1. In `wrangler.toml`, add the domain to `ALLOWED_DOMAINS`:
   `ALLOWED_DOMAINS = "betterwyo.org, bwar.vote, newsite.org"`
   Just the domain. It automatically covers `www.newsite.org` and any other subdomain.
2. Run `npm run deploy`.
3. On that WordPress site, upload and activate the same `find-my-legislator.zip`. The
   plugin is identical for every site.

If a site has a staging copy on a different domain (some hosts use addresses like
`yoursite.wpengine.com`), add that domain too to try the widget there.

Edit the list in `wrangler.toml` rather than in the Cloudflare dashboard. Each deploy
replaces dashboard settings with the values in this file.

## Day to day

Nothing to do. To check what it's showing, open `/api/roster` on the Worker: it lists
the year, every legislator, `updatedAt` (last real change) and `checkedAt` (last check).

To force an update right away, set a secret once with `npx wrangler secret put REFRESH_TOKEN`
and then run:
`curl -X POST -H "Authorization: Bearer <token>" https://<worker>/api/refresh`

## Development

- `npm test`: district matching, roster rules (mid-term replacements, missing photos,
  year switch, bad data rejected) and the lookup API, with Google faked.
- `npm run dev`: runs the Worker locally at http://localhost:8787. Put
  `GOOGLE_MAPS_API_KEY=...` in a `.dev.vars` file to try real addresses. Without a key you
  can still try `/api/lookup?lat=41.14&lng=-104.82`.
- `npm run build:districts`: rebuild `public/data/districts.json` from the Census. Only
  needed after Wyoming redistricts.

| Path | What it is |
| --- | --- |
| `src/index.js` | Worker: `/api/lookup`, `/api/roster`, `/api/refresh`, cron |
| `src/roster.js` | Reads wyoleg.gov and keeps the list in KV |
| `src/districts.js` | Finds the House and Senate districts for a point |
| `public/widget.js` | The embeddable widget (no dependencies) |
| `public/index.html` | Demo page at the Worker's address |
| `wordpress-plugin/` | The plugin source (block + shortcode) |
