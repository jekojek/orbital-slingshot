// physics.js — ORBITAL gravity simulation.
// Pure deterministic code: no DOM, no Math.random, no Date.
// Fixed timestep 1/120 s, semi-implicit Euler. Importable in Node and browser.
//
// Two uses, ONE code path:
//   - simulateShot(level, shot) — whole-flight simulation (tests, preview).
//   - createSim(level, shot) — live stepper: the game advances one DT at a
//     time and reacts to events as they happen. Identical math, so a shot
//     that verifies in Node flies exactly the same way in the browser.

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

// All gravity bodies of a level: planets (wells) + black holes.
export function gravityBodies(level) {
  const bodies = [];
  for (const w of level.wells || []) bodies.push({ ...w, kill: false });
  for (const b of level.blackHoles || []) bodies.push({ ...b, kill: true });
  return bodies;
}

/**
 * Live simulation of one shot.
 * shot: { angleDeg, power } or { vx, vy }.
 * Returns an object with:
 *   state: { x, y, vx, vy, t, stars[], status, minClearance, done }
 *   step(): advance one DT; returns events fired this step
 *     [{type:'star'|'goal'|'crash'|'lost'|'timeout'|'portal'|'pulse', ...}]
 *   pulse(x, y): apply the one pulse impulse toward point (x,y); returns
 *     true if the pulse fired, false if already used.
 *   status becomes 'goal' | 'crash' | 'lost' | 'timeout' when done.
 */
export function createSim(level, shot) {
  const bodies = gravityBodies(level);
  const stars = (level.stars || []).map(() => false);
  let { vx, vy } =
    shot.vx !== undefined ? { vx: shot.vx, vy: shot.vy } : shotVelocity(shot.angleDeg, shot.power);
  const state = {
    x: level.probe.x, y: level.probe.y, vx, vy,
    t: 0, stars, status: 'flying', minClearance: Infinity, done: false,
  };
  let pulsed = false;
  let portalCd = 0;

  function checkCollectibles(events) {
    (level.stars || []).forEach((s, i) => {
      if (!state.stars[i] && Math.hypot(s.x - state.x, s.y - state.y) < STAR_R) {
        state.stars[i] = true;
        events.push({ type: 'star', index: i, t: state.t });
      }
    });
    return Math.hypot(level.goal.x - state.x, level.goal.y - state.y) < level.goal.r;
  }

  function step() {
    if (state.done) return [];
    const events = [];
    const { t } = state;

    // --- gravity ---
    let ax = 0;
    let ay = 0;
    for (const b of bodies) {
      const p = objectPos(b, t);
      const dx = p.x - state.x;
      const dy = p.y - state.y;
      const r2 = dx * dx + dy * dy + EPS2;
      const s = (G * (b.mass ?? 1)) / (r2 * Math.sqrt(r2));
      ax += dx * s;
      ay += dy * s;
    }
    // --- integrate (semi-implicit Euler) ---
    state.vx += ax * DT;
    state.vy += ay * DT;
    const sp = Math.hypot(state.vx, state.vy);
    if (sp > MAX_SPEED) {
      state.vx = (state.vx / sp) * MAX_SPEED;
      state.vy = (state.vy / sp) * MAX_SPEED;
    }
    state.x += state.vx * DT;
    state.y += state.vy * DT;
    state.t += DT;
    if (portalCd > 0) portalCd -= DT;

    // --- stars + goal, checked BEFORE portals (a star at a portal mouth
    // must still count in the step the probe teleports) ---
    let inGoal = checkCollectibles(events);

    // --- portals (momentum preserved, teleport to partner) ---
    if (portalCd <= 0) {
      for (const p of level.portals || []) {
        const da = Math.hypot(p.a.x - state.x, p.a.y - state.y);
        const db = Math.hypot(p.b.x - state.x, p.b.y - state.y);
        const spd = Math.hypot(state.vx, state.vy) || 1;
        if (da < p.r) {
          state.x = p.b.x + (state.vx / spd) * (p.r + 4);
          state.y = p.b.y + (state.vy / spd) * (p.r + 4);
          portalCd = PORTAL_COOLDOWN;
          events.push({ type: 'portal', t: state.t });
          break;
        }
        if (db < p.r) {
          state.x = p.a.x + (state.vx / spd) * (p.r + 4);
          state.y = p.a.y + (state.vy / spd) * (p.r + 4);
          portalCd = PORTAL_COOLDOWN;
          events.push({ type: 'portal', t: state.t });
          break;
        }
      }
    }
    if (!inGoal) inGoal = checkCollectibles(events);

    if (inGoal) {
      state.status = 'goal';
      state.done = true;
      events.push({ type: 'goal', t: state.t });
      return events;
    }

    // --- hazards + clearance ---
    let crashed = null;
    for (const b of bodies) {
      const p = objectPos(b, state.t);
      const d = Math.hypot(p.x - state.x, p.y - state.y);
      const clearance = d - (b.r + PROBE_R);
      if (clearance < state.minClearance) state.minClearance = clearance;
      if (d < b.r + PROBE_R - 2) crashed = b.kill ? 'blackhole' : 'planet';
    }
    for (const a of level.asteroids || []) {
      const p = objectPos(a, state.t);
      const d = Math.hypot(p.x - state.x, p.y - state.y);
      const clearance = d - (a.r + PROBE_R);
      if (clearance < state.minClearance) state.minClearance = clearance;
      if (d < a.r + PROBE_R - 2) crashed = 'asteroid';
    }
    if (crashed) {
      state.status = 'crash';
      state.done = true;
      events.push({ type: 'crash', what: crashed, t: state.t });
      return events;
    }

    // --- out of bounds ---
    if (
      state.x < -BOUND_MARGIN || state.x > VW + BOUND_MARGIN ||
      state.y < -BOUND_MARGIN || state.y > VH + BOUND_MARGIN
    ) {
      state.status = 'lost';
      state.done = true;
      events.push({ type: 'lost', t: state.t });
      return events;
    }

    // --- timeout ---
    if (state.t >= MAX_FLIGHT_TIME) {
      state.status = 'timeout';
      state.done = true;
      events.push({ type: 'timeout', t: state.t });
      return events;
    }
    return events;
  }

  function pulse(x, y) {
    if (pulsed || state.done) return false;
    pulsed = true;
    const dx = x - state.x;
    const dy = y - state.y;
    const d = Math.hypot(dx, dy) || 1;
    state.vx += (dx / d) * PULSE_DV;
    state.vy += (dy / d) * PULSE_DV;
    return true;
  }

  return {
    state,
    step,
    pulse,
    get pulseUsed() { return pulsed; },
  };
}

