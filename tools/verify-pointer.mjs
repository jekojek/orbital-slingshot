// tools/verify-pointer.mjs — regression test for left-button-only input
// (review finding #5): right/middle drag must not launch, right/middle
// click mid-flight must not pulse; left drag launches and left click
// pulses normally. Keyboard launch must keep working.
// Run: node tools/verify-pointer.mjs
// Exit 0 = all pass.
import { chromium } from 'playwright-core';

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
  shotsLeft: window.__orbital.game.shotsLeft,
  drag: window.__orbital.game.drag !== null,
  pulseUsed: window.__orbital.game.pulseUsed,
});

// Drag from (400,400) to (250,500): pull-back left-down -> launch up-right.
async function drag(page, button) {
  await page.mouse.move(400, 400);
  await page.mouse.down({ button });
  await page.mouse.move(250, 500, { steps: 8 });
  await page.mouse.up({ button });
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
await page.waitForFunction(() => window.__orbital.game.mode === 'aim', undefined, { timeout: 8000 });

// 1) right-button drag: no launch, no drag state left behind
await drag(page, 'right');
let s = await page.evaluate(snap);
check('right drag does NOT launch', s.mode === 'aim' && s.shotsLeft === 3 && !s.drag, `mode=${s.mode} shotsLeft=${s.shotsLeft} drag=${s.drag}`);

// 2) middle-button drag: no launch
await drag(page, 'middle');
s = await page.evaluate(snap);
check('middle drag does NOT launch', s.mode === 'aim' && s.shotsLeft === 3 && !s.drag, `mode=${s.mode} shotsLeft=${s.shotsLeft} drag=${s.drag}`);

// 3) left-button drag: launches normally
await drag(page, 'left');
s = await page.evaluate(snap);
check('left drag launches', s.mode === 'flying' && s.shotsLeft === 2, `mode=${s.mode} shotsLeft=${s.shotsLeft}`);

// 4) keyboard launch still works (fresh level)
await page.evaluate(() => window.__orbital.loadLevel(1));
await page.waitForFunction(() => window.__orbital.game.mode === 'aim', undefined, { timeout: 5000 });
await page.keyboard.press(' ');
await page.waitForTimeout(200);
s = await page.evaluate(snap);
check('Space still launches', s.mode === 'flying' && s.shotsLeft === 2, `mode=${s.mode} shotsLeft=${s.shotsLeft}`);

// 5) pulse: right click mid-flight does nothing, left click pulses (level 8)
await page.evaluate(() => {
  const o = window.__orbital;
  o.loadLevel(8);
  o.game.aimAngle = 329.75;
  o.game.aimPower = 0.69;
  o.launch();
});
await page.waitForFunction(() => window.__orbital.game.mode === 'flying', undefined, { timeout: 5000 });
await page.mouse.click(640, 300, { button: 'right' });
await page.waitForTimeout(150);
s = await page.evaluate(snap);
check('right click mid-flight does NOT pulse', s.pulseUsed === false, `pulseUsed=${s.pulseUsed}`);
await page.mouse.click(640, 300, { button: 'middle' });
await page.waitForTimeout(150);
s = await page.evaluate(snap);
check('middle click mid-flight does NOT pulse', s.pulseUsed === false, `pulseUsed=${s.pulseUsed}`);
await page.mouse.click(640, 300, { button: 'left' });
await page.waitForTimeout(150);
s = await page.evaluate(snap);
check('left click mid-flight pulses', s.pulseUsed === true, `pulseUsed=${s.pulseUsed}`);

check('no errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures === 0 ? '\nPOINTER CHECK: ALL PASS' : `\nPOINTER CHECK: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
