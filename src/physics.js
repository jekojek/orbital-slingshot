// physics.js — ORBITAL gravity simulation.
// Pure deterministic code: no DOM, no Math.random, no Date.
// Fixed timestep 1/120 s, semi-implicit Euler. Importable in Node and browser.

export const VW = 1280;          // virtual playfield width
export const VH = 720;           // virtual playfield height
export const DT = 1 / 120;       // fixed timestep (s)
export const G = 3.0e7;          // gravitational constant (px^3/s^2 per unit mass)
export const EPS2 = 2500;        // softening (50^2) — avoids singularity at r=0
export const MAX_SPEED = 1500;   // px/s, also prevents tunnelling (12.5 px/step)
export const MAX_FLIGHT_TIME = 14; // s — then the shot is lost
export const BOUND_MARGIN = 320; // px outside the playfield before a shot is lost
export const LAUNCH_K = 3.2;     // px/s of launch speed per px of pull-back drag
export const MAX_DRAG = 280;     // px — drag beyond this clamps to full power
export const PULSE_DV = 240;     // px/s impulse from one pulse thruster click
export const PROBE_R = 8;        // probe radius (px)
export const STAR_R = 26;        // collect distance (star radius + probe radius)
export const PORTAL_COOLDOWN = 0.6; // s after a teleport before portals work again

// Velocity for a shot: angleDeg 0 = +x (right), 90 = +y (down, screen coords),
// power 0..1 maps to 0..MAX_DRAG*LAUNCH_K px/s.
export function shotVelocity(angleDeg, power) {
  const a = (angleDeg * Math.PI) / 180;
  const speed = Math.max(0, Math.min(1, power)) * MAX_DRAG * LAUNCH_K;
  return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
}

// Position of a path-moving object at flight time t (seconds).
// path: [[x,y], ...] waypoints; ping-pong along the polyline at `speed` px/s.
// Deterministic: same t always gives the same position.
export function pathPos(path, speed, t) {
  if (!path || path.length === 0) return null;
  if (path.length === 1) return { x: path[0][0], y: path[0][1] };
  const segs = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const dx = path[i + 1][0] - path[i][0];
    const dy = path[i + 1][1] - path[i][1];
    const len = Math.hypot(dx, dy);
    segs.push(len);
    total += len;
  }
  if (total === 0) return { x: path[0][0], y: path[0][1] };
  const period = (2 * total) / speed;
  let d = (t * speed) % period;
  if (d < 0) d += period;
  if (d > total) d = 2 * total - d; // coming back
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] === 0 ? 0 : d / segs[i];
      return {
        x: path[i][0] + (path[i + 1][0] - path[i][0]) * f,
        y: path[i][1] + (path[i + 1][1] - path[i][1]) * f,
      };
    }
    d -= segs[i];
  }
  return { x: path[path.length - 1][0], y: path[path.length - 1][1] };
}

// Resolve an object's position at time t: static {x,y} or path-moving.
export function objectPos(obj, t) {
  if (obj.path) return pathPos(obj.path, obj.speed || 60, t);
  return { x: obj.x, y: obj.y };
}

// All gravity wells of a level: planets (wells) + black holes.
export function gravityBodies(level) {
  const bodies = [];
  for (const w of level.wells || []) bodies.push({ ...w, kill: false });
  for (const b of level.blackHoles || []) bodies.push({ ...b, kill: true });
  return bodies;
}

/**
 * Simulate one shot.
 * level: level object (see levels.js).
 * shot: { angleDeg, power } or { vx, vy }; optional shot.pulse = { t, x, y }
 *   (pulse: at sim time t, add PULSE_DV toward point (x,y) — one pulse only).
 * opts: { maxTime, sampleEvery } — sampleEvery = steps between recorded path points.
 * Returns { status, stars, time, events, path, minClearance, endX, endY }.
 *   status: 'goal' | 'crash' | 'lost' | 'timeout'
 *   stars: boolean[] per star in level.stars
 *   events: [{type:'star'|'goal'|'crash'|'lost'|'timeout'|'portal'|'pulse', t, ...}]
 *   minClearance: smallest (distance - hazardRadius) along the flight (px, >= 0
 *     while alive); a robustness margin for judging how forgiving a shot is.
 */
