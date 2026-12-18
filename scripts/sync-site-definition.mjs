import { readFileSync, writeFileSync } from 'node:fs';
import { SITE_DEFINITION } from '../api/_site.js';

// The checked-in HTML also works without JS or a build (including SEO audit tools).
if (/["<>&\\\r\n]/.test(SITE_DEFINITION)) throw Error('Expected plain text for HTML and JSON');
const home = new URL('../index.html', import.meta.url);
const previous = readFileSync(home, 'utf8').match(/<meta name="description" content="([^"]+)"/)?.[1];
if (!previous) throw Error('Home description missing');
for (const [path, expected] of [['index.html', 5], ['public/llms.txt', 1], ['public/about-data.html', 1]]) {
  const url = new URL('../' + path, import.meta.url);
  const source = readFileSync(url, 'utf8');
  if (source.split(previous).length !== expected + 1) throw Error('Definition mismatch in ' + path);
  if (previous !== SITE_DEFINITION) writeFileSync(url, source.replaceAll(previous, () => SITE_DEFINITION));
}
