// tools/browser-verify.mjs — headless-Chromium verification for ORBITAL.
// Serves the repo over HTTP, loads it at several window sizes, and checks:
//  - no console errors / page errors, zero network requests beyond the page
//  - first frame renders quickly (non-blank canvas pixels)
//  - drag left-down launches the probe right-up (left/right orientation)
//  - ArrowLeft rotates the aim counter-clockwise
//  - recorded solutions actually WIN levels 1, 8, 13, 19, 30 in the browser
//  - juice OFF still wins level 1
//  - resize across the 5 OpenGame window sizes keeps the canvas filling the window
// Usage: node tools/browser-verify.mjs   (starts its own http server on 8471)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVELS } from '../src/levels.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8471;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.md': 'text/markdown' };

const server = createServer(async (req, res) => {
  try {
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    const data = await readFile(join(ROOT, decodeURIComponent(path)));
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(PORT, r));

const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

async function newPage(w, h, juiceOff = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => requests.push(r.url()));
  if (juiceOff) {
    await ctx.addInitScript(() => localStorage.setItem('orbital-juice-off', 'true'));
  }
  await ctx.addInitScript(() => localStorage.setItem('orbital-save-v1', JSON.stringify({ unlocked: 30, stars: {}, best: {}, lastLevel: 1 })));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
  // true first-frame time: poll until the canvas has non-blank pixels
  let firstFrameMs = -1;
  for (let i = 0; i < 40; i++) {
    const lit = await page.evaluate(() => {
      const c = document.getElementById('game');
      if (!c) return 0;
      const g = c.getContext('2d');
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let j = 0; j < d.length; j += 401) if (d[j] + d[j + 1] + d[j + 2] > 30) n++;
      return n;
    });
    if (lit > 50) { firstFrameMs = Date.now() - t0; break; }
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(400);
  return { page, ctx, errors, requests, firstFrameMs };
}

// Convert a recorded solution {angleDeg, power} into a mouse drag:
// drag vector = -launchDir * power * MAX_DRAG, starting at the probe.
async function playSolution(page, levelId) {
  const level = LEVELS.find((l) => l.id === levelId);
  await page.evaluate((id) => window.__orbital.loadLevel(id), levelId);
  await page.waitForTimeout(300);
  const sol = level.solution;
  // Drag from the CENTER of the screen (the game allows dragging from
  // anywhere): there is room for a full-power pull-back in every direction,
  // unlike dragging from the probe when it sits near an edge.
  const vp = page.viewportSize();
  const startX = vp.width / 2;
  const startY = vp.height / 2;
  const a = (sol.angleDeg * Math.PI) / 180;
  const dragLen = sol.power * 280;
  const scale = Math.min(vp.width / 1280, vp.height / 720);
  const dx = -Math.cos(a) * dragLen * scale;
  const dy = -Math.sin(a) * dragLen * scale;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 12 });
  await page.mouse.up();
  if (sol.pulse) {
    // Fire the pulse from INSIDE the page: an in-page 2ms watcher polls the
    // sim clock and dispatches a synthetic pointerdown at the pulse moment.
    // CDP round-trips would land the click 0.03-0.08s late in sim time,
    // which is enough to break knife's-edge pulse solutions (L09 fails a
    // late pulse, L28 fails an early one). The click point is computed from
    // the probe's LIVE position at fire time, 250px along the intended
    // pulse direction (the direction is what the pulse uses).
    await page.evaluate(({ t, px, py }) => new Promise((resolve) => {
      const c = document.getElementById('game');
      const fire = (tx, ty) => {
        const rect = c.getBoundingClientRect();
        const scale = Math.min(rect.width / 1280, rect.height / 720);
        const ox = (rect.width - 1280 * scale) / 2;
        const oy = (rect.height - 720 * scale) / 2;
        c.dispatchEvent(new PointerEvent('pointerdown', { clientX: ox + tx * scale, clientY: oy + ty * scale, pointerId: 1, bubbles: true }));
      };
      const id = setInterval(() => {
        const g = window.__orbital.game;
        if (!g.sim || g.sim.done) { clearInterval(id); resolve(false); return; }
        if (g.sim.state.t >= t) {
          clearInterval(id);
          const dx = px - g.sim.state.x, dy = py - g.sim.state.y;
          const d = Math.hypot(dx, dy) || 1;
          const tx = Math.min(1260, Math.max(20, g.sim.state.x + (dx / d) * 250));
          const ty = Math.min(700, Math.max(20, g.sim.state.y + (dy / d) * 250));
          fire(tx, ty);
          resolve(true);
        }
      }, 2);
      setTimeout(() => { clearInterval(id); resolve(false); }, 20000);
    }), { t: sol.pulse.t, px: sol.pulse.x, py: sol.pulse.y });
  }
  // wait for the flight + win overlay (max 16 s)
  let won = false;
  for (let i = 0; i < 32; i++) {
    await page.waitForTimeout(500);
    won = await page.evaluate(() => window.__orbital.game.mode === 'won');
    if (won) break;
    const mode = await page.evaluate(() => window.__orbital.game.mode);
    if (mode === 'failed') break;
  }
  return won;
}

