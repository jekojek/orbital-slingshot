// tools/verify-portal-l13.mjs — browser check for the L13 redesign
// (review finding #2): the recorded L13 solution must WIN in the browser
// with the portal actually triggered (portalsUsed >= 1), and a direct
// shot at the goal must crash into the wall, not sneak through.
// Run: node tools/verify-portal-l13.mjs
// Exit 0 = pass.
import { chromium } from 'playwright-core';
import { LEVELS } from '../src/levels.js';

const BASE = 'http://127.0.0.1:8901/';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};
const snap = () => ({
  mode: window.__orbital.game.mode,
  portalsUsed: window.__orbital.game.portalsUsed,
  starsGot: window.__orbital.game.starsGot.filter(Boolean).length,
  shotsLeft: window.__orbital.game.shotsLeft,
});

const l13 = LEVELS.find((l) => l.id === 13);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });

// 1) recorded solution wins WITH the portal triggered
await page.evaluate(() => window.__orbital.loadLevel(13));
await page.waitForFunction(() => window.__orbital.game.mode === 'aim', undefined, { timeout: 5000 });
await page.evaluate((sol) => {
  const o = window.__orbital;
  o.game.aimAngle = sol.angleDeg;
  o.game.aimPower = sol.power;
  o.launch();
}, l13.solution);
await page.waitForFunction(
  () => ['won-anim', 'won'].includes(window.__orbital.game.mode),
  undefined,
  { timeout: 15000 }
);
let s = await page.evaluate(snap);
check('L13 solution wins in browser', ['won-anim', 'won'].includes(s.mode), `mode=${s.mode}`);
check('L13 solution triggers the portal', s.portalsUsed >= 1, `portalsUsed=${s.portalsUsed}`);
check('L13 solution collects the star', s.starsGot === 1, `starsGot=${s.starsGot}`);

// 2) a shot that misses the portal mouth crashes into the wall
// (no portal, no win) — the wall blocks the direct route
await page.evaluate(() => window.__orbital.loadLevel(13));
await page.waitForFunction(() => window.__orbital.game.mode === 'aim', undefined, { timeout: 5000 });
await page.evaluate(() => {
  const o = window.__orbital;
  o.game.aimAngle = -15; // above the portal mouth: misses it, hits the top planet
  o.game.aimPower = 0.8;
  o.launch();
});
await page.waitForFunction(() => window.__orbital.game.sim === null, undefined, { timeout: 8000 });
await page.waitForTimeout(1200); // let the outcome apply
s = await page.evaluate(snap);
check('direct shot does NOT win L13', s.mode === 'aim' && s.shotsLeft === 2, `mode=${s.mode} shotsLeft=${s.shotsLeft}`);
check('direct shot never touches the portal', s.portalsUsed === 0, `portalsUsed=${s.portalsUsed}`);

check('no errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures === 0 ? '\nPORTAL L13 CHECK: ALL PASS' : `\nPORTAL L13 CHECK: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
