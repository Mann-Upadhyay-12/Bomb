// Which bomb code a page runs: a short hash of the bomb app's source. Every page of a room has to run the same
// code: a card's values are shared by name, and an update can rename one (Echo's word, 2027-01-01: a helper whose tab was
// open since before the update never got the defuser's words). The id goes into the page (__CODE_ID__,
// build-variants.mjs) and into dist/version.json, which says what the site has now (roomClient.js oldPages).
// Only what the bomb runs is counted: an update of the heist, the Mafia wiki, the looks or the changelog text doesn't
// ask anyone to reload.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const PARTS = ['src/core', 'src/modules', 'src/utils', 'src/App.jsx'];
const LEFT_OUT = new Set(['src/core/bombChangelog.js']);

function files(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).sort().flatMap((name) => files(join(path, name)));
}

export function codeId(root = '.') {
  const h = createHash('sha256');
  for (const f of PARTS.flatMap((p) => files(join(root, p)))) {
    const name = relative(root, f).split('\\').join('/');
    if (LEFT_OUT.has(name) || !/\.(js|jsx|json)$/.test(name)) continue;
    h.update(name).update('\0').update(readFileSync(f)).update('\0');
  }
  return h.digest('hex').slice(0, 12);
}
