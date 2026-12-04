// main.js — ORBITAL game: loop, state machine, input, juice, save.
// Loads straight into Level 1 (no menu gate — the OpenGame bot playtest
// must be able to drag and play within 20 s of load).
import { LEVELS, getLevel } from './levels.js';
import { DT, createSim, previewPath, shotVelocity, MAX_DRAG, LAUNCH_K } from './physics.js';
import { Renderer } from './render.js';
import { audio } from './audio.js';
import { UI } from './ui.js';

const SAVE_KEY = 'orbital-save-v1';
const JUICE_KEY = 'orbital-juice-off';

const SAVE_DEFAULTS = { unlocked: 1, stars: {}, best: {}, lastLevel: 1, juiceOff: false };

// Every localStorage read is guarded: storage access itself can throw
// (blocked cookies / private mode), and a hand-edited or corrupt save
// must never produce NaN or unlock-all. Each field is validated
// individually; anything invalid falls back to the clean default.
function loadSave() {
  const fallback = { ...SAVE_DEFAULTS, stars: {}, best: {} };
  let raw;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return fallback;
  }
  let s;
  try {
    s = JSON.parse(raw || '{}');
  } catch {
    return fallback;
  }
  if (!s || typeof s !== 'object' || Array.isArray(s)) return fallback;
  const out = fallback;
  if (Number.isInteger(s.unlocked) && s.unlocked >= 1 && s.unlocked <= 30) out.unlocked = s.unlocked;
  if (Number.isInteger(s.lastLevel) && s.lastLevel >= 1 && s.lastLevel <= 30) out.lastLevel = s.lastLevel;
  if (s.stars && typeof s.stars === 'object' && !Array.isArray(s.stars)) {
    for (const [k, v] of Object.entries(s.stars)) {
      const id = Number(k);
      if (Number.isInteger(id) && id >= 1 && id <= 30 && Number.isInteger(v) && v >= 0 && v <= 3) {
        out.stars[id] = v;
      }
    }
  }
  if (s.best && typeof s.best === 'object' && !Array.isArray(s.best)) {
    for (const [k, v] of Object.entries(s.best)) {
      const id = Number(k);
      if (Number.isInteger(id) && id >= 1 && id <= 30 && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out.best[id] = v;
      }
    }
  }
  out.juiceOff = s.juiceOff === true;
  return out;
}

function storeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

function totalScore(save) {
  return Object.values(save.best).reduce((a, b) => a + b, 0);
}

const save = loadSave();
// Also honour the localStorage flag (used by the automated juice-OFF check).
const juiceOff = () => {
  if (window.JUICE_OFF === true || save.juiceOff) return true;
  try {
    const v = localStorage.getItem(JUICE_KEY);
    return v === 'true' || v === '1';
  } catch {
    return false;
  }
};

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);

const game = {
  level: null,
  mode: 'aim', // 'aim' | 'flying' | 'won-anim' | 'won' | 'failed' | 'paused'
  modeBeforePause: 'aim',
  sim: null,
  trail: [],
  starsGot: [],
  shotsLeft: 0,
  shotsUsed: 0,
  pulseUsed: false,
  drag: null, // {startX,startY,curX,curY} in virtual coords
  aimAngle: -22, // degrees; 0 = right, 90 = down (screen coords)
  aimPower: 0.6,
  keyboardAiming: false,
  trauma: 0,
  hitStopUntil: 0,
  slowMoUntil: 0,
  timeScale: 1,
  animT: 0,
  flightT: 0,
  probe: { x: 0, y: 0 },
  probeVisible: true,
  overlayOpen: false,
  firstLaunchDone: false,
  winShownAt: 0,
  kickX: 0,
  kickY: 0,
  pendingWin: null,
  portalsUsed: 0, // portal events this level attempt (debug/playtest hook)
  // Outcome of a finished flight (crash/lost/timeout) waiting out its
  // delay: { status, level, at }. Kept as STATE (not a setTimeout) so a
  // pause in the middle of the delay cannot swallow it — after resume the
  // frame loop still applies it. Never leave mode 'flying' with no sim.
  pendingOutcome: null,
};

