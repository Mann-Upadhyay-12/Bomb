// Picture links as people paste them, and what is said when one doesn't load (src/utils/links.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkInText, linkExpiry, linkProblem, isPictureLink } from '../src/utils/links.js';
import { extractImageFromPaste, extractImageSource } from '../src/utils/image.js';
import { pictureInPaste, airText } from '../src/core/airPaste.js';

const L = 'https://cdn.discordapp.com/attachments/11/22/image.png?ex=69555555&is=69540000&hm=abc123&';
const L2 = 'https://media.discordapp.net/attachments/11/33/my__pic__1.png?ex=69555555&is=69540000&hm=def&=&format=webp&width=440';
const MSG = 'https://discord.com/channels/1/2/3';
const clip = (plain, html = '') => ({ items: [], files: [], getData: (t) => (t === 'text/html' ? html : t === 'text/uri-list' ? '' : plain) });

test('links: one alone, however it is wrapped', () => {
  for (const t of [L, ` ${L}\n`, `<${L}>`, `||${L}||`, `**${L}**`, `(${L})`, L.replace(/&/g, '&amp;'), L.slice(8), `<${L.slice(8)}>`]) {
    assert.deepEqual(linkInText(t), { url: L, more: [], lone: true }, t);
  }
  assert.equal(linkInText(L2).url, L2, 'underscores in the name stay');
  assert.equal(linkInText('https://example.com/a_(1).png').url, 'https://example.com/a_(1).png');
});

test('links: several, and among words', () => {
  assert.deepEqual(linkInText(`${L}\n${L2}`), { url: L, more: [L2], lone: true });
  for (const t of [`here ${L}`, `${L} this one`, `[pic](${L})`]) { const r = linkInText(t); assert.equal(r.url, L); assert.equal(r.lone, false); }
  assert.equal(linkInText('see https://example.com/page for the rules'), null, 'a web link among words is text');
  assert.equal(linkInText('https://example.com/page').lone, true);
  assert.equal(linkInText('Cut the third wire'), null);
  assert.equal(linkInText(''), null);
  assert.ok(isPictureLink(L) && !isPictureLink(MSG));
});

test('links: a paste or a drop gives the same picture', () => {
  assert.equal(extractImageFromPaste(clip(`look ${L}`)).url, L);
  assert.equal(extractImageSource(clip(`look ${L}`)).url, L);
  // a Discord message copied with its picture: words + <img>
  assert.equal(extractImageFromPaste(clip('Key Signature: B♭', `<img src="${L.replace(/&/g, '&amp;')}">`)).url, L);
  assert.equal(extractImageFromPaste(clip('just words')), null);
  assert.equal(pictureInPaste(clip(`<${L}>`)).url, L);
  assert.equal(pictureInPaste(clip(`the manual ${L}`)), null, 'text with a link in it stays text in a manual box');
  assert.equal(airText({ clipboardData: clip(`||${L}||`) }), null);
  assert.equal(airText({ clipboardData: clip('Cut the third wire') }), 'Cut the third wire');
});

test('links: why one did not load', async () => {
  const end = linkExpiry(L); assert.equal(end, 0x69555555 * 1000);
  const say = (url, o = {}) => linkProblem(url, { now: end - 3600e3, reach: async () => true, ...o });
  assert.match(await say(L, { now: end + 3 * 3600e3 }), /expired 3 hours ago/);
  assert.match(await say(L, { now: end + 5 * 60e3 }), /expired 5 minutes ago/);
  assert.match(await say(L), /no longer has this picture.*edited or deleted.*Copy Image/);
  assert.match(await say(L, { reach: async () => false }), /Can’t reach Discord/);
  assert.match(await say(L, { why: 'timeout' }), /too long/);
  assert.match(await say('https://cdn.discordapp.com/attachments/11/22/image.png'), /Part of that Discord link is missing/);
  assert.match(await say(L.replace('.png', '.gif')), /Save Image/, 'Copy Image would make a GIF a still picture');
  assert.match(await say(MSG), /link to the message/);
  assert.match(await say('https://example.com/a.png'), /example\.com/);
  assert.match(await say('https://example.com/a', { why: 'page' }), /not a picture/);
  assert.match(await say(L, { touch: true }), /Save it, then tap here/);
});
