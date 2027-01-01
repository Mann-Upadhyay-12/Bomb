// In a room: what the teammates' pages answer for this same card, under our own answer (from the answers board,
// core/room/roomBoard.js). Echo has it: the defuser had the answer while the helper, who saw none, spent the
// time working it out by hand (2027-01-01).
import React, { useEffect, useState } from 'react';
import { useAnswerBoard, teamAnswers, plainAnswer as plain } from '../room/roomBoard.js';
import { myId, nameOf } from '../room/roomClient.js';
import { useClipboard } from '../useClipboard.js';

// Their answer and ours change a moment apart (the trip between us): a difference counts once it lasts
const WAIT_MS = 800;

/** mine: our answer ('' = none). last: the last stage's answer (roomBoard.js teamAnswers). */
export function TeamAnswer({ where, mine, last = '' }) {
  const { copy } = useClipboard();
  const { same, other } = teamAnswers(useAnswerBoard(), where, myId(), mine, last);
  const sig = other.length ? `${plain(mine)}|${other.map((a) => `${a.member}:${a.answer}`).join('|')}` : '';
  const [lasting, setLasting] = useState('');
  useEffect(() => {
    if (!sig) return undefined;
    const t = setTimeout(() => setLasting(sig), WAIT_MS);
    return () => clearTimeout(t);
  }, [sig]);
  const shown = sig && lasting === sig ? other : [];
  if (!same.length && !shown.length) return null;
  const name = (id) => nameOf(id).toUpperCase();
  return (
    <div className="stamp-team" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {same.length > 0 && <span className="stamp-team-same">✓ {same.map(name).join(' + ')} SEE{same.length === 1 ? 'S' : ''} THIS TOO</span>}
      {shown.map((a) => (
        <button key={a.member} type="button" className={`stamp-team-other ${mine ? 'differs' : ''}`} onClick={() => copy(a.answer)} title="Copy it">
          {mine ? '⚠' : '👥'} {name(a.member)}’S PAGE SAYS <b>{a.answer}</b>
        </button>
      ))}
    </div>
  );
}
