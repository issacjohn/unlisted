/**
 * Generates the README screenshots from the built frontend.
 *
 * The real desktop app talks to the Rust core. For screenshots we serve the same
 * built UI with its browser demo backend (src/lib/mock.ts) and drive it headlessly
 * with Playwright. Run `npm run build` before this script.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'docs', 'screenshots');
const PORT = 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = path.join(dist, urlPath === '/' ? 'index.html' : urlPath);
    if (!filePath.startsWith(dist)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(dist, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
});

const shots = [
  {
    file: '01-onboarding.png',
    url: '/?demo=onboarding',
    ready: '.auth-shell',
    wait: 500,
    description: 'First-run onboarding: create an encrypted vault',
  },
  {
    file: '02-overview.png',
    url: '/',
    ready: '.posture-card',
    wait: 700,
    description: 'Overview: privacy posture, next best step, pipeline and recent activity',
  },
  {
    file: '03-find-me.png',
    url: '/?page=brokers',
    ready: '.broker-list',
    wait: 600,
    description: 'Find me: recommended brokers with auto-scan and guided browser checks',
  },
  {
    file: '04-guided-check.png',
    url: '/?page=brokers&guided=fastpeoplesearch',
    ready: '.modal .guided-step',
    wait: 700,
    description: 'Guided browser check: pre-filled search, confirm the listing',
  },
  {
    file: '05-exposures.png',
    url: '/?page=exposures',
    ready: '.exposure-table-row',
    wait: 600,
    description: 'Exposures: every found listing and its removal status',
  },
  {
    file: '06-removal-kit.png',
    url: '/?page=exposures&open=exp-spokeo',
    ready: '.drawer .kit-steps',
    wait: 800,
    description: 'Removal kit: numbered opt-out steps, legal basis and law-cited deletion email',
  },
  {
    file: '07-submitted-request.png',
    url: '/?page=exposures&open=exp-whitepages',
    ready: '.drawer .callout-warn',
    wait: 800,
    description: 'Submitted request: follow-up date, legal deadline and verification controls',
  },
  {
    file: '08-vault.png',
    url: '/?page=vault',
    ready: '.vault-layout',
    wait: 600,
    description: 'Vault: encrypted profile and country-aware privacy rights',
  },
  {
    file: '09-settings.png',
    url: '/?page=settings',
    ready: '.settings-stack',
    wait: 600,
    description: 'Settings: updates with release notes, cadence, theme, support and reset',
  },
  {
    file: '10-overview-dark.png',
    url: '/?theme=dark',
    ready: '.posture-card',
    wait: 700,
    description: 'Ink theme overview',
  },
  {
    file: '11-update-available.png',
    url: '/?page=settings&demo=update&theme=light',
    ready: '.update-panel',
    wait: 900,
    description: 'Settings: an available update with release notes, install and skip actions',
  },
];

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(PORT, '127.0.0.1', resolve);
});

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  const page = await context.newPage();
  for (const shot of shots) {
    await page.goto(`http://127.0.0.1:${PORT}${shot.url}`, { waitUntil: 'networkidle' });
    await page.waitForSelector(shot.ready, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(shot.wait);
    const target = path.join(outDir, shot.file);
    await page.screenshot({ path: target, animations: 'disabled' });
    console.log(`captured ${shot.file} — ${shot.description}`);
  }
  // Interactive shot: onboarding step 2 with postcode auto-fill in action.
  await page.goto(`http://127.0.0.1:${PORT}/?demo=onboarding&theme=light`, { waitUntil: 'networkidle' });
  const pwInputs = page.locator('.auth-card input[type="password"]');
  await pwInputs.nth(0).fill('correct horse battery');
  await pwInputs.nth(1).fill('correct horse battery');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.locator('.auth-card input[placeholder="e.g. Alex Morgan"]').fill('Alex Morgan');
  await page.locator('.auth-card input[placeholder="e.g. 94606"]').fill('94606');
  await page.waitForSelector('.auth-card .postcode-hint-ok', { timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, '01b-onboarding-autofill.png'), animations: 'disabled' });
  console.log('captured 01b-onboarding-autofill.png — Onboarding with ZIP auto-filling city and state');

  await context.close();
} finally {
  await browser.close();
  server.close();
}
console.log(`\nScreenshots saved to ${path.relative(root, outDir)}`);
