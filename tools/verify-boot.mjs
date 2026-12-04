// tools/verify-boot.mjs — regression test for boot-to-Level-1
// (review finding #4): after playing to a later level, a reload must
// boot to Level 1, while progress stays saved and visible.
// Run: node tools/verify-boot.mjs
// Exit 0 = pass.
import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:8901/';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await ctx.addInitScript(() => localStorage.setItem('orbital-save-v1', JSON.stringify({
  unlocked: 30, stars: { 1: 3, 2: 2 }, best: { 1: 450 }, lastLevel: 3,
})));
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
// play to Level 3, then reload
await page.evaluate(() => window.__orbital.loadLevel(3));
await page.waitForFunction(() => window.__orbital.game.level.id === 3, undefined, { timeout: 5000 });
console.log('  reached level 3, reloading...');
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
const level = await page.evaluate(() => window.__orbital.game.level.id);
const mode = await page.evaluate(() => window.__orbital.game.mode);
const save = await page.evaluate(() => window.__orbital.save);
check('reload boots to Level 1 (not 3)', level === 1 && mode === 'aim', `level=${level} mode=${mode}`);
check('progress still saved (unlocked 30, stars kept)', save.unlocked === 30 && save.stars['1'] === 3, `unlocked=${save.unlocked} stars1=${save.stars['1']}`);
// level select still shows the progress
await page.click('#btn-pause');
await page.click('[data-act="levels"]');
const locked = await page.evaluate(() => document.querySelectorAll('.lvl.locked').length);
const starsShown = await page.evaluate(() => document.querySelector('[data-level="1"]').textContent.includes('★★★'));
check('level select shows 0 locked + 3 stars on level 1', locked === 0 && starsShown, `locked=${locked} starsShown=${starsShown}`);
check('no errors', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(failures === 0 ? '\nBOOT CHECK: ALL PASS' : `\nBOOT CHECK: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
