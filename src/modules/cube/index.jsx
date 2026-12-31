import React, { useState, useRef, useEffect } from 'react';
import { searchCube, validateCubeObs } from './cubeSolver.js';
import { detectCubeStickers, POS, sampleMedianRGB, cls } from './cubeVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useStrikes } from '../../core/bombClock.js';
import { strikeFlips, invertTurns } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { CubeWorking } from './working.jsx';
import { useCardState, useShareWork } from '../../core/room/useCardState.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';

export function CubeModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  // in a room, what the picture gave (the stickers) and the solver's answer are the room's: only the
  // app that took the picture reads it and solves, the teammates get both (core/room/useCardState.js)
  const [cells, setCells] = useCardState('cells', () => ({
    U: Array(9).fill('W'),
    F: Array(9).fill('G'),
    R: Array(9).fill('R')
  }));
  const [solved, setSolution] = useCardState('solution', ''); // the turns the cube needs
  // at 1 strike every turn goes the other way, so the opposite ones are entered
  const solution = strikeFlips(useStrikes()) ? invertTurns(solved) : solved;
  const [statusMsg, setStatusMsg] = useCardState('status', '');
  const shareWork = useShareWork();
  const answerChanged = useAnswerGate();
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');

  // Each solve gets a token; results from an older (superseded) solve are ignored
  const solveToken = useRef(0);
  // async results read the live tab state, not the one captured when the work started
  const activeRef = useRef(isActive);
  activeRef.current = isActive;

  const cellsToObs = (c) => {
    const obs = Array(54).fill(null);
    for (let i = 0; i < 9; i++) {
      obs[i] = c.U[i];
      obs[9 + i] = c.R[i];
      obs[18 + i] = c.F[i];
    }
    return obs;
  };

  const solve = async (currentCells = cells) => {
    const token = ++solveToken.current;
    setSolution('');
    setStatusMsg('Searching solution…');
    const obs = cellsToObs(currentCells);

    try {
      const res = await searchCube(obs, 10, () => token === solveToken.current);
      if (token !== solveToken.current || (res && res.cancelled)) return;
      if (res && res.invalid) {
        setSolution('');
        setStatusMsg('INVALID CUBE STATE — check sticker colours (wrong image?)');
        return;
      }
      if (res && res.timeout) {
        setSolution('');
        setStatusMsg('SEARCH TIMED OUT — check the sticker colours');
        return;
      }
      if (res && res.sols && res.sols.length > 0) {
        setSolution(res.sols[0]);
        setStatusMsg(res.len === 0 ? 'ALREADY SOLVED ✓' : `SOLVED (${res.len} moves)`);
      } else {
        setSolution('');
        setStatusMsg('NO SOLUTION FOUND (Check face colors)');
      }
    } catch (err) {
      if (token !== solveToken.current) return;
      setSolution('');
      setStatusMsg('Error: ' + err.message);
    }
  };

  // the answer (this app's solve, or a teammate's in a room) → the app's last answer, and the clipboard
  useEffect(() => {
    const fresh = answerChanged(solution);
    if (!activeRef.current) return;
    setLastCopyString(solution);
    if (copyOnDecode && fresh && solution) copy(solution);
  }, [solution, isActive]);

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
    setLastImage(img, fileBlob);

    const W = img.naturalWidth || img.width;
    const H = img.naturalHeight || img.height;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, W, H);

    const b = detectCubeStickers(img, data);
    let geo;
    if (b) {
      const w = b.x1 - b.x0, h = b.y1 - b.y0, V = [(b.x0 + b.x1) / 2, b.y0 + 0.465 * h];
      geo = [V, [V[0] - w / 2, V[1] - 0.233 * h], [V[0] + w / 2, V[1] - 0.233 * h], [V[0], V[1] + 0.52 * h]];
    } else {
      const s = W / 394;
      geo = [[183, 355], [90, 308], [278, 308], [183, 459]].map(p => [p[0] * s, p[1] * s]);
    }

    const [V, L, R, B] = geo;
    const g = {
      V,
      p: [L[0] - V[0], L[1] - V[1]],
      q: [R[0] - V[0], R[1] - V[1]],
      d: [B[0] - V[0], B[1] - V[1]]
    };

    const sampledCells = { U: [], F: [], R: [] };
    const sc = Math.max(W, H) / 300;
    for (const f of ['U', 'F', 'R']) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const [x, y] = POS[f](g, r, c);
          const rgb = sampleMedianRGB(img, data, x, y, sc);
          sampledCells[f].push(cls(...rgb));
        }
      }
    }

    if (!b && !validateCubeObs(cellsToObs(sampledCells))) {
      solveToken.current++;
      setSolution('');
      setStatusMsg("NO RUBIK'S CUBE DETECTED — wrong image?");
      showToast("No Rubik's Cube detected in image — wrong module?");
      return;
    }

    setCells(sampledCells);
    showToast('CUBE STICKERS READ ✓');
    return solve(sampledCells); // the reading is done once it's solved (the room gets both at once)
  };

  const handleCellColorCycle = (face, idx, nextColor) => {
    const nextFace = [...cells[face]];
    nextFace[idx] = nextColor;
    const nextCells = { ...cells, [face]: nextFace };
    shareWork(() => { setCells(nextCells); return solve(nextCells); });
  };

  const handleSample = () => {
    // a solved cube scrambled with R U F U' (solution U F' U' R'). The old sample (three top edges
    // cycled) needs 10+ quarter turns, so the search always timed out on it.
    const sampleCells = {
      U: ['W', 'W', 'Y', 'W', 'W', 'O', 'W', 'W', 'O'],
      F: ['G', 'G', 'Y', 'G', 'G', 'R', 'Y', 'Y', 'R'],
      R: ['G', 'G', 'R', 'G', 'R', 'R', 'G', 'R', 'R']
    };
    shareWork(() => { setCells(sampleCells); return solve(sampleCells); });
    showToast('SAMPLE CUBE LOADED & SOLVING ✓');
  };

  const handleClear = () => {
    solveToken.current++;
    const def = {
      U: Array(9).fill('W'),
      F: Array(9).fill('G'),
      R: Array(9).fill('R')
    };
    setCells(def);
    setSolution('');
    setStatusMsg('');
    setPreviewUri('');
    setPreviewMeta('');
    setLastImage(null, null);
    showToast('CUBE RESET ✓');
  };

  const copyItems = [];
  if (solution) {
    copyItems.push({ label: `COPY MOVES (${solution})`, value: solution });
    solution.split(' ').forEach(m => {
      copyItems.push({ label: m, value: m });
    });
  }

  const movesCount = solution ? solution.split(' ').filter(Boolean).length : 0;
  const stampStats = solution ? `MOVES: ${movesCount} | ALGORITHM: ${solution}` : 'READY';

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone
              shareReading
              onImage={handleImage}
              icon="🧊 🟩 🟥 ⬜"
              title="Click here, then paste a screenshot of the Rubik's cube"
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
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              className="bg-btn"
              style={{ borderColor: 'var(--brass)', color: 'var(--brass)', fontWeight: 700 }}
              onClick={() => solve(cells)}
            >
              ▶ SOLVE CUBE
            </button>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {solution && <StrikeNote id="cube" />}
        <AnswerPanel
          label="RUBIK'S CUBE SOLUTION ALGORITHM"
          stats={stampStats}
          answers={solution ? solution.split(' ') : []}
          copyValue={solution}
          placeholder={statusMsg || 'PRESS SOLVE ▶'}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="CUBE STICKER NET (TOP, FRONT-LEFT, FRONT-RIGHT FACES)"
        >
          <CubeWorking
            cells={cells}
            onCellColorCycle={handleCellColorCycle}
          />
        </WorkingPanel>
      }
    />
  );
}

export const cubeModule = {
  id: 'cube',
  tabId: 'tabCube',
  tabLabel: '🧊 RUBIK\'S CUBE',
  eyebrow: 'RUBIK\'S CUBE SOLVER',
  title: 'Cube Vision',
  sub: 'Upload a screenshot of the Rubik\'s Cube or click the squares to adjust colors. Finds the <b>optimal move sequence</b> to solve the puzzle and copies moves to your clipboard!',
  Component: CubeModule
};
