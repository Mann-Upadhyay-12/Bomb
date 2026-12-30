import React, { useState } from 'react';
import { useBombClock, bombSecondsLeft, bombStartsIn, parseClock, typeClock, fmtClock, useNow, BOMB_START, strikesOf, nextStrike } from '../bombClock.js';

/**
 * The bomb's timer in the top bar, counting down from 8:00 — for modules that may only be disarmed
 * while a digit is on the timer (Batteries: a 5 shows at 5:xx, x:5x and x:x5). ▶ as the bomb starts;
 * or type what the bomb's timer shows ("6:42", or just 642) and Enter, to start or fix it mid-game. It is the
 * needy reminder's clock too (bombClock.js): starting or stopping one does the same to the other.
 * A typed time never starts the timer by itself: it corrects a running one, or waits for ▶.
 * ✗ after a mistake: the 1st takes 1:00 off the timer, the 2nd 2:00 (gameRules.js); ↶ takes it back.
 * Generate Level's ▶ START LEVEL starts it at the board's timer 3 s after the press: "in 3, 2, 1" shows.
 */
export function BombTimer() {
  const { clock, running, preset, start, stop, setTime, strike, unstrike } = useBombClock();
  const now = useNow(running, 200);
  const [typed, setTyped] = useState('');
  const left = bombSecondsLeft(clock, now);
  const wait = bombStartsIn(clock, now);
  const typedSec = parseClock(typed);
  const strikes = strikesOf(clock);
  const off = nextStrike(clock);
  const sync = () => {
    if (typedSec == null || typedSec > BOMB_START) return;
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
        title={running ? 'Stop the bomb timer and the needy reminder' : `Press as the bomb starts: the timer counts down from ${fmtClock(preset != null ? preset : BOMB_START)} and the needy reminder starts too`}
      >
        <span className="needy-timer-icon" aria-hidden="true">{running ? '■' : '▶'}</span>
        {!running && <span>TIMER</span>}
      </button>
      <span className="bomb-timer-clock" aria-live="off">{fmtClock(running ? left : preset != null ? preset : BOMB_START)}</span>
      {wait > 0 && <span className="bomb-timer-wait" title="The timer starts counting down in this many seconds">in {wait}</span>}
      {running && wait === 0 && (
        <button
          type="button"
          className={`bomb-timer-strike ${strikes ? 'on' : ''}`}
          onClick={strike}
          disabled={off == null}
          title={off == null ? 'No strikes left: the next mistake ends the bomb' : `Press after a mistake: takes ${fmtClock(off)} off the timer, like the bomb does`}
        >
          {strikes ? '✗'.repeat(strikes) : '✗'}{off == null ? ' LAST LIFE' : ` −${fmtClock(off)}`}
        </button>
      )}
      {running && strikes > 0 && (
        <button type="button" className="bomb-timer-strike" onClick={unstrike} title="Take the last strike back" aria-label="Take the last strike back">↶</button>
      )}
      <input
        value={typed}
        onChange={(e) => setTyped(typeClock(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter') sync(); }}
        onBlur={() => { if (typedSec != null) sync(); }}
        placeholder={running ? 'fix' : 'or 6:42'}
        inputMode="numeric"
        spellCheck="false"
        aria-label="What the bomb's timer shows now"
        title="Type what the bomb's timer shows (6:42, or just 642), then Enter: corrects a running timer; a stopped one shows it and starts from it when you press ▶"
      />
    </div>
  );
}