const ui = new UI({
  onRetry: () => { audio.click(); loadLevel(game.level.id); },
  onPause: () => togglePause(),
  onMute: () => { audio.ensure(); audio.setMuted(!audio.isMuted()); ui.setMuteIcon(audio.isMuted()); },
  onToggleMute: () => { audio.ensure(); audio.setMuted(!audio.isMuted()); ui.setMuteIcon(audio.isMuted()); ui.showPause({ muted: audio.isMuted(), juiceOff: save.juiceOff }); },
  onToggleJuice: () => {
    save.juiceOff = !save.juiceOff;
    storeSave(save);
    ui.showPause({ muted: audio.isMuted(), juiceOff: save.juiceOff });
  },
  onNext: () => {
    audio.click();
    if (game.level.id >= 30) openLevelSelect();
    else loadLevel(game.level.id + 1);
  },
  onReplay: () => { audio.click(); loadLevel(game.level.id); },
  onLevels: () => openLevelSelect(),
  onResume: () => { audio.click(); closeOverlay(); },
  onHowTo: () => ui.showHowTo(),
  onCloseHowTo: () => { audio.click(); ui.showPause({ muted: audio.isMuted(), juiceOff: save.juiceOff }); },
  onSelectLevel: (id) => { audio.click(); loadLevel(id); },
});

function defaultAim(level) {
  const dx = level.goal.x - level.probe.x;
  const dy = level.goal.y - level.probe.y;
  game.aimAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  game.aimPower = 0.6;
}

function loadLevel(id) {
  const level = getLevel(id);
  game.level = level;
  game.mode = 'aim';
  game.sim = null;
  game.pendingOutcome = null;
  game.trail = [];
  game.starsGot = level.stars.map(() => false);
  game.shotsLeft = level.shots;
  game.shotsUsed = 0;
  game.pulseUsed = false;
  game.portalsUsed = 0;
  game.drag = null;
  game.keyboardAiming = false;
  game.trauma = 0;
  game.hitStopUntil = 0;
  game.timeScale = 1;
  game.flightT = 0;
  game.probe = { x: level.probe.x, y: level.probe.y };
  game.probeVisible = true;
  game.overlayOpen = false;
  game.firstLaunchDone = false;
  defaultAim(level);
  save.lastLevel = id;
  storeSave(save);
  audio.resetCombo();
  ui.hideOverlay();
  ui.updateHUD(hudState());
  ui.showBanner('ORBITAL', `Level ${level.id} — ${level.name} · ${level.hint}`, 3400);
  ui.setMuteIcon(audio.isMuted());
}

function hudState() {
  return {
    level: game.level,
    starsGot: game.starsGot,
    shotsLeft: game.shotsLeft,
    par: game.level.par,
    score: totalScore(save),
    pulseAvailable: game.level.id >= 8 && game.mode === 'flying',
    pulseUsed: game.pulseUsed,
  };
}

function openLevelSelect() {
  game.modeBeforePause = game.mode === 'paused' ? 'aim' : game.mode;
  game.mode = 'paused';
  game.overlayOpen = true;
  ui.showLevelSelect(save);
}

function closeOverlay() {
  ui.hideOverlay();
  game.overlayOpen = false;
  if (game.mode === 'paused') game.mode = game.modeBeforePause === 'paused' ? 'aim' : game.modeBeforePause;
}

function togglePause() {
  if (game.overlayOpen && game.mode === 'paused') { closeOverlay(); return; }
  if (game.mode === 'won' || game.mode === 'failed') return;
  audio.click();
  game.modeBeforePause = game.mode;
  game.mode = 'paused';
  game.overlayOpen = true;
  ui.showPause({ muted: audio.isMuted(), juiceOff: save.juiceOff });
}

// --- launching ---
function currentAim() {
  if (game.drag) {
    const dx = game.drag.curX - game.drag.startX;
    const dy = game.drag.curY - game.drag.startY;
    const len = Math.hypot(dx, dy);
    const power = Math.min(len, MAX_DRAG) / MAX_DRAG;
    // pull-back: launch is the OPPOSITE of the drag vector
    const angle = (Math.atan2(-dy, -dx) * 180) / Math.PI;
    return { angle, power, dragLen: len };
  }
  return { angle: game.aimAngle, power: game.aimPower, dragLen: 0 };
}

