// tools/spine.mjs — dev tool: find a clean "spine" shot for a level (fast,
// high clearance, stays inside the playfield) and print its path points,
// so stars + goal can be placed ON the intended trajectory.
// Usage: node tools/spine.mjs <id>
import { getLevel } from '../src/levels.js';
import { simulateShot } from '../src/physics.js';

const id = Number(process.argv[2]);
const level = getLevel(id);
let best = null;
for (let a = 0; a < 360; a += 1) {
  for (let p = 0.25; p <= 1.001; p += 0.025) {
    const r = simulateShot(level, { angleDeg: a, power: p });
    if (r.status !== 'goal' || r.time > 5 || r.minClearance < 20) continue;
    const inBounds = r.path.every((pt) => pt.y > 10 && pt.y < 710 && pt.x > 10 && pt.x < 1270);
    if (!inBounds) continue;
    const q = r.minClearance - r.time * 3;
    if (!best || q > best.q) best = { q, angleDeg: a, power: p, r };
  }
}
if (!best) { console.log('no in-bounds fast spine found'); process.exit(0); }
console.log(`spine: angle=${best.angleDeg} power=${best.power.toFixed(3)} t=${best.r.time.toFixed(2)}s clear=${best.r.minClearance.toFixed(0)}px`);
best.r.path.forEach((pt, i) => {
  if (i % 4 === 0) console.log(`  (${pt.x.toFixed(0)}, ${pt.y.toFixed(0)})`);
});