// ---------- 1. load + console + network + first frame ----------
{
  const { page, ctx, errors, requests, firstFrameMs } = await newPage(1920, 1080);
  check('load: no console/page errors', errors.length === 0, errors.join(' | '));
  check('load: zero network requests beyond the page + modules', requests.length <= 8, `${requests.length} requests: ${requests.join(', ')}`);
  const external = requests.filter((u) => !u.startsWith(`http://127.0.0.1:${PORT}`));
  check('load: zero external requests', external.length === 0, external.join(', '));
  check('first frame < 1s (load+600ms settle)', firstFrameMs < 1000, `${firstFrameMs}ms`);
  const pixels = await page.evaluate(() => {
    const c = document.getElementById('game');
    const g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let nonBlank = 0;
    for (let i = 0; i < d.length; i += 401) if (d[i] + d[i + 1] + d[i + 2] > 30) nonBlank++;
    return nonBlank;
  });
  check('first frame: canvas actually painted (non-blank pixels)', pixels > 50, `${pixels} sampled lit pixels`);
  const hud = await page.evaluate(() => document.getElementById('hud-level').textContent);
  check('HUD shows Level 1 on load', hud.includes('Level 1'), hud);
  await ctx.close();
}

// ---------- 2. left/right orientation ----------
{
  const { page, ctx, errors } = await newPage(1366, 768);
  // Drag LEFT-DOWN from the probe: probe must launch RIGHT-UP.
  const before = await page.evaluate(() => ({ ...window.__orbital.game.probe }));
  const pt = await page.evaluate(() => {
    const g = window.__orbital.game;
    const c = document.getElementById('game');
    const rect = c.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * scale) / 2;
    const oy = (rect.height - 720 * scale) / 2;
    return { x: ox + g.level.probe.x * scale, y: oy + g.level.probe.y * scale, scale };
  });
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x - 120 * pt.scale, pt.y + 90 * pt.scale, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(350);
  const vel = await page.evaluate(() => {
    const s = window.__orbital.game.sim;
    return s ? { vx: s.state.vx, vy: s.state.vy, mode: window.__orbital.game.mode } : { mode: window.__orbital.game.mode };
  });
  check('drag left-down launches right-up', vel.vx > 0 && vel.vy < 0, `vx=${vel.vx?.toFixed(0)} vy=${vel.vy?.toFixed(0)} mode=${vel.mode}`);
  // ArrowLeft rotates aim counter-clockwise (angle decreases in screen coords).
  await page.evaluate(() => window.__orbital.loadLevel(1));
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(100);
  const a1 = await page.evaluate(() => window.__orbital.game.aimAngle);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(100);
  const a2 = await page.evaluate(() => window.__orbital.game.aimAngle);
  check('ArrowLeft rotates aim CCW (angle decreases)', a2 < a1, `angle ${a1} -> ${a2}`);
  check('orientation test: no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 3. play levels 1, 8, 13, 19, 30 with recorded solutions ----------
{
  const { page, ctx, errors } = await newPage(1920, 1080);
  for (const id of [1, 8, 13, 19, 30]) {
    const won = await playSolution(page, id);
    const stars = await page.evaluate(() => window.__orbital.game.starsGot.filter(Boolean).length);
    check(`play level ${id} with recorded solution -> WIN`, won, `stars ${stars}`);
  }
  check('playthrough: no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 4. juice OFF still wins ----------
{
  const { page, ctx, errors } = await newPage(1920, 1080, true);
  const won = await playSolution(page, 1);
  check('juice OFF: level 1 still winnable', won);
  check('juice OFF: no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 5. resize across the 5 OpenGame window sizes ----------
{
  const { page, ctx, errors } = await newPage(1920, 1080);
  for (const [w, h] of [[1920, 1080], [1366, 768], [2560, 1440], [3440, 1440], [1024, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(350);
    const fill = await page.evaluate(() => {
      const c = document.getElementById('game');
      return c.width >= window.innerWidth - 2 && c.height >= window.innerHeight - 2;
    });
    check(`resize ${w}x${h}: canvas fills window`, fill);
  }
  check('resize: no console errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures === 0 ? '\nALL BROWSER CHECKS PASSED' : `\n${failures} BROWSER CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