function launch(explicitAim) {
  if (game.mode !== 'aim' || game.shotsLeft <= 0) return;
  // NOTE: pointerup clears game.drag before calling launch(), so the drag
  // aim must be passed in explicitly — currentAim() only knows the drag
  // while it is still held (or the keyboard aim otherwise).
  const { angle, power } = explicitAim || currentAim();
  if (power < 0.03) return; // accidental tap, not a shot
  game.shotsUsed++;
  game.shotsLeft--;
  game.pulseUsed = false;
  game.mode = 'flying';
  game.drag = null;
  game.keyboardAiming = false;
  game.trail = [{ x: game.level.probe.x, y: game.level.probe.y }];
  game.sim = createSim(game.level, { angleDeg: angle, power });
  game.flightT = 0;
  audio.ensure();
  audio.launch();
  if (!juiceOff()) addTrauma(0.25);
  ui.hideBanner();
  game.firstLaunchDone = true;
  ui.updateHUD(hudState());
  // camera kick opposite the launch direction
  const v = shotVelocity(angle, power);
  const spd = Math.hypot(v.vx, v.vy) || 1;
  const kick = 6;
  game.kickX = (-v.vx / spd) * kick;
  game.kickY = (-v.vy / spd) * kick;
}

function endFlight(status) {
  const level = game.level;
  if (status === 'goal') {
    game.mode = 'won-anim';
    game.winShownAt = performance.now() + 900;
    if (!juiceOff()) {
      game.timeScale = 0.3;
      game.slowMoUntil = performance.now() + 600;
    }
    audio.win();
    renderer.burst(level.goal.x, level.goal.y, '#7ef0c1', 40, 260, 1.0, 4);
    renderer.burst(level.goal.x, level.goal.y, '#ffd76a', 25, 200, 0.9, 3);
    renderer.ring(level.goal.x, level.goal.y, '#7ef0c1', 120, 0.6);
    // rating + score
    const allStars = game.starsGot.every(Boolean);
    const rating = allStars && game.shotsUsed <= level.par ? 3 : allStars || game.shotsUsed <= level.par ? 2 : 1;
    const score = game.starsGot.filter(Boolean).length * 100 + game.shotsLeft * 150 + level.id * 50;
    if (!save.best[level.id] || score > save.best[level.id]) save.best[level.id] = score;
    if (!save.stars[level.id] || rating > save.stars[level.id]) save.stars[level.id] = rating;
    if (level.id < 30) save.unlocked = Math.max(save.unlocked, level.id + 1);
    storeSave(save);
    game.pendingWin = { rating, score };
    ui.updateHUD(hudState());
    return;
  }
  // crash / lost / timeout: shot spent, stars stay banked
  game.probeVisible = false;
  if (status === 'crash') {
    audio.crash();
    if (!juiceOff()) {
      renderer.burst(game.probe.x, game.probe.y, '#ff7a5c', 30, 300, 0.9, 4);
      renderer.burst(game.probe.x, game.probe.y, '#ffd76a', 15, 200, 0.7, 3);
      renderer.ring(game.probe.x, game.probe.y, '#ff7a5c', 80, 0.5);
      addTrauma(0.7);
      game.hitStopUntil = performance.now() + 120;
    }
  } else {
    audio.denied();
  }
  game.sim = null;
  // Do NOT use setTimeout here: if the player pauses during the delay,
  // a timer callback that bails on `mode !== 'flying'` would be lost
  // forever and the game would soft-lock in 'flying' with no sim.
  // The pending outcome lives on game state; the frame loop applies it
  // once its time comes, even if a pause happened in between.
  game.pendingOutcome = { status, level, at: performance.now() + (status === 'crash' ? 750 : 450) };
}

// Apply a delayed flight outcome (crash/lost/timeout) once its delay has
// elapsed: out of shots -> fail screen, otherwise back to aiming.
function applyFlightOutcome({ status, level }) {
  if (game.shotsLeft <= 0) {
    game.mode = 'failed';
    ui.showFail({ level });
  } else {
    game.mode = 'aim';
    game.trail = [];
    game.probe = { x: level.probe.x, y: level.probe.y };
    game.probeVisible = true;
    defaultAim(level);
    ui.updateHUD(hudState());
  }
}

function handleFlightEvent(ev) {
  const level = game.level;
  switch (ev.type) {
    case 'star': {
      game.starsGot[ev.index] = true;
      audio.collect();
      if (!juiceOff()) {
        const s = level.stars[ev.index];
        renderer.burst(s.x, s.y, '#ffd76a', 12, 180, 0.6, 3);
        renderer.ring(s.x, s.y, '#ffd76a', 50, 0.4);
        game.hitStopUntil = performance.now() + 50;
      }
      ui.updateHUD(hudState());
      break;
    }
    case 'portal': {
      game.portalsUsed++;
      audio.portal();
      if (!juiceOff()) {
        renderer.ring(game.probe.x, game.probe.y, '#b78cff', 70, 0.5);
        addTrauma(0.12);
      }
      break;
    }
    case 'goal':
      endFlight('goal');
      break;
    case 'crash':
      endFlight('crash');
      break;
    case 'lost':
    case 'timeout':
      endFlight(ev.type);
      break;
    default:
      break;
  }
}

