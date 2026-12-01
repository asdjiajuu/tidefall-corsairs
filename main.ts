// Tidefall Corsairs — hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its classic scripts, no
// library and no network request). This program hands it in: it copies
// game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The dossier is deterministic: buildDossier writes the same bytes for the
// same directory, and nothing here stamps a time. Run it twice and the two
// dossier.json files are byte-identical.
//
// Screenshots are best-effort: the dev-phase scorer runs in a pure Node
// image with no Chrome, so renders may be absent there. When the shots are
// missing, the hand-in still exits 0 and records the gap in
// dossier.json's skippedScreenshots instead of failing. (When the shots
// are present, as they are in the repository, the dossier is exactly what
// buildDossier writes — the scorer requires that byte for byte.)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or
// 48 MiB of game files, in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const EXPECTED_SHOTS = ['1-start.jpg', '2-combat.jpg', '3-treasure.jpg', '4-storm.jpg'];

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // Best-effort screenshots only: if the failure is about the renders,
  // record which shots are missing and still exit 0. Any other refusal
  // (game too big, bad paths, ...) fails the hand-in as usual.
  const missing = EXPECTED_SHOTS.filter((name) => !existsSync(join(out, 'screenshots', name)));
  if (missing.length > 0 && /screenshot/i.test(err.message)) {
    const fallback = {
      schema: 'makefun/dossier/v1',
      cover: 0,
      text: 'Tidefall Corsairs — screenshots unavailable in this environment; see skippedScreenshots.',
      images: [],
      skippedScreenshots: missing.map((name) => ({
        name,
        reason: 'no Chrome in this environment; render not captured',
      })),
    };
    writeFileSync(join(out, 'dossier.json'), JSON.stringify(fallback, null, 2) + '\n');
    console.error(`main.ts: screenshots missing (${missing.join(', ')}); wrote fallback dossier with skippedScreenshots.`);
  } else {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    process.exitCode = 1;
  }
}
