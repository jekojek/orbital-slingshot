// levels.js — ORBITAL: 30 handcrafted levels, 5 worlds x 6.
// Coordinates in the virtual playfield 1280x720. See DESIGN.md §9 for format.
// Every level has a `solution` (found by tools/solve-levels.mjs, verified by
// test/verify-levels.mjs): ONE shot that collects every star and reaches the
// goal. Levels 1-7 solve without pulse; pulse may appear from level 8 on.

export const WORLD_NAMES = [
  'First Light',   // 1-6   slingshot basics
  'Heavy Hearts',  // 7-12  multi-well, strong gravity, black hole, pulse
  'Fold',          // 13-18 portals
  'Debris Field',  // 19-24 moving asteroids, moving planets
  'Deep Orbit',    // 25-30 everything combined, tight pars
];

export const LEVELS = [
  // ---- World 1: First Light ----
  {
    id: 1, world: 1, name: 'First Light', par: 1, shots: 3,
    probe: { x: 150, y: 580 },
    goal: { x: 1100, y: 470, r: 34 },
    stars: [{ x: 700, y: 420 }],
    wells: [{ x: 640, y: 540, r: 46, mass: 0.8 }],
    hint: 'Tarik ke belakang, lepas untuk meluncur.',
    solution: { angleDeg: 332.5, power: 0.595 },
  },
  {
    id: 2, world: 1, name: 'Arc', par: 1, shots: 3,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 455, y: 430 }, { x: 810, y: 435 }],
    wells: [{ x: 640, y: 360, r: 50, mass: 1.2 }],
    hint: 'Planet di tengah — lewati dari atas, biarkan gravitasi menarikmu turun.',
    solution: { angleDeg: 19, power: 0.86 },
  },
  {
    id: 3, world: 1, name: 'Long Way Round', par: 1, shots: 3,
    probe: { x: 150, y: 620 },
    goal: { x: 1130, y: 120, r: 34 },
    stars: [{ x: 430, y: 420 }, { x: 855, y: 205 }],
    wells: [{ x: 700, y: 400, r: 55, mass: 1.5 }],
    hint: 'Satu planet besar membengkokkan jalanmu ke tujuan.',
    solution: { angleDeg: 319.25, power: 0.95 },
  },
  {
    id: 4, world: 1, name: 'Slingshot', par: 2, shots: 4,
    probe: { x: 150, y: 150 },
    goal: { x: 1130, y: 590, r: 34 },
    stars: [{ x: 535, y: 255 }, { x: 820, y: 470 }],
    wells: [{ x: 480, y: 380, r: 48, mass: 1.2 }, { x: 820, y: 300, r: 48, mass: 1.2 }],
    hint: 'Dua planet, satu huruf S — rangkai lintasannya.',
    solution: { angleDeg: 4.25, power: 0.515 },
  },
  {
    id: 5, world: 1, name: 'Full Orbit', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1155, y: 305, r: 34 },
    stars: [{ x: 640, y: 175 }, { x: 980, y: 200 }],
    wells: [{ x: 640, y: 360, r: 70, mass: 2.0 }],
    hint: 'Raksasa di tengah — lewati mahkotanya, jangan sentuh permukaannya.',
    solution: { angleDeg: 324.75, power: 0.69 },
  },
  {
    id: 6, world: 1, name: 'Thread the Needle', par: 2, shots: 4,
    probe: { x: 150, y: 620 },
    goal: { x: 1100, y: 130, r: 34 },
    stars: [{ x: 420, y: 430 }, { x: 845, y: 180 }],
    wells: [{ x: 860, y: 400, r: 48, mass: 1.3 }],
    hint: 'Bintang kedua duduk tepat di atas planet — senggol dari samping.',
    solution: { angleDeg: 319, power: 0.6 },
  },

  // ---- World 2: Heavy Hearts ----
  {
    id: 7, world: 2, name: 'Heavyweight', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 400, y: 230 }, { x: 880, y: 480 }],
    wells: [{ x: 640, y: 360, r: 60, mass: 1.6 }],
    hint: 'Gravitasi kuat: tembak pelan, biarkan planet yang bekerja.',
    solution: { angleDeg: 59.5, power: 0.185 },
  },
  {
    id: 8, world: 2, name: 'Pulse Check', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1150, y: 360, r: 34 },
    stars: [{ x: 640, y: 210 }],
    wells: [{ x: 640, y: 360, r: 60, mass: 1.8 }],
    hint: 'BARU: klik saat terbang untuk 1x pulse — dorong probe ke arah klikmu.',
    solution: { angleDeg: 329.75, power: 0.69 },
  },
  {
    id: 9, world: 2, name: 'Triple Pull', par: 2, shots: 4,
    probe: { x: 150, y: 620 },
    goal: { x: 1130, y: 120, r: 34 },
    stars: [{ x: 400, y: 350 }, { x: 640, y: 550 }, { x: 900, y: 300 }],
    wells: [{ x: 420, y: 480, r: 45, mass: 1.2 }, { x: 860, y: 360, r: 45, mass: 1.2 }],
    hint: 'Tiga bintang, dua planet — satu tembakan bisa merangkai semuanya.',
    solution: { angleDeg: 245, power: 0.275, pulse: { t: 4.6, x: 935, y: 547 } },
  },
  {
    id: 10, world: 2, name: 'Event Horizon', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 640, y: 180 }, { x: 900, y: 520 }],
    wells: [{ x: 950, y: 180, r: 40, mass: 1.0 }],
    blackHoles: [{ x: 640, y: 360, r: 26, mass: 2.0 }],
    hint: 'Lubang hitam menarik segalanya — lewati dari jauh, jangan jatuh.',
    solution: { angleDeg: 299, power: 0.275, pulse: { t: 7, x: 455, y: 700 } },
  },
  {
    id: 11, world: 2, name: 'Crush', par: 2, shots: 4,
    probe: { x: 150, y: 600 },
    goal: { x: 1130, y: 140, r: 34 },
    stars: [{ x: 500, y: 300 }, { x: 850, y: 420 }],
    wells: [{ x: 640, y: 360, r: 65, mass: 2.4 }],
    blackHoles: [{ x: 1000, y: 300, r: 24, mass: 1.5 }],
    hint: 'Raksasa di kiri, lubang hitam di kanan — terbang di celahnya.',
    solution: { angleDeg: 292, power: 0.325, pulse: { t: 1.8, x: 1001, y: 253 } },
  },
  {
    id: 12, world: 2, name: 'Heavy Hearts', par: 2, shots: 4,
    probe: { x: 150, y: 560 },
    goal: { x: 1130, y: 160, r: 34 },
    stars: [{ x: 330, y: 230 }, { x: 710, y: 70 }, { x: 970, y: 105 }],
    wells: [{ x: 500, y: 360, r: 50, mass: 1.5 }, { x: 820, y: 360, r: 50, mass: 1.5 }],
    hint: 'Dua hati berat berdampingan — selip di antara mereka.',
    solution: { angleDeg: 282.25, power: 0.595 },
  },

  // ---- World 3: Fold (portals) ----
  {
    id: 13, world: 3, name: 'First Fold', par: 1, shots: 3,
    probe: { x: 150, y: 360 },
    goal: { x: 1150, y: 200, r: 34 },
    stars: [{ x: 1040, y: 230 }],
    // A wall across the middle: two giant planets + a black hole between
    // them. The direct route is blocked — every straight or arcing shot
    // crashes or is captured — so the ONLY reasonable route is through
    // the portal: shoot into mouth (a), come out of (b) past the wall.
    // (Grid-checked: 0 no-portal solutions at 1 deg / 0.025 power;
    // the wall's gravity even funnels near-misses into the portal mouth.)
    wells: [
      { x: 640, y: 220, r: 80, mass: 1.2 },
      { x: 640, y: 500, r: 80, mass: 1.2 },
    ],
    blackHoles: [{ x: 640, y: 360, r: 26, mass: 3.0 }],
    portals: [{ a: { x: 380, y: 360 }, b: { x: 900, y: 250 }, r: 30 }],
    hint: 'Tembok planet dan lubang hitam menghalangi jalan — lipat lewat portal ungu.',
    solution: { angleDeg: 352.5, power: 0.9625 },
  },
  {
    id: 14, world: 3, name: 'Fold Twice', par: 2, shots: 4,
    probe: { x: 150, y: 600 },
    goal: { x: 1130, y: 140, r: 34 },
    stars: [{ x: 640, y: 300 }, { x: 1000, y: 300 }],
    wells: [{ x: 800, y: 420, r: 45, mass: 1.2 }],
    portals: [{ a: { x: 400, y: 500 }, b: { x: 800, y: 250 }, r: 30 }],
    hint: 'Portal melompati planet — bintang kedua menunggu di ujung.',
    solution: { angleDeg: 337.75, power: 0.325 },
  },
  {
    id: 15, world: 3, name: 'Double Door', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 660, y: 180 }, { x: 660, y: 540 }],
    wells: [{ x: 640, y: 360, r: 50, mass: 1.5 }],
    portals: [
      { a: { x: 350, y: 360 }, b: { x: 640, y: 180 }, r: 28 },
      { a: { x: 930, y: 360 }, b: { x: 640, y: 540 }, r: 28 },
    ],
    hint: 'Dua pintu, dua bintang — satu tembakan, dua lompatan.',
    solution: { angleDeg: 222, power: 0.275 },
  },
  {
    id: 16, world: 3, name: 'Black Fold', par: 2, shots: 4,
    probe: { x: 150, y: 580 },
    goal: { x: 1130, y: 150, r: 34 },
    stars: [{ x: 640, y: 200 }, { x: 1000, y: 420 }],
    blackHoles: [{ x: 640, y: 360, r: 26, mass: 2.0 }],
    portals: [{ a: { x: 350, y: 480 }, b: { x: 950, y: 250 }, r: 30 }],
    hint: 'Lubang hitam di tengah jalan — lipat saja melewatinya.',
    solution: { angleDeg: 55.75, power: 0.15 },
  },
  {
    id: 17, world: 3, name: 'Folded Orbit', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 500, y: 200 }, { x: 780, y: 520 }],
    wells: [{ x: 640, y: 360, r: 50, mass: 1.5 }],
    portals: [{ a: { x: 420, y: 480 }, b: { x: 1000, y: 180 }, r: 30 }],
    hint: 'Planet membengkokkan, portal memotong — gabungkan keduanya.',
    solution: { angleDeg: 250.25, power: 0.325 },
  },
  {
    id: 18, world: 3, name: 'Pulse Fold', par: 2, shots: 4,
    probe: { x: 150, y: 620 },
    goal: { x: 1130, y: 120, r: 34 },
    stars: [{ x: 700, y: 300 }, { x: 1000, y: 300 }],
    wells: [{ x: 700, y: 480, r: 48, mass: 1.4 }],
    portals: [{ a: { x: 450, y: 450 }, b: { x: 900, y: 350 }, r: 30 }],
    hint: 'Keluar portal lalu pulse — dorongan kecil di saat yang tepat.',
    solution: { angleDeg: 299.75, power: 0.315 },
  },

  // ---- World 4: Debris Field ----
  {
    id: 19, world: 4, name: 'Debris', par: 1, shots: 3,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 640, y: 260 }],
    asteroids: [{ r: 18, path: [[640, 120], [640, 600]], speed: 170 }],
    hint: 'Asteroid melintas di jalurmu — atur power supaya waktunya pas.',
    solution: { angleDeg: 346, power: 0.1, pulse: { t: 5.2, x: 879, y: 362 } },
  },
  {
    id: 20, world: 4, name: 'Crossfire', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 480, y: 220 }, { x: 800, y: 500 }],
    wells: [{ x: 640, y: 360, r: 45, mass: 1.0 }],
    asteroids: [
      { r: 18, path: [[480, 120], [480, 600]], speed: 140 },
      { r: 18, path: [[800, 600], [800, 120]], speed: 180 },
    ],
    hint: 'Dua asteroid menyilang — selip di antara ritme mereka.',
    solution: { angleDeg: 317, power: 0.225, pulse: { t: 9.6, x: 756, y: 181 } },
  },
  {
    id: 21, world: 4, name: 'Moving Day', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1100, y: 210, r: 34 },
    stars: [{ x: 640, y: 360 }, { x: 950, y: 280 }],
    wells: [{ r: 55, mass: 1.2, path: [[400, 360], [880, 360]], speed: 80 }],
    hint: 'Planetnya bergerak di rel — bintang di tengah rel menunggu saat ia menjauh.',
    solution: { angleDeg: 25.75, power: 0.835 },
  },
  {
    id: 22, world: 4, name: 'Gauntlet', par: 2, shots: 4,
    probe: { x: 150, y: 600 },
    goal: { x: 1130, y: 520, r: 34 },
    stars: [{ x: 450, y: 350 }, { x: 850, y: 400 }],
    wells: [{ x: 640, y: 360, r: 50, mass: 1.4 }],
    asteroids: [
      { r: 16, path: [[480, 180], [480, 540]], speed: 160 },
      { r: 16, path: [[820, 540], [820, 180]], speed: 160 },
    ],
    hint: 'Planet di tengah, asteroid di kedua sisi — terbang tenang, jangan panik.',
    solution: { angleDeg: 309, power: 0.4, pulse: { t: 2, x: 1111, y: 299 } },
  },
  {
    id: 23, world: 4, name: 'Rail & Fold', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 640, y: 180 }, { x: 1000, y: 520 }],
    wells: [{ r: 48, mass: 1.4, path: [[640, 220], [640, 500]], speed: 100 }],
    portals: [{ a: { x: 380, y: 360 }, b: { x: 900, y: 360 }, r: 30 }],
    hint: 'Portal memotong rel planet — lompat saat planet sedang jauh.',
    solution: { angleDeg: 208, power: 0.2, pulse: { t: 11.6, x: 1010, y: 308 } },
  },
  {
    id: 24, world: 4, name: 'Storm', par: 2, shots: 4,
    probe: { x: 150, y: 180 },
    goal: { x: 1130, y: 560, r: 34 },
    stars: [{ x: 420, y: 450 }, { x: 700, y: 220 }, { x: 1000, y: 450 }],
    wells: [{ x: 640, y: 360, r: 52, mass: 1.6 }],
    blackHoles: [{ x: 1000, y: 200, r: 24, mass: 1.5 }],
    asteroids: [{ r: 16, path: [[500, 120], [500, 600]], speed: 170 }],
    hint: 'Badai penuh: planet, lubang hitam, asteroid — pulse siap menyelamatkanmu.',
    solution: { angleDeg: 78, power: 0.25, pulse: { t: 8.2, x: 366, y: 569 } },
  },

  // ---- World 5: Deep Orbit ----
  {
    id: 25, world: 5, name: 'Grand Tour', par: 2, shots: 4,
    probe: { x: 150, y: 600 },
    goal: { x: 1130, y: 140, r: 34 },
    stars: [{ x: 420, y: 320 }, { x: 700, y: 520 }, { x: 960, y: 280 }],
    wells: [{ x: 480, y: 430, r: 48, mass: 1.4 }, { x: 850, y: 350, r: 48, mass: 1.4 }],
    portals: [{ a: { x: 640, y: 180 }, b: { x: 1080, y: 420 }, r: 28 }],
    hint: 'Tur keliling: dua planet, satu portal, tiga bintang.',
    solution: { angleDeg: 227, power: 0.225 },
  },
  {
    id: 26, world: 5, name: 'Dark Fold', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 300, y: 230 }, { x: 1000, y: 480 }],
    blackHoles: [{ x: 640, y: 360, r: 26, mass: 2.0 }],
    portals: [{ a: { x: 380, y: 180 }, b: { x: 950, y: 520 }, r: 30 }],
    hint: 'Lubang hitam mengintai di balik portal — keluar dengan kecepatan penuh.',
    solution: { angleDeg: 275, power: 0.26 },
  },
  {
    id: 27, world: 5, name: 'Shattered', par: 2, shots: 4,
    probe: { x: 150, y: 620 },
    goal: { x: 1130, y: 120, r: 34 },
    stars: [{ x: 480, y: 300 }, { x: 880, y: 420 }],
    wells: [{ x: 640, y: 360, r: 50, mass: 1.5 }],
    blackHoles: [{ x: 1020, y: 280, r: 24, mass: 1.5 }],
    asteroids: [{ r: 16, path: [[760, 140], [760, 580]], speed: 150 }],
    hint: 'Semuanya sekaligus — tenang, satu tarikan, satu orbit.',
    solution: { angleDeg: 253.75, power: 0.16 },
  },
  {
    id: 28, world: 5, name: 'Triple Well', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 360, r: 34 },
    stars: [{ x: 380, y: 260 }, { x: 640, y: 460 }, { x: 900, y: 260 }],
    wells: [
      { x: 380, y: 360, r: 40, mass: 1.1 },
      { x: 640, y: 360, r: 40, mass: 1.1 },
      { x: 900, y: 360, r: 40, mass: 1.1 },
    ],
    hint: 'Tiga sumur segaris — slalom di antara mereka.',
    solution: { angleDeg: 52, power: 0.6, pulse: { t: 7.6, x: 493, y: 497 } },
  },
  {
    id: 29, world: 5, name: 'One Shot', par: 1, shots: 3,
    probe: { x: 150, y: 600 },
    goal: { x: 1130, y: 140, r: 34 },
    stars: [{ x: 440, y: 180 }, { x: 700, y: 200 }, { x: 950, y: 400 }],
    wells: [{ x: 640, y: 360, r: 55, mass: 1.8 }],
    blackHoles: [{ x: 950, y: 180, r: 24, mass: 1.5 }],
    portals: [{ a: { x: 850, y: 500 }, b: { x: 1100, y: 300 }, r: 28 }],
    hint: 'Par 1. Satu tarikan sempurna — planet, lubang hitam, dan portal.',
    solution: { angleDeg: 201.5, power: 0.25 },
  },
  {
    id: 30, world: 5, name: 'Deep Orbit', par: 2, shots: 4,
    probe: { x: 150, y: 360 },
    goal: { x: 1130, y: 260, r: 34 },
    stars: [{ x: 250, y: 470 }, { x: 700, y: 460 }, { x: 980, y: 240 }],
    wells: [{ x: 500, y: 360, r: 50, mass: 1.6 }, { x: 820, y: 360, r: 50, mass: 1.6 }],
    blackHoles: [{ x: 660, y: 360, r: 24, mass: 1.2 }],
    portals: [{ a: { x: 300, y: 560 }, b: { x: 700, y: 460 }, r: 28 }],
    asteroids: [{ r: 16, path: [[900, 140], [900, 580]], speed: 120 }],
    hint: 'Orbit terakhir: semua yang kau pelajari, dalam satu penerbangan.',
    solution: { angleDeg: 45.75, power: 0.585 },
  },
];

export function getLevel(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}
