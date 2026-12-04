// test/verify-levels.mjs — automated solvability check (Node, no browser).
// For every level: run its recorded `solution` through the real simulator and
// assert: all stars collected + goal reached within the shot budget.
// Exit 0 = all 30 pass. Exit 1 = any failure (lists which).
import { LEVELS } from '../src/levels.js';
import { simulateShot } from '../src/physics.js';

let pass = 0;
let fail = 0;
const failures = [];

for (const level of LEVELS) {
  const problems = [];
  if (!level.solution) {
    problems.push('no solution recorded');
  } else {
    const { angleDeg, power, pulse } = level.solution;
    if (typeof angleDeg !== 'number' || typeof power !== 'number') {
      problems.push('solution missing angleDeg/power');
    } else {
      const r = simulateShot(level, level.solution);
      const gotStars = r.stars.filter(Boolean).length;
      if (r.status !== 'goal') problems.push(`status=${r.status} (time ${r.time.toFixed(2)}s)`);
      if (gotStars !== level.stars.length) {
        problems.push(`stars ${gotStars}/${level.stars.length}`);
      }
      if (pulse && level.id <= 7) problems.push('pulse used before its introduction (level 8)');
      // Robustness: solution must not graze a hazard (margin < 4px is luck, not skill).
      if (r.minClearance < 4) {
        problems.push(`clearance too tight: ${r.minClearance.toFixed(1)}px`);
      }
      if (power < 0.05 || power > 1) problems.push(`power out of range: ${power}`);
    }
  }
  if (problems.length === 0) {
    pass++;
    const r = simulateShot(level, level.solution);
    console.log(
      `PASS L${String(level.id).padStart(2, '0')} ${level.name.padEnd(16)} ` +
        `angle=${level.solution.angleDeg.toFixed(1)} power=${level.solution.power.toFixed(2)}` +
        `${level.solution.pulse ? ` pulse@${level.solution.pulse.t.toFixed(2)}s` : ''} ` +
        `t=${r.time.toFixed(2)}s clear=${r.minClearance.toFixed(0)}px`
    );
  } else {
    fail++;
    failures.push(level.id);
    console.log(`FAIL L${String(level.id).padStart(2, '0')} ${level.name}: ${problems.join('; ')}`);
  }
}

console.log(`\n${pass}/30 levels verified, ${fail} failed.`);
if (fail > 0) {
  console.log(`Failed levels: ${failures.join(', ')}`);
  process.exit(1);
}
