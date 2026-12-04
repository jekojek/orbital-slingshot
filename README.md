# ORBITAL

A gravity-slingshot puzzle game — built for **OpenGame Game Jam #1** ($100,000 prize pool).

Drag, aim, release. Bend your probe's path around planets, black holes and
portals. Collect every star, then dive into the goal ring. One shot, three
stars, thirty handcrafted orbits.

## Play

- **Drag** (pull back, like a slingshot) to aim — a dotted preview shows your
  exact flight path. **Release** to launch.
- **Click mid-flight** for one pulse boost toward the click (from World 2).
- **Arrow keys** adjust aim/power, **Space** launches. **R** retries,
  **M** mutes, **Esc** pauses.
- Finish a level by reaching the goal ring. Collect all stars and beat par
  for 3 stars.

## Tech

Plain HTML5 + Canvas 2D, vanilla JavaScript. No engine, no dependencies,
no external assets, no network requests. Procedural WebAudio sound.
Deterministic fixed-timestep physics (1/120 s) — every level ships with a
verified solution shot (see `test/verify-levels.mjs`).

## Structure

- `index.html` — entry point (root, as OpenGame requires)
- `src/main.js` — game loop & state machine
- `src/physics.js` — gravity simulation (pure, testable in Node)
- `src/levels.js` — 30 handcrafted levels + verified solutions
- `src/render.js` — canvas drawing, background, particles
- `src/audio.js` — procedural WebAudio SFX & ambience
- `src/ui.js` — HUD & screens
- `opengame.json` — OpenGame metadata
- `test/verify-levels.mjs` — automated solvability check (Node)

## Jam

- OpenGame Game Jam #1 — entries close **18 December 2026, 11:59 pm PT**.
- Genre: Puzzle & casual. Solo entry. Game created during the jam
  (December 2026); see git history for development evidence.

## License

MIT — see `LICENSE`.
