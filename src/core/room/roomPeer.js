// The third road of a room (docs/rooms-architecture.md §6 E, "WebRTC: direct device to device"):
// a WebRTC data channel straight to each teammate's app, ON TOP of the live channel, never instead.
//
//   - Signalling (the offer, the answer, the network candidates) goes over the room's secret live
//     channel, so only room members can set up a link.
//   - Only STUN (a free public server tells each app its public address). There's no TURN relay: when
//     two networks can't reach each other directly (carrier NAT, strict firewalls), there is simply no
//     direct link, and everything keeps going the way it always did.
//   - Data channels are encrypted by WebRTC itself (DTLS). Each player's app does learn the others' IP
//     addresses: fine among friends; the DIRECT switch in the room panel turns it off on this device.
//   - A message sent here also has its copy from the server (the sure way), as before: a message lost
//     on a link that dropped mid-send still arrives, just later.
//
// One link per pair of tabs (a person with two tabs open is two links). The tab with the lower id makes
// the offer, so two apps never offer to each other at once.

const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RETRY_MS = 15000;          // a link that failed is tried again after this long (on the next hello)
const CONNECT_TIMEOUT_MS = 12000; // a link not open by then is given up (and tried again later)
const P2P_KEY = 'bombvision_room_p2p';

export const peerSupported = () => typeof RTCPeerConnection === 'function';

/** The DIRECT switch (this device only): on unless turned off. */
export function p2pWanted() {
  try { return localStorage.getItem(P2P_KEY) !== 'off'; } catch (e) { return true; }
}
export function setP2pWanted(on) {
  try { localStorage.setItem(P2P_KEY, on ? 'on' : 'off'); } catch (e) { /* this visit only */ }
}

/**
 * hooks:
 *   tab            this app's tab id
 *   me()           this person's id (Discord)
 *   isMember(id)   is this id in the room
 *   signal(msg)    sends a { t: 'rtc', … } message on the live channel
 *   deliver(msg)   a message that came over a link (the same shape as a live one)
 *   changed()      the links changed (the room panel shows them)
 */
