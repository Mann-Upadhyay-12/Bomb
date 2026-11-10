import React, { useState, useEffect, useRef } from 'react';
import {
  startEngine,
  stopEngineListener,
  askEngine,
  SUPERSEDED,
  toFen,
  lookupChessSol
} from './chessEngine.js';
import {
  imageToData,
  findBoards,
  readBoard,
  locateBoards,
  detectChessStripLayout,
  isChessStrip
} from './chessVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';

export const chessModule = {
  eyebrow: "HEIST BOMB SOLVER — CHESS MODULE",
  title: "Chess Solver",
  sub: "Helper side loads Black boards vertical strip (1×2, 1×3, 1×5, etc.). Defuser side pastes White board screenshots manually one by one."
};

const MAX_MODULES = 9;
const SHOWN = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
};
const CYCLE = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];

const blankBomb = (index) => ({
  whitePieces: Array(64).fill(''),
  mappedHelperBoard: index,
  whiteLoaded: false,
  thumb: null,
  answer: { san: '', uci: '', ok: false }
});

// Robust clipboard image extractor supporting files, Data URIs, HTML <img>, and URLs
async function extractClipboardImage(e) {
  const cd = e.clipboardData;
  if (!cd) return null;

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

export function ChessModule({ isActive = true, initialCount = 1 }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  // Dynamic module count (1..9)
  const [moduleCount, setModuleCount] = useState(() => Math.max(1, Math.min(MAX_MODULES, initialCount || 1)));
  const [activeBomb, setActiveBomb] = useState(0);
  const [pasteTarget, setPasteTarget] = useState('helper'); // 'helper' | 0 | 1 | 2...
  const [engineStatus, setEngineStatus] = useState('Engine offline');

  useEffect(() => {
    if (initialCount && initialCount >= 1) {
      setModuleCount(Math.max(1, Math.min(MAX_MODULES, initialCount)));
    }
  }, [initialCount]);

  useEffect(() => {
    const onStatus = s => setEngineStatus(s);
    startEngine(onStatus);
    return () => stopEngineListener(onStatus);
  }, []);

  // Helper Side: Black piece boards parsed from vertical strip
  const [helperBoards, setHelperBoards] = useState([]);
  const [helperThumbs, setHelperThumbs] = useState([]);
  const [helperLoaded, setHelperLoaded] = useState(false);
  const [helperStatus, setHelperStatus] = useState('No Black strip loaded');

  // Defuser Side: Up to 9 bomb cards
  const [bombs, setBombs] = useState(() =>
    Array.from({ length: MAX_MODULES }, (_, i) => blankBomb(i))
  );

  const helperFileRef = useRef(null);
  const bombFileRefs = useRef([]);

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

  const solvePosition = async (mergedPieces) => {
    const fen = toFen(mergedPieces);
    if (!fen) return { san: '', uci: '', ok: false };

    const fast = lookupChessSol(mergedPieces);
    if (fast && fast.ans) {
      return { san: fast.ans, uci: '', ok: true, source: 'book' };
    }

    try {
      const best = await askEngine(fen);
      if (best === SUPERSEDED || !best) return { san: '', uci: '', ok: false };
      return { san: best.san || best.uci, uci: best.uci || '', ok: true, source: 'engine' };
    } catch (e) {
      return { san: '', uci: '', ok: false };
    }
  };

  const mergeBoards = (whiteArr, blackArr) => {
    const merged = Array(64).fill('');
    for (let i = 0; i < 64; i++) {
      if (whiteArr && whiteArr[i]) merged[i] = whiteArr[i];
      else if (blackArr && blackArr[i]) merged[i] = blackArr[i];
    }
    return merged;
  };

  const handleLoadHelperStrip = async (img) => {
    try {
      const { cv, data, W, H } = imageToData(img);
      const layout = detectChessStripLayout(W, H, MAX_MODULES);
      const count = layout.count;
      const loc = locateBoards(data, W, H, 'black', count);
      const newHelper = Array.from({ length: count }, () => Array(64).fill(''));
      const newThumbs = [];

      for (let i = 0; i < count; i++) {
        const board = loc.boards[i];
        if (board) {
          const res = readBoard(data, W, board, 'black');
          newHelper[i] = res.pieces;

          const thumbCv = document.createElement('canvas');
          thumbCv.width = 64;
          thumbCv.height = 64;
          const tctx = thumbCv.getContext('2d');
          const pad = board.w * 0.1;
          const sx = Math.max(0, board.x - pad);
          const sy = Math.max(0, board.y - pad);
          const sw = Math.min(W - sx, board.w + 2 * pad);
          const sh = Math.min(H - sy, board.h + 2 * pad);
          tctx.drawImage(cv, sx, sy, sw, sh, 0, 0, thumbCv.width, thumbCv.height);
          newThumbs.push(thumbCv.toDataURL());
        } else {
          newThumbs.push(null);
        }
      }

      setHelperBoards(newHelper);
      setHelperThumbs(newThumbs);
      setHelperLoaded(true);
      setHelperStatus(`Helper strip loaded (${count} Black board${count > 1 ? 's' : ''}) ✓`);
      showToast(`Helper strip loaded (${count} Black board${count > 1 ? 's' : ''}) ✓`);

      setModuleCount(count);

      // Re-solve any bombs that already have White pieces
      setBombs(prev => {
        const next = [...prev];
        next.forEach(async (b, idx) => {
          if (idx < count && b.whiteLoaded) {
            const merged = mergeBoards(b.whitePieces, newHelper[b.mappedHelperBoard % count]);
            const sol = await solvePosition(merged);
            setBombs(curr => {
              const updated = [...curr];
              updated[idx] = { ...updated[idx], answer: sol };
              return updated;
            });
          }
        });
        return next;
      });
    } catch (err) {
      console.error('Helper strip error:', err);
      setHelperStatus('⚠ ' + err.message);
      showToast('⚠ Error loading helper strip: ' + err.message);
    }
  };

  const handleClearHelperStrip = () => {
    setHelperBoards([]);
    setHelperThumbs([]);
    setHelperLoaded(false);
    setHelperStatus('No Black strip loaded');
    showToast('Helper strip cleared');
  };

  const handleProcessDefuserBomb = async (bombIdx, img) => {
    if (bombIdx < 0 || bombIdx >= moduleCount) return;
    try {
      const { cv, data, W, H } = imageToData(img);
      const found = findBoards(data, W, H);
      const board = found[0] || { x: 0, y: 0, w: W, h: H };
      const { pieces } = readBoard(data, W, board, 'white');

      const thumbCv = document.createElement('canvas');
      thumbCv.width = 64;
      thumbCv.height = 64;
      const tctx = thumbCv.getContext('2d');
      tctx.drawImage(cv, board.x, board.y, board.w, board.h, 0, 0, 64, 64);
      const thumbData = thumbCv.toDataURL();

      const helperLen = Math.max(1, helperBoards.length);
      const mappedHelper = bombs[bombIdx].mappedHelperBoard % helperLen;
      const merged = mergeBoards(pieces, helperBoards[mappedHelper] || []);
      const sol = await solvePosition(merged);

      setBombs(prev => {
        const next = [...prev];
        next[bombIdx] = {
          ...next[bombIdx],
          whitePieces: pieces,
          whiteLoaded: true,
          thumb: thumbData,
          answer: sol
        };
        return next;
      });

      if (sol.ok && copyOnDecode) {
        copy(sol.san);
        setLastCopyString(sol.san);
      }
      showToast(`Loaded Bomb ${bombIdx + 1} White board ✓`);
    } catch (err) {
      console.error('White board error:', err);
      showToast('⚠ Error processing White board: ' + err.message);
    }
  };

  // Global Ctrl+V clipboard handler with explicit targeting
  useEffect(() => {
    if (!isActive) return;
    const onPaste = async (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      try {
        const img = await extractClipboardImage(e);
        if (!img) return;
        e.preventDefault();
        try { setLastImage(img.src); } catch (_) {}

        const strip = isChessStrip(img);
        if (pasteTarget === 'helper' || strip) {
          await handleLoadHelperStrip(img);
          setPasteTarget(0);
          setActiveBomb(0);
        } else {
          const target = typeof pasteTarget === 'number' ? pasteTarget : activeBomb;
          await handleProcessDefuserBomb(target, img);
          const next = (target + 1) % moduleCount;
          setPasteTarget(next);
          setActiveBomb(next);
        }
      } catch (err) {
        console.error('Chess paste error:', err);
        showToast('⚠ Paste error: ' + err.message);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isActive, pasteTarget, activeBomb, moduleCount, helperBoards, bombs]);

  const handleCopyAll = () => {
    const lines = Array.from({ length: moduleCount }).map((_, idx) => {
      const ans = bombs[idx].answer;
      return `Ans ${idx + 1} : ${ans.ok ? ans.san : ''}`;
    });
    const joined = lines.join('\n');
    copy(joined);
    setLastCopyString(joined);
    showToast('Copied all chess answers!');
  };

  return (
    <div className="chess-module-wrap">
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
          CHESS MODULES TO SOLVE:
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
            {engineStatus} · Target: <b>{pasteTarget === 'helper' ? 'BLACK STRIP' : `BOMB #${pasteTarget + 1}`}</b>
          </span>
        </div>
      </div>

      {/* Helper Side: Black Boards Vertical Strip (Prominent Card, click to target) */}
      <div className="card chess-manual-card" style={{
        background: 'var(--surface)',
        border: pasteTarget === 'helper' ? '2px solid var(--brass)' : '1.5px solid var(--line)',
        boxShadow: pasteTarget === 'helper' ? '0 0 12px var(--brass-glow)' : 'none',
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
              ♚ HELPER REFERENCE (BLACK BOARDS VERTICAL STRIP)
            </span>
            {pasteTarget === 'helper' && (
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
          <span style={{ fontSize: '11px', color: helperLoaded ? '#81C784' : 'var(--muted)', fontFamily: 'monospace' }}>
            {helperStatus}
          </span>
        </div>

        {/* Dropzone with explicit click-to-target */}
        <div
          className={`maze-drop ${pasteTarget === 'helper' ? 'active-target' : ''}`}
          onClick={() => setPasteTarget('helper')}
          onDragOver={e => e.preventDefault()}
          onDrop={async e => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) handleLoadHelperStrip(await loadFileAsImage(file));
          }}
          style={{
            border: pasteTarget === 'helper' ? '2px dashed var(--brass)' : '1.5px dashed var(--line)',
            borderRadius: '8px',
            padding: '16px',
            textAlign: 'center',
            cursor: 'pointer',
            background: pasteTarget === 'helper' ? 'rgba(229,184,75,0.08)' : 'rgba(0,0,0,0.15)',
            marginBottom: '10px',
            transition: 'all 0.15s ease'
          }}
        >
          <b style={{ color: 'var(--ink)', fontSize: '15px' }}>
            Click to Target &amp; Upload / Paste (Ctrl+V) Black Boards Vertical Strip
          </b>
          <span style={{ display: 'block', fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>
            Supports 1×2, 1×3, 1×5 vertical strips. Slices into individual Black piece reference boards.
          </span>
        </div>
        <input
          type="file"
          ref={helperFileRef}
          style={{ display: 'none' }}
          accept="image/*"
          onChange={async e => {
            if (e.target.files[0]) {
              handleLoadHelperStrip(await loadFileAsImage(e.target.files[0]));
              e.target.value = '';
            }
          }}
        />

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '10px' }}>
          <button
            type="button"
            className="btn-brass"
            onClick={() => {
              setPasteTarget('helper');
              helperFileRef.current?.click();
            }}
            style={{ padding: '6px 14px', fontSize: '11px', fontWeight: 'bold' }}
          >
            UPLOAD BLACK STRIP
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => setPasteTarget('helper')}
            style={{
              padding: '6px 14px',
              fontSize: '11px',
              borderColor: pasteTarget === 'helper' ? 'var(--brass)' : 'var(--line)',
              color: pasteTarget === 'helper' ? 'var(--brass)' : 'var(--ink)'
            }}
          >
            🎯 Target Black Strip for Next Ctrl+V
          </button>
          <button
            type="button"
            className="ghost"
            onClick={handleClearHelperStrip}
            style={{ padding: '6px 14px', fontSize: '11px' }}
          >
            🗑️ Clear Black Strip
          </button>
          <span style={{ fontSize: '11px', color: 'var(--muted)', fontStyle: 'italic', marginLeft: 'auto' }}>
            Each Black board merges with corresponding Defuser White board
          </span>
        </div>

        {/* Black Board Strip Thumbnails */}
        {helperThumbs.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fit, minmax(70px, 1fr))`,
            gap: '8px',
            marginTop: '10px'
          }}>
            {helperThumbs.map((thumb, hIdx) => (
              <div
                key={`helper-thumb-${hIdx}`}
                style={{
                  background: 'var(--surface2)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  padding: '6px',
                  textAlign: 'center'
                }}
              >
                <span style={{ fontSize: '10px', fontWeight: 'bold', color: 'var(--brass)', fontFamily: 'monospace' }}>
                  BOARD {hIdx + 1}
                </span>
                {thumb ? (
                  <img
                    src={thumb}
                    alt={`Black Board ${hIdx + 1}`}
                    style={{ width: '100%', borderRadius: '4px', marginTop: '4px', background: '#101216' }}
                  />
                ) : (
                  <div style={{
                    width: '100%',
                    height: '50px',
                    background: '#101216',
                    borderRadius: '4px',
                    marginTop: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '9px',
                    color: 'var(--muted)'
                  }}>
                    Empty
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Defuser Side: Dynamic Bomb Cards Grid (1..N) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: moduleCount === 1 ? '1fr' : 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {Array.from({ length: moduleCount }).map((_, bIdx) => {
          const bomb = bombs[bIdx];
          const isTargeted = pasteTarget === bIdx;
          const helperLen = Math.max(1, helperBoards.length);
          const mappedHelperIdx = bomb.mappedHelperBoard % helperLen;
          const merged = mergeBoards(bomb.whitePieces, helperBoards[mappedHelperIdx] || []);

          return (
            <div
              key={`chess-bomb-card-${bIdx}`}
              className={`bombcard ${isTargeted ? 'active active-card' : ''}`}
              onClick={() => {
                setActiveBomb(bIdx);
                setPasteTarget(bIdx);
              }}
              style={{
                background: 'var(--surface)',
                border: isTargeted ? '2px solid var(--brass)' : '1.5px solid var(--line)',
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

                {/* Mapped Black Board Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <label style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    BLACK:
                  </label>
                  <select
                    value={bomb.mappedHelperBoard}
                    onChange={e => {
                      const val = parseInt(e.target.value, 10);
                      setBombs(prev => {
                        const next = [...prev];
                        next[bIdx] = { ...next[bIdx], mappedHelperBoard: val };
                        return next;
                      });
                      const newMerged = mergeBoards(bomb.whitePieces, helperBoards[val % helperLen] || []);
                      solvePosition(newMerged).then(sol => {
                        setBombs(prev => {
                          const next = [...prev];
                          next[bIdx] = { ...next[bIdx], answer: sol };
                          return next;
                        });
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
                    {Array.from({ length: Math.max(helperBoards.length, moduleCount) }).map((_, h) => (
                      <option key={`opt-h-${h}`} value={h}>Board {h + 1}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Paste / Drop zone for Defuser White screenshot */}
              <div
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
                  if (file) handleProcessDefuserBomb(bIdx, await loadFileAsImage(file));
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
                    alt={`White Board ${bIdx + 1}`}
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
                    ♔
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'var(--ink)' }}>
                    Paste (Ctrl+V) White Board Screenshot
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                    {bomb.whiteLoaded ? 'White pieces loaded ✓' : 'Click to select this card or browse file'}
                  </span>
                </div>
                <input
                  type="file"
                  ref={el => bombFileRefs.current[bIdx] = el}
                  style={{ display: 'none' }}
                  accept="image/*"
                  onChange={async e => {
                    if (e.target.files[0]) {
                      handleProcessDefuserBomb(bIdx, await loadFileAsImage(e.target.files[0]));
                      e.target.value = '';
                    }
                  }}
                />
              </div>

              {/* Interactive 8x8 Chess Board */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(8, 28px)',
                  border: '2px solid #12141A',
                  borderRadius: '4px',
                  overflow: 'hidden'
                }}>
                  {Array.from({ length: 64 }).map((_, sqIdx) => {
                    const row = Math.floor(sqIdx / 8);
                    const col = sqIdx % 8;
                    const isLight = (row + col) % 2 === 0;
                    const piece = merged[sqIdx] || '';
                    const isWhitePiece = piece && piece === piece.toUpperCase();

                    return (
                      <div
                        key={`sq-${sqIdx}`}
                        onClick={async e => {
                          e.stopPropagation();
                          const curIdx = CYCLE.indexOf(piece);
                          const nextPiece = CYCLE[(curIdx + 1) % CYCLE.length];
                          const newWhite = [...bomb.whitePieces];
                          newWhite[sqIdx] = (nextPiece && nextPiece === nextPiece.toUpperCase()) ? nextPiece : '';
                          const newMerged = mergeBoards(newWhite, helperBoards[mappedHelperIdx] || []);
                          const sol = await solvePosition(newMerged);
                          setBombs(prev => {
                            const next = [...prev];
                            next[bIdx] = {
                              ...next[bIdx],
                              whitePieces: newWhite,
                              answer: sol
                            };
                            return next;
                          });
                        }}
                        style={{
                          width: '28px',
                          height: '28px',
                          background: isLight ? '#C9AD7F' : '#7C5C3A',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '18px',
                          lineHeight: 1,
                          userSelect: 'none',
                          cursor: 'pointer',
                          color: isWhitePiece ? '#FFFFFF' : '#111111',
                          textShadow: isWhitePiece ? '0 0 2px #000, 0 0 2px #000' : 'none'
                        }}
                        title={`Square ${String.fromCharCode(97 + col)}${8 - row}: ${piece || 'empty'} (Click to cycle)`}
                      >
                        {SHOWN[piece] || ''}
                      </div>
                    );
                  })}
                </div>
                <span style={{ fontSize: '9.5px', color: 'var(--muted)', fontFamily: 'monospace' }}>
                  Click square to cycle piece: {SHOWN.P} {SHOWN.N} {SHOWN.B} {SHOWN.R} {SHOWN.Q} {SHOWN.K}
                </span>
              </div>

              {/* Solution Pill */}
              <div
                onClick={e => {
                  e.stopPropagation();
                  if (bomb.answer.ok) {
                    copy(bomb.answer.san);
                    setLastCopyString(bomb.answer.san);
                    showToast(`Copied Ans ${bIdx + 1}!`);
                  }
                }}
                style={{
                  background: 'var(--surface2)',
                  border: '1px solid var(--line)',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  color: bomb.answer.ok ? '#81C784' : 'var(--muted)',
                  fontFamily: 'monospace',
                  fontSize: '13px',
                  fontWeight: 'bold',
                  textAlign: 'center',
                  cursor: bomb.answer.ok ? 'pointer' : 'default',
                  wordBreak: 'break-all'
                }}
              >
                Ans {bIdx + 1} : {bomb.answer.ok ? `${bomb.answer.san} ${bomb.answer.uci ? `(${bomb.answer.uci})` : ''}` : '(waiting for boards)'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Answers Summary & Copy All */}
      <div className="card chess-ans" style={{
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
            ♔ FINAL CHESS ANSWERS ({moduleCount} BOMBS)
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
            const ans = bombs[i].answer;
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
                  fontSize: '15px',
                  fontWeight: 'bold',
                  letterSpacing: '.05em',
                  color: ans.ok ? '#81C784' : 'var(--muted)',
                  wordBreak: 'break-all'
                }}>
                  {ans.ok ? `${ans.san} ${ans.uci ? `(${ans.uci})` : ''}` : '(waiting for boards)'}
                </span>
                <button
                  type="button"
                  className="ghost"
                  disabled={!ans.ok}
                  onClick={() => {
                    if (ans.ok) {
                      copy(ans.san);
                      setLastCopyString(ans.san);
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
