// test/verify-levels.mjs — automated solvability check (Node, no browser).
// For every level: run its recorded `solution` through the real simulator and
// assert: all stars collected + goal reached within the shot budget.
// Exit 0 = all 30 pass. Exit 1 = any failure (lists which).
import { LEVELS } from '../src/levels.js';
import { simulateShot } from '../src/physics.js';

let pass = 0;
let fail = 0;
const failures = [];
const portalReport = []; // {id, name, portalEvents} for every level with portals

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
      const portalEvents = r.events.filter((e) => e.type === 'portal').length;
      if (level.portals) portalReport.push({ id: level.id, name: level.name, portalEvents });
      if (r.status !== 'goal') problems.push(`status=${r.status} (time ${r.time.toFixed(2)}s)`);
      if (gotStars !== level.stars.length) {
        problems.push(`stars ${gotStars}/${level.stars.length}`);
      }
      // L13 "First Fold" must TEACH the portal: its recorded solution has
      // to go through the portal (the wall blocks every direct route).
      if (level.id === 13 && portalEvents < 1) {
        problems.push('L13 solution does not use the portal (0 portal events)');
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
}

// Portal usage in the recorded solutions (design check, not pass/fail —
// except L13, asserted above). A World 3 level whose solution skips its
// portals fails to teach the mechanic; flagged here for the designer.
console.log('\nPortal usage in recorded solutions (levels with portals):');
for (const p of portalReport) {
  const flag = p.portalEvents === 0 ? '  <-- solution SKIPS the portal' : '';
  console.log(`  L${String(p.id).padStart(2, '0')} ${p.name.padEnd(16)} ${p.portalEvents} portal event(s)${flag}`);
}

// L13 design guard: no shot on a 1 deg / 0.025 power grid may solve L13
// without using the portal — the planet + black-hole wall must force the
// portal route. (A finer 0.5 deg / 0.0125 grid was also checked offline:
// 109 portal solutions, 0 bypasses.)
const l13 = LEVELS.find((l) => l.id === 13);
let bypasses = 0;
for (let a = 0; a < 360; a += 1) {
  for (let p = 0.1; p <= 1.001; p += 0.025) {
    const r = simulateShot(l13, { angleDeg: a, power: p });
    if (r.status === 'goal' && r.stars.every(Boolean) && !r.events.some((e) => e.type === 'portal')) {
      bypasses++;
    }
  }
}
const gridFail = bypasses > 0;
console.log(
  gridFail
    ? `FAIL L13 no-portal bypass grid: ${bypasses} solving shot(s) skip the portal`
    : 'PASS L13 no-portal bypass grid: 0 bypasses (portal route forced)'
);
if (fail > 0 || gridFail) {
  process.exit(1);
}
