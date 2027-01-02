import React, { useState, useEffect } from 'react';
import { MAZE_SIZE, solveMazeBFS } from './mazeSolver.js';
import { detectMazeDots, isDotsImage } from './mazeVision.js';
import { loadMazeManual, mazeManualStore, useMazeManual } from './mazeStrip.js';
import { useInstance } from '../../core/InstanceContext.jsx';
import { useAppState } from '../../core/AppStateContext.jsx';
import { ReadError } from '../../core/readError.js';
import { useStrikes } from '../../core/bombClock.js';
import { useMissing } from '../../core/missing.js';
import { strikeFlips, OPPOSITE_DIR } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useCardState } from '../../core/room/useCardState.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { MazeWorking } from './working.jsx';

export const SAMPLE_MAZE_WALLS = [
  [{u:true,d:true,l:true,r:false},{u:true,d:true,l:false,r:false},{u:true,d:true,l:false,r:false},{u:true,d:false,l:false,r:true},{u:true,d:false,l:false,r:false},{u:true,d:false,l:false,r:false},{u:true,d:false,l:false,r:true},{u:true,d:false,l:false,r:true}],
  [{u:false,d:false,l:true,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:false,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:true}],
  [{u:false,d:false,l:true,r:true},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:false,l:false,r:false},{u:false,d:true,l:false,r:true}],
  [{u:false,d:true,l:true,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:false,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:true}],
  [{u:false,d:false,l:true,r:false},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:true},{u:false,d:false,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:false,l:false,r:true}],
  [{u:false,d:false,l:true,r:false},{u:false,d:false,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:false,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true}],
  [{u:false,d:false,l:true,r:true},{u:false,d:false,l:false,r:true},{u:false,d:false,l:false,r:false},{u:false,d:false,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:false,l:false,r:true}],
  [{u:false,d:true,l:true,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:false},{u:false,d:true,l:false,r:true}]
];

const blankWalls = (n) => Array.from({ length: n }, () =>
  Array.from({ length: n }, () => ({ u: false, d: false, l: false, r: false })));

