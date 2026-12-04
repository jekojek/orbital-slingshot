// render.js — ORBITAL canvas drawing: background, world, probe, trail,
// preview, particles. No shadowBlur per frame: glow uses pre-rendered sprites
// and 'lighter' compositing. All art is procedural (no external assets).
import { VW, VH, objectPos } from './physics.js';
import { WORLD_NAMES } from './levels.js';

// Deterministic pseudo-random (LCG) so the starfield is stable per resize.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PLANET_COLORS = [
  ['#3ec6d8', '#1b6f8a'], // W1 teal
  ['#ff9a5c', '#c65a2e'], // W2 orange
  ['#b78cff', '#6a3fb5'], // W3 violet
  ['#c9a37a', '#7a5a3a'], // W4 dusty brown
  ['#7ef0c1', '#2e8a68'], // W5 mint
];

function makeGlowSprite(color, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color + '55');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function makePlanetSprite(r, c1, c2, seed) {
  const pad = Math.ceil(r * 0.9);
  const size = (r + pad) * 2;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  // atmosphere glow
  const glow = g.createRadialGradient(cx, cy, r * 0.7, cx, cy, r * 1.45);
  glow.addColorStop(0, c1 + '44');
  glow.addColorStop(1, c1 + '00');
  g.fillStyle = glow;
  g.fillRect(0, 0, size, size);
  // body
  const body = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  body.addColorStop(0, c1);
  body.addColorStop(0.55, c2);
  body.addColorStop(1, '#0a0d1a');
  g.fillStyle = body;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  // craters / bands (seeded, stable per planet)
  const rnd = lcg(seed);
  g.globalAlpha = 0.25;
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * r * 0.55;
    const cr = r * (0.12 + rnd() * 0.2);
    g.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000';
    g.beginPath();
    g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, cr, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // rim light (top-left)
  g.strokeStyle = c1 + 'aa';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, r - 1, Math.PI * 0.9, Math.PI * 1.7);
  g.stroke();
  return { canvas: c, pad };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.planetSprites = new Map();
    this.glowWhite = makeGlowSprite('#ffffff');
    this.glowGold = makeGlowSprite('#ffd76a');
    this.glowCyan = makeGlowSprite('#7ef0ff');
    this.glowViolet = makeGlowSprite('#b78cff');
    this.particles = [];
    this.trail = [];
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.w = 0;
    this.h = 0;
    this.time = 0;
  }

  resize(w, h, dpr = 1) {
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scale = Math.min(w / VW, h / VH);
    this.ox = (w - VW * this.scale) / 2;
    this.oy = (h - VH * this.scale) / 2;
    this.renderBackground();
  }

  renderBackground() {
    const bg = this.bg;
    bg.width = Math.max(2, Math.round(this.w));
    bg.height = Math.max(2, Math.round(this.h));
    const g = bg.getContext('2d');
    const rnd = lcg(1337);
    // deep space gradient
    const grad = g.createLinearGradient(0, 0, 0, bg.height);
    grad.addColorStop(0, '#070a18');
    grad.addColorStop(0.5, '#0a0f26');
    grad.addColorStop(1, '#120a24');
    g.fillStyle = grad;
    g.fillRect(0, 0, bg.width, bg.height);
    // nebula blobs
    const nebulae = [
      ['#2a1b5e', 0.22, 0.25, 0.55], ['#0e3a5c', 0.75, 0.15, 0.5],
      ['#5c1b3a', 0.6, 0.8, 0.5], ['#123f31', 0.15, 0.75, 0.45],
    ];
    for (const [color, fx, fy, fr] of nebulae) {
      const x = fx * bg.width;
      const y = fy * bg.height;
      const r = fr * Math.max(bg.width, bg.height) * 0.5;
      const ng = g.createRadialGradient(x, y, 0, x, y, r);
      ng.addColorStop(0, color + 'cc');
      ng.addColorStop(1, color + '00');
      g.fillStyle = ng;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // starfield, two layers
    for (let layer = 0; layer < 2; layer++) {
      const n = layer === 0 ? 160 : 70;
      for (let i = 0; i < n; i++) {
        const x = rnd() * bg.width;
        const y = rnd() * bg.height;
        const r = layer === 0 ? rnd() * 1.1 + 0.3 : rnd() * 1.8 + 0.8;
        const a = layer === 0 ? 0.35 + rnd() * 0.4 : 0.6 + rnd() * 0.4;
        g.globalAlpha = a;
        g.fillStyle = rnd() > 0.85 ? '#cfe4ff' : '#ffffff';
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    // vignette
    const v = g.createRadialGradient(
      bg.width / 2, bg.height / 2, Math.min(bg.width, bg.height) * 0.35,
      bg.width / 2, bg.height / 2, Math.max(bg.width, bg.height) * 0.75
    );
    v.addColorStop(0, '#00000000');
    v.addColorStop(1, '#00000066');
    g.fillStyle = v;
    g.fillRect(0, 0, bg.width, bg.height);
  }

  planetSprite(well, world) {
    const key = `${well.r}|${world}`;
    if (!this.planetSprites.has(key)) {
      const [c1, c2] = PLANET_COLORS[(world - 1) % PLANET_COLORS.length];
      this.planetSprites.set(key, makePlanetSprite(well.r, c1, c2, well.r * 7 + world * 13));
    }
    return this.planetSprites.get(key);
  }

  // Virtual -> screen coords (applies scale + centering + camera shake offset).
  toScreen(x, y, shakeX = 0, shakeY = 0) {
    return [this.ox + x * this.scale + shakeX, this.oy + y * this.scale + shakeY];
  }

  drawStarShape(g, x, y, r, rot) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  burst(x, y, color, n, speed, life = 0.7, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: life * (0.6 + Math.random() * 0.6), maxLife: life,
        size: size * (0.6 + Math.random() * 0.8), color,
      });
    }
  }

  ring(x, y, color, maxR = 60, life = 0.45) {
    this.particles.push({ x, y, ring: true, life, maxLife: life, maxR, color });
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      if (p.ring) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  draw(view) {
    const { ctx } = this;
    const {
      level, flightT, animT, probe, probeVisible, trail, preview, aiming, aimAngle, aimPower,
      dragFrom, dragTo, starsGot, pulseAvailable, shakeX, shakeY, juiceOff,
    } = view;
    // animT always advances (twinkle, swirl, pulse); flightT is the sim clock
    // (moving objects freeze at t=0 while aiming, so solutions stay exact).
    this.time = animT;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.drawImage(this.bg, 0, 0, this.w, this.h);

    const S = this.scale;
    const toS = (x, y) => this.toScreen(x, y, shakeX, shakeY);

    // --- dotted paths of moving objects (so the player can read the motion) ---
    ctx.save();
    for (const a of level.asteroids || []) {
      if (!a.path) continue;
      ctx.strokeStyle = '#ffffff22';
      ctx.setLineDash([2, 7]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      a.path.forEach(([px, py], i) => {
        const [sx, sy] = toS(px, py);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
    for (const w of level.wells || []) {
      if (!w.path) continue;
      ctx.strokeStyle = '#ffffff22';
      ctx.setLineDash([2, 7]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      w.path.forEach(([px, py], i) => {
        const [sx, sy] = toS(px, py);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
    ctx.restore();

    // --- goal ring ---
    {
      const [gx, gy] = toS(level.goal.x, level.goal.y);
      const gr = level.goal.r * S;
      const pulse = 1 + 0.06 * Math.sin(this.time * 3);
      ctx.save();
      ctx.strokeStyle = '#7ef0c1';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -this.time * 24;
      ctx.beginPath();
      ctx.arc(gx, gy, gr * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.35 + 0.1 * Math.sin(this.time * 3);
      ctx.fillStyle = '#7ef0c1';
      ctx.beginPath();
      ctx.arc(gx, gy, gr * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      const gs = gr * 4;
      ctx.drawImage(this.glowCyan, gx - gs / 2, gy - gs / 2, gs, gs);
      ctx.restore();
    }

    // --- portals ---
    for (const p of level.portals || []) {
      for (const end of [p.a, p.b]) {
        const [px, py] = toS(end.x, end.y);
        const pr = p.r * S;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55;
        const gs = pr * 4;
        ctx.drawImage(this.glowViolet, px - gs / 2, py - gs / 2, gs, gs);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = '#c9a7ff';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = this.time * 30;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#2a1650';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // --- wells (planets) ---
    for (const w of level.wells || []) {
      const pos = objectPos(w, flightT);
      const [px, py] = toS(pos.x, pos.y);
      const spr = this.planetSprite(w, level.world);
      const size = (w.r + spr.pad) * 2 * S;
      ctx.drawImage(spr.canvas, px - size / 2, py - size / 2, size, size);
    }

    // --- black holes ---
    for (const b of level.blackHoles || []) {
      const [px, py] = toS(b.x, b.y);
      const br = b.r * S;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7 + 0.2 * Math.sin(this.time * 5);
      const gs = br * 6;
      ctx.drawImage(this.glowViolet, px - gs / 2, py - gs / 2, gs, gs);
      ctx.restore();
      // accretion ring
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(this.time * 1.5);
      ctx.strokeStyle = '#e8d5ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, br * 1.9, br * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(px, py, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b78cff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, br, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- asteroids ---
    for (const a of level.asteroids || []) {
      const pos = objectPos(a, flightT);
      const [px, py] = toS(pos.x, pos.y);
      const ar = a.r * S;
      ctx.save();
      ctx.fillStyle = '#8a7a66';
      ctx.beginPath();
      ctx.arc(px, py, ar, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d5044';
      ctx.beginPath();
      ctx.arc(px - ar * 0.3, py - ar * 0.2, ar * 0.35, 0, Math.PI * 2);
      ctx.arc(px + ar * 0.35, py + ar * 0.3, ar * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9b8a3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, ar - 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- stars ---
    level.stars.forEach((s, i) => {
      const got = starsGot[i];
      const [sx, sy] = toS(s.x, s.y);
      const tw = 1 + 0.18 * Math.sin(this.time * 4 + i * 1.7);
      const r = 13 * S * tw;
      if (!got) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.75;
        const gs = r * 6;
        ctx.drawImage(this.glowGold, sx - gs / 2, sy - gs / 2, gs, gs);
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#ffd76a';
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 1.5;
        this.drawStarShape(ctx, sx, sy, r, this.time * 0.6 + i);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = '#ffd76a';
        ctx.lineWidth = 1.5;
        this.drawStarShape(ctx, sx, sy, r * 0.8, 0);
        ctx.stroke();
        ctx.restore();
      }
    });

    // --- launch pad ---
    {
      const [px, py] = toS(level.probe.x, level.probe.y);
      ctx.save();
      ctx.strokeStyle = '#ffffff44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 20 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff22';
      ctx.beginPath();
      ctx.arc(px, py, 20 * S, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- trail ---
    if (trail && trail.length > 1 && !juiceOff) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const f = i / trail.length;
        const [x1, y1] = toS(trail[i - 1].x, trail[i - 1].y);
        const [x2, y2] = toS(trail[i].x, trail[i].y);
        ctx.strokeStyle = `rgba(126, 240, 255, ${(f * 0.55).toFixed(3)})`;
        ctx.lineWidth = (1 + f * 4) * S;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- aim preview (dotted) ---
    if (aiming && preview && preview.points.length > 1) {
      ctx.save();
      for (let i = 0; i < preview.points.length; i++) {
        const pt = preview.points[i];
        const [sx, sy] = toS(pt.x, pt.y);
        const f = 1 - i / preview.points.length;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.25 + f * 0.65).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.5, 3.2 * S * f + 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // slingshot band: probe to drag point
      if (dragFrom && dragTo) {
        const [x1, y1] = toS(dragFrom.x, dragFrom.y);
        const [x2, y2] = toS(dragTo.x, dragTo.y);
        ctx.save();
        ctx.strokeStyle = '#ffffff88';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- probe ---
    if (probeVisible) {
      const [px, py] = toS(probe.x, probe.y);
      const pr = 9 * S;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.9;
      const gs = pr * 7;
      ctx.drawImage(this.glowCyan, px - gs / 2, py - gs / 2, gs, gs);
      ctx.restore();
      ctx.save();
      const body = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.35, pr * 0.1, px, py, pr);
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.5, '#9fe8ff');
      body.addColorStop(1, '#2a7ea8');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // aim arrow (keyboard aiming)
      if (aiming && aimAngle !== undefined && !dragFrom) {
        const a = (aimAngle * Math.PI) / 180;
        const len = (26 + aimPower * 30) * S;
        const ax = px + Math.cos(a) * len;
        const ay = py + Math.sin(a) * len;
        ctx.save();
        ctx.strokeStyle = '#ffffffcc';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * pr * 1.4, py + Math.sin(a) * pr * 1.4);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.5 * S, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // --- pulse hint ring (when pulse is available mid-flight) ---
    if (pulseAvailable && probeVisible && !aiming) {
      const [px, py] = toS(probe.x, probe.y);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 215, 106, ${0.35 + 0.25 * Math.sin(this.time * 6)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 22 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- particles ---
    if (this.particles.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
        const [px, py] = toS(p.x, p.y);
        const f = Math.max(0, p.life / p.maxLife);
        if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = f * 0.9;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(px, py, (1 - f) * p.maxR * S + 4, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = f;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.5, p.size * S * f), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

export { WORLD_NAMES };
