import React, { useEffect, useState } from 'react';
import { useNeedyAlerts } from '../needyAlerts.js';
import { fmtClock } from '../bombClock.js';

/** At the bottom of the screen for as long as a needy module wants something (known from the bomb's newest picture in
 *  Discord, with the userscript, which shows the same lines there). Not toasts that fade: missing one ends the bomb. */
export function NeedyAlerts() {
  const alerts = useNeedyAlerts();
  const [hidden, setHidden] = useState([]); // the lines put away with ✕, until they say something else or are over
  const shown = alerts.map((a) => a.text).join('\n');
  useEffect(() => { setHidden((h) => (h.some((t) => !shown.includes(t)) ? h.filter((t) => shown.includes(t)) : h)); }, [shown]);
  const list = alerts.filter((a) => !hidden.includes(a.text));
  if (!list.length) return null;
  return (
    <div className="needy-alerts">
      {list.map((a) => (
        <div key={a.id} className="needy-alert" role="alert">
          <span>⚠ {a.text}</span>
          {a.until && <b className="needy-alert-left" aria-hidden="true">{fmtClock(Math.max(0, Math.ceil((a.until - Date.now()) / 1000)))}</b>}
          <button type="button" onClick={() => setHidden((h) => [...h, a.text])} aria-label="Hide this until it happens again">✕</button>
        </div>
      ))}
    </div>
  );
}
