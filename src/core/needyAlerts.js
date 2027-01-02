// What the needy modules want right now, one line each, for the bottom of the screen: here (components/NeedyAlerts.jsx) and
// in Discord (the userscript). They change on the bomb's own picture, which is out of sight while another module is worked
// on, and missing one ends the bomb. What is known comes from bombProgress.js.
import { useSharedState, useSharedSetting, peekSharedState, peekSharedSetting } from './sharedSetting.js';
import { BREAKER_KEY, EYE_KEY, CRASH_KEY } from './bombProgress.js';
import { SERIAL_KEY } from './bombSerial.js';
import { useNow } from './bombClock.js';
import { crashTarget } from '../modules/bluescreen/bluescreenSolver.js';

const OVER_MS = 1500; // a deadline that has passed: the bomb is gone, or it was done

function crashText({ error, read, names, green, unread, counts }, serial) {
  if (!error) return read ? 'BLUESCREEN CRASHED: its error number couldn’t be read. Open Bluescreen in Discord' : 'BLUESCREEN CRASHED: reading its error number…';
  const { target, need } = crashTarget({ error, serial, names, green, unread, counts });
  if (need === 'serial') return `BLUESCREEN ${error}: the site needs the serial to say what to power cycle`;
  if (need === 'counts') return `BLUESCREEN ${error}: open Bluescreen in Discord, its message has the counts that decide what to power cycle`;
  if (need === 'disarmed') return `BLUESCREEN ${error}: nothing was disarmed yet, so there is no module to power cycle`;
  return `BLUESCREEN ${error}: power cycle ${/^the /.test(target) ? target : target.toUpperCase()}`;
}

/** → [{ id, text, until (ms, a deadline) or absent }], the one with a deadline first. */
export function needyAlerts({ breaker, eye, crash, serial, now = Date.now() }) {
  const out = [];
  if (crash && !crash.done && now < crash.until + OVER_MS) out.push({ id: 'crash', text: crashText(crash, serial || ''), until: crash.until });
  if (breaker === 'off') out.push({ id: 'breaker', text: 'BREAKER IS OFF: flip it ON before you answer anything' });
  if (eye) out.push({ id: 'eye', text: `THE EYE IS OPEN: answer only ${eye.name ? eye.name.toUpperCase() : 'the module it names'}` });
  return out;
}

export const needyNow = () => needyAlerts({ breaker: peekSharedState(BREAKER_KEY), eye: peekSharedState(EYE_KEY), crash: peekSharedState(CRASH_KEY), serial: peekSharedSetting(SERIAL_KEY) });

export function useNeedyAlerts() {
  const [breaker] = useSharedState(BREAKER_KEY, null), [eye] = useSharedState(EYE_KEY, null), [crash] = useSharedState(CRASH_KEY, null);
  const [serial] = useSharedSetting(SERIAL_KEY, '');
  const now = useNow(Boolean(crash && !crash.done), 250);
  return needyAlerts({ breaker, eye, crash, serial, now });
}