export function createPeers(hooks) {
  const peers = new Map(); // their tab → { id, pc, dc, open, made, timer, queued: [candidates] }
  const failedAt = new Map(); // their tab → when its link last failed
  let on = false;

  const send = (to, kind, extra = {}) => hooks.signal({ t: 'rtc', kind, to, tab: hooks.tab, from: hooks.me(), at: Date.now(), ...extra });

  function close(tab, failed = false) {
    const p = peers.get(tab);
    if (!p) return;
    peers.delete(tab);
    clearTimeout(p.timer);
    if (failed) failedAt.set(tab, Date.now());
    try { if (p.dc) p.dc.close(); } catch (e) { /* closed already */ }
    try { p.pc.close(); } catch (e) { /* closed already */ }
    hooks.changed();
  }

  function wire(tab, p, dc) {
    p.dc = dc;
    dc.onopen = () => { p.open = true; clearTimeout(p.timer); failedAt.delete(tab); hooks.changed(); };
    dc.onclose = () => close(tab);
    dc.onerror = () => close(tab, true);
    dc.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch (err) { return; }
      // a link only speaks for the person it was made with
      if (!msg || typeof msg !== 'object' || msg.from !== p.id || msg.tab !== tab) return;
      hooks.deliver(msg);
    };
  }

  function make(tab, id) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const p = { id, pc, dc: null, open: false, made: Date.now(), queued: [], remoteSet: false, timer: null };
    peers.set(tab, p);
    p.timer = setTimeout(() => { if (!p.open) close(tab, true); }, CONNECT_TIMEOUT_MS);
    pc.onicecandidate = (e) => { if (e.candidate) send(tab, 'ice', { cand: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') close(tab, true);
    };
    pc.ondatachannel = (e) => wire(tab, p, e.channel);
    hooks.changed();
    return p;
  }

  async function offer(tab, id) {
    const p = make(tab, id);
    // ordered + reliable: a change never overtakes the one before it
    wire(tab, p, p.pc.createDataChannel('room', { ordered: true }));
    try {
      await p.pc.setLocalDescription(await p.pc.createOffer());
      send(tab, 'offer', { sdp: p.pc.localDescription.sdp });
    } catch (e) { close(tab, true); }
  }

  /** A teammate's tab showed up (a hello, a ping): link to it if we should and can. */
  function seen(tab, id) {
    if (!on || !tab || tab === hooks.tab || peers.has(tab) || !hooks.isMember(id) || id === hooks.me()) return;
    if (Date.now() - (failedAt.get(tab) || 0) < RETRY_MS) return;
    if (hooks.tab < tab) offer(tab, id);
    else send(tab, 'hello'); // the lower tab offers: tell it we're here
  }

  async function addCandidate(p, cand) {
    if (!p.remoteSet) { p.queued.push(cand); return; }
    try { await p.pc.addIceCandidate(cand); } catch (e) { /* a stale candidate */ }
  }

  /** A { t: 'rtc' } message from the live channel. */
  async function signal(msg) {
    if (!on || !msg || msg.from === hooks.me() || !hooks.isMember(msg.from)) return;
    if (msg.kind === 'hello' && !msg.to) { seen(msg.tab, msg.from); return; }
    if (msg.to !== hooks.tab) return;
    const tab = String(msg.tab || '');
    if (!tab) return;
    if (msg.kind === 'hello') { seen(tab, msg.from); return; }
    if (msg.kind === 'bye') { close(tab); return; }
    if (msg.kind === 'offer' && typeof msg.sdp === 'string') {
      if (!(tab < hooks.tab)) return; // only the lower tab offers
      close(tab);
      const p = make(tab, msg.from);
      try {
        await p.pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
        p.remoteSet = true;
        for (const c of p.queued.splice(0)) await addCandidate(p, c);
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        send(tab, 'answer', { sdp: p.pc.localDescription.sdp });
      } catch (e) { close(tab, true); }
      return;
    }
    const p = peers.get(tab);
    if (!p || p.id !== msg.from) return;
    if (msg.kind === 'answer' && typeof msg.sdp === 'string' && !p.remoteSet) {
      try {
        await p.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
        p.remoteSet = true;
        for (const c of p.queued.splice(0)) await addCandidate(p, c);
      } catch (e) { close(tab, true); }
      return;
    }
    if (msg.kind === 'ice' && msg.cand && typeof msg.cand === 'object') addCandidate(p, msg.cand);
  }

  /**
   * Sends a message on every open link. → the tabs it reached. A message too big for a link isn't sent
   * on it.
   */
  function sendAll(payload) {
    const reached = new Set();
    if (!on || !peers.size) return reached;
    let text;
    try { text = JSON.stringify(payload); } catch (e) { return reached; }
    for (const [tab, p] of peers) {
      if (!p.open || !p.dc || p.dc.readyState !== 'open') continue;
      const max = (p.pc.sctp && p.pc.sctp.maxMessageSize) || 65536;
      if (text.length * 3 > max && new Blob([text]).size > max) continue;
      // a link that's backed up (a slow network) would only add delay: the live channel takes it
      if (p.dc.bufferedAmount > 1 << 20) continue;
      try { p.dc.send(text); reached.add(tab); } catch (e) { close(tab, true); }
    }
    return reached;
  }

  return {
    start() {
      if (on || !peerSupported() || !p2pWanted()) return;
      on = true;
      hooks.signal({ t: 'rtc', kind: 'hello', tab: hooks.tab, from: hooks.me(), at: Date.now() });
    },
    /** Hello again (every ping): a teammate who missed the first one, or a link that failed earlier. */
    hello() { if (on) hooks.signal({ t: 'rtc', kind: 'hello', tab: hooks.tab, from: hooks.me(), at: Date.now() }); },
    stop() {
      for (const tab of [...peers.keys()]) { if (peers.get(tab).open) send(tab, 'bye'); close(tab); }
      failedAt.clear();
      on = false;
      hooks.changed();
    },
    /** Someone left or was removed: their links go. */
    prune() { for (const [tab, p] of [...peers]) if (!hooks.isMember(p.id)) close(tab); },
    seen,
    signal,
    sendAll,
    get on() { return on; },
    /** id → 'direct' (a link is open) | 'trying' (being set up) */
    status() {
      const out = {};
      for (const p of peers.values()) {
        if (p.open) out[p.id] = 'direct';
        else if (!out[p.id]) out[p.id] = 'trying';
      }
      return out;
    },
  };
}
