import React, { useState, useEffect, useRef } from 'react';
import { MAZE_SIZE, solveMazeBFS } from './mazeSolver.js';
import {
  detectMazeDots,
  processMazeManual,
  isStrip
} from './mazeVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';

export const mazeModule = {
  eyebrow: "HEIST BOMB SOLVER — MAZE MODULE",
  title: "Maze Solver",
  sub: "Helper side loads Manual Strip (1×2, 1×3, 1×8, etc.). Defuser side pastes screenshots manually one by one."
};

const MAX_MODULES = 9;
const blankGrid = () => Array.from({ length: MAZE_SIZE }, () =>
  Array.from({ length: MAZE_SIZE }, () => ({ u: false, d: false, l: false, r: false }))
);

const blankBomb = (index) => ({
  mappedMaze: index,
  start: { r: 0, c: 0 },
  goal: { r: 7, c: 7 },
  dotsReady: false,
  thumb: null,
  note: ''
});

// Robust clipboard image extractor supporting files, Data URIs, HTML <img>, and URLs
async function extractClipboardImage(e) {
  const cd = e.clipboardData;
  if (!cd) return null;

  // 1. Files / items
  if (cd.items && cd.items.length) {
    for (let i = 0; i < cd.items.length; i++) {
      const item = cd.items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          return await new Promise((resolve, reject) => {
            const rd = new FileReader();
            rd.onload = ev => {
              const im = new Image();
              im.onload = () => resolve(im);
              im.onerror = () => reject(new Error('Failed to load image from pasted file'));
              im.src = ev.target.result;
            };
            rd.onerror = () => reject(new Error('Failed to read file'));
            rd.readAsDataURL(file);
          });
        }
      }
    }
  }

  if (cd.files && cd.files.length) {
    for (let i = 0; i < cd.files.length; i++) {
      const file = cd.files[i];
      if (file.type.startsWith('image/')) {
        return await new Promise((resolve, reject) => {
          const rd = new FileReader();
          rd.onload = ev => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = () => reject(new Error('Failed to load image'));
            im.src = ev.target.result;
          };
          rd.onerror = () => reject(new Error('Failed to read file'));
          rd.readAsDataURL(file);
        });
      }
    }
  }

  // 2. HTML <img>
  const html = cd.getData('text/html');
  if (html) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const img = doc.querySelector('img');
      if (img && img.src) {
        return await new Promise((resolve, reject) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => resolve(im);
          im.onerror = () => {
            const im2 = new Image();
            im2.onload = () => resolve(im2);
            im2.onerror = () => reject(new Error('Failed to load pasted image URL'));
            im2.src = img.src;
          };
          im.src = img.src;
        });
      }
    } catch (_) {}
  }

  // 3. Text URL or data URI
  const text = cd.getData('text/plain') || cd.getData('text');
  if (text) {
    const trimmed = text.trim();
    if (/^(https?:\/\/|data:image\/|blob:)/i.test(trimmed)) {
      return await new Promise((resolve, reject) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => resolve(im);
        im.onerror = () => {
          const im2 = new Image();
          im2.onload = () => resolve(im2);
          im2.onerror = () => reject(new Error('Failed to load image from URL'));
          im2.src = trimmed;
        };
        im.src = trimmed;
      });
    }
  }

  return null;
}