function addTrauma(amount) {
  game.trauma = Math.min(1, game.trauma + amount);
}

// --- input ---
function toVirtual(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - renderer.ox) / renderer.scale,
    y: (clientY - rect.top - renderer.oy) / renderer.scale,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  // Left button only: a right/middle drag must not aim or launch, and a
  // right/middle click mid-flight must not pulse. (Touch/pen report 0.)
  if (e.button !== 0) return;
  audio.ensure();
  if (game.overlayOpen || game.mode === 'paused' || game.mode === 'won' || game.mode === 'failed') return;
  const p = toVirtual(e.clientX, e.clientY);
  if (game.mode === 'flying' && game.sim && !game.sim.done) {
    // pulse: one click mid-flight toward the click point (levels 8+)
    if (game.level.id >= 8 && !game.pulseUsed) {
      if (game.sim.pulse(p.x, p.y)) {
        game.pulseUsed = true;
        audio.pulse();
        if (!juiceOff()) {
          renderer.ring(game.probe.x, game.probe.y, '#ffd76a', 45, 0.4);
          renderer.burst(game.probe.x, game.probe.y, '#ffd76a', 8, 140, 0.4, 2);
        }
        ui.updateHUD(hudState());
      }
    }
    return;
  }
  if (game.mode === 'aim') {
    // Drag is measured from the pointerdown point, accumulated from pointer
    // deltas (not absolute position) so a pull-back can continue past the
    // window edge while pointer capture holds the drag.
    game.drag = { startX: p.x, startY: p.y, curX: p.x, curY: p.y, lastCX: e.clientX, lastCY: e.clientY };
    game.keyboardAiming = false;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!game.drag || game.mode !== 'aim') return;
  if ((e.buttons & 1) === 0) return; // primary (left) button no longer held
  game.drag.curX += (e.clientX - game.drag.lastCX) / renderer.scale;
  game.drag.curY += (e.clientY - game.drag.lastCY) / renderer.scale;
  game.drag.lastCX = e.clientX;
  game.drag.lastCY = e.clientY;
});

canvas.addEventListener('pointerup', (e) => {
  // Only a left-button release launches; releasing another button
  // mid-drag must neither launch nor cancel the left drag.
  if (e.button !== 0) return;
  if (!game.drag || game.mode !== 'aim') { game.drag = null; return; }
  game.drag.curX += (e.clientX - game.drag.lastCX) / renderer.scale;
  game.drag.curY += (e.clientY - game.drag.lastCY) / renderer.scale;
  const aim = currentAim(); // capture the drag aim BEFORE clearing the drag
  const len = Math.hypot(game.drag.curX - game.drag.startX, game.drag.curY - game.drag.startY);
  game.drag = null;
  if (len > 14) launch(aim);
});

canvas.addEventListener('pointercancel', () => { game.drag = null; });

// No context menu over the playfield: a right-click must be a no-op,
// not a menu popping up over the game.
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  if (k === 'Escape' || k === 'p' || k === 'P') {
    if (game.mode === 'won' || game.mode === 'failed') return;
    togglePause();
    return;
  }
  if (game.overlayOpen || game.mode !== 'aim') {
    if ((k === 'r' || k === 'R') && !game.overlayOpen) loadLevel(game.level.id);
    return;
  }
  switch (k) {
    case 'ArrowLeft': // CCW: angle decreases (screen coords, y down)
      game.aimAngle -= 3;
      game.keyboardAiming = true;
      e.preventDefault();
      break;
    case 'ArrowRight': // CW
      game.aimAngle += 3;
      game.keyboardAiming = true;
      e.preventDefault();
      break;
    case 'ArrowUp':
      game.aimPower = Math.min(1, game.aimPower + 0.05);
      game.keyboardAiming = true;
      e.preventDefault();
      break;
    case 'ArrowDown':
      game.aimPower = Math.max(0.05, game.aimPower - 0.05);
      game.keyboardAiming = true;
      e.preventDefault();
      break;
    case ' ':
    case 'Enter':
      e.preventDefault();
      launch();
      break;
    case 'r':
    case 'R':
      loadLevel(game.level.id);
      break;
    case 'm':
    case 'M':
      audio.ensure();
      audio.setMuted(!audio.isMuted());
      ui.setMuteIcon(audio.isMuted());
      break;
    default:
      break;
  }
});

