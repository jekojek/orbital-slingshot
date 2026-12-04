// ui.js — ORBITAL DOM interface: HUD, banner, pause menu, level select,
// win/fail screens, how-to. All buttons are mouse-clickable; no action is
// keyboard-only. The game (main.js) owns state; this module owns DOM.

import { LEVELS, WORLD_NAMES } from './levels.js';

export class UI {
  constructor(callbacks) {
    this.cb = callbacks; // {onRetry,onPause,onMute,onNext,onReplay,onLevels,onResume,onHowTo,onCloseHowTo,onSelectLevel,onToggleJuice,onToggleMute}
    this.el = {};
    for (const id of [
      'hud', 'hud-level', 'hud-world', 'hud-stars', 'hud-shots', 'hud-par',
      'hud-score', 'btn-retry', 'btn-pause', 'btn-mute', 'banner', 'banner-title',
      'banner-sub', 'overlay', 'overlay-card', 'level-grid', 'pulse-ind',
    ]) {
      this.el[id] = document.getElementById(id);
    }
    this.bindButtons();
    this.scoreShown = 0;
    this.scoreTimer = null;
  }

  bindButtons() {
    const on = (id, fn) => {
      const b = this.el[id] || document.getElementById(id);
      if (b) b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    };
    on('btn-retry', () => this.cb.onRetry());
    on('btn-pause', () => this.cb.onPause());
    on('btn-mute', () => this.cb.onMute());
  }

  setMuteIcon(muted) {
    if (this.el['btn-mute']) this.el['btn-mute'].textContent = muted ? '🔇' : '🔊';
  }