export function MazeModule({ isActive = true, initialCount = 1 }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  // Dynamic module count (1..9)
  const [moduleCount, setModuleCount] = useState(() => Math.max(1, Math.min(MAX_MODULES, initialCount || 1)));
  const [activeBomb, setActiveBomb] = useState(0);

  // Target for next Ctrl+V paste: 'manual' or bomb index (0, 1, 2...)
  const [pasteTarget, setPasteTarget] = useState('manual');

  // Sync initialCount from props if missions mode changes
  useEffect(() => {
    if (initialCount && initialCount >= 1) {
      setModuleCount(Math.max(1, Math.min(MAX_MODULES, initialCount)));
    }
  }, [initialCount]);

  // Helper Side: Reference Mazes loaded from manual strip
  const [manualWalls, setManualWalls] = useState(() => {
    try {
      const sv = localStorage.getItem('maze_manual_walls_v2') || localStorage.getItem('maze8_walls_v1');
      if (sv) {
        const parsed = JSON.parse(sv);
        return Array.isArray(parsed) ? parsed : parsed.walls || [];
      }
    } catch (e) {}
    return [];
  });

  const manualLoaded = manualWalls.length > 0 && manualWalls.some(g => g.some(r => r.some(c => c.r || c.d)));
  const [manualStatus, setManualStatus] = useState(() =>
    manualLoaded ? `Manual loaded (${manualWalls.length} mazes) ✓` : 'No manual loaded'
  );
  const [manualThumbs, setManualThumbs] = useState([]);

  // Defuser Side: State for up to 9 bombs
  const [bombs, setBombs] = useState(() =>
    Array.from({ length: MAX_MODULES }, (_, i) => blankBomb(i))
  );

  // File input refs
  const manualFileRef = useRef(null);
  const bombFileRefs = useRef([]);

  // Compute answers for all active bombs
  const answers = Array.from({ length: moduleCount }, (_, i) => {
    const bomb = bombs[i];
    const refIdx = bomb.mappedMaze % Math.max(1, manualWalls.length);
    const walls = (manualWalls && manualWalls[refIdx]) || blankGrid();
    const hasWalls = walls.some(row => row.some(c => c.r || c.d));
    if (!hasWalls) return { text: '(load manual strip first)', ok: false, path: null };
    if (!bomb.dotsReady) return { text: '(paste bomb screenshot)', ok: false, path: null };
    const path = solveMazeBFS(walls, bomb.start, bomb.goal);
    if (!path) return { text: 'NO PATH — check walls/dots', ok: false, path: null };
    return { text: path.map(p => p.move).join(''), ok: true, path };
  });

  // Process helper manual strip (1x2, 1x3, 1x8, etc.)
  const handleLoadManualStrip = (img) => {
    try {
      const { res, layout, count } = processMazeManual(img);
      const newWalls = res.map(p => p.grid);
      setManualWalls(newWalls);
      setManualStatus(`Manual loaded (${count} maze${count > 1 ? 's' : ''}) ✓`);
      try {
        localStorage.setItem('maze_manual_walls_v2', JSON.stringify({ walls: newWalls, count }));
      } catch (e) {}

      // Automatically sync module count to match manual strip count
      setModuleCount(Math.min(MAX_MODULES, count));

      // Generate thumbnails with pink wall overlay
      const thumbs = res.map(p => {
        const cv = document.createElement('canvas');
        cv.width = 120;
        cv.height = 120;
        const ctx = cv.getContext('2d');
        const g = p.g, pad = g.gw * 0.04, cx = g.gx - pad, cy = g.gy - pad, cs = g.gw + 2 * pad;
        const cw = g.gw / MAZE_SIZE;
        ctx.fillStyle = '#101216';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(p.cv, cx, cy, cs, cs, 0, 0, cv.width, cv.height);
        ctx.strokeStyle = 'rgba(255, 61, 184, 0.95)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let r = 0; r < MAZE_SIZE; r++) {
          for (let c = 0; c < MAZE_SIZE; c++) {
            const cell = p.grid[r][c];
            const x0 = (g.gx + c * cw - cx) * (cv.width / cs);
            const y0 = (g.gy + r * cw - cy) * (cv.height / cs);
            const x1 = x0 + cw * (cv.width / cs);
            const y1 = y0 + cw * (cv.height / cs);
            if (cell.r) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
            if (cell.d) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
          }
        }
        ctx.stroke();
        return { dataUrl: cv.toDataURL(), wallCount: p.count };
      });
      setManualThumbs(thumbs);
      showToast(`Loaded ${count}-maze manual strip (${layout.cols}×${layout.rows}) ✓`);
    } catch (err) {
      console.error('Manual strip parse error:', err);
      setManualStatus('⚠ ' + err.message);
      showToast('⚠ Error: ' + err.message);
    }
  };

  // Clear manual
  const handleClearManual = () => {
    setManualWalls([]);
    setManualStatus('No manual loaded');
    setManualThumbs([]);
    try {
      localStorage.removeItem('maze_manual_walls_v2');
      localStorage.removeItem('maze8_walls_v1');
    } catch (e) {}
    showToast('Manual strip cleared');
  };

  // Process Defuser bomb screenshot for Bomb N
  const handleProcessBomb = (bombIdx, img) => {
    if (bombIdx < 0 || bombIdx >= moduleCount) return;
    const { startPos, goalPos } = detectMazeDots(img);

    // Save thumbnail
    const cv = document.createElement('canvas');
    cv.width = 80;
    cv.height = 80;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const thumbData = cv.toDataURL();

    setBombs(prev => {
      const next = [...prev];
      const b = { ...next[bombIdx] };
      b.thumb = thumbData;
      if (startPos) b.start = startPos;
      if (goalPos) b.goal = goalPos;
      b.dotsReady = Boolean(startPos || goalPos || b.dotsReady);
      b.note = b.dotsReady
        ? `R${(startPos?.r ?? b.start.r) + 1}C${(startPos?.c ?? b.start.c) + 1} → R${(goalPos?.r ?? b.goal.r) + 1}C${(goalPos?.c ?? b.goal.c) + 1}`
        : 'No dots detected (click grid to set)';
      next[bombIdx] = b;
      return next;
    });

    if (copyOnDecode) {
      const refIdx = bombs[bombIdx].mappedMaze;
      const walls = (manualWalls && manualWalls[refIdx]) || blankGrid();
      const s = startPos || bombs[bombIdx].start;
      const g = goalPos || bombs[bombIdx].goal;
      const path = solveMazeBFS(walls, s, g);
      if (path) {
        const moves = path.map(p => p.move).join('');
        copy(moves);
        setLastCopyString(moves);
      }
    }
  };

  // Helper to load File or Blob into an Image
  const loadFileAsImage = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

  // Global Ctrl+V clipboard handler with explicit target routing
  useEffect(() => {
    if (!isActive) return;
    const onPaste = async (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      try {
        const img = await extractClipboardImage(e);
        if (!img) return;
        e.preventDefault();
        try { setLastImage(img.src); } catch (_) {}

        const strip = isStrip(img);
        if (pasteTarget === 'manual' || strip) {
          handleLoadManualStrip(img);
          setPasteTarget(0);
          setActiveBomb(0);
        } else {
          const target = typeof pasteTarget === 'number' ? pasteTarget : activeBomb;
          handleProcessBomb(target, img);
          showToast(`Loaded Bomb ${target + 1} screenshot ✓`);
          const next = (target + 1) % moduleCount;
          setPasteTarget(next);
          setActiveBomb(next);
        }
      } catch (err) {
        console.error('Paste error:', err);
        showToast('⚠ Paste error: ' + err.message);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isActive, pasteTarget, activeBomb, moduleCount, manualWalls]);

  // Copy all answers
  const handleCopyAll = () => {
    const lines = answers.map((ans, idx) => `Ans ${idx + 1} : ${ans.ok ? ans.text : ''}`);
    const joined = lines.join('\n');
    copy(joined);
    setLastCopyString(joined);
    showToast('Copied all maze answers!');
  };

  return (
    <div className="maze-module-wrap">
      {/* Dynamic Module Count Selector (Matching wireseq.html) */}
      <div className="count-bar" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        background: 'var(--surface2)',
        border: '1.5px solid var(--brass)',
        borderRadius: '6px',
        padding: '8px 14px',
        marginBottom: '20px',
        flexWrap: 'wrap'
      }}>
        <span className="count-bar-label" style={{
          fontFamily: 'monospace',
          fontSize: '12px',
          fontWeight: 'bold',
          letterSpacing: '.08em',
          textTransform: 'uppercase',
          color: 'var(--brass)'
        }}>
          MAZE MODULES TO SOLVE:
        </span>
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {Array.from({ length: MAX_MODULES }, (_, i) => i + 1).map(n => (
            <button
              key={`count-btn-${n}`}
              type="button"
              className={`count-btn ${moduleCount === n ? 'active' : ''}`}
              style={{
                fontFamily: 'monospace',
                width: '32px',
                height: '30px',
                borderRadius: '4px',
                border: '1px solid var(--brass)',
                background: moduleCount === n ? 'var(--brass)' : 'transparent',
                color: moduleCount === n ? '#12141A' : 'var(--ink)',
                fontWeight: 'bold',
                cursor: 'pointer'
              }}
              onClick={() => {
                setModuleCount(n);
                if (activeBomb >= n) {
                  setActiveBomb(0);
                  if (typeof pasteTarget === 'number' && pasteTarget >= n) setPasteTarget(0);
                }
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'monospace' }}>
            Paste Target: <b>{pasteTarget === 'manual' ? 'HELPER MANUAL' : `BOMB #${pasteTarget + 1}`}</b>
          </span>
        </div>
      </div>

      {/* Helper Side: Manual Strip Reference (Prominent Card, click to target) */}
      <div className="card maze-manual-card" style={{
        background: 'var(--surface)',
        border: pasteTarget === 'manual' ? '2px solid var(--brass)' : '1.5px solid var(--line)',
        boxShadow: pasteTarget === 'manual' ? '0 0 12px var(--brass-glow)' : 'none',
        borderRadius: '8px',
        padding: '16px',
        marginBottom: '20px',
        transition: 'all 0.15s ease'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontWeight: 'bold',
              fontSize: '13px',
              color: 'var(--brass)',
              letterSpacing: '.08em',
              textTransform: 'uppercase'
            }}>
              📖 HELPER MANUAL STRIP (1×2, 1×3, 1×8, ETC.)
            </span>
            {pasteTarget === 'manual' && (
              <span style={{
                background: 'var(--brass)',
                color: '#12141A',
                fontSize: '10px',
                fontWeight: 'bold',
                padding: '2px 6px',
                borderRadius: '4px',
                fontFamily: 'monospace'
              }}>
                ACTIVE PASTE TARGET
              </span>
            )}
          </div>
          <span style={{ fontSize: '11px', color: manualLoaded ? '#81C784' : 'var(--muted)', fontFamily: 'monospace' }}>
            {manualStatus}
          </span>
        </div>

        {/* Dropzone with explicit click-to-target */}
        <div
          className={`maze-drop ${pasteTarget === 'manual' ? 'active-target' : ''}`}
          onClick={() => setPasteTarget('manual')}
          onDragOver={e => e.preventDefault()}
          onDrop={async e => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) handleLoadManualStrip(await loadFileAsImage(file));
          }}
          style={{
            border: pasteTarget === 'manual' ? '2px dashed var(--brass)' : '1.5px dashed var(--line)',
            borderRadius: '8px',
            padding: '16px',
            textAlign: 'center',
            cursor: 'pointer',
            background: pasteTarget === 'manual' ? 'rgba(229,184,75,0.08)' : 'rgba(0,0,0,0.15)',
            marginBottom: '10px',
            transition: 'all 0.15s ease'
          }}
        >
          <b style={{ color: 'var(--ink)', fontSize: '15px' }}>
            Click to Target &amp; Upload / Paste (Ctrl+V) Helper Manual Strip
          </b>
          <span style={{ display: 'block', fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>
            Supports 1×2, 1×3, 1×8 vertical strips or 2×4 grid. Automatically detects number of mazes and extracts pink walls.
          </span>
        </div>
        <input
          type="file"
          ref={manualFileRef}
          style={{ display: 'none' }}
          accept="image/*"
          onChange={async e => {
            if (e.target.files[0]) {
              handleLoadManualStrip(await loadFileAsImage(e.target.files[0]));
              e.target.value = '';
            }
          }}
        />

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px' }}>
          <button
            type="button"
            className="btn-brass"
            onClick={() => {
              setPasteTarget('manual');
              manualFileRef.current?.click();
            }}
            style={{ padding: '6px 14px', fontSize: '11px', fontWeight: 'bold' }}
          >
            UPLOAD MANUAL STRIP
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => setPasteTarget('manual')}
            style={{
              padding: '6px 14px',
              fontSize: '11px',
              borderColor: pasteTarget === 'manual' ? 'var(--brass)' : 'var(--line)',
              color: pasteTarget === 'manual' ? 'var(--brass)' : 'var(--ink)'
            }}
          >
            🎯 Target Manual for Next Ctrl+V
          </button>
          <button
            type="button"
            className="ghost"
            onClick={handleClearManual}
            style={{ padding: '6px 14px', fontSize: '11px' }}
          >
            🗑️ Clear Manual
          </button>
          <span style={{ fontSize: '11px', color: 'var(--muted)', fontStyle: 'italic', marginLeft: 'auto' }}>
            Pink lines = detected walls
          </span>
        </div>

        {/* Manual Thumbnails Grid */}
        {manualThumbs.length > 0 && (
          <div className="maze-mgrid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
            gap: '8px',
            marginTop: '10px'
          }}>
            {manualThumbs.map((thumb, mIdx) => (
              <div
                key={`manual-thumb-${mIdx}`}
                className="maze-mcard"
                style={{
                  background: 'var(--surface2)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  padding: '6px',
                  textAlign: 'center'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="maze-mt" style={{ fontSize: '10px', fontWeight: 'bold', color: 'var(--brass)' }}>
                    MAZE {mIdx + 1}
                  </span>
                  <span style={{ fontSize: '9px', color: '#81C784', fontFamily: 'monospace' }}>
                    {thumb.wallCount}w
                  </span>
                </div>
                <img
                  src={thumb.dataUrl}
                  alt={`Maze ${mIdx + 1}`}
                  style={{ width: '100%', borderRadius: '4px', marginTop: '4px', background: '#101216' }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Defuser Side: Dynamic Bomb Cards Grid (1..N) */}
      <div className="maze-bgrid" style={{
        display: 'grid',
        gridTemplateColumns: moduleCount === 1 ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {Array.from({ length: moduleCount }).map((_, bIdx) => {
          const bomb = bombs[bIdx];
          const ans = answers[bIdx];
          const isTargeted = pasteTarget === bIdx;
          const refIdx = bomb.mappedMaze;
          const walls = (manualWalls && manualWalls[refIdx]) || blankGrid();
          const pathCoords = new Set((ans.path || []).map(p => `${p.r}_${p.c}`));
          const availableMazeCount = Math.max(manualWalls.length, 1);

          return (
            <div
              key={`maze-bomb-card-${bIdx}`}
              className={`maze-bomb ${isTargeted ? 'active active-card' : ''}`}
              onClick={() => {
                setActiveBomb(bIdx);
                setPasteTarget(bIdx);
              }}
              style={{
                background: 'var(--surface)',
                border: isTargeted ? '2px solid var(--brass)' : '1px solid var(--line)',
                boxShadow: isTargeted ? '0 0 12px var(--brass-glow)' : 'none',
                borderRadius: '8px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {/* Card Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: '8px',
                borderBottom: '1px solid var(--line)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{
                    fontFamily: 'monospace',
                    fontWeight: 'bold',
                    fontSize: '13px',
                    color: isTargeted ? 'var(--brass)' : 'var(--ink)'
                  }}>
                    BOMB {bIdx + 1}
                  </span>
                  {isTargeted && (
                    <span style={{
                      background: 'var(--brass)',
                      color: '#12141A',
                      fontSize: '9px',
                      fontWeight: 'bold',
                      padding: '1px 5px',
                      borderRadius: '3px',
                      fontFamily: 'monospace'
                    }}>
                      TARGET
                    </span>
                  )}
                </div>

                {/* Selector for which manual maze to solve on */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <label style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    MAZE:
                  </label>
                  <select
                    value={bomb.mappedMaze}
                    onChange={e => {
                      const val = parseInt(e.target.value, 10);
                      setBombs(prev => {
                        const next = [...prev];
                        next[bIdx] = { ...next[bIdx], mappedMaze: val };
                        return next;
                      });
                    }}
                    onClick={e => e.stopPropagation()}
                    style={{
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      padding: '2px 6px',
                      background: 'var(--surface2)',
                      color: 'var(--ink)',
                      border: '1px solid var(--line)',
                      borderRadius: '4px'
                    }}
                  >
                    {Array.from({ length: availableMazeCount }).map((_, m) => (
                      <option key={`opt-m-${m}`} value={m}>Maze {m + 1}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Paste / Drop zone for defuser screenshot */}
              <div
                className="maze-bz"
                onClick={e => {
                  e.stopPropagation();
                  setActiveBomb(bIdx);
                  setPasteTarget(bIdx);
                  bombFileRefs.current[bIdx]?.click();
                }}
                onDragOver={e => e.preventDefault()}
                onDrop={async e => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveBomb(bIdx);
                  setPasteTarget(bIdx);
                  const file = e.dataTransfer.files[0];
                  if (file) handleProcessBomb(bIdx, await loadFileAsImage(file));
                }}
                style={{
                  border: isTargeted ? '1.5px dashed var(--brass)' : '1.5px dashed var(--line)',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  background: isTargeted ? 'rgba(229,184,75,0.06)' : 'rgba(0,0,0,0.12)',
                  cursor: 'pointer'
                }}
              >
                {bomb.thumb ? (
                  <img
                    src={bomb.thumb}
                    alt={`Bomb ${bIdx + 1}`}
                    style={{ width: '42px', height: '42px', borderRadius: '4px', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '4px',
                    background: '#101216',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px'
                  }}>
                    📸
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'var(--ink)' }}>
                    Paste (Ctrl+V) Defuser Screenshot
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    {bomb.note || 'Click to select this card or browse file'}
                  </span>
                </div>
                <input
                  type="file"
                  ref={el => bombFileRefs.current[bIdx] = el}
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={async e => {
                    if (e.target.files[0]) {
                      handleProcessBomb(bIdx, await loadFileAsImage(e.target.files[0]));
                      e.target.value = '';
                    }
                  }}
                />
              </div>

              {/* Interactive Mini 8x8 Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                <div className="maze-mini" style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(8, 22px)',
                  gap: '1px',
                  background: '#12141A',
                  padding: '4px',
                  borderRadius: '4px'
                }}>
                  {Array.from({ length: MAZE_SIZE }).map((_, r) =>
                    Array.from({ length: MAZE_SIZE }).map((_, c) => {
                      const cell = walls[r][c];
                      const isStart = bomb.dotsReady && bomb.start.r === r && bomb.start.c === c;
                      const isGoal = bomb.dotsReady && bomb.goal.r === r && bomb.goal.c === c;
                      const isPath = bomb.dotsReady && pathCoords.has(`${r}_${c}`) && !isStart && !isGoal;

                      return (
                        <div
                          key={`c-${r}-${c}`}
                          className="maze-mc"
                          onClick={e => {
                            e.stopPropagation();
                            if (e.shiftKey) {
                              setBombs(prev => {
                                const next = [...prev];
                                next[bIdx] = { ...next[bIdx], goal: { r, c }, dotsReady: true };
                                return next;
                              });
                            } else {
                              setBombs(prev => {
                                const next = [...prev];
                                next[bIdx] = { ...next[bIdx], start: { r, c }, dotsReady: true };
                                return next;
                              });
                            }
                          }}
                          onContextMenu={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            setBombs(prev => {
                              const next = [...prev];
                              next[bIdx] = { ...next[bIdx], goal: { r, c }, dotsReady: true };
                              return next;
                            });
                          }}
                          style={{
                            width: '22px',
                            height: '22px',
                            background: isStart ? 'rgba(239,83,80,0.45)' : isGoal ? 'rgba(255,215,0,0.45)' : isPath ? 'rgba(76,175,80,0.3)' : '#181B22',
                            borderTop: cell.u ? '2px solid var(--brass)' : '0.5px solid rgba(255,255,255,0.06)',
                            borderBottom: cell.d ? '2px solid var(--brass)' : '0.5px solid rgba(255,255,255,0.06)',
                            borderLeft: cell.l ? '2px solid var(--brass)' : '0.5px solid rgba(255,255,255,0.06)',
                            borderRight: cell.r ? '2px solid var(--brass)' : '0.5px solid rgba(255,255,255,0.06)',
                            color: isStart ? '#EF5350' : isGoal ? '#FFD700' : isPath ? '#81C784' : 'var(--muted)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '9px',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            boxSizing: 'border-box'
                          }}
                          title={`R${r + 1} C${c + 1} (Left: Start, Right/Shift: Goal)`}
                        >
                          {isStart ? 'S' : isGoal ? 'G' : isPath ? '•' : ''}
                        </div>
                      );
                    })
                  )}
                </div>
                <span style={{ fontSize: '9.5px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                  Left-click: Start (S) · Right-click: Goal (G)
                </span>
              </div>

              {/* Solution Pill */}
              <div
                className={`maze-pill ${!ans.ok ? 'bad' : ''}`}
                onClick={e => {
                  e.stopPropagation();
                  if (ans.ok) {
                    copy(ans.text);
                    setLastCopyString(ans.text);
                    showToast(`Copied Ans ${bIdx + 1}!`);
                  }
                }}
                style={{
                  background: 'var(--surface2)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  color: ans.ok ? '#81C784' : 'var(--muted)',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  textAlign: 'center',
                  cursor: ans.ok ? 'pointer' : 'default',
                  wordBreak: 'break-all'
                }}
              >
                Ans {bIdx + 1} : {ans.text}
              </div>
            </div>
          );
        })}
      </div>

      {/* Answers Summary & Copy All */}
      <div className="card maze-ans" style={{
        background: 'var(--surface)',
        border: '1.5px solid var(--brass)',
        borderRadius: '8px',
        padding: '16px'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '12px',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: 'var(--brass)', fontSize: '13px' }}>
            🧩 FINAL MAZE ANSWERS ({moduleCount} BOMBS)
          </span>
          <button
            type="button"
            className="btn-brass"
            onClick={handleCopyAll}
            style={{ padding: '6px 14px', fontSize: '11px', fontWeight: 'bold' }}
          >
            📋 COPY ALL
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {Array.from({ length: moduleCount }).map((_, i) => {
            const ans = answers[i];
            return (
              <div
                key={`ans-row-${i}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--surface2)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  fontFamily: 'monospace',
                  gap: '8px'
                }}
              >
                <span style={{ fontWeight: 'bold', color: 'var(--brass)', minWidth: '70px', fontSize: '12px' }}>
                  Ans {i + 1} :
                </span>
                <span style={{
                  flex: 1,
                  fontSize: '14px',
                  fontWeight: 'bold',
                  letterSpacing: '.05em',
                  color: ans.ok ? 'var(--ink)' : 'var(--muted)',
                  wordBreak: 'break-all'
                }}>
                  {ans.text}
                </span>
                <button
                  type="button"
                  className="ghost"
                  disabled={!ans.ok}
                  onClick={() => {
                    if (ans.ok) {
                      copy(ans.text);
                      setLastCopyString(ans.text);
                      showToast(`Copied Ans ${i + 1}!`);
                    }
                  }}
                  style={{ padding: '4px 10px', fontSize: '10px' }}
                >
                  📋 Copy
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