/**
 * Simulate one shot to completion.
 * shot: { angleDeg, power } or { vx, vy }; optional shot.pulse = { t, x, y }
 *   (pulse: at sim time t, add PULSE_DV toward point (x,y) — one pulse only).
 * opts: { maxTime, sampleEvery } — sampleEvery = steps between recorded path points.
 * Returns { status, stars, time, events, path, minClearance, endX, endY }.
 */
export function simulateShot(level, shot, opts = {}) {
  const maxTime = opts.maxTime ?? MAX_FLIGHT_TIME;
  const sampleEvery = opts.sampleEvery ?? 6;
  const sim = createSim(level, shot);
  const events = [];
  const path = [];
  let step = 0;
  while (!sim.state.done && sim.state.t < maxTime) {
    if (shot.pulse && !sim.pulseUsed && sim.state.t >= shot.pulse.t) {
      sim.pulse(shot.pulse.x, shot.pulse.y);
      events.push({ type: 'pulse', t: sim.state.t });
    }
    if (step % sampleEvery === 0) path.push({ x: sim.state.x, y: sim.state.y });
    events.push(...sim.step());
    step++;
  }
  if (!sim.state.done) {
    sim.state.status = 'timeout';
    events.push({ type: 'timeout', t: sim.state.t });
  }
  return {
    status: sim.state.status,
    stars: sim.state.stars,
    time: sim.state.t,
    events,
    path,
    minClearance: isFinite(sim.state.minClearance) ? sim.state.minClearance : 999,
    endX: sim.state.x,
    endY: sim.state.y,
  };
}

// Preview points for the aim dotted line: same integrator, no pulse, 5 s max.
export function previewPath(level, angleDeg, power) {
  const r = simulateShot(level, { angleDeg, power }, { maxTime: 5, sampleEvery: 4 });
  return { points: r.path, status: r.status, stars: r.stars };
}
