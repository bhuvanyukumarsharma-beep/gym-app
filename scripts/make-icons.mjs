// Dev tool: renders the app icons (public/icons/*.png) from the plate drawing using the installed Chrome.
// Run: node scripts/make-icons.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
  <rect width="64" height="64" fill="#0E1114"/>
  <g transform="translate(32 32) scale(${1 - pad}) translate(-32 -32)">
    <circle cx="32" cy="32" r="26" fill="#D23B2E"/>
    <circle cx="32" cy="32" r="20" fill="none" stroke="#0E1114" stroke-width="2.4" opacity=".35"/>
    <circle cx="32" cy="32" r="11" fill="none" stroke="#0E1114" stroke-width="2.4" opacity=".3"/>
    <circle cx="32" cy="32" r="5.5" fill="#0E1114"/>
  </g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' });
for (const [file, size, pad] of [['icon-192.png', 192, 0.02], ['icon-512.png', 512, 0.02], ['icon-maskable-512.png', 512, 0.22]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg(pad)}</body>`);
  await page.screenshot({ path: `public/icons/${file}` });
  await page.close();
}
await browser.close();
console.log('icons written');
