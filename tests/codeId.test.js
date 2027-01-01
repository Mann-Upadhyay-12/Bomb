// The id of the bomb's code (scripts/code-id.mjs): a room's pages compare it to find one from before an update
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { codeId } from '../scripts/code-id.mjs';

test('the code id changes with the bomb\'s code only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'code-'));
  const put = (f, text) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); };
  put('src/core/a.js', '1'); put('src/modules/echo/index.jsx', '1'); put('src/utils/b.js', '1'); put('src/App.jsx', '1');
  const first = codeId(dir);
  assert.match(first, /^[0-9a-f]{12}$/);
  put('src/mafia/roles.js', 'x'); put('src/heist/h.js', 'x'); put('src/core/bombChangelog.js', 'x'); put('src/styles/a.css', 'x');
  assert.equal(codeId(dir), first);
  put('src/modules/echo/index.jsx', '2');
  assert.notEqual(codeId(dir), first);
  assert.match(codeId(), /^[0-9a-f]{12}$/); // this repo
});
