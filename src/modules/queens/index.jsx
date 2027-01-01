import React, { useState } from 'react';
import { solveQueensPuzzle, queenSquare } from './queensSolver.js';
import { readQueensImage } from './queensVision.js';
import { ReadError } from '../../core/readError.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useStrikes } from '../../core/bombClock.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { strikeFlips } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useCardState } from '../../core/room/useCardState.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { QueensWorking } from './working.jsx';

export function QueensModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  // in a room: the room's (a teammate sees what is tapped or typed here)
  const [regionGrid, setRegionGrid] = useCardState('regionGrid', []);
  const [queensMap, setQueensMap] = useCardState('queensMap', []);
  // the board must have exactly one solution: none or several means the regions were misread
  const [found, setFound] = useCardState('found', null); // { solutions, regions }
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');
  const answerChanged = useAnswerGate();

  // at 1 strike rows count from bottom to top: only the squares' names change, not the solution
  const upward = strikeFlips(useStrikes());
  const coords = [];
  if (queensMap.length) {
    for (let c = 0; c < 8; c++) {
      for (let r = 0; r < 8; r++) {
        if (queensMap[r][c]) coords.push(queenSquare(r, c, upward));
      }
    }
  }
  const answer = coords.join(' ');
  React.useEffect(() => {
    const fresh = answerChanged(answer); // false when only isActive changed
    if (!isActive) return;
    setLastCopyString(answer);
    if (copyOnDecode && fresh && coords.length === 8) copy(answer);
  }, [answer, isActive]);

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
    setLastImage(img, fileBlob);

    const read = readQueensImage(img);
    if (!read) {
      setRegionGrid([]); setQueensMap([]); setFound(null); // the last board's queens don't answer for this one
      throw new ReadError('Couldn’t find the 8×8 board in that picture. The whole board has to be in it, straight.');
    }
    setRegionGrid(read.grid);

    // not 8 colours: misread, so no answer from it
    const solutions = read.regions === 8 ? solveQueensPuzzle(read.grid) : [];
    setFound({ solutions: solutions.length, regions: read.regions });
    const newMap = Array.from({ length: 8 }, () => Array(8).fill(false));
    if (solutions && solutions.length > 0) {
      const sol = solutions[0];
      for (let r = 0; r < 8; r++) {
        newMap[r][sol[r]] = true;
      }
    }
    setQueensMap(newMap);
  };

  const handleSample = () => {
    // Region ids are 1-based, matching readQueensImage()
    const sampleRegions = [
      [1, 1, 2, 2, 2, 3, 3, 3],
      [1, 1, 1, 2, 2, 3, 3, 3],
      [4, 1, 1, 2, 5, 5, 3, 6],
      [4, 4, 1, 5, 5, 5, 6, 6],
      [4, 4, 7, 7, 5, 5, 6, 6],
      [4, 7, 7, 7, 7, 8, 8, 6],
      [7, 7, 7, 7, 8, 8, 8, 8],
      [7, 7, 7, 8, 8, 8, 8, 8]
    ];
    setRegionGrid(sampleRegions);
    const solutions = solveQueensPuzzle(sampleRegions);
    setFound(null);
    const newMap = Array.from({ length: 8 }, () => Array(8).fill(false));
    if (solutions && solutions.length > 0) {
      const sol = solutions[0];
      for (let r = 0; r < 8; r++) {
        newMap[r][sol[r]] = true;
      }
    }
    setQueensMap(newMap);
    showToast('SAMPLE QUEENS BOARD LOADED ✓');
  };

  const handleReset = () => {
    setRegionGrid([]);
    setQueensMap([]);
    setFound(null);
    setPreviewUri('');
    setPreviewMeta('');
    setLastImage(null, null);
    setLastCopyString('');
    showToast('QUEENS CLEARED ✓');
  };

  const handleCellToggle = (r, c) => {
    const updatedMap = queensMap.map((row, ri) =>
      row.map((cell, ci) => (ri === r && ci === c ? !cell : cell))
    );
    setQueensMap(updatedMap);
  };

  const copyItems = [];
  if (coords.length > 0) {
    copyItems.push({
      label: `COPY ALL QUEENS (${coords.length})`,
      value: coords.join(' ')
    });
    coords.forEach(coord => {
      copyItems.push({ label: `👑 ${coord}`, value: coord });
    });
  }

  const stampStats = `QUEENS: ${coords.length} / 8`;

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone shareReading
              onImage={handleImage}
              icon="👑 🟧 🟩 🟪 🟦"
              title="Click here, then paste a Queens board screenshot"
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
              <button className="reset-btn" type="button" onClick={handleReset} data-card-clear>
                clear
              </button>
            </>
          }
        />
      }
      answers={
        <>
        {coords.length > 0 && <StrikeNote id="queens" />}
        {found && found.solutions !== 1 && (
          <div className="module-hint bad">⚠ {found.solutions === 0 ? 'No solution' : `${found.solutions} solutions fit (the first is shown)`}{found.regions !== 8 ? ` and ${found.regions} colours were found instead of 8` : ''} — a colour was probably misread. Check the regions below, or paste the picture again.</div>
        )}
        <AnswerPanel
          label="SOLVED QUEEN COORDINATES"
          stats={stampStats}
          answers={coords.length ? coords.map(c => `👑 ${c}`) : []}
          copyValue={coords.join(' ')}
          placeholder={regionGrid.length ? 'NO VALID SOLUTION — CHECK REGIONS' : '— — —'}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="QUEENS BOARD — 8 detected regions; click cell to toggle queen"
        >
          <QueensWorking
            regionGrid={regionGrid}
            queensMap={queensMap}
            onCellToggle={handleCellToggle}
            upward={upward}
          />
        </WorkingPanel>
      }
    />
  );
}

export const queensModule = {
  id: 'queens',
  tabId: 'tabQueens',
  tabLabel: '👑 QUEENS (8×8)',
  eyebrow: 'QUEENS REGION SOLVER',
  title: 'Queens Vision',
  sub: 'Upload or paste an image of the 8×8 Queens board with colored regions. It automatically detects the 8 regions, solves 8-Queens placement, and copies coordinates to your clipboard!',
  Component: QueensModule
};
