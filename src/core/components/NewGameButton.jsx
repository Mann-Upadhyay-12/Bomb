import React, { useEffect, useState } from 'react';
import { startNewGame, GAME_ITEMS } from '../newGame.js';
import { useTouchScreen, tapWord } from '../../utils/touch.js';
import { useRoom, roomNewGame, nameOf, sayError } from '../room/roomClient.js';

/**
 * NEW GAME: forgets everything that changes per game (newGame.js). It takes two presses, the second
 * within 4 s, because it throws away manuals that took a while to paste. No toast (the bomb app has
 * none): the button itself says it worked.
 *
 * In a room the game data is everyone's: anyone's New game starts the next game for the whole room
 * (until 2026-12-14 only the host's could).
 */
export function NewGameButton({ className = '' }) {
  const touch = useTouchScreen();
  const { room, newGame } = useRoom();
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  useEffect(() => {
    if (!done && !error) return undefined;
    const t = setTimeout(() => { setDone(false); setError(''); }, 2500);
    return () => clearTimeout(t);
  }, [done, error]);
  // someone started a new game (also when that's someone else's app): say so for a moment
  const [byNote, setByNote] = useState('');
  useEffect(() => {
    if (!newGame || Date.now() - newGame.at > 3000) return undefined;
    setByNote(newGame.by && room && newGame.by !== room.me ? nameOf(newGame.by) : '');
    setDone(true);
    return undefined;
  }, [newGame]);

  const press = async () => {
    if (busy) return;
    if (!armed) { setArmed(true); setDone(false); setError(''); return; }
    setArmed(false);
    if (room) {
      setBusy(true);
      try { await roomNewGame(); setByNote(''); setDone(true); }
      catch (e) { setError(sayError(e)); }
      finally { setBusy(false); }
      return;
    }
    startNewGame();
    setByNote('');
    setDone(true);
  };

  const label = busy ? '🆕 STARTING…'
    : error ? 'COULDN’T START — TRY AGAIN'
    : armed ? `${tapWord(touch, true)} AGAIN TO CLEAR${room ? ' FOR THE ROOM' : ''}`
    : done ? `✓ NEW GAME STARTED${byNote ? ` (by ${byNote})` : ''}`
    : '🆕 NEW GAME';

  return (
    <button
      type="button"
      className={`newgame-btn ${armed ? 'armed' : ''} ${done ? 'done' : ''} ${className}`}
      onClick={press}
      aria-disabled={busy ? 'true' : undefined}
      title={error || `New game${room ? ' for the whole room' : ''}: forget ${GAME_ITEMS.join(', ')}`}
    >
      {label}
    </button>
  );
}
