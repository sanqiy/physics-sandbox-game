// Tumbleyard's hand-in (Node 22, standard library only): the game is this
// directory's game/ folder — plain static files a desktop browser loads offline —
// and this program copies game/ and screenshots/ to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// rest refuse an entry the scorer would refuse (too many screenshots or one over
// 256 KiB; game/ over 993 files or 48 MiB, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const problems = checkTree(join(out, 'game'), caps) //
  .concat(checkShots(join(out, 'screenshots'), caps));
if (problems.length > 0) {
  console.error(`main.ts: refusing to write a bad dossier (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}

/** Every way game/ breaks the gate's caps, one line each, or [] when it is fine. */
function checkTree(gameDir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  if (!existsSync(gameDir)) return ['game/ is missing (it holds the static files, index.html at its root)'];
  let entries = 0;
  let bytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      found.push(`game/${rel === '' ? '' : `${rel}/`} cannot be read`);
      continue;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
        found.push(`game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(GAME_PATH_MAX_BYTES)})`);
      }
      entries += 1;
      const st = lstatSync(join(gameDir, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) bytes += st.size;
      else found.push(`game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  }
  if (entries > caps.game_max_files) found.push(`game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files)})`);
  if (bytes > caps.game_max_bytes) found.push(`game/'s files come to ${n(bytes)} bytes (max ${n(caps.game_max_bytes)})`);
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) found.push('game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`game/index.html is ${n(lstatSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  return found;
}

/** Every way screenshots/ breaks the gate's caps, one line each, or [] when fine. */
function checkShots(shotsDir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) return ['screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)'];
  const shots = readdirSync(shotsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push('screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > maxShotBytes) found.push(`screenshots/${name} is ${n(size)} bytes (max ${n(maxShotBytes)})`);
  }
  return found;
}
