import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTIONS, ROLES, ROLE, parseRich, rolesOf, searchRoles } from '../src/mafia/roles.js';
import { GUIDES } from '../src/mafia/guides.js';
import { hrefOf, readPlace } from '../src/mafia/place.js';
import { TOS } from '../src/mafia/tos.js';

const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
const links = (parts) => parts.flatMap((p) => (typeof p === 'string' ? [] : p.bold ? links(p.bold) : [p.role]));

test('mafia: the 32 roles of the cards, each once', () => {
  assert.deepEqual(FACTIONS.map((f) => rolesOf(f.id).length), [11, 6, 6, 9]);
  assert.equal(Object.keys(ROLE).length, ROLES.length);
  const aka = ROLES.flatMap((r) => r.aka);
  assert.equal(new Set(aka).size, aka.length, 'a nickname belongs to one role');
});

test('mafia: every role has its parts, the Coven also the book and an example', () => {
  for (const r of ROLES) {
    for (const k of ['name', 'type', 'short', 'card', 'goal']) assert.ok(r[k], `${r.id}.${k}`);
    for (const k of ['how', 'play', 'against']) assert.ok(r[k].length, `${r.id}.${k}`);
    assert.equal(r.type.split(' ')[0].toLowerCase(), r.faction, r.id);
    assert.equal(Boolean(r.book && r.nights && r.team), r.faction === 'coven', r.id);
  }
});

test('mafia: every [[link]] leads to a role and no mark is left over', () => {
  const texts = strings([ROLES, GUIDES, Object.values(TOS).map((t) => [t.tips, t.open])]);
  assert.ok(texts.length > 400);
  for (const t of texts) {
    for (const id of links(parseRich(t))) assert.ok(ROLE[id], `${id} in: ${t}`);
    const shown = (ps) => ps.map((p) => (typeof p === 'string' ? p : p.bold ? shown(p.bold) : p.text)).join('');
    assert.doesNotMatch(shown(parseRich(t)), /\[\[|\]\]|\*\*/, t);
  }
});

test('mafia: search by nickname, name, kind and words', () => {
  const first = (q) => searchRoles(q)[0]?.id;
  for (const [q, id] of [['sk', 'serial-killer'], ['GF', 'godfather'], ['vet', 'veteran'], ['Coven L', 'coven-leader'], ['master', 'hex-master'],
    ['pm', 'potion-master'], ['ga', 'guardian-angel'], ['med', 'medium'], ['gasoline', 'arsonist'], ['jailor', 'jailor']]) assert.equal(first(q), id, q);
  assert.deepEqual(searchRoles('neutral killing').map((r) => r.id), ['serial-killer', 'arsonist']);
  assert.deepEqual(searchRoles('  '), []);
  assert.deepEqual(searchRoles('zzz'), []);
  assert.ok(!searchRoles('basic defense').some((r) => r.id === 'necromancer'), 'the shared book text is not searched');
});

test('mafia: addresses', () => {
  for (const r of ROLES) assert.deepEqual(readPlace(hrefOf({ role: r.id })), { role: r.id, page: '' });
  assert.deepEqual(readPlace('#play=mafia&page=coven'), { role: '', page: 'coven' });
  for (const bad of ['#play=mafia', '#play=mafia&role=nobody', '#play=mafia&role=constructor', '#play=mafia&page=x']) assert.deepEqual(readPlace(bad), { role: '', page: '' });
});

test('mafia: what comes from the Town of Salem 2 wiki is for our roles only, and names its page', () => {
  for (const [id, t] of Object.entries(TOS)) {
    assert.ok(ROLE[id], id);
    assert.match(t.page, /^[A-Z][A-Za-z_]+_\(ToS2\)$/, id);
    assert.ok((t.tips || t.open).length, id);
    if (t.open) assert.ok(ROLE[id].unclear, `${id}: an answer needs its question`);
  }
  // the Mafia isn't in that game
  assert.ok(Object.keys(TOS).every((id) => ROLE[id].faction !== 'mafia'));
});