export function MazeModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();
  // Several Maze cards share one manual strip: card #n solves on maze #n of it
  const inst = useInstance();
  const myIndex = inst ? inst.index : 0;
  const { mazes } = useMazeManual();
  const myMaze = mazes[myIndex] || null;
  const wallsLoaded = Boolean(myMaze);
  useMissing(!wallsLoaded && 'manual');

  // in a room: the room's (a teammate sees what is tapped or typed here)
  const [startPos, setStartPos] = useCardState('startPos', { r: 0, c: 0 });
  const [pickedGoal, setGoalPos] = useCardState('goalPos', null); // null: not known yet, drawn in the far corner
  // squares per side: the manual's, else the defuser picture's, else the game's (6; mazes were 8 before)
  const [dotsSize, setDotsSize] = useCardState('dotsSize', 0);
  const size = myMaze ? myMaze.grid.length : dotsSize || MAZE_SIZE;
  const wallsGrid = React.useMemo(() => (myMaze ? myMaze.grid : blankWalls(size)), [myMaze, size]);
  const goalPos = pickedGoal || { r: size - 1, c: size - 1 };
  // which dot is known (from a picture or a tap): a card cut from a whole-bomb picture shows only the
  // yellow goal, and the start must not silently stay at (1,1)
  const [seen, setSeen] = useCardState('seen', { start: false, goal: false });
  const dotsLoaded = seen.start && seen.goal;
  const dotsMissing = seen.start !== seen.goal ? (seen.start ? 'goal' : 'start') : '';
  const [tapSets, setTapSets] = useState('start'); // what a tap / left-click on the board moves
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');

  // Solve BFS
  // Only solve once both the walls and the start/goal dots are known (matches original behaviour)
  const sizesDiffer = wallsLoaded && dotsSize > 0 && dotsSize !== size;
  const offBoard = [startPos, goalPos].some(p => p.r >= size || p.c >= size);
  const ready = wallsLoaded && dotsLoaded && !sizesDiffer && !offBoard;
  const rawPath = ready ? solveMazeBFS(wallsGrid, startPos, goalPos) : null;
  const path = rawPath || [];
  // at 1 strike every direction is reversed: the way through stays, the keys pressed for it change
  const reversed = strikeFlips(useStrikes());
  const moves = path.map(p => (reversed ? OPPOSITE_DIR[p.move] : p.move)).join('');
  // The game is played with W A S D, so that is the answer that gets copied
  const WASD = { U: 'W', L: 'A', D: 'S', R: 'D' };
  const wasd = moves.split('').map(m => WASD[m] || m).join('');
  const placeholder = !wallsLoaded && !dotsLoaded
    ? 'PASTE MANUAL STRIP & SCREENSHOT'
    : !wallsLoaded
    ? `NEED MANUAL (MAZE #${myIndex + 1})`
    : dotsMissing
    ? `TAP THE ${dotsMissing === 'start' ? 'START (🔴)' : 'GOAL (🟡)'} ON THE BOARD`
    : !dotsLoaded
    ? 'NEED DEFUSER SCREENSHOT'
    : sizesDiffer
    ? `MANUAL IS ${size}×${size}, SCREENSHOT IS ${dotsSize}×${dotsSize} — NOT THE SAME MAZE`
    : offBoard
    ? 'TAP THE START AND GOAL AGAIN'
    : (startPos.r === goalPos.r && startPos.c === goalPos.c)
    ? 'START = GOAL'
    : 'NO PATH FOUND — CHECK WALLS';

  useEffect(() => {
    const fresh = answerChanged(wasd); // false when only isActive changed
    if (!isActive) return;
    setLastCopyString(wasd);
    if (copyOnDecode && fresh && wasd) {
      copy(wasd);
    }
  }, [wasd, isActive]);

  const readDots = (img) => {
    const dots = detectMazeDots(img);
    setDotsSize(dots.grid ? dots.size : 0);
    if (dots.startPos) setStartPos(dots.startPos);
    if (dots.goalPos) setGoalPos(dots.goalPos);
    setSeen({ start: Boolean(dots.startPos), goal: Boolean(dots.goalPos) });
    // one dot missing: a tap on the board sets that one
    if (!dots.startPos) setTapSets('start');
    else if (!dots.goalPos) setTapSets('goal');
  };

  // The defuser's screenshot (red/yellow dots) is this card's; anything else is the manual —
  // a strip fills every card (maze #n → card #n), a single maze fills this card.
  const handleImage = (img, dataUri, fileBlob) => {
    setLastImage(img, fileBlob);
    if (isDotsImage(img)) {
      setPreviewUri(dataUri);
      setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
      readDots(img);
      showToast(`MAZE #${myIndex + 1}: DOTS DETECTED ✓`);
      return;
    }
    let n = 0;
    try { n = loadMazeManual(img, myIndex); } catch (e) { n = 0; }
    if (!n) throw new ReadError('Couldn’t read a maze in that picture, so nothing was changed. Paste it again.');
    if (n === 1) { showToast(`MAZE #${myIndex + 1}: WALLS LOADED ✓`); return; }
    const room = inst && inst.grow ? inst.grow(n) : (inst ? inst.count : 1);
    if (n > room) throw new ReadError(`That manual has ${n} mazes, but there ${room > 1 ? `are only ${room} Maze cards` : 'is only one Maze card'} here.`);
  };

  const handleSample = () => {
    mazeManualStore.setOne(myIndex, { grid: SAMPLE_MAZE_WALLS, count: 0, fallback: false, thumb: null });
    setStartPos({ r: 0, c: 0 });
    setGoalPos({ r: 7, c: 7 });
    setDotsSize(0);
    setSeen({ start: true, goal: true });
    showToast('SAMPLE MAZE LOADED ✓');
  };

  // Clears this card's screenshot; the manual strip is shared (cleared from the bar on top)
  const handleClear = () => {
    setStartPos({ r: 0, c: 0 });
    setGoalPos(null);
    setDotsSize(0);
    setSeen({ start: false, goal: false });
    setPreviewUri('');
    setPreviewMeta('');
    setLastImage(null, null);
    setLastCopyString('');
    showToast('MAZE SCREENSHOT CLEARED ✓');
  };

  const copyItems = [];
  if (moves) {
    copyItems.push({ label: `WASD (${wasd})`, value: wasd });
    copyItems.push({ label: `U/D/L/R (${moves})`, value: moves });
    const arrowMoves = moves.split('').map(m => (m === 'U' ? '↑' : m === 'D' ? '↓' : m === 'L' ? '←' : '→')).join(' ');
    copyItems.push({ label: `ARROWS (${arrowMoves})`, value: arrowMoves });
  }

  const stampStats = `STEPS: ${path.length} | START: (${startPos.r + 1},${startPos.c + 1}) | GOAL: (${goalPos.r + 1},${goalPos.c + 1})`;

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone
              onImage={handleImage}
              icon="🧩 🔴 🟡"
              title="Click here, then paste the defuser's screenshot"
              sub={<>red dot = start, yellow dot = goal · the manual strip can be pasted or dropped <b>anywhere</b> — maze #n goes to card #n</>}
            />
          }
          preview={
            previewUri ? (
              <div className="preview-row show">
                <img src={previewUri} alt="uploaded preview" />
                <span>{previewMeta}</span>
                <button type="button" className="preview-clear-btn" onClick={() => { setPreviewUri(''); setPreviewMeta(''); }}>✕</button>
              </div>
            ) : null
          }
          controls={
            <>
              <button className="reset-btn" type="button" onClick={handleClear} data-card-clear>
                clear
              </button>
            </>
          }
        >
          <div className="maze-status-row">
            <span className={`maze-status-tag ${wallsLoaded ? 'ok' : ''}`}>
              {wallsLoaded ? `WALLS: MANUAL MAZE #${myIndex + 1} ✓` : `WALLS: waiting for the manual (maze #${myIndex + 1})`}
            </span>
            <span className={`maze-status-tag ${dotsLoaded ? 'ok' : ''}`}>
              {dotsLoaded ? 'DOTS ✓'
                : dotsMissing === 'start' ? 'GOAL 🟡 ✓ · the start (🔴) isn’t on this picture: tap it on the board, or paste the maze’s own screenshot'
                : dotsMissing === 'goal' ? 'START 🔴 ✓ · the goal (🟡) isn’t on this picture: tap it on the board (🟡 GOAL)'
                : 'DOTS: waiting for the defuser screenshot'}
            </span>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {wasd && <StrikeNote id="maze" />}
        <AnswerPanel
          label="SOLVED MAZE (WASD)"
          stats={stampStats}
          answers={wasd ? wasd.split('') : []}
          copyValue={wasd}
          placeholder={placeholder}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title={`MAZE BOARD (${size}×${size}) — Red=Start (${startPos.r + 1},${startPos.c + 1}), Yellow=Goal (${goalPos.r + 1},${goalPos.c + 1})`}
        >
          <MazeWorking
            wallsGrid={wallsGrid}
            startPos={startPos}
            goalPos={goalPos}
            foundPath={path}
            reversed={reversed}
            tapSets={tapSets}
            onTapSets={setTapSets}
            onCellLeftClick={(r, c) => { (tapSets === 'goal' ? setGoalPos : setStartPos)({ r, c }); setSeen(tapSets === 'goal' ? (v) => ({ ...v, goal: true }) : (v) => ({ ...v, start: true })); }}
            onCellRightClick={(r, c) => { setGoalPos({ r, c }); setSeen((v) => ({ ...v, goal: true })); }}
          />
        </WorkingPanel>
      }
    />
  );
}

export const mazeModule = {
  id: 'maze',
  tabId: 'tabMaze',
  tabLabel: '🧩 MAZE (6×6)',
  eyebrow: 'MAZE SOLVER',
  title: 'Maze Vision',
  sub: 'Paste or drop the <b>manual strip</b> anywhere — one image for every maze, any number stacked; maze #n is solved on card #n. Then paste the <b>defuser\'s screenshot</b> (red dot = start, yellow = goal) on each card. Shortest path by BFS, copied as directions (e.g. <code>DSSDW</code>).',
  Component: MazeModule
};