export function simulateShot(level, shot, opts = {}) {
  const maxTime = opts.maxTime ?? MAX_FLIGHT_TIME;
  const sampleEvery = opts.sampleEvery ?? 6;
  const bodies = gravityBodies(level);
  const stars = (level.stars || []).map(() => false);
  const events = [];
  const path = [];

  let { vx, vy } =
    shot.vx !== undefined ? { vx: shot.vx, vy: shot.vy } : shotVelocity(shot.angleDeg, shot.power);
  let x = level.probe.x;
  let y = level.probe.y;
  let t = 0;
  let pulsed = false;
  let portalCd = 0;
  let minClearance = Infinity;
  let status = 'timeout';
  let step = 0;

  const maxSteps = Math.ceil(maxTime / DT);
  for (step = 0; step < maxSteps; step++) {
    // --- gravity ---
    let ax = 0;
    let ay = 0;
    for (const b of bodies) {
      const p = objectPos(b, t);
      const dx = p.x - x;
      const dy = p.y - y;
      const r2 = dx * dx + dy * dy + EPS2;
      const s = (G * (b.mass ?? 1)) / (r2 * Math.sqrt(r2));
      ax += dx * s;
      ay += dy * s;
    }
    // --- integrate (semi-implicit Euler) ---
    vx += ax * DT;
    vy += ay * DT;
    const sp = Math.hypot(vx, vy);
    if (sp > MAX_SPEED) {
      vx = (vx / sp) * MAX_SPEED;
      vy = (vy / sp) * MAX_SPEED;
    }
    x += vx * DT;
    y += vy * DT;
    t += DT;
    if (portalCd > 0) portalCd -= DT;

    if (step % sampleEvery === 0) path.push({ x, y });

    // --- pulse ---
    if (shot.pulse && !pulsed && t >= shot.pulse.t) {
      pulsed = true;
      const dx = shot.pulse.x - x;
      const dy = shot.pulse.y - y;
      const d = Math.hypot(dx, dy) || 1;
      vx += (dx / d) * PULSE_DV;
      vy += (dy / d) * PULSE_DV;
      events.push({ type: 'pulse', t });
    }

    // --- stars + goal (checked BEFORE portals AND after: a star sitting
    // next to a portal mouth must still count when the probe passes it
    // in the same step it teleports) ---
    const checkCollectibles = () => {
      (level.stars || []).forEach((s, i) => {
        if (!stars[i] && Math.hypot(s.x - x, s.y - y) < STAR_R) {
          stars[i] = true;
          events.push({ type: 'star', index: i, t });
        }
      });
      if (Math.hypot(level.goal.x - x, level.goal.y - y) < level.goal.r) return true;
      return false;
    };
    let inGoal = checkCollectibles();

    // --- portals (momentum preserved, teleport to partner) ---
    if (portalCd <= 0) {
      for (const p of level.portals || []) {
        const da = Math.hypot(p.a.x - x, p.a.y - y);
        const db = Math.hypot(p.b.x - x, p.b.y - y);
        if (da < p.r) {
          x = p.b.x + (vx / (Math.hypot(vx, vy) || 1)) * (p.r + 4);
          y = p.b.y + (vy / (Math.hypot(vx, vy) || 1)) * (p.r + 4);
          portalCd = PORTAL_COOLDOWN;
          events.push({ type: 'portal', t });
          break;
        }
        if (db < p.r) {
          x = p.a.x + (vx / (Math.hypot(vx, vy) || 1)) * (p.r + 4);
          y = p.a.y + (vy / (Math.hypot(vx, vy) || 1)) * (p.r + 4);
          portalCd = PORTAL_COOLDOWN;
          events.push({ type: 'portal', t });
          break;
        }
      }
    }
    if (!inGoal) inGoal = checkCollectibles();

    // --- goal ---
    if (inGoal) {
      status = 'goal';
      events.push({ type: 'goal', t });
      break;
    }

    // --- hazards + clearance ---
    let crashed = null;
    for (const b of bodies) {
      const p = objectPos(b, t);
      const d = Math.hypot(p.x - x, p.y - y);
      const clearance = d - (b.r + PROBE_R);
      if (clearance < minClearance) minClearance = clearance;
      if (d < b.r + PROBE_R - 2) crashed = b.kill ? 'blackhole' : 'planet';
    }
    for (const a of level.asteroids || []) {
      const p = objectPos(a, t);
      const d = Math.hypot(p.x - x, p.y - y);
      const clearance = d - (a.r + PROBE_R);
      if (clearance < minClearance) minClearance = clearance;
      if (d < a.r + PROBE_R - 2) crashed = 'asteroid';
    }
    if (crashed) {
      status = 'crash';
      events.push({ type: 'crash', what: crashed, t });
      break;
    }

    // --- out of bounds ---
    if (
      x < -BOUND_MARGIN || x > VW + BOUND_MARGIN ||
      y < -BOUND_MARGIN || y > VH + BOUND_MARGIN
    ) {
      status = 'lost';
      events.push({ type: 'lost', t });
      break;
    }
  }
  if (status === 'timeout') events.push({ type: 'timeout', t });
  if (!isFinite(minClearance)) minClearance = 999;

  return { status, stars, time: t, events, path, minClearance, endX: x, endY: y };
}

// Preview points for the aim dotted line: same integrator, no pulse, 5 s max.
export function previewPath(level, angleDeg, power) {
  const r = simulateShot(level, { angleDeg, power }, { maxTime: 5, sampleEvery: 4 });
  return { points: r.path, status: r.status, stars: r.stars };
}
