// tools/diag-level.mjs — dev tool: for one level, find the best no-pulse shot
// and report how close its path comes to each star / the goal. Guides geometry
// tweaks for levels the solver cannot finish.
// Usage: node tools/diag-level.mjs <id> [angleDeg power]
import { getLevel } from '../src/levels.js';
import { simulateShot } from '../src/physics.js';

const id = Number(process.argv[2]);
const level = getLevel(id);
if (!level) { console.error('no level', id); process.exit(1); }

function closestApproach(path, p) {
  let best = { d: Infinity, x: 0, y: 0 };
  for (const pt of path) {
    const d = Math.hypot(pt.x - p.x, pt.y - p.y);
    if (d < best.d) best = { d, x: pt.x, y: pt.y };
  }
  return best;
}

let shot;
if (process.argv[3]) {
  shot = { angleDeg: Number(process.argv[3]), power: Number(process.argv[4] ?? 0.6) };
} else {
  let best = null;
  for (let a = 0; a < 360; a += 1) {
    for (let p = 0.15; p <= 1.001; p += 0.025) {
      const r = simulateShot(level, { angleDeg: a, power: p });
      const s = (r.status === 'goal' ? 1000 : 0) + r.stars.filter(Boolean).length * 100;
      if (!best || s > best.s) best = { s, angleDeg: a, power: p, r };
    }
  }
  shot = { angleDeg: best.angleDeg, power: best.power };
  console.log(`best grid shot: angle=${best.angleDeg} power=${best.power.toFixed(3)} status=${best.r.status} stars=${best.r.stars.filter(Boolean).length}/${level.stars.length} t=${best.r.time.toFixed(2)}s clear=${best.r.minClearance.toFixed(0)}px`);
}

const r = simulateShot(level, shot, { sampleEvery: 1 });
console.log(`shot angle=${shot.angleDeg} power=${shot.power} -> status=${r.status} t=${r.time.toFixed(2)}s`);
level.stars.forEach((s, i) => {
  const c = closestApproach(r.path, s);
  console.log(`  star${i} at (${s.x},${s.y}): collected=${r.stars[i]} closest=${c.d.toFixed(0)}px at (${c.x.toFixed(0)},${c.y.toFixed(0)})`);
});
const g = closestApproach(r.path, level.goal);
console.log(`  goal at (${level.goal.x},${level.goal.y}) r=${level.goal.r}: closest=${g.d.toFixed(0)}px at (${g.x.toFixed(0)},${g.y.toFixed(0)})`);
for (const w of level.wells || []) {
  const c = closestApproach(r.path, w);
  console.log(`  well at (${w.x ?? 'path'},${w.y ?? 'path'}) r=${w.r}: closest=${c.d.toFixed(0)}px`);
}
