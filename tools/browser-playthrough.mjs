// tools/browser-playthrough.mjs — play ALL 30 levels in headless Chromium
// using the recorded solutions; report win + stars + flight time per level.
// Also samples FPS during one flight. Usage: node tools/browser-playthrough.mjs
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVELS } from '../src/levels.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8474;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const p = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    const d = await readFile(join(ROOT, decodeURIComponent(p)));
    res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(d);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.addInitScript(() => localStorage.setItem('orbital-save-v1', JSON.stringify({ unlocked: 30, stars: {}, best: {}, lastLevel: 1 })));
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
await page.waitForTimeout(500);

const vp = page.viewportSize();
const scale = Math.min(vp.width / 1280, vp.height / 720);

async function playLevel(level) {
  const t0 = Date.now();
  await page.evaluate((id) => window.__orbital.loadLevel(id), level.id);
  await page.waitForTimeout(250);
  const sol = level.solution;
  const a = (sol.angleDeg * Math.PI) / 180;
  const dx = -Math.cos(a) * sol.power * 280 * scale;
  const dy = -Math.sin(a) * sol.power * 280 * scale;
  await page.mouse.move(vp.width / 2, vp.height / 2);
  await page.mouse.down();
  await page.mouse.move(vp.width / 2 + dx, vp.height / 2 + dy, { steps: 10 });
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
  let won = false;
  let mode = '';
  for (let i = 0; i < 36; i++) {
    await page.waitForTimeout(500);
    mode = await page.evaluate(() => window.__orbital.game.mode);
    if (mode === 'won') { won = true; break; }
    if (mode === 'failed') break;
  }
  const stars = await page.evaluate(() => window.__orbital.game.starsGot.filter(Boolean).length);
  return { won, stars, secs: ((Date.now() - t0) / 1000).toFixed(1), mode };
}

// FPS sample during level 1's flight
{
  await page.evaluate(() => window.__orbital.loadLevel(1));
  await page.waitForTimeout(200);
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start < 3000) requestAnimationFrame(tick);
      else resolve(frames / 3);
    };
    requestAnimationFrame(tick);
  }));
  console.log(`FPS sample (level 1 aim, 3s): ${fps.toFixed(1)}`);
}

let wins = 0;
for (const level of LEVELS) {
  const r = await playLevel(level);
  if (r.won) wins++;
  console.log(`${r.won ? 'WIN ' : 'FAIL'} L${String(level.id).padStart(2, '0')} ${level.name.padEnd(16)} stars ${r.stars}/${level.stars.length} wall ${r.secs}s mode=${r.mode}`);
}
console.log(`\n${wins}/30 levels won in-browser. Console errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
await browser.close();
server.close();
process.exit(wins === 30 && errors.length === 0 ? 0 : 1);
