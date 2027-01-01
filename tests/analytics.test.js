import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countGame, withoutHash } from '../src/analytics.js';

const page = (site) => {
  const scripts = [];
  globalThis.window = { __BB_SITE__: site };
  globalThis.location = { pathname: '/', href: 'https://x.test/#play=bomb&room=SECRET' };
  globalThis.document = { head: { querySelector: () => null, appendChild: (s) => scripts.push(s) }, createElement: () => ({ dataset: {} }) };
  return scripts;
};

test('analytics: a saved copy or local build sends nothing', () => {
  const scripts = page(undefined);
  countGame('bomb');
  assert.equal(scripts.length, 0);
  assert.equal(window.va, undefined);
});

test('analytics: the room code after the # is never sent', () => {
  const e = { type: 'pageview', url: 'https://x.test/yuza?a=1#play=bomb&room=SECRET' };
  assert.deepEqual(withoutHash(e), { type: 'pageview', url: 'https://x.test/yuza' });
  assert.equal(withoutHash(e, '/bomb').url, 'https://x.test/bomb');
});

test('analytics: on the site each game is a page, and the scripts load once', () => {
  const scripts = page(true);
  for (const g of [null, 'heist', 'bomb']) countGame(g);
  assert.deepEqual(scripts.map((s) => s.src), ['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js']);
  assert.equal(scripts[0].dataset.disableAutoTrack, '1');
  assert.deepEqual(window.vaq.filter((q) => q[0] === 'pageview').map((q) => q[1].path), ['/', '/heist', '/bomb']);
  for (const q of [window.vaq, window.siq]) {
    const clean = q.find((x) => x[0] === 'beforeSend')[1];
    assert.ok(!clean({ url: location.href }).url.includes('SECRET'));
  }
});
