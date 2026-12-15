import test from 'node:test';
import assert from 'node:assert/strict';
import { ModuleTrie } from '../src/core/moduleSearch.js';
import { MODULE_REGISTRY } from '../src/core/moduleRegistry.js';

const allTabs = MODULE_REGISTRY.map(m => ({
  key: m.id,
  slotIndex: null,
  id: m.id,
  label: m.label,
  isImplemented: true,
  name: m.name
}));

test('moduleSearch: prefix and partial queries narrow to a single module', () => {
  const trie = new ModuleTrie(allTabs);

  const rub = trie.search('rub');
  assert.equal(rub.length, 1);
  assert.equal(rub[0].id, 'cube');

  const wof = trie.search('wof');
  assert.equal(wof.length, 1);
  assert.equal(wof[0].id, 'wof');

  const wirePrefix = trie.search('wire');
  assert.ok(wirePrefix.length >= 3);

  const wiresExact = trie.search('wires');
  assert.equal(wiresExact.length, 1);
  assert.equal(wiresExact[0].id, 'wires');

  const wirePlace = trie.search('wire p');
  assert.equal(wirePlace.length, 1);
  assert.equal(wirePlace[0].id, 'wireplace');
});

test('moduleSearch: keeps duplicate mission slots distinct until narrowed', () => {
  const missionTabs = [
    { key: 'ws-0', slotIndex: 0, id: 'wireseq', label: 'WIRE SEQ #1', isImplemented: true, name: 'Wire Sequences' },
    { key: 'ws-1', slotIndex: 1, id: 'wireseq', label: 'WIRE SEQ #2', isImplemented: true, name: 'Wire Sequences' },
    { key: 'bad-2', slotIndex: 2, id: 'unimplemented-foo', label: '⚠️ FOO (N/A)', isImplemented: false, name: 'Foo' }
  ];
  const trie = new ModuleTrie(missionTabs);

  const both = trie.search('seq');
  assert.equal(both.length, 2);

  const second = trie.search('#2');
  assert.equal(second.length, 1);
  assert.equal(second[0].slotIndex, 1);

  assert.equal(trie.search('foo').length, 0);
});
