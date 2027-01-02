import React, { useState } from 'react';
import { useBombClock, bombSecondsLeft, bombStartsIn, parseClock, typeClock, fmtClock, useNow, BOMB_START, BOMB_MAX } from '../bombClock.js';

/**
 * The bomb's timer in the top bar, counting down from 8:00 — for modules that may only be disarmed
 * while a digit is on the timer (Batteries: a 5 shows at 5:xx, x:5x and x:x5). ▶ as the bomb starts;
 * or click the clock and type what the bomb's timer shows ("6:42", or just 642) and Enter, to start or fix it mid-game. It is the
 * needy reminder's clock too (bombClock.js): starting or stopping one does the same to the other.
 * A typed time never starts the timer by itself: it corrects a running one, or waits for ▶.
 * Strikes take time off it (1:00, then 2:00): they are set next to it (StrikeBar.jsx).
 * Generate Level's ▶ START LEVEL starts it at the board's timer 3 s after the press: "in 3, 2, 1" shows.
 */
export function BombTimer() {
  const { clock, running, preset, start, stop, setTime } = useBombClock();
  const now = useNow(running, 200);
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false); // the clock has the cursor: it shows what's typed
  const left = bombSecondsLeft(clock, now);
  const wait = bombStartsIn(clock, now);
  const typedSec = parseClock(typed);
  const shown = fmtClock(running ? left : preset != null ? preset : BOMB_START);
  const sync = () => {
    if (typedSec == null || typedSec > BOMB_MAX) return;
    setTime(typedSec); // running: corrects it; stopped: shows it and waits for ▶
    setTyped('');
  };

  return (
    <div className={`bomb-timer ${running ? 'running' : ''}`} title="The bomb's timer (from 8:00). It starts and stops with the needy reminder.">
      <button
        type="button"
        className="bomb-timer-btn"
        onClick={() => (running ? stop() : start())}
        aria-pressed={running}
        title={running ? 'Stop the bomb timer and the needy reminder' : `Press as the bomb starts: counts down from ${fmtClock(preset != null ? preset : BOMB_START)} and the needy reminder starts too`}
      >
        <span className="needy-timer-icon" aria-hidden="true">{running ? '■' : '▶'}</span>
        {!running && <span>TIMER</span>}
      </button>
      <input
        className="bomb-timer-clock"
        value={typing ? typed : shown}
        placeholder={shown}
        onFocus={() => { setTyped(''); setTyping(true); }}
        onChange={(e) => { setTyping(true); setTyped(typeClock(e.target.value)); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { sync(); setTyping(false); e.currentTarget.blur(); }
          else if (e.key === 'Escape') { setTyped(''); setTyping(false); e.currentTarget.blur(); }
        }}
        onBlur={() => { if (typing) sync(); setTyped(''); setTyping(false); }}
        inputMode="numeric"
        spellCheck="false"
        autoComplete="off"
        aria-label="The bomb's timer: type what it shows now"
        title="Click and type what the bomb's timer shows (6:42, or just 642), then Enter: corrects a running timer; a stopped one shows it and starts from it when you press ▶"
      />
      {wait > 0 && <span className="bomb-timer-wait" title="The timer starts counting down in this many seconds">in {wait}</span>}
    </div>
  );
}
