import React from 'react';
import { useStrikes } from '../bombClock.js';
import { strikeNote } from '../strikeRules.js';

/** Over a module's answer: how the bomb's strikes changed it (nothing when they didn't). */
export function StrikeNote({ id, strikes = null }) {
  const live = useStrikes();
  const n = strikes == null ? live : strikes;
  const text = strikeNote(id, n);
  if (!text) return null;
  return <div className="strike-note"><b>{'✗'.repeat(n)} {n} STRIKE{n === 1 ? '' : 'S'}:</b> {text}.</div>;
}
