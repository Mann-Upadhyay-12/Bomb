import React from 'react';
import { useBombClock, fmtClock } from '../bombClock.js';
import { STRIKE_SECONDS } from '../gameRules.js';

/**
 * The strikes (mistakes) on the bomb, in the top bar: tap 0, ✗ or ✗✗ to match the panel on top of the
 * bomb. The modules' rules follow it (strikeRules.js), with or without the timer running; on a running
 * timer each strike also takes its time off (1:00, then 2:00), and going back gives it back.
 */
export function StrikeBar() {
  const { running, strikes, setStrikes } = useBombClock();
  return (
    <div className={`strike-bar ${strikes ? 'on' : ''}`} role="group" aria-label="Strikes on the bomb"
      title="Mistakes made on this bomb: most modules' rules change with them">
      <span className="strike-bar-label">STRIKES</span>
      {[0, 1, 2].map((n) => {
        const off = running && n > strikes ? STRIKE_SECONDS.slice(strikes, n).reduce((a, b) => a + b, 0) : 0;
        return (
          <button key={n} type="button" className={`strike-bar-btn ${n === strikes ? 'sel' : ''}`} aria-pressed={n === strikes}
            aria-label={`${n} strike${n === 1 ? '' : 's'}`} onClick={() => setStrikes(n)}
            title={`${n} strike${n === 1 ? '' : 's'}${off ? `: takes ${fmtClock(off)} off the timer, like the bomb does` : ''}${n === 2 ? ' (last life: the next mistake ends the bomb)' : ''}`}>
            {n ? '✗'.repeat(n) : '0'}
          </button>
        );
      })}
    </div>
  );
}
