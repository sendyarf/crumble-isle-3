// GLITCH ISLES — the make.fun hand-in (Node 22, standard library only).
//
// The game is the static game/ folder: index.html plus ES modules and one vendored three.js build,
// with no build step and no network request. This program copies game/ and screenshots/ beside it
// into the output folder and writes dossier.json, the source summary the judge reads, using the
// kit's unchanged vendor/makefun-game.ts library.
//
// Serve the game locally with `node serve.ts` (http://localhost:8080).
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));
const outputRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameRoot = join(repositoryRoot, 'game');
const screenshotRoot = join(repositoryRoot, 'screenshots');

if (!existsSync(join(gameRoot, 'index.html'))) {
  throw new Error('game/index.html is missing: Glitch Isles has nothing to hand in.');
}

mkdirSync(outputRoot, { recursive: true });
cpSync(gameRoot, join(outputRoot, 'game'), { recursive: true });
mkdirSync(join(outputRoot, 'screenshots'), { recursive: true });
if (existsSync(screenshotRoot)) {
  cpSync(screenshotRoot, join(outputRoot, 'screenshots'), { recursive: true });
}

// Keep the dossier inside the same caps the sealed scorer enforces.
writeFileSync(
  join(outputRoot, 'dossier.json'),
  buildDossier(outputRoot, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log('Glitch Isles handed in: game/, screenshots/ and dossier.json are ready.');
