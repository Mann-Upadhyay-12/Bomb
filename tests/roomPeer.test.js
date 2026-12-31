// Rooms' third road (src/core/room/roomPeer.js): two apps set up a direct WebRTC link over the live
// channel's signalling and send each other messages on it. Node has no WebRTC, so a small fake
// RTCPeerConnection pairs the two ends once both descriptions are in.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// up to 3 s for something that has to happen: a busy computer took longer than the fixed waits (2027-01-01)
const until = async (ok) => { for (let i = 0; i < 300 && !ok(); i++) await wait(10); };
const linked = (apps) => until(() => ['A', 'B'].every((k) => Object.values(apps[k].status()).includes('direct')));

// ── a fake RTCPeerConnection: offer/answer + one candidate each; connects the data channels ───────
const all = [];
class FakeChannel {
  constructor(label) { this.label = label; this.readyState = 'connecting'; this.bufferedAmount = 0; this.other = null; }
  send(text) { if (this.readyState !== 'open') throw new Error('not open'); const o = this.other; setTimeout(() => o.onmessage && o.onmessage({ data: text }), 1); }
  close() { if (this.readyState === 'closed') return; this.readyState = 'closed'; if (this.onclose) this.onclose(); if (this.other) this.other.close(); }
}
class FakePC {
  constructor() { this.id = all.length; all.push(this); this.local = null; this.remote = null; this.dc = null; this.connectionState = 'new'; this.sctp = { maxMessageSize: 262144 }; this.cands = []; }
  createDataChannel(label) { this.dc = new FakeChannel(label); return this.dc; }
  async createOffer() { return { type: 'offer', sdp: `offer-${this.id}` }; }
  async createAnswer() { return { type: 'answer', sdp: `answer-${this.id}` }; }
  async setLocalDescription(d) {
    this.local = d;
    this.localDescription = d;
    setTimeout(() => { if (this.onicecandidate) { this.onicecandidate({ candidate: { toJSON: () => ({ candidate: `c-${this.id}`, sdpMid: '0' }) } }); this.onicecandidate({ candidate: null }); } }, 1);
    this.tryConnect();
  }
  async setRemoteDescription(d) { this.remote = d; this.tryConnect(); }
  async addIceCandidate(c) { this.cands.push(c); }
  tryConnect() {
    if (!this.local || !this.remote || this.local.type !== 'answer') return;
    // the answerer is done: find the offerer whose offer this answers
    const offerer = all.find((p) => p.local && p.local.sdp === this.remote.sdp);
    if (!offerer || !offerer.dc) return;
    const mine = new FakeChannel('room');
    mine.other = offerer.dc; offerer.dc.other = mine;
    setTimeout(() => {
      if (this.ondatachannel) this.ondatachannel({ channel: mine });
      mine.readyState = 'open'; offerer.dc.readyState = 'open';
      if (mine.onopen) mine.onopen();
      if (offerer.dc.onopen) offerer.dc.onopen();
    }, 3);
  }
  close() { this.connectionState = 'closed'; }
}
globalThis.RTCPeerConnection = FakePC;
globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); } };

const { createPeers } = await import('../src/core/room/roomPeer.js');

function pair() {
  const got = { A: [], B: [] };
  const members = new Set(['111111', '222222']);
  const apps = {};
  const make = (name, tab, me, other) => createPeers({
    tab, me: () => me, isMember: (id) => members.has(id),
    // the live channel: everyone else in the room gets it (a little later)
    signal: (msg) => setTimeout(() => apps[other].signal(msg), 2),
    deliver: (msg) => got[name].push(msg),
    changed: () => {},
  });
  apps.A = make('A', 'tab-aaaa', '111111', 'B');
  apps.B = make('B', 'tab-bbbb', '222222', 'A');
  return { apps, got, members };
}

test('two apps link up over the live channel and talk directly', async () => {
  const { apps, got } = pair();
  apps.A.start(); apps.B.start(); // each says hello on the live channel
  await wait(40);
  await linked(apps);
  assert.deepEqual(apps.A.status(), { 222222: 'direct' });
  assert.deepEqual(apps.B.status(), { 111111: 'direct' });
  // only the lower tab made an offer: one link, not two
  assert.equal(all.length, 2);

  const reached = apps.A.sendAll({ t: 'put', key: 'set:x', value: 'hi', from: '111111', tab: 'tab-aaaa' });
  assert.deepEqual([...reached], ['tab-bbbb']);
  await until(() => got.B.length);
  assert.deepEqual(got.B.map((m) => m.value), ['hi']);
});

test('a link only speaks for the person it was made with', async () => {
  const { apps, got } = pair();
  apps.A.start(); apps.B.start();
  await wait(40);
  await linked(apps);
  // A's link says it's from someone else: dropped
  apps.A.sendAll({ t: 'put', key: 'set:x', value: 'spoof', from: '999999', tab: 'tab-aaaa' });
  await wait(10);
  assert.equal(got.B.length, 0);
});

test('someone not in the room gets no link; one who leaves loses theirs', async () => {
  const { apps, members } = pair();
  members.delete('222222');
  apps.A.start(); apps.B.start();
  await wait(40);
  assert.deepEqual(apps.A.status(), {});
  members.add('222222');
  apps.A.hello(); // the next ping's hello
  await wait(40);
  await linked(apps);
  assert.deepEqual(apps.A.status(), { 222222: 'direct' });
  members.delete('222222');
  apps.A.prune();
  assert.deepEqual(apps.A.status(), {});
});

test('DIRECT off: no links are made', async () => {
  localStorage.setItem('bombvision_room_p2p', 'off');
  const { apps } = pair();
  apps.A.start(); apps.B.start();
  await wait(40);
  assert.deepEqual(apps.A.status(), {});
  assert.equal(apps.A.sendAll({ t: 'x' }).size, 0);
  localStorage.setItem('bombvision_room_p2p', 'on');
});
