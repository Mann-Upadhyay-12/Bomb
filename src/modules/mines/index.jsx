import React, { useState, useEffect, useRef } from 'react';
import { MINES_ROWS, MINES_COLS, MINES_TOTAL, solveMinesGrid, finishCheck, sameMinesBoard } from './minesSolver.js';
import { parseMinesBoardFromImage } from './minesVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useStrikes } from '../../core/bombClock.js';
import { MAX_STRIKES } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { MinesWorking } from './working.jsx';

export function MinesModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  const [gridData, setGridData] = useState([]);
  const [iteration, setIteration] = useState(0);
  const [prevSafeSet, setPrevSafeSet] = useState(new Set());
  const [currentSafeSet, setCurrentSafeSet] = useState(new Set());
  const [countInfo, setCountInfo] = useState(null); // what the mine total decided: { countOk, byCount }
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');

  // Strikes make every number too high by that many. The picture keeps the count it was taken under:
  // after a new strike the numbers on it are still the old ones, until a new picture comes.
  const strikes = useStrikes();
  const [tooHigh, setTooHigh] = useState(0);

  // Process image when supplied
  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
    setLastImage(img, fileBlob);

    const parsedGrid = parseMinesBoardFromImage(img);
    let nextPrev = new Set(prevSafeSet);
    // a new bomb's board starts over: the last board's safe squares used to be left out of its answer
    let nextIter = sameMinesBoard(gridData, parsedGrid) ? iteration : 0;

    if (nextIter === 0) {
      nextIter = 1;
      nextPrev.clear();
    } else {
      currentSafeSet.forEach(s => nextPrev.add(s));
      nextIter++;
    }

    setTooHigh(strikes);
    runSolve(parsedGrid, nextPrev, nextIter, strikes);
  };

  const runSolve = (grid, prevSet, currentIter, high = tooHigh) => {
    if (!grid || !grid.length) return;
    // the game always hides the same number of mines: that settles end-of-board 50/50s the numbers can't
    const { safeList, countOk, byCount } = solveMinesGrid(grid, { totalMines: MINES_TOTAL, tooHigh: high });

    const newSafeList = safeList.filter(n => !prevSet.has(n));
    newSafeList.sort((a, b) => {
      const ca = a[0], cb = b[0], ra = parseInt(a.slice(1)), rb = parseInt(b.slice(1));
      return ca !== cb ? ca.localeCompare(cb) : ra - rb;
    });

    const newSet = new Set(newSafeList);
    setGridData([...grid]);
    setPrevSafeSet(prevSet);
    setCurrentSafeSet(newSet);
    setCountInfo({ countOk, byCount });
    setIteration(currentIter);

    if (isActive) {
      const copyString = newSafeList.join(' ');
      setLastCopyString(copyString);

      if (copyOnDecode && copyString) {
        copy(copyString);
      }
    }
  };

  // the numbers on this picture are `n` too high after all (it was taken before / after the strike)
  const changeTooHigh = (n) => {
    setTooHigh(n);
    runSolve(gridData.map(row => row.map(cell => ({ ...cell }))), prevSafeSet, iteration || 1, n);
  };

  // Reset actions
  const resetRound = (clearBoard = false) => {
    if (clearBoard) {
      setGridData([]);
      setIteration(0);
      setPrevSafeSet(new Set());
      setCurrentSafeSet(new Set());
      setCountInfo(null);
      setPreviewUri('');
      setPreviewMeta('');
      setLastImage(null, null);
      setLastCopyString('');
      showToast('BOARD & HISTORY CLEARED ✓');
    } else {
      if (gridData.length > 0) {
        const clearedPrev = new Set();
        setIteration(1);
        runSolve(gridData, clearedPrev, 1);
        showToast('ROUND RESET — HISTORY CLEARED ✓');
      } else {
        setIteration(0);
        setPrevSafeSet(new Set());
        setCurrentSafeSet(new Set());
        setLastCopyString('');
        showToast('HISTORY CLEARED ✓');
      }
    }
  };

  // Sample Mines board
  const handleSample = () => {
    const sampleBoard = Array.from({ length: MINES_ROWS }, (_, r) =>
      Array.from({ length: MINES_COLS }, (_, c) => ({
        r,
        c,
        name: String.fromCharCode(65 + c) + (r + 1),
        state: '#',
        isSafe: false,
        isMine: false
      }))
    );
    sampleBoard[3][3].state = 0;
    sampleBoard[3][4].state = 1;
    sampleBoard[3][5].state = 1;
    sampleBoard[4][3].state = 1;
    sampleBoard[4][4].state = 1;
    sampleBoard[4][5].state = 2;
    sampleBoard[2][3].state = 0;
    sampleBoard[2][4].state = 0;
    sampleBoard[2][5].state = 1;
    setIteration(1);
    setTooHigh(0);
    runSolve(sampleBoard, new Set(), 1, 0);
    showToast('SAMPLE MINES GRID LOADED ✓');
  };

  // Cell cycling
  const handleCellClick = (r, c) => {
    const cycle = ['#', 'F', 0, 1, 2, 3, 4, 5, 6, 7, 8];
    const newGrid = gridData.map(row => row.map(cell => ({ ...cell })));
    const cell = newGrid[r][c];
    cell.state = cycle[(cycle.indexOf(cell.state) + 1) % cycle.length];
    runSolve(newGrid, prevSafeSet, iteration || 1);
  };

  // Copy all current safe
  const copyAllCurrentSafe = () => {
    if (!gridData.length) return;
    const allSafe = [];
    for (let r = 0; r < MINES_ROWS; r++) {
      for (let c = 0; c < MINES_COLS; c++) {
        if (gridData[r][c].isSafe) allSafe.push(gridData[r][c].name);
      }
    }
    allSafe.sort((a, b) => {
      const ca = a[0], cb = b[0], ra = parseInt(a.slice(1)), rb = parseInt(b.slice(1));
      return ca !== cb ? ca.localeCompare(cb) : ra - rb;
    });
    if (allSafe.length) {
      copy(allSafe.join(' '));
      showToast('ALL SAFE COPIED ✓');
    } else {
      showToast('NO SAFE SQUARES FOUND');
    }
  };

  const newSafeArray = Array.from(currentSafeSet);
  const allKnownSet = new Set([...prevSafeSet, ...currentSafeSet]);
  const sortedAllKnown = Array.from(allKnownSet).sort((a, b) => {
    const ca = a[0], cb = b[0], ra = parseInt(a.slice(1)), rb = parseInt(b.slice(1));
    return ca !== cb ? ca.localeCompare(cb) : ra - rb;
  });

  const curRound = iteration || 1;
  // every covered square left is a sure mine or one of the squares this input clicks → it finishes Mines
  const finish = gridData.length ? finishCheck(gridData, currentSafeSet) : null;
  const stampTitle = finish && finish.solves ? '✅ THIS INPUT SOLVES MINES'
    : curRound > 1 ? `NEW SAFE SQUARES (ROUND #${curRound})` : 'GUARANTEED SAFE SQUARES';
  const stampStats = `NEW: ${newSafeArray.length} SAFE | TOTAL: ${allKnownSet.size} | MINES: ${
    gridData.flat().filter(c => c.isMine || c.state === 'F').length
  }/${MINES_TOTAL} (ROUND #${curRound})`;
  // new safe squares that only the mine total decided (the numbers alone allow either way)
  const countSafe = countInfo && gridData.length ? countInfo.byCount.safe.filter(n => currentSafeSet.has(n)) : [];
  const countMines = countSafe.length ? countInfo.byCount.mines : [];

  // Build copy lines items
  const copyItems = [];
  if (newSafeArray.length > 0) {
    copyItems.push({
      label: `COPY NEW SAFE (${newSafeArray.length})`,
      value: newSafeArray.join(' ')
    });
    newSafeArray.forEach(sq => {
      copyItems.push({ label: sq, value: sq });
    });
  }
  if (sortedAllKnown.length > 0) {
    copyItems.push({
      label: `COPY ALL KNOWN (${sortedAllKnown.length})`,
      value: sortedAllKnown.join(' ')
    });
  }

  const legend = (
    <div className="legend" style={{ display: 'flex' }}>
      <div className="legend-item"><div className="legend-box new-safe"></div> New Safe</div>
      <div className="legend-item"><div className="legend-box prev-safe"></div> Known Safe</div>
      <div className="legend-item"><div className="legend-box mine"></div> Mine</div>
      <div className="legend-item"><div className="legend-box cov"></div> Covered</div>
    </div>
  );

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone
              onImage={handleImage}
              icon="💣 🚩 1 2 3"
              title="Click here, then paste an image"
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
              <button className="reset-btn" type="button" onClick={() => resetRound(true)} data-card-clear>
                clear
              </button>
              <button
                className="reset-btn"
                type="button"
                title="Reset Mines round history for new puzzle"
                onClick={() => resetRound(false)}
              >
                ↺ new round
              </button>
            </>
          }
        >
          {/* the squares known so far, once there are any (the counts are on the answer) */}
          {sortedAllKnown.length > 0 && (
            <div className="mines-config">
              <div className="mines-history-head">
                <span className="search-config-label">KNOWN SAFE SO FAR</span>
                <button type="button" className="bg-btn" title="Copy all guaranteed safe squares on current board" onClick={copyAllCurrentSafe}>
                  COPY ALL CURRENT SAFE
                </button>
              </div>
              <div className="mines-history-tags">
                {sortedAllKnown.map(name => {
                  const isNew = currentSafeSet.has(name);
                  return (
                    <span key={name} className={`mines-tag ${isNew ? 'new' : 'past'}`}>
                      {name}{isNew ? ' ★' : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </ModuleInput>
      }
      answers={
        <>
          {gridData.length > 0 && <StrikeNote id="mines" strikes={tooHigh} />}
          {gridData.length > 0 && (strikes > 0 || tooHigh > 0) && (
            <div className="strike-pick">
              <span>{strikes !== tooHigh ? <>⚠ The bomb has <b>{strikes}</b> strike{strikes === 1 ? '' : 's'} now: paste a new picture, or say what this one shows. </> : null}NUMBERS ON THIS PICTURE:</span>
              {Array.from({ length: MAX_STRIKES + 1 }, (_, n) => (
                <button key={n} type="button" className={`bg-btn ${tooHigh === n ? 'active' : ''}`} aria-pressed={tooHigh === n} onClick={() => changeTooHigh(n)}>{n ? `${n} TOO HIGH` : 'NORMAL'}</button>
              ))}
            </div>
          )}
          <AnswerPanel
            label={stampTitle}
            stats={stampStats}
            answers={newSafeArray}
            copyValue={newSafeArray.join(' ')}
            placeholder={gridData.length ? 'NO NEW SAFE SQUARES' : '— — —'}
          />
          {finish && finish.solves && (
            <div className="mines-finish">
              ✅ <b>Next input solves Mines</b> — {finish.safeLeft.length === 1 ? 'this is the last safe square' : `these are the last ${finish.safeLeft.length} safe squares`}; every other covered square is a mine.
            </div>
          )}
          {countSafe.length > 0 && (
            <div className="mines-finish count">
              🔢 <b>{countSafe.join(' ')}</b> {countSafe.length === 1 ? 'is' : 'are'} safe only because the board has {MINES_TOTAL} mines — the numbers alone can't tell
              {countMines.length ? <> (<b>{countMines.join(' ')}</b> {countMines.length === 1 ? 'is a mine' : 'are mines'})</> : null}.
            </div>
          )}
          {countInfo && countInfo.countOk === false && gridData.length > 0 && (
            <div className="mines-finish warn">
              ⚠ This board can't hold {MINES_TOTAL} mines — a square is probably misread. Check the board below (click a square to fix it).
            </div>
          )}
          {finish && !finish.solves && finish.allKnown && (
            <div className="mines-finish partial">
              ✅ Every square is known — clicking <b>{finish.earlier.join(' ')}</b> {newSafeArray.length ? <>as well as the new ones </> : null}solves Mines (still covered from an earlier round).
            </div>
          )}
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="DETECTED BOARD — click any cell to edit number/flag"
          legend={legend}
        >
          <MinesWorking
            gridData={gridData}
            prevSafeSet={prevSafeSet}
            onCellClick={handleCellClick}
          />
        </WorkingPanel>
      }
    />
  );
}

// Module descriptor for router
export const minesModule = {
  id: 'mines',
  tabId: 'tabMines',
  tabLabel: '💣 MINES (8×10)',
  eyebrow: 'MINESWEEPER LOGIC SOLVER',
  title: 'Bomb Vision',
  sub: 'Upload or paste an image of an 8×10 Minesweeper board (8 rows × 10 columns). It detects the grid, calculates <b>100% guaranteed safe squares</b>, and automatically copies the result (e.g. <code>A5 C4 H1 H2</code>) to your clipboard!',
  Component: MinesModule
};
