// A manual's text pasted while another module is open (src/core/manualRouter.js)
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setTextManuals, manualOwners, routeManual } from '../src/core/manualRouter.js';
import { setLevelIds } from '../src/core/wordLists.js';
import { shownSharedSetting } from '../src/core/sharedSetting.js';

const pairs = (t) => (t.match(/\w+ = \w+/g) || []).length >= 3;
setTextManuals({
  hangman: { key: 'h', fallback: '', looks: () => true }, // the word lists are decided together (wordLists.js)
  password: { key: 'p', fallback: 'OLD', looks: () => true },
  echo: { key: 'e', fallback: '', looks: pairs },
  memory: { key: 'm', fallback: '', looks: () => true, sure: (t) => /^stage/i.test(t) },
  wof: { key: 'w', fallback: 'step 1', looks: (t) => /step 2/.test(t), merge: (a, b) => `${a} + ${b}` },
  simons: null,
});
afterEach(() => setLevelIds(null));

const LIST = 'LARGE WORLD SPELL HOUSE SMILE\nBLACK THINK SOUND HEART PEACE\nWHERE QUIET COULD AGAIN WHICH';

test('a manual goes to its module, whichever one is open', () => {
  assert.equal(routeManual(LIST, 'complexwires'), 'hangman');
  assert.equal(shownSharedSetting('h'), LIST);
  assert.equal(shownSharedSetting('p'), undefined); // Password's list is left alone
  assert.equal(routeManual('step 2', 'maze'), 'wof');
  assert.equal(shownSharedSetting('w'), 'step 1 + step 2'); // a part is added to the manual in use
  assert.equal(routeManual('On the subject of Logic\nP = T, Q = F, R = T, S = T, T = F', 'maze'), 'logic');
  assert.equal(shownSharedSetting('bombvision_logic_vars'), 'P = T, Q = F, R = T, S = T, T = F');
});

test('nothing is replaced by a text that is no manual, or not on this bomb', () => {
  for (const t of ['paste the picture pls', '98RJI4LC', 'P = T', 'display 3, press position 2']) assert.deepEqual(manualOwners(t, 'maze'), [], t);
  assert.deepEqual(manualOwners(LIST, 'hangman'), []); // the open module had its turn
  setLevelIds(['maze', 'logic']);
  assert.deepEqual(manualOwners(LIST, 'maze'), []);
  setLevelIds(['password', 'maze']);
  assert.deepEqual(manualOwners(LIST, 'maze'), ['password']);
});
