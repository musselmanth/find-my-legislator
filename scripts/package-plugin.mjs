// Builds the WordPress plugin zip with your Worker's address and contact email baked in.
//
// Usage: npm run package-plugin -- <worker URL> <contact email> [zip name]
//   e.g. npm run package-plugin -- https://find-my-legislator.example.workers.dev you@example.org
// Output: dist/find-my-legislator-<version>.zip (version from the plugin header), or dist/<zip name>
//   (upload in WordPress: Plugins > Add New Plugin > Upload Plugin)
//
// The contact email appears in the plugin's "View details" popup, for people
// who want to request access or need help.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { zipSync } from 'fflate';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [workerArg, contact, zipArg] = process.argv.slice(2);
const usage = 'Usage: npm run package-plugin -- https://your-worker.example.workers.dev you@example.org [zip name]';
if (!workerArg || !/^(https:\/\/|http:\/\/localhost[:/])/.test(workerArg)) { // http only for local testing
  console.error(usage);
  process.exit(1);
}
if (!contact || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact)) {
  console.error('A contact email is required.\n' + usage);
  process.exit(1);
}
const home = new URL(workerArg).origin;
const widgetUrl = new URL('/widget.js', home).href;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'wordpress-plugin', 'find-my-legislator');
const version = (readFileSync(join(src, 'find-my-legislator.php'), 'utf8').match(/^\s*\*\s*Version:\s*([0-9][0-9A-Za-z.-]*)/m) || [])[1];
if (!version) throw new Error('No "Version:" found in find-my-legislator.php');
const zipName = zipArg || `find-my-legislator-${version}.zip`;
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });

const fill = { __WIDGET_URL__: widgetUrl, __HOME_URL__: home, __CONTACT_EMAIL__: contact };
const files = {};
for (const name of readdirSync(src)) {
  let content = readFileSync(join(src, name));
  if (name === 'find-my-legislator.php') {
    let php = content.toString('utf8');
    for (const [placeholder, value] of Object.entries(fill)) {
      if (!php.includes(placeholder)) throw new Error(`placeholder ${placeholder} not found`);
      php = php.split(placeholder).join(value);
    }
    content = Buffer.from(php);
  }
  files[`find-my-legislator/${name}`] = new Uint8Array(content);
}
writeFileSync(join(dist, zipName), zipSync(files, { level: 9 }));
console.log(`Built dist/${zipName} (widget: ${widgetUrl}, contact: ${contact})`);
