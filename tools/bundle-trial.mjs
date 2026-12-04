// tools/bundle-trial.mjs — mechanical single-file bundle of ORBITAL for the trial page.
// Strips ES-module import/export syntax and concatenates in dependency order.
// NO game logic is changed: the output must behave byte-identically to the
// multi-file build. Run from the repo root: node tools/bundle-trial.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = ['src/physics.js', 'src/levels.js', 'src/audio.js', 'src/render.js', 'src/ui.js', 'src/main.js'];

function stripModuleSyntax(src, file) {
  const lines = src.split('\n');
  const out = [];
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('import ') && t.includes(' from ')) continue; // drop import lines
    if (/^export\s*\{[^}]*\};?\s*$/.test(t)) continue; // drop `export { X };` (re-export)
    const m = line.match(/^(\s*)export\s+(const|let|var|function|class|async function)\s/);
    if (m) { out.push(line.replace(/^(\s*)export\s+/, '$1')); continue; }
    if (/^export\s+default\s/.test(t)) throw new Error(`${file}: unexpected export default: ${line}`);
    out.push(line);
  }
  return out.join('\n');
}

const seen = new Map(); // top-level name -> file
const parts = [];
for (const f of ORDER) {
  const src = readFileSync(join(ROOT, f), 'utf8');
  if (/^import /m.test(src)) {
    // imports must all be gone after stripping; verify no relative import remains
  }
  const stripped = stripModuleSyntax(src, f);
  if (/^\s*import\s/m.test(stripped) || /^\s*export\s/m.test(stripped)) {
    throw new Error(`${f}: leftover import/export after stripping`);
  }
  for (const m of stripped.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    const name = m[1];
    if (seen.has(name)) throw new Error(`top-level name collision: ${name} in ${seen.get(name)} and ${f}`);
    seen.set(name, f);
  }
  parts.push(`\n// ===== ${f} (bundled, module syntax stripped) =====\n${stripped}`);
}

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const tag = '<script type="module" src="src/main.js"></script>';
if (!html.includes(tag)) throw new Error('index.html: expected module script tag not found');
const bundle = `'use strict';\n// ORBITAL — single-file trial bundle. Exact v1 code (commit 33b4111),\n// mechanically concatenated from src/*.js; no game logic changed.\n${parts.join('\n')}`;
const outHtml = html.replace(tag, `<script>\n${bundle}\n</script>`);

mkdirSync(join(ROOT, '..', 'trial'), { recursive: true });
const outPath = join(ROOT, '..', 'trial', 'orbital-trial.html');
writeFileSync(outPath, outHtml);
console.log(`wrote ${outPath} (${outHtml.length} bytes)`);
