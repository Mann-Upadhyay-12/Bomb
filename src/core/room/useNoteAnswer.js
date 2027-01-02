import React from 'react';
import { useRoomCardId } from './roomCardContext.js';
import { noteAnswer, noteHint } from './roomBoard.js';

/**
 * Reports the answer a module card shows: to the room's answers board, and to Discord (the userscript's bar
 * under the module). AnswerPanel does it for most modules; one that draws its own answer box calls this.
 * answer: '' while there is none. hint: what is missing for it, or a warning about it. copy: what
 * copying it gives, when that isn't the answer as shown.
 */
export function useNoteAnswer(answer, hint = '', copy = '') {
  const card = useRoomCardId();
  const panel = React.useId();
  React.useEffect(() => { noteAnswer(card, panel, answer); }, [card, answer]);
  React.useEffect(() => { noteHint(card, panel, hint, copy); }, [card, hint, copy]);
  React.useEffect(() => () => { noteAnswer(card, panel, null); noteHint(card, panel, null); }, [card]);
}
