// Fails when the dev-only sample data code reached a production build. Run after `npm run build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKERS = ['SAMPLE_DATA_DEV_ONLY', 'Load sample data (dev only)', 'Load 750 sessions (dev only)'];
const dir = fileURLToPath(new URL('../dist', import.meta.url));

function* walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(js|html|css|map|webmanifest)$/.test(f)) yield p;
  }
}

const hits = [];
for (const file of walk(dir)) {
  const text = readFileSync(file, 'utf8');
  for (const m of MARKERS) if (text.includes(m)) hits.push(`${file}: ${m}`);
}
if (hits.length) {
  console.error('Sample data code found in the production build:\n' + hits.join('\n'));
  process.exit(1);
}
console.log('OK: no sample data code in dist/.');
