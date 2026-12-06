// Builds the WordPress plugin zip with your Worker's address baked in.
//
// Usage: npm run package-plugin -- https://find-my-legislator.YOUR-SUBDOMAIN.workers.dev
// Output: dist/find-my-legislator.zip (upload in WordPress: Plugins > Add New > Upload Plugin)

import { readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { zipSync } from 'fflate';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = process.argv[2];
if (!arg || !/^(https:\/\/|http:\/\/localhost[:/])/.test(arg)) { // http only for local testing
  console.error('Usage: npm run package-plugin -- https://your-worker.example.workers.dev');
  process.exit(1);
}
const widgetUrl = new URL('/widget.js', arg).href;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'wordpress-plugin', 'find-my-legislator');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);

const files = {};
for (const name of readdirSync(src)) {
  let content = readFileSync(join(src, name));
  if (name === 'find-my-legislator.php') {
    const php = content.toString('utf8');
    if (!php.includes('__WIDGET_URL__')) throw new Error('placeholder __WIDGET_URL__ not found');
    content = Buffer.from(php.replace('__WIDGET_URL__', widgetUrl));
  }
  files[`find-my-legislator/${name}`] = new Uint8Array(content);
}
writeFileSync(join(dist, 'find-my-legislator.zip'), zipSync(files, { level: 9 }));
console.log(`Built dist/find-my-legislator.zip (widget: ${widgetUrl})`);