  showBanner(title, sub, fadeAfterMs = 2600) {
    const b = this.el.banner;
    this.el['banner-title'].textContent = title;
    this.el['banner-sub'].textContent = sub;
    b.classList.remove('hidden', 'fade');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => b.classList.add('fade'), fadeAfterMs);
  }

  hideBanner() {
    this.el.banner.classList.add('fade');
  }

  updateHUD({ level, starsGot, shotsLeft, par, score, pulseAvailable, pulseUsed }) {
    this.el['hud-level'].textContent = `Level ${level.id} — ${level.name}`;
    this.el['hud-world'].textContent = `World ${level.world} · ${WORLD_NAMES[level.world - 1]}`;
    // stars collected this attempt
    this.el['hud-stars'].innerHTML = level.stars
      .map((_, i) => `<span class="hud-star ${starsGot[i] ? 'got' : ''}">★</span>`)
      .join('');
    // shots left as dots
    this.el['hud-shots'].innerHTML = Array.from({ length: level.shots }, (_, i) =>
      `<span class="shot-dot ${i < shotsLeft ? 'left' : 'used'}"></span>`).join('');
    this.el['hud-par'].textContent = `Par ${par}`;
    this.el['hud-score'].textContent = `Score ${score}`;
    const pi = this.el['pulse-ind'];
    if (level.id >= 8) {
      pi.classList.remove('hidden');
      pi.textContent = pulseAvailable && !pulseUsed ? '⚡ PULSE: klik saat terbang' : '⚡ pulse dipakai';
      pi.classList.toggle('used', !pulseAvailable || pulseUsed);
    } else {
      pi.classList.add('hidden');
    }
  }

  // --- overlays ---
  showOverlay(html) {
    this.el['overlay-card'].innerHTML = html;
    this.el.overlay.classList.remove('hidden');
    this.wireOverlayButtons();
  }

  hideOverlay() {
    this.el.overlay.classList.add('hidden');
  }

  wireOverlayButtons() {
    const card = this.el['overlay-card'];
    const bind = (sel, fn) => {
      const b = card.querySelector(sel);
      if (b) b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    };
    bind('[data-act="resume"]', () => this.cb.onResume());
    bind('[data-act="retry"]', () => this.cb.onRetry());
    bind('[data-act="next"]', () => this.cb.onNext());
    bind('[data-act="replay"]', () => this.cb.onReplay());
    bind('[data-act="levels"]', () => this.cb.onLevels());
    bind('[data-act="howto"]', () => this.cb.onHowTo());
    bind('[data-act="mute"]', () => this.cb.onToggleMute());
    bind('[data-act="juice"]', () => this.cb.onToggleJuice());
    bind('[data-act="close-howto"]', () => this.cb.onCloseHowTo());
    card.querySelectorAll('[data-level]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(b.dataset.level);
        if (!b.classList.contains('locked')) this.cb.onSelectLevel(id);
      });
    });
  }

  showPause({ muted, juiceOff }) {
    this.showOverlay(`
      <h2>⏸ Paused</h2>
      <p class="sub">ORBITAL — gravity slingshot puzzle</p>
      <div class="btn-col">
        <button class="btn primary" data-act="resume">▶ Lanjutkan</button>
        <button class="btn" data-act="levels">▦ Pilih Level</button>
        <button class="btn" data-act="howto">? Cara Main</button>
        <button class="btn" data-act="mute">${muted ? '🔇 Suara: Mati' : '🔊 Suara: Hidup'}</button>
        <button class="btn" data-act="juice">${juiceOff ? '✨ Efek: Minimal' : '✨ Efek: Penuh'}</button>
      </div>
      <p class="keys">Drag = bidik &amp; luncurkan · Klik saat terbang = pulse · ← → sudut · ↑ ↓ power · Spasi = luncurkan · R = ulangi · M = suara · Esc = jeda</p>
    `);
  }

  showHowTo() {
    this.showOverlay(`
      <h2>Cara Main</h2>
      <div class="howto">
        <p>🎯 <b>Seret mouse ke belakang</b> (seperti ketapel) — garis titik-titik menunjukkan lintasanmu. <b>Lepas</b> untuk meluncurkan probe.</p>
        <p>🪐 Gravitasi planet membengkokkan lintasan. Kumpulkan <b>semua bintang</b>, lalu masuk ke <b>cincin hijau</b> tujuan.</p>
        <p>⚡ Dari Level 8: <b>klik saat terbang</b> untuk 1× pulse — dorongan ke arah klikmu. 🕳️ Lubang hitam mematikan. 🌀 Portal memindahkanmu sekejap.</p>
        <p>⭐ Selesaikan di bawah par dengan semua bintang untuk 3 bintang. Tembakanmu terbatas — setiap tembakan memakai 1 shot.</p>
      </div>
      <div class="btn-col"><button class="btn primary" data-act="close-howto">Mengerti, main!</button></div>
    `);
  }

  showLevelSelect(save) {
    const cards = LEVELS.map((l) => {
      const locked = l.id > save.unlocked;
      const stars = save.stars[l.id] || 0;
      const starRow = [1, 2, 3].map((i) =>
        `<span class="mini-star ${i <= stars ? 'got' : ''}">★</span>`).join('');
      return `<button class="lvl ${locked ? 'locked' : ''}" data-level="${l.id}">
        <span class="lvl-num">${l.id}</span>
        <span class="lvl-name">${l.name}</span>
        <span class="lvl-stars">${locked ? '🔒' : starRow}</span>
      </button>`;
    }).join('');
    this.showOverlay(`
      <h2>Pilih Level</h2>
      <p class="sub">World 1–5 · ${WORLD_NAMES.join(' · ')}</p>
      <div class="lvl-grid">${cards}</div>
      <div class="btn-col"><button class="btn" data-act="resume">✕ Tutup</button></div>
    `);
  }

  showWin({ level, rating, stars, shotsUsed, score, totalScore }) {
    const starHtml = [1, 2, 3].map((i) =>
      `<span class="big-star ${i <= rating ? 'got' : ''}" style="animation-delay:${0.15 + i * 0.18}s">★</span>`).join('');
    this.showOverlay(`
      <h2>Level ${level.id} Selesai! 🎉</h2>
      <div class="big-stars">${starHtml}</div>
      <p class="sub">${level.name} · ${stars}/${level.stars.length} bintang · ${shotsUsed} tembakan (par ${level.par})</p>
      <p class="score-line">Skor level: <b id="win-score">0</b> &nbsp;·&nbsp; Total: <b>${totalScore}</b></p>
      <div class="btn-col">
        <button class="btn primary" data-act="next">${level.id < 30 ? '➜ Level Berikutnya' : '🏆 Selesai Semua!'}</button>
        <button class="btn" data-act="replay">↻ Ulangi Level</button>
        <button class="btn" data-act="levels">▦ Pilih Level</button>
      </div>
    `);
    // count-up animation for the level score
    const el = document.getElementById('win-score');
    if (el) {
      clearInterval(this.scoreTimer);
      const target = score;
      const dur = 500;
      const t0 = performance.now();
      this.scoreTimer = setInterval(() => {
        const f = Math.min(1, (performance.now() - t0) / dur);
        const eased = 1 - Math.pow(1 - f, 3);
        el.textContent = Math.round(target * eased);
        if (f >= 1) clearInterval(this.scoreTimer);
      }, 30);
    }
  }

  showFail({ level }) {
    this.showOverlay(`
      <h2>Tembakan Habis 😢</h2>
      <p class="sub">${level.name} — ${level.hint}</p>
      <div class="btn-col">
        <button class="btn primary" data-act="retry">↻ Coba Lagi</button>
        <button class="btn" data-act="levels">▦ Pilih Level</button>
      </div>
    `);
  }
}
