import React, { useState, useEffect, useRef } from 'react';
import {
  WS_DEFAULT_MANUAL,
  WS_STAGES,
  wsBlankStage,
  wsParseManual,
  wsSolveAll,
  wsCountsBefore,
  wsReadImage
} from './wireseqRules.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';

export const wireseqModule = {
  eyebrow: "HEIST BOMB SOLVER — WIRE SEQUENCES",
  title: "Wire Sequences Solver",
  sub: "Drop screenshot(s), paste with Ctrl+V, or browse — solve 1 to 9 Wire Sequences concurrently."
};

const MAX_MODULES = 9;

const blankModule = () => ({
  stages: Array.from({ length: WS_STAGES }, wsBlankStage),
  stageNo: 1, // 1..5
  thumbs: Array(WS_STAGES).fill(null),
  previews: Array(WS_STAGES).fill(null),
  notes: Array(WS_STAGES).fill('')
});

export function WireseqModule({ isActive = true, initialCount = 1 }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();

  // Active module count (1..9), defaults to initialCount or 3
  const [activeModuleCount, setActiveModuleCount] = useState(() => Math.max(1, Math.min(MAX_MODULES, initialCount || 1)));
  const [activeIndex, setActiveIndex] = useState(0);

  // Keep a pool of modules (up to 9) so switching count preserves previously entered data
  const [modulesData, setModulesData] = useState(() => Array.from({ length: MAX_MODULES }, blankModule));

  // Sync count if initialCount changes (e.g. switching missions)
  useEffect(() => {
    if (initialCount && initialCount >= 1) {
      const c = Math.max(1, Math.min(MAX_MODULES, initialCount));
      setActiveModuleCount(c);
      setActiveIndex(prev => Math.min(prev, c - 1));
    }
  }, [initialCount]);

  // Shared rules
  const [rulesText, setRulesText] = useState(() => {
    try {
      const sv = localStorage.getItem('wireSeqManual_v3') || localStorage.getItem('bombvision_wireseq_rules_v3');
      return sv && sv.trim() ? sv : WS_DEFAULT_MANUAL;
    } catch (e) {
      return WS_DEFAULT_MANUAL;
    }
  });
  const [rules, setRules] = useState(() => wsParseManual(rulesText));
  const [rulesStatus, setRulesStatus] = useState('27 rules loaded (9 per colour).');

  const fileInputRefs = useRef([]);

  // Solve a single module
  const solveModule = (mod) => {
    const counts = { red: 0, blue: 0, black: 0 };
    const perStage = mod.stages.map((stage) => {
      return stage.map((w, i) => {
        if (!w.c || !w.d) return { i, w, state: 'empty' };
        counts[w.c]++;
        const n = counts[w.c];
        const rule = rules[w.c] && rules[w.c][n];
        if (!rule) return { i, w, n, state: 'norule' };
        return { i, w, n, state: rule.has(w.d) ? 'cut' : 'skip' };
      });
    });

    const upto = { red: 0, blue: 0, black: 0 };
    for (let s = 0; s < mod.stageNo; s++) {
      mod.stages[s].forEach(w => {
        if (w.c && w.d) upto[w.c]++;
      });
    }

    return { perStage, upto };
  };

  // Copy answer for the active module's active stage
  useEffect(() => {
    if (!isActive) return;
    const activeMod = modulesData[activeIndex];
    if (!activeMod) return;
    const { perStage } = solveModule(activeMod);
    const activeRes = perStage[activeMod.stageNo - 1];
    const filled = activeRes.some(r => r.state !== 'empty');
    const cuts = activeRes.filter(r => r.state === 'cut').map(r => r.i + 1);
    const copyFormatted = cuts.length ? cuts.map(n => `Wire ${n}`).join(' ') : (filled ? 'NONE' : '');

    setLastCopyString(copyFormatted);
    if (copyOnDecode && cuts.length > 0) {
      copy(copyFormatted);
    }
  }, [modulesData, activeIndex, rules, isActive]);

  // Image tracing for a module
  const traceImageForModule = (modIdx, img, targetStageNo = null) => {
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth || img.width;
    cv.height = img.naturalHeight || img.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, cv.width, cv.height);

    const res = wsReadImage(imgData);
    const mod = modulesData[modIdx];
    const sNo = targetStageNo || res.stageNo || mod.stageNo;

    // Create thumbnail
    const th = document.createElement('canvas');
    th.width = 96;
    th.height = Math.max(1, Math.round(96 * cv.height / cv.width));
    th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height);

    const thumbUrl = th.toDataURL('image/jpeg', 0.7);
    const previewUrl = cv.toDataURL('image/jpeg', 0.85);

    setModulesData(prev => prev.map((m, idx) => {
      if (idx !== modIdx) return m;
      const nextStages = m.stages.map((st, sIdx) => {
        if (sIdx !== sNo - 1) return st;
        return res.wires.map(w => ({ c: w.c, d: w.d }));
      });
      const nextThumbs = [...m.thumbs];
      nextThumbs[sNo - 1] = thumbUrl;
      const nextPreviews = [...m.previews];
      nextPreviews[sNo - 1] = previewUrl;

      const desc = res.wires.map((w, i) => `${i + 1}: ${w.c ? `${w.c.toUpperCase()} → ${w.d}` : '—'}`).join(', ');
      const nextNotes = [...m.notes];
      nextNotes[sNo - 1] = `✓ Stage ${sNo}${res.stageNo ? ' (detected)' : ''}: ${desc}`;

      return {
        ...m,
        stages: nextStages,
        stageNo: sNo,
        thumbs: nextThumbs,
        previews: nextPreviews,
        notes: nextNotes
      };
    }));

    showToast(`SEQ ${modIdx + 1} STAGE ${sNo} SCANNED ✓`);
  };

  // Paste listener
  useEffect(() => {
    const handlePaste = (e) => {
      if (!isActive) return;
      if (['rulesTxt'].includes(e.target?.id) || e.target?.tagName === 'TEXTAREA' || e.target?.tagName === 'INPUT') {
        return;
      }
      const files = [...(e.clipboardData?.files || [])];
      const imgFile = files.find(f => f.type.startsWith('image/'));
      if (imgFile) {
        e.preventDefault();
        const img = new Image();
        const url = URL.createObjectURL(imgFile);
        img.onload = () => {
          URL.revokeObjectURL(url);
          traceImageForModule(activeIndex, img);
        };
        img.src = url;
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isActive, activeIndex, modulesData]);

  // Stage changes
  const setModuleStageNo = (modIdx, sNo) => {
    setActiveIndex(modIdx);
    setModulesData(prev => prev.map((m, idx) => idx === modIdx ? { ...m, stageNo: sNo } : m));
  };

  const handleNextStage = (modIdx) => {
    const mod = modulesData[modIdx];
    const nxt = mod.stageNo < WS_STAGES ? mod.stageNo + 1 : 1;
    setModuleStageNo(modIdx, nxt);
  };

  const handlePrevStage = (modIdx) => {
    const mod = modulesData[modIdx];
    const prev = mod.stageNo > 1 ? mod.stageNo - 1 : WS_STAGES;
    setModuleStageNo(modIdx, prev);
  };

  const handleClearStage = (modIdx) => {
    const mod = modulesData[modIdx];
    const sIdx = mod.stageNo - 1;
    setModulesData(prev => prev.map((m, idx) => {
      if (idx !== modIdx) return m;
      const nextStages = m.stages.map((st, i) => i === sIdx ? wsBlankStage() : st);
      const nextThumbs = [...m.thumbs]; nextThumbs[sIdx] = null;
      const nextPreviews = [...m.previews]; nextPreviews[sIdx] = null;
      const nextNotes = [...m.notes]; nextNotes[sIdx] = '';
      return { ...m, stages: nextStages, thumbs: nextThumbs, previews: nextPreviews, notes: nextNotes };
    }));
  };

  const handleResetModule = (modIdx) => {
    setModulesData(prev => prev.map((m, idx) => idx === modIdx ? blankModule() : m));
  };

  const handleGlobalClear = () => {
    setModulesData(prev => prev.map((m, idx) => {
      if (idx >= activeModuleCount) return m;
      const sIdx = m.stageNo - 1;
      const nextStages = m.stages.map((st, i) => i === sIdx ? wsBlankStage() : st);
      const nextThumbs = [...m.thumbs]; nextThumbs[sIdx] = null;
      const nextPreviews = [...m.previews]; nextPreviews[sIdx] = null;
      const nextNotes = [...m.notes]; nextNotes[sIdx] = '';
      return { ...m, stages: nextStages, thumbs: nextThumbs, previews: nextPreviews, notes: nextNotes };
    }));
    showToast('CLEARED ACTIVE STAGES');
  };

  const handleGlobalReset = () => {
    if (window.confirm('Reset all wire sequence modules and stages?')) {
      setModulesData(Array.from({ length: MAX_MODULES }, blankModule));
      showToast('ALL MODULES RESET');
    }
  };

  const handleApplyRules = () => {
    const parsed = wsParseManual(rulesText);
    setRules(parsed);
    try {
      localStorage.setItem('wireSeqManual_v3', rulesText);
      localStorage.setItem('bombvision_wireseq_rules_v3', rulesText);
    } catch (e) {}
    setRulesStatus('Rules applied ✓');
    showToast('RULES UPDATED ✓');
  };

  const handleRestoreDefaultRules = () => {
    setRulesText(WS_DEFAULT_MANUAL);
    setRules(wsParseManual(WS_DEFAULT_MANUAL));
    try {
      localStorage.setItem('wireSeqManual_v3', WS_DEFAULT_MANUAL);
      localStorage.setItem('bombvision_wireseq_rules_v3', WS_DEFAULT_MANUAL);
    } catch (e) {}
    setRulesStatus('Default rules restored.');
    showToast('DEFAULT RULES RESTORED');
  };

  const handleFileDrop = (modIdx, files) => {
    if (!files || !files.length) return;
    const file = Array.from(files).find(f => f.type.startsWith('image/'));
    if (!file) return;
    setActiveIndex(modIdx);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      traceImageForModule(modIdx, img);
    };
    img.src = url;
  };

  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';

  return (
    <div id="wireSeqConfig" style={{ display: isActive ? 'flex' : 'none' }}>
      {/* Dynamic Module Count Bar */}
      <div className="ws-count-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="ws-count-bar-label">Modules To Solve:</span>
          <div className="ws-count-btns">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
              <button
                key={n}
                type="button"
                className={`ws-count-btn ${activeModuleCount === n ? 'active' : ''}`}
                onClick={() => {
                  setActiveModuleCount(n);
                  if (activeIndex >= n) setActiveIndex(n - 1);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="ghost" onClick={handleGlobalClear}>
            Clear Active Stages
          </button>
          <button type="button" className="ghost" onClick={handleGlobalReset}>
            Reset All Modules
          </button>
        </div>
      </div>

      {/* Collapsible Rules Card */}
      <details className="ws-rules-card" id="rulesDetails">
        <summary>Manual Rules (Shared by all modules — click to expand)</summary>
        <textarea
          id="rulesTxt"
          className="ws-rules-area"
          rows={7}
          spellCheck="false"
          value={rulesText}
          onChange={(e) => setRulesText(e.target.value)}
        />
        <div className="ws-rules-tools">
          <button type="button" className="btn" onClick={handleApplyRules}>
            Apply Rules
          </button>
          <button type="button" className="ghost" onClick={handleRestoreDefaultRules}>
            Restore Default (KTANE)
          </button>
          <span className="note" style={{ color: 'var(--ink-soft)', fontSize: '11px' }}>
            {rulesStatus}
          </span>
        </div>
        <div className="ws-rules-tbl-wrap">
          <table className="ws-rt">
            <thead>
              <tr>
                <th>Occ. #</th>
                <th>Red → Cut</th>
                <th>Blue → Cut</th>
                <th>Black → Cut</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => {
                const rL = rules.red && rules.red[i] ? [...rules.red[i]].sort().join(', ') : '—';
                const bL = rules.blue && rules.blue[i] ? [...rules.blue[i]].sort().join(', ') : '—';
                const kL = rules.black && rules.black[i] ? [...rules.black[i]].sort().join(', ') : '—';
                return (
                  <tr key={i}>
                    <td><b>#{i}</b></td>
                    <td style={{ color: '#EF5350' }}>{rL}</td>
                    <td style={{ color: '#42A5F5' }}>{bL}</td>
                    <td style={{ color: '#9E9E9E' }}>{kL}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>

      {/* Modules List (Stacked Cards matching public/wireseq.html) */}
      <div className="ws-modules-list">
        {Array.from({ length: activeModuleCount }, (_, i) => {
          const mod = modulesData[i];
          const isCardActive = activeIndex === i;
          const { perStage, upto } = solveModule(mod);
          const activeRes = perStage[mod.stageNo - 1];
          const cuts = activeRes.filter(r => r.state === 'cut').map(r => r.i + 1);
          const hasAnyWire = activeRes.some(r => r.state !== 'empty');
          const previewImg = mod.previews[mod.stageNo - 1] || mod.thumbs[mod.stageNo - 1];

          return (
            <div
              key={i}
              className={`ws-card ${isCardActive ? 'active-module' : ''}`}
              onClick={() => setActiveIndex(i)}
            >
              {/* Header */}
              <div className="ws-mod-head">
                <div className="ws-mod-title">
                  <span>Sequence {i + 1}</span>
                  <span className="ws-mod-badge">STAGE {mod.stageNo} / {WS_STAGES}</span>
                  {isCardActive && <span style={{ fontSize: '10px', color: 'var(--brass)' }}>● ACTIVE (PASTE TARGET)</span>}
                </div>
                <div className="ws-stage-tabs">
                  {[1, 2, 3, 4, 5].map(s => {
                    const hasWires = mod.stages[s - 1].some(w => w.c && w.d);
                    return (
                      <button
                        key={s}
                        type="button"
                        className={`ws-stage-tab-btn ${s === mod.stageNo ? 'active' : ''} ${hasWires ? 'has-wires' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setModuleStageNo(i, s);
                        }}
                      >
                        Stage {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Left Column: Dropzone & Stage strip */}
              <div>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  ref={el => fileInputRefs.current[i] = el}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileDrop(i, e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div
                  className="ws-drop"
                  onClick={() => fileInputRefs.current[i]?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileDrop(i, e.dataTransfer.files);
                  }}
                >
                  {previewImg ? (
                    <div className="ws-drop-img-wrap">
                      <img src={previewImg} className="ws-drop-img" alt={`Stage ${mod.stageNo}`} />
                      <div className="ws-drop-img-lbl">
                        Stage {mod.stageNo} • Click or drop new image to replace
                      </div>
                    </div>
                  ) : (
                    <div className="ws-drop-prompt">
                      <div className="ws-drop-icon">📷</div>
                      <div className="ws-drop-title">Drop Stage {mod.stageNo} Screenshot</div>
                      <small>Click to browse · Ctrl+V to paste · or drag & drop</small>
                    </div>
                  )}
                </div>

                <div className="note" style={{ marginTop: '8px', minHeight: '16px', color: 'var(--ink-soft)' }}>
                  {mod.notes[mod.stageNo - 1]}
                </div>

                {/* Stage strip */}
                <div className="ws-stage-strip">
                  {perStage.map((rs, sIdx) => {
                    const sNo = sIdx + 1;
                    const filled = rs.some(r => r.state !== 'empty');
                    const sCuts = rs.filter(r => r.state === 'cut').map(r => r.i + 1);
                    const thumb = mod.thumbs[sIdx];
                    return (
                      <div
                        key={sNo}
                        className={`ws-strip-card ${sNo === mod.stageNo ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setModuleStageNo(i, sNo);
                        }}
                      >
                        {thumb ? <img src={thumb} alt={`S${sNo}`} /> : null}
                        <span>Stage {sNo}</span>
                        <span>{filled ? (sCuts.length ? `cut ${sCuts.join(' ')}` : 'none') : '—'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Stamp & Results */}
              <div>
                <div className="ws-stamp-box">
                  <div className="ws-stamp-lbl">CUT THESE</div>
                  <div className="ws-stamp-main">
                    {!hasAnyWire ? (
                      <span className="ph">— — —</span>
                    ) : cuts.length ? (
                      cuts.map(n => <span key={n} className="cut-num">Wire {n}</span>)
                    ) : (
                      <span className="ph">NONE TO CUT</span>
                    )}
                  </div>
                </div>

                {/* Chips */}
                <div className="ws-chips-row">
                  {activeRes.map(r => {
                    if (r.state === 'empty') return <span key={r.i} className="ws-chip">Wire {r.i + 1}: —</span>;
                    const tag = `${cap(r.w.c)} → ${r.w.d} (#${r.n})`;
                    if (r.state === 'cut') return <span key={r.i} className="ws-chip cut">Cut {r.i + 1} ({tag})</span>;
                    if (r.state === 'skip') return <span key={r.i} className="ws-chip skip">Keep {r.i + 1} ({tag})</span>;
                    return <span key={r.i} className="ws-chip skip">No rule ({tag})</span>;
                  })}
                </div>

                {/* Cumulative Counts */}
                <div className="ws-counts-wrap">
                  <span className="ws-count-pill"><span className="dot red" /> Red: {upto.red}</span>
                  <span className="ws-count-pill"><span className="dot blue" /> Blue: {upto.blue}</span>
                  <span className="ws-count-pill"><span className="dot black" /> Black: {upto.black}</span>
                </div>

                {/* Tools */}
                <div className="ws-mod-tools">
                  <button type="button" className="btn" onClick={(e) => { e.stopPropagation(); handleNextStage(i); }}>
                    Next Stage →
                  </button>
                  <button type="button" className="ghost" onClick={(e) => { e.stopPropagation(); handlePrevStage(i); }}>
                    ← Prev Stage
                  </button>
                  <button type="button" className="ghost" onClick={(e) => { e.stopPropagation(); handleClearStage(i); }}>
                    Clear Stage
                  </button>
                  <button type="button" className="ghost" onClick={(e) => { e.stopPropagation(); handleResetModule(i); }}>
                    Reset Module
                  </button>
                </div>

                {/* All Stages Matrix */}
                <div className="ws-stages-overview">
                  <h3>All Stages Overview (Sequence {i + 1})</h3>
                  <div className="ws-stages-matrix">
                    {perStage.map((rs, sIdx) => {
                      const sNo = sIdx + 1;
                      const filled = rs.some(r => r.state !== 'empty');
                      const sCuts = rs.filter(r => r.state === 'cut').map(r => r.i + 1);
                      return (
                        <div
                          key={sNo}
                          className={`ws-matrix-col ${sNo === mod.stageNo ? 'active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setModuleStageNo(i, sNo);
                          }}
                        >
                          <div className="m-title">Stage {sNo}</div>
                          {filled ? (
                            sCuts.length ? (
                              <div className="m-cuts">Cut {sCuts.join(', ')}</div>
                            ) : (
                              <div className="m-none">None</div>
                            )
                          ) : (
                            <div className="m-none">—</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
