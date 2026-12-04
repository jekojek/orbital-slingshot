// tools/solve-levels.mjs — dev tool: find a verified solution shot per level.
// Grid search over angle/power (same simulator as the game), refine the best,
// then (levels 8+) search one pulse if needed. Patches `solution:` lines in
// src/levels.js in place. Run: node tools/solve-levels.mjs [levelId ...]
// (no args = all levels). Does NOT run the game — pure physics.
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../src/levels.js';
import { simulateShot } from '../src/physics.js';

const only = process.argv.slice(2).map(Number).filter(Boolean);

// Stars dominate the score: a shot that collects all stars but misses the
// goal is closer to a solution than a fast straight shot to the goal.
function score(r) {
  const stars = r.stars.filter(Boolean).length;
  return stars * 1000 + (r.status === 'goal' ? 500 : 0) + Math.min(r.minClearance, 50);
}

// Quality of a SOLVING shot: prefer forgiving clearance, short flight, mid power.
function quality(r, power) {
  return Math.min(r.minClearance, 80) - Math.max(0, r.time - 6) * 5 - Math.abs(power - 0.6) * 10;
}

function refine(level, seed) {
  let best = null;
  for (let a = seed.angleDeg - 2; a <= seed.angleDeg + 2; a += 0.25) {
    for (let p = Math.max(0.05, seed.power - 0.05); p <= Math.min(1, seed.power + 0.05); p += 0.01) {
      const r = simulateShot(level, { angleDeg: a, power: p });
      if (r.status === 'goal' && r.stars.every(Boolean)) {
        const q = quality(r, p);
        if (!best || q > best.q) best = { q, angleDeg: a, power: p, result: r };
      }
    }
  }
  return best;
}

function solveNoPulse(level) {
  const cands = [];
  for (let a = 0; a < 360; a += 1) {
    for (let p = 0.1; p <= 1.001; p += 0.025) {
      const r = simulateShot(level, { angleDeg: a, power: p });
      const s = score(r);
      if (r.status === 'goal' && r.stars.every(Boolean)) {
        // solving candidate — keep the best few (dedupe by angle)
        if (!cands.some((c) => Math.abs(c.angleDeg - a) < 5 && Math.abs(c.power - p) < 0.05)) {
          cands.push({ angleDeg: a, power: p, result: r, s });
        }
      } else if (!best || s > best.s) {
        var best = { angleDeg: a, power: p, result: r, s };
      }
    }
  }
  if (cands.length === 0) return { solved: false, best };
  let refined = null;
  for (const c of cands.slice(0, 8)) {
    const r = refine(level, c);
    if (r && (!refined || r.q > refined.q)) refined = r;
  }
  return { solved: !!refined, best: refined ?? cands[0], seeds: cands };
}

function solveWithPulse(level, seed) {
  const base = simulateShot(level, { angleDeg: seed.angleDeg, power: seed.power });
  const endT = Math.min(base.time, 12);
  let best = null;
  for (let pt = 0.2; pt <= endT; pt += 0.2) {
    const probe = simulateShot(level, { angleDeg: seed.angleDeg, power: seed.power }, { maxTime: pt, sampleEvery: 1 });
    const last = probe.path[probe.path.length - 1];
    if (!last) continue;
    for (let d = 0; d < 360; d += 22.5) {
      const rad = (d * Math.PI) / 180;
      const tx = Math.round(last.x + Math.cos(rad) * 300);
      const ty = Math.round(last.y + Math.sin(rad) * 300);
      const r = simulateShot(level, { angleDeg: seed.angleDeg, power: seed.power, pulse: { t: pt, x: tx, y: ty } });
      if (r.status === 'goal' && r.stars.every(Boolean)) {
        const q = quality(r, seed.power);
        if (!best || q > best.q) {
          best = { q, angleDeg: seed.angleDeg, power: seed.power, pulse: { t: pt, x: tx, y: ty }, result: r };
        }
      }
    }
  }
  return best;
}

function fmtNum(n, digits) {
  return Number(n.toFixed(digits)).toString();
}

function fmtSolution(sol) {
  const a = fmtNum(sol.angleDeg, 2);
  const p = fmtNum(sol.power, 3);
  if (sol.pulse) {
    return `{ angleDeg: ${a}, power: ${p}, pulse: { t: ${fmtNum(sol.pulse.t, 2)}, x: ${sol.pulse.x}, y: ${sol.pulse.y} } }`;
  }
  return `{ angleDeg: ${a}, power: ${p} }`;
}

const levelsPath = new URL('../src/levels.js', import.meta.url).pathname;
let src = readFileSync(levelsPath, 'utf8');
let solved = 0;
const failed = [];

for (const level of LEVELS) {
  if (only.length && !only.includes(level.id)) continue;
  const t0 = Date.now();
  const { solved: ok, best, seeds } = solveNoPulse(level);
  let sol = null;
  let via = 'no-pulse';
  if (ok) {
    sol = { angleDeg: best.angleDeg, power: best.power, result: best.result };
  } else if (level.id >= 8) {
    const seedList = [best, ...(seeds ?? []).slice(0, 4)];
    for (const seed of seedList) {
      const found = solveWithPulse(level, seed);
      if (found) { sol = found; via = 'pulse'; break; }
    }
  }
  if (sol) {
    solved++;
    const re = new RegExp(`(id: ${level.id},[\\s\\S]*?solution: )[^\\n]*`);
    if (!re.test(src)) console.log(`L${level.id} ${level.name}: WARN solution line not found`);
    src = src.replace(re, `$1${fmtSolution(sol)},`);
    const r = sol.result;
    console.log(
      `L${String(level.id).padStart(2, '0')} ${level.name.padEnd(16)} SOLVED (${via}) ` +
        `angle=${fmtNum(sol.angleDeg, 2)} power=${fmtNum(sol.power, 3)}` +
        `${sol.pulse ? ` pulse t=${fmtNum(sol.pulse.t, 2)} ->(${sol.pulse.x},${sol.pulse.y})` : ''} ` +
        `t=${r.time.toFixed(2)}s clear=${r.minClearance.toFixed(0)}px [${Date.now() - t0}ms]`
    );
  } else {
    failed.push(level.id);
    const r = best?.result;
    console.log(
      `L${String(level.id).padStart(2, '0')} ${level.name.padEnd(16)} FAILED ` +
        `best: angle=${best?.angleDeg} power=${best?.power?.toFixed(2)} ` +
        `status=${r?.status} stars=${r?.stars.filter(Boolean).length}/${level.stars.length} ` +
        `clear=${r?.minClearance.toFixed(0)}px`
    );
  }
}

writeFileSync(levelsPath, src);
console.log(`\nSolved ${solved}, failed: ${failed.join(', ') || 'none'}`);
