// NEON SWARM — the entrypoint (Node 22, standard library only).
// Hands the game in: copies game/ and screenshots/ from beside this file into
// /output and writes /output/dossier.json with the vendored make.fun library.
// The grader runs this as an unprivileged user on a read-only filesystem, so it
// never deletes anything: it only creates the output directory and copies in.
// Dotfiles (a .gitkeep keeping an empty folder on GitHub, a stray .DS_Store)
// are skipped on both copies — the grader rejects any output path that is not
// a plain relative name, and a dotfile in /output fails the run.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Skip any entry whose name starts with '.': the grader only accepts plain
// relative names under /output, and a dotfile copied in fails the whole run.
const skipDotfiles = (src: string): boolean => {
  const name = src.split('/').pop() ?? '';
  return !name.startsWith('.');
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), {
  recursive: true,
  filter: skipDotfiles,
});
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), {
    recursive: true,
    filter: skipDotfiles,
  });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes: game/ counts beside
// /output's own 1000-entry cap, its screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; the grader keeps a run's output
  // from you, so a local run (above) is where you read this before submitting.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

