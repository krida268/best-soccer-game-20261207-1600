// Ember League: Ninety Seconds — season edition. Hands the game/ tree and screenshots/ to the output directory and seals them with the make.fun dossier.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's gate caps: only text_max_bytes shapes the dossier bytes; the
// rest refuse entries the scorer would refuse anyway.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function shipTree(name: string): void {
  const from = join(rootDir, name);
  const to = join(outDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
shipTree('game');
shipTree('screenshots');

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, gateCaps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier refused (${err.limit ?? 'input'}): ${err.message}`);
  process.exitCode = 1;
}
