// tools/verify-save.mjs — regression test for corrupt-save handling
// (review finding #3): a broken save must fall back to a clean default
// (level 1, 29 levels locked), never NaN / unlock-all, and a throwing
// localStorage must not break startup.
// Run: node tools/verify-save.mjs
// Exit 0 = all cases pass.
import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:8901/';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

const CASES = [
  { name: 'unlocked:"bad" (string)', save: '{"unlocked":"bad"}', unlocked: 1, locked: 29 },
  { name: 'invalid JSON', save: '{bad json', unlocked: 1, locked: 29 },
  { name: 'unlocked:999 (out of range)', save: '{"unlocked":999}', unlocked: 1, locked: 29 },
  { name: 'unlocked:-5 (out of range)', save: '{"unlocked":-5}', unlocked: 1, locked: 29 },
  { name: 'unlocked:0', save: '{"unlocked":0}', unlocked: 1, locked: 29 },
  { name: 'unlocked:2.5 (non-integer)', save: '{"unlocked":2.5}', unlocked: 1, locked: 29 },
  { name: 'stars/best/lastLevel wrong types', save: '{"unlocked":5,"stars":"bad","best":[1,2],"lastLevel":"x","juiceOff":"yes"}', unlocked: 5, locked: 25 },
  { name: 'valid save still loads', save: '{"unlocked":30,"stars":{"1":3},"best":{"1":450},"lastLevel":7}', unlocked: 30, locked: 0 },
];

for (const c of CASES) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await ctx.addInitScript((save) => localStorage.setItem('orbital-save-v1', save), c.save);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
  const mode = await page.evaluate(() => window.__orbital.game.mode);
  const level = await page.evaluate(() => window.__orbital.game.level.id);
  const unlocked = await page.evaluate(() => window.__orbital.save.unlocked);
  // open level select through the real UI and count locked cards
  await page.click('#btn-pause');
  await page.click('[data-act="levels"]');
  const locked = await page.evaluate(() => document.querySelectorAll('.lvl.locked').length);
  check(`${c.name}: boots to aim on level ${1}`, mode === 'aim' && level === 1, `mode=${mode} level=${level}`);
  check(`${c.name}: unlocked=${c.unlocked}`, unlocked === c.unlocked, `unlocked=${unlocked}`);
  check(`${c.name}: ${c.locked} levels locked in UI`, locked === c.locked, `locked=${locked}`);
  check(`${c.name}: no errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// localStorage.getItem itself throwing must not break startup
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await ctx.addInitScript(() => {
    Storage.prototype.getItem = function () { throw new Error('storage blocked'); };
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
  const mode = await page.evaluate(() => window.__orbital.game.mode);
  const level = await page.evaluate(() => window.__orbital.game.level.id);
  const unlocked = await page.evaluate(() => window.__orbital.save.unlocked);
  check('localStorage.getItem throws: boots to aim on level 1', mode === 'aim' && level === 1, `mode=${mode} level=${level}`);
  check('localStorage.getItem throws: unlocked falls back to 1', unlocked === 1, `unlocked=${unlocked}`);
  check('localStorage.getItem throws: no errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(failures === 0 ? '\nSAVE CHECK: ALL PASS' : `\nSAVE CHECK: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
