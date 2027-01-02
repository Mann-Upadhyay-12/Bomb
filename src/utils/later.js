// setTimeout for short waits that must stay short in a hidden tab, where browsers round every timer up to a
// second: the player is in Discord and the answer goes there (core/discord/). Messages aren't held back,
// so there it passes messages to itself until the time is up.
export function later(fn, ms = 0) {
  if (typeof document === 'undefined' || !document.hidden || typeof MessageChannel === 'undefined') { setTimeout(fn, ms); return; }
  const end = performance.now() + ms, { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    if (performance.now() < end) { port2.postMessage(0); return; }
    port1.close();
    fn();
  };
  port2.postMessage(0);
}
export const pause = (ms) => new Promise((r) => { later(r, ms); });
