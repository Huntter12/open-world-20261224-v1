// Sunfall Vale — Lantern Courier (make.fun entry program, Node 22).
//
// The game itself lives in game/ as plain static files a desktop browser
// loads offline: game/index.html plus three ES modules, no library and no
// network request. This program hands the entry in: it copies game/ and
// screenshots/ beside this file into the output directory and writes
// dossier.json with the vendored make.fun library, under the scorer's caps.
//
// The output directory itself is never deleted — in the grader it is a
// root-owned mount point — only its contents are cleaned, and every copied
// file is made world-readable so the scorer can read it back.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally by serving game/ with any static file server.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clean only the contents of the output directory, never the directory.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Make the hand-in readable by whoever scores it, whatever uid ran us.
function makeReadable(path: string): void {
  const st = statSync(path);
  chmodSync(path, st.isDirectory() ? 0o755 : 0o644);
  if (st.isDirectory()) {
    for (const entry of readdirSync(path)) makeReadable(join(path, entry));
  }
}
makeReadable(join(out, 'game'));
makeReadable(join(out, 'screenshots'));

// The scorer's own caps: refuse locally what the scorer would refuse, with a
// measured reason, instead of handing in an entry that cannot be judged.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    entries++;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = countTree(path);
      entries += sub.entries;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      bytes += statSync(path).size;
    }
  }
  return { entries, bytes };
}

const problems: string[] = [];
const gameTree = countTree(join(out, 'game'));
if (gameTree.entries > (caps.game_max_files ?? Infinity)) {
  problems.push(`game/ has ${gameTree.entries} files and directories (max ${caps.game_max_files})`);
}
if (gameTree.bytes > (caps.game_max_bytes ?? Infinity)) {
  problems.push(`game/ files come to ${gameTree.bytes} bytes (max ${caps.game_max_bytes})`);
}
if (!existsSync(join(out, 'game', 'index.html'))) {
  problems.push('game/index.html is missing');
}
const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
if (shots.length === 0) problems.push('screenshots/ holds no image');
if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4): ${shots.join(', ')}`);
for (const name of shots) {
  const bytes = statSync(join(out, 'screenshots', name)).size;
  if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
  if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG name`);
}

if (problems.length > 0) {
  console.error(`main.ts: entry would be refused (${problems.length} reason${problems.length === 1 ? '' : 's'}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    chmodSync(join(out, 'dossier.json'), 0o644);
    console.log(`Sunfall Vale handed in: game/ (${gameTree.entries} entries, ${gameTree.bytes} bytes), ${shots.length} screenshots, dossier.json written.`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
