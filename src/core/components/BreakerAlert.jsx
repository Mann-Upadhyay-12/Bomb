import React, { useEffect, useState } from 'react';
import { useBreakerOff } from '../bombProgress.js';

export const BREAKER_TEXT = 'BREAKER IS OFF: flip it ON before you answer anything';

/** At the bottom of the screen for as long as the Breaker is OFF on the bomb's newest picture (they come from
 *  Discord with the userscript, which shows the same line there). Not a toast that fades: an answer to any
 *  other module while it is OFF detonates the bomb. */
export function BreakerAlert() {
  const off = useBreakerOff();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(false); }, [off]); // the next time it trips, it is shown again
  if (!off || hidden) return null;
  return (
    <div className="breaker-alert" role="alert">
      <span>⚠ {BREAKER_TEXT}</span>
      <button type="button" onClick={() => setHidden(true)} aria-label="Hide this until it trips again">✕</button>
    </div>
  );
}