// --- resize ---
function resize() {
  renderer.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio || 1, 2));
}
window.addEventListener('resize', resize);
resize();

// --- main loop ---
let lastT = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;

  // slow-mo expiry (real time)
  if (game.timeScale !== 1 && now > game.slowMoUntil) game.timeScale = 1;

  // hit-stop freezes the sim briefly (real-time timer, juice only)
  const hitStop = !juiceOff() && now < game.hitStopUntil;
  const paused = game.mode === 'paused' || game.overlayOpen;

  if (!paused && !hitStop) {
    const dt = dtReal * game.timeScale;
    game.animT += dt;
    // decay shake
    if (game.trauma > 0) game.trauma = Math.max(0, game.trauma - dt * 1.2);
    // fixed-timestep flight simulation
    if (game.mode === 'flying' && game.sim && !game.sim.done) {
      acc += dt;
      let guard = 0;
      while (acc >= DT && guard < 40) {
        acc -= DT;
        guard++;
        const events = game.sim.step();
        game.flightT = game.sim.state.t;
        game.probe = { x: game.sim.state.x, y: game.sim.state.y };
        game.trail.push({ x: game.probe.x, y: game.probe.y });
        if (game.trail.length > 300) game.trail.shift();
        for (const ev of events) handleFlightEvent(ev);
        if (!game.sim || game.sim.done) break;
      }
      if (guard >= 40) acc = 0;
    }
    renderer.updateParticles(dt);
  }

  // Delayed flight outcome: applied from game state (not a timer), so a
  // pause during the delay only postpones it — it can never be lost.
  if (!paused && game.mode === 'flying' && game.pendingOutcome && now >= game.pendingOutcome.at) {
    const po = game.pendingOutcome;
    game.pendingOutcome = null;
    applyFlightOutcome(po);
  }

  // win overlay after the slow-mo moment
  if (game.mode === 'won-anim' && now >= game.winShownAt) {
    game.mode = 'won';
    game.overlayOpen = true;
    const w = game.pendingWin;
    ui.showWin({
      level: game.level,
      rating: w.rating,
      stars: game.starsGot.filter(Boolean).length,
      shotsUsed: game.shotsUsed,
      score: w.score,
      totalScore: totalScore(save),
    });
  }

  // camera shake (trauma^2, visual only) + launch kick decay
  let shakeX = 0;
  let shakeY = 0;
  if (!juiceOff() && game.trauma > 0) {
    const s = game.trauma * game.trauma * 14;
    shakeX = (Math.random() * 2 - 1) * s;
    shakeY = (Math.random() * 2 - 1) * s;
  }
  if (game.kickX || game.kickY) {
    shakeX += game.kickX;
    shakeY += game.kickY;
    game.kickX *= 0.85;
    game.kickY *= 0.85;
    if (Math.abs(game.kickX) < 0.2) { game.kickX = 0; game.kickY = 0; }
  }

  // aim preview
  const aiming = game.mode === 'aim' && (game.drag || game.keyboardAiming);
  let preview = null;
  let dragFrom = null;
  let dragTo = null;
  if (aiming) {
    const { angle, power } = currentAim();
    preview = previewPath(game.level, angle, power);
    if (game.drag) {
      // slingshot band: from the probe, stretched along the pull-back vector
      // (reads correctly wherever the drag started, not just at the probe)
      dragFrom = { x: game.level.probe.x, y: game.level.probe.y };
      dragTo = {
        x: game.level.probe.x + (game.drag.curX - game.drag.startX),
        y: game.level.probe.y + (game.drag.curY - game.drag.startY),
      };
    }
  }

  renderer.draw({
    level: game.level,
    flightT: game.flightT,
    animT: game.animT,
    probe: game.probe,
    probeVisible: game.probeVisible,
    trail: game.trail,
    preview,
    aiming,
    aimAngle: game.aimAngle,
    aimPower: game.aimPower,
    dragFrom,
    dragTo,
    starsGot: game.starsGot,
    pulseAvailable: game.level.id >= 8 && game.mode === 'flying' && !game.pulseUsed,
    shakeX,
    shakeY,
    juiceOff: juiceOff(),
  });
}

// boot: ALWAYS Level 1 (DESIGN.md §5) — a fresh bot playtest must land on
// Level 1, and a returning player picks up from level select in one click.
// Progress (unlocks/stars) is still saved and shown in level select.
loadLevel(1);
requestAnimationFrame(frame);

// Read-only debug handle for automated playtests (harmless in production).
window.__orbital = { game, save, loadLevel, LEVELS, launch, currentAim };
