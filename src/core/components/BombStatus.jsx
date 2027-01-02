import React, { useMemo } from 'react';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { useAllMissing, thingsToGet } from '../missing.js';
import { useSolved, useBombEnd, solvedCount } from '../bombProgress.js';
import { fmtClock } from '../bombClock.js';

export const NAME_OF = Object.fromEntries(Object.entries(KNOWN_MODULE_NAMES).filter(([, k]) => k.id).map(([name, k]) => [k.id, name]));

const openCard = (module, card) => window.dispatchEvent(new CustomEvent('bb:open-card', { detail: { module, card } }));
const openSerial = () => { const el = document.querySelector('.serial-bar input'); if (el) el.focus(); };

/** Under the tabs of a level: how the bomb ended, how many modules are solved, and which manuals (or the
 *  serial) nobody has given yet. A module without them gives no answer, so they are worth asking for early. */
export function BombStatus({ level }) {
  const missing = useAllMissing(), solved = useSolved();
  const [end, setEnd] = useBombEnd();
  const { done, total } = solvedCount(level, solved);
  const needs = useMemo(() => {
    if (!level || end) return [];
    const copies = {};
    for (const n of level.modules) { const k = KNOWN_MODULE_NAMES[n]; if (k) copies[k.id] = (copies[k.id] || 0) + 1; }
    return thingsToGet(missing.filter((m) => !solved.has(`${m.module}:${m.card}`)), NAME_OF, copies);
  }, [level, end, missing, solved]);
  if (!end && !needs.length && !done) return null;
  return (
    <section className="bomb-status" aria-label="The bomb so far">
      {end && (
        <div className={`bomb-status-end ${end.how}`} role="status">
          <span>
            <b>{end.how === 'boom' ? 'The bomb detonated' : 'The bomb is defused'}</b>
            {end.left != null && ` with ${fmtClock(end.left)} left`}{end.why ? `: ${end.why}` : '.'}
          </span>
          <button type="button" className="bg-btn" onClick={() => setEnd(null)} aria-label="Hide this">✕</button>
        </div>
      )}
      {(needs.length > 0 || done > 0) && (
        <div className="bomb-status-row">
          {needs.length > 0 && <span className="search-config-label">STILL NEEDED</span>}
          {needs.map((n) => (
            <button key={n.what} type="button" className="bomb-need" title={`For ${n.for.join(', ')}`}
              onClick={() => (n.what === 'serial' ? openSerial() : openCard(n.module, n.card))}>
              {n.what === 'serial' ? 'the serial' : n.what}
            </button>
          ))}
          {done > 0 && <span className="bomb-status-done">✓ {done} of {total} solved</span>}
        </div>
      )}
    </section>
  );
}
