// tools/verify-softlock.mjs — regression test for the pause-during-crash-delay
// soft-lock (review finding #1): pausing mid-flight-outcome-delay must not
// swallow the outcome. Run: node tools/verify-softlock.mjs [baseUrl]
// Exit 0 = all scenarios pass. Exit 1 = any failure (incl. the soft-lock).
import { chromium } from 'playwright-core';

const BASE = process.argv[2] || 'http://127.0.0.1:8901/';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};
const state = () => ({
  mode: window.__orbital.game.mode,
  simNull: window.__orbital.game.sim === null,
  shotsLeft: window.__orbital.game.shotsLeft,
  pending: window.__orbital.game.pendingOutcome
    ? window.__orbital.game.pendingOutcome.status
    : null,
});

// Launch the Level-1 crash shot: straight right at full power into the planet.
async function launchCrash(page) {
  await page.evaluate(() => {
    const o = window.__orbital;
    o.game.aimAngle = 0;
    o.game.aimPower = 1;
    o.launch();
  });
  // wait until the crash has been processed (sim cleared, outcome pending)
  await page.waitForFunction(
    () => { const g = window.__orbital.game; return g.sim === null && g.mode === 'flying'; },
    undefined,
    { timeout: 8000, polling: 10 }
  );
}

async function scenario(page, label, lastShot) {
  console.log(`\n--- ${label} ---`);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__orbital, undefined, { timeout: 8000 });
  await page.waitForFunction(() => window.__orbital.game.mode === 'aim', undefined, { timeout: 8000 });
  if (lastShot) await page.evaluate(() => { window.__orbital.game.shotsLeft = 1; });
  await launchCrash(page);
  const atCrash = await page.evaluate(state);
  console.log(`  at crash: mode=${atCrash.mode} simNull=${atCrash.simNull} pending=${atCrash.pending} shotsLeft=${atCrash.shotsLeft}`);
  await page.keyboard.press('Escape'); // pause mid-delay
  await page.waitForTimeout(1500); // longer than the 750ms crash delay
  const paused = await page.evaluate(state);
  check(`${label}: still paused after delay elapses`, paused.mode === 'paused', `mode=${paused.mode}`);
  await page.keyboard.press('Escape'); // resume
  await page.waitForTimeout(800);
  const after = await page.evaluate(state);
  if (lastShot) {
    check(`${label}: resume -> fail screen`, after.mode === 'failed', `mode=${after.mode} simNull=${after.simNull}`);
    const failShown = await page.evaluate(() =>
      !document.getElementById('overlay').classList.contains('hidden') &&
      document.getElementById('overlay-card').textContent.includes('Tembakan Habis'));
    check(`${label}: fail overlay visible`, failShown);
  } else {
    check(`${label}: resume -> back to aiming`, after.mode === 'aim', `mode=${after.mode} simNull=${after.simNull} pending=${after.pending}`);
    check(`${label}: one shot spent`, after.shotsLeft === 2, `shotsLeft=${after.shotsLeft}`);
    // prove the game is playable again: fire the recorded L1 solution
    await page.evaluate(() => {
      const o = window.__orbital;
      o.game.aimAngle = 332.5;
      o.game.aimPower = 0.595;
      o.launch();
    });
    const flying = await page.evaluate(state);
    check(`${label}: can launch again`, flying.mode === 'flying' && !flying.simNull, `mode=${flying.mode} simNull=${flying.simNull}`);
    let won = false;
    try {
      await page.waitForFunction(
        () => ['won-anim', 'won'].includes(window.__orbital.game.mode),
        undefined,
        { timeout: 15000 }
      );
      won = true;
    } catch {
      won = false;
    }
    const m = await page.evaluate(() => window.__orbital.game.mode);
    check(`${label}: solution shot wins the level`, won, `mode=${m}`);
  }
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await scenario(page, 'A: crash, pause mid-delay, resume (shots left)', false);
await scenario(page, 'B: crash on last shot, pause mid-delay, resume', true);

check('no page errors / console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failures === 0 ? '\nSOFT-LOCK CHECK: ALL PASS' : `\nSOFT-LOCK CHECK: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
