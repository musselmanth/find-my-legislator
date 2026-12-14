// Builds the WordPress plugin zip with your Worker's address and contact email baked in.
//
// Usage:
//   npm run package-plugin -- <worker URL> <contact email> [zip name]
//     e.g. npm run package-plugin -- https://wy-find-my-legislator.example.workers.dev you@example.org
//     Output: dist/wy-find-my-legislator-<version>.zip (version from the plugin header), or dist/<zip name>
//
//   npm run package-plugin -- --site
//     Reads the address and email from plugin.config.json (see plugin.config.example.json),
//     writes the zip to dist/, and also publishes it on the demo page:
//     public/downloads/wy-find-my-legislator-<version>.zip plus public/downloads/plugin.json.
//     `npm run deploy` runs this before every deploy.
//
// The contact email appears in the plugin's "View details" popup, for people
// who want to request access or need help.
//
// The zip is byte-for-byte identical when nothing has changed, so deploys only
// upload it when the plugin actually changed (Cloudflare skips unchanged files).

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { zipSync } from 'fflate';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'wordpress-plugin', 'wy-find-my-legislator');
const dist = join(root, 'dist');
const downloads = join(root, 'public', 'downloads');
const usage =
  'Usage: npm run package-plugin -- https://your-worker.example.workers.dev you@example.org [zip name]\n' +
  '   or: npm run package-plugin -- --site   (reads plugin.config.json)';

const args = process.argv.slice(2);
const site = args.includes('--site');
let workerArg, contact, zipArg;
if (site) {
  const configPath = join(root, 'plugin.config.json');
  if (!existsSync(configPath)) {
    // No settings for this deployment: deploy without a plugin download, and
    // remove any old one so the demo page doesn't offer a stale zip.
    rmSync(downloads, { recursive: true, force: true });
    console.warn('No plugin.config.json, so the demo page will have no plugin download. See plugin.config.example.json.');
    process.exit(0);
  }
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  workerArg = config.workerUrl;
  contact = config.contactEmail;
} else {
  [workerArg, contact, zipArg] = args;
}

if (!workerArg || !/^(https:\/\/|http:\/\/localhost[:/])/.test(workerArg)) { // http only for local testing
  console.error((site ? 'plugin.config.json needs a "workerUrl".\n' : '') + usage);
  process.exit(1);
}
if (!contact || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)) {
  console.error((site ? 'plugin.config.json needs a "contactEmail".\n' : 'A contact email is required.\n') + usage);
  process.exit(1);
}
const home = new URL(workerArg).origin;
const widgetUrl = new URL('/widget.js', home).href;

const version = (readFileSync(join(src, 'wy-find-my-legislator.php'), 'utf8').match(/^\s*\*\s*Version:\s*([0-9][0-9A-Za-z.-]*)/m) || [])[1];
if (!version) throw new Error('No "Version:" found in wy-find-my-legislator.php');
const zipName = zipArg || `wy-find-my-legislator-${version}.zip`;

const fill = { __WIDGET_URL__: widgetUrl, __HOME_URL__: home, __CONTACT_EMAIL__: contact };
const files = {};
const FIXED_TIME = new Date('2026-01-01T00:00:00Z'); // same bytes every build, so unchanged zips aren't re-uploaded
for (const name of readdirSync(src).sort()) {
  let content = readFileSync(join(src, name));
  if (name === 'wy-find-my-legislator.php') {
    let php = content.toString('utf8');
    for (const [placeholder, value] of Object.entries(fill)) {
      if (!php.includes(placeholder)) throw new Error(`placeholder ${placeholder} not found`);
      php = php.split(placeholder).join(value);
    }
    content = Buffer.from(php);
  }
  files[`wy-find-my-legislator/${name}`] = [new Uint8Array(content), { mtime: FIXED_TIME }];
}
const zip = zipSync(files, { level: 9, mtime: FIXED_TIME });

mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, zipName), zip);
console.log(`Built dist/${zipName} (widget: ${widgetUrl}, contact: ${contact})`);

if (site) {
  // Publish only the current version, and a small file the demo page reads.
  mkdirSync(downloads, { recursive: true });
  for (const old of readdirSync(downloads)) {
    if (old.endsWith('.zip') && old !== zipName) rmSync(join(downloads, old));
  }
  writeFileSync(join(downloads, zipName), zip);
  const info = { version, file: `/downloads/${zipName}`, bytes: zip.length };
  writeFileSync(join(downloads, 'plugin.json'), JSON.stringify(info, null, 2) + '\n');
  console.log(`Published ${info.file} for the demo page.`);
}
