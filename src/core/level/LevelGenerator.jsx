import React, { useState } from 'react';
import { Dropzone } from '../Dropzone.jsx';
import { useToast } from '../ToastContext.jsx';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { readBoard, imageToData, boardIsRed } from './levelVision.js';
import { readTimer } from './timerVision.js';
import { useBombClock, parseClock, typeClock, fmtClock } from '../bombClock.js';

const ALL_NAMES = Object.keys(KNOWN_MODULE_NAMES);
const isSolvable = n => Boolean(KNOWN_MODULE_NAMES[n] && KNOWN_MODULE_NAMES[n].isImplemented);
const SOLVABLE_NAMES = ALL_NAMES.filter(isSolvable).sort((a, b) => a.localeCompare(b));
// START LEVEL starts the bomb's clock this long after the press (the game counts in before the bomb runs)
const TIMER_DELAY_MS = 3000;

/**
 * Paste a screenshot of the bomb board → list of modules in board order → start it as a level.
 * Modules without a solver in this app are shown as skipped and left out of the level.
 * The board's timer (the red 06:00 under it) is read too and kept with the level: ▶ START starts the
 * top bar's bomb timer at it, 3 seconds after the press.
 */
// Starting a level doesn't save it (2026-12-14: every START LEVEL and every selection screen used to
// add one to My Levels, and the list grew with every bomb). The sidebar keeps the last level played;
// 💾 SAVE LEVEL keeps one for good.
export function LevelGenerator({ isVisible, savedLevels = [], onStart, onSave, onDelete, onDeleteAll, onBack }) {
  const { showToast } = useToast();
  const [draft, setDraft] = useState([]); // [{ name, unsure }]
  const [appendNext, setAppendNext] = useState(false);
  const [previewUri, setPreviewUri] = useState('');
  const [levelName, setLevelName] = useState('');
  const [timerText, setTimerText] = useState(''); // the bomb's timer at the start, "6:00"; '' = none
  const [timerRead, setTimerRead] = useState(null); // what the picture said: { text, unsure }
  const [wipeArmed, setWipeArmed] = useState(false); // DELETE ALL takes two presses
  React.useEffect(() => {
    if (!wipeArmed) return undefined;
    const t = setTimeout(() => setWipeArmed(false), 4000);
    return () => clearTimeout(t);
  }, [wipeArmed]);
  const { start: startClock } = useBombClock();
  const timerSec = parseClock(timerText);

  const handleImage = (img, dataUri) => {
    setPreviewUri(dataUri);
    let res, red = false, timer = null;
    try {
      const data = imageToData(img);
      res = readBoard(data);
      red = boardIsRed(data).red;
      timer = readTimer(data);
    } catch (e) { showToast('COULD NOT READ THAT IMAGE'); return; }
    // a picture with no timer (a board cropped above it) keeps the one already read when it adds to the level
    if (timer) { setTimerText(timer.text); setTimerRead({ text: timer.text, unsure: timer.unsure }); }
    else if (!appendNext) { setTimerText(''); setTimerRead(null); }
    const found = res.titles.map(t => ({ name: t.name, unsure: t.unsure }));
    if (!found.length) { showToast('NO MODULE TITLES FOUND'); return; }
    // a red board means the bomb has batteries: Batteries goes first (its table and the batteries
    // decide the order the others may be disarmed in)
    setDraft(prev => {
      const next = appendNext ? [...prev, ...found] : found;
      return red && !next.some(m => m.name === 'Batteries') ? [{ name: 'Batteries', unsure: false, auto: 'red' }, ...next] : next;
    });
    const kept = found.filter(m => isSolvable(m.name)).length;
    const unknown = found.filter(m => !m.name).length;
    // Here a picture never starts the level, timer under it or not (2026-12-15: the selection screen
    // used to open it at once, so the list couldn't be checked, named or saved). The modules and the
    // timer fill the page; ▶ START LEVEL starts it. Dropped on a module, a selection screen still opens
    // its level (boardDrop.js).
    showToast(unknown
      ? `FOUND ${found.length} MODULES · ${unknown} NOT RECOGNISED — PICK ${unknown === 1 ? 'IT' : 'THEM'} IN THE LIST`
      : `FOUND ${found.length} MODULES · ${kept} SOLVABLE ✓`);
  };

  const kept = draft.filter(m => isSolvable(m.name));
  const skipped = draft.filter(m => !isSolvable(m.name));

  const buildLevel = () => {
    const n = savedLevels.length + 1;
    const label = levelName.trim() || `Custom ${n}`;
    return {
      id: `custom-${Date.now()}`,
      label,
      custom: true,
      modules: kept.map(m => m.name),
      detected: draft.map(m => m.name),
      ...(timerSec != null ? { timer: timerSec } : {})
    };
  };

  // ▶ START / ▶ Start: a level with a timer starts the bomb's clock at it, 3 s after the press (the
  // press also lets the needy reminder ask for notifications and beep)
  const startLevel = (lvl) => {
    onStart(lvl);
    if (lvl.timer != null) startClock(lvl.timer, TIMER_DELAY_MS);
  };
  const clearAll = () => { setDraft([]); setPreviewUri(''); setTimerText(''); setTimerRead(null); };

  const setAt = (i, name) => setDraft(prev => prev.map((m, j) => (j === i ? { name, unsure: false } : m)));
  const removeAt = (i) => setDraft(prev => prev.filter((_, j) => j !== i));
  const move = (i, d) => setDraft(prev => {
    const j = i + d;
    if (j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  return (
    <div className="lvlgen">
      <button className="back-btn" type="button" onClick={onBack}>← BACK</button>
      <div className="module-head-bar">
        <h1>Generate Level</h1>
        <span className="eyebrow">LEVEL GENERATOR</span>
      </div>

      {isVisible && (
        <Dropzone
          onImage={handleImage}
          icon="🧨 ▦ ▦ ▦"
          title="Click here, then paste the bomb board screenshot"
        />
      )}

      <div className="lvlgen-row">
        <label className="setting-check-label">
          <input type="checkbox" className="setting-checkbox" checked={appendNext} onChange={e => setAppendNext(e.target.checked)} />
          <span className="setting-check-text">Next paste <b>adds</b> to this level (board split across screenshots)</span>
        </label>
      </div>

      {previewUri && (
        <div className="preview-row show">
          <img src={previewUri} alt="board screenshot" />
          <span>{draft.length} modules read</span>
          <button type="button" className="preview-clear-btn" onClick={clearAll}>✕</button>
        </div>
      )}

      <div className="about-panel lvlgen-panel">
        <div className="bg-panel-title">BUILD BY HAND — CLICK TO ADD (CLICK AGAIN FOR ANOTHER COPY)</div>
        <div className="lvlgen-palette">
          {SOLVABLE_NAMES.map(n => {
            const have = draft.filter(m => m.name === n).length;
            return (
              <button key={n} type="button" className={`lvlgen-chip ${have ? 'on' : ''}`}
                onClick={() => setDraft(prev => [...prev, { name: n, unsure: false }])}>
                {n}{have ? <b> ×{have}</b> : null}
              </button>
            );
          })}
        </div>
        {draft.length > 0 && (
          <div className="lvlgen-row">
            <button type="button" className="bg-btn" onClick={clearAll}>Clear list</button>
          </div>
        )}
      </div>

      {draft.length > 0 && (
        <div className="about-panel lvlgen-panel">
          <div className="bg-panel-title">
            LEVEL MODULES — {kept.length} IN LEVEL{skipped.length ? `, ${skipped.length} SKIPPED (NO SOLVER)` : ''}
            {draft.some(m => !m.name) ? ` · ${draft.filter(m => !m.name).length} NOT RECOGNISED` : ''}
          </div>
          <ol className="lvlgen-list">
            {draft.map((m, i) => {
              const ok = isSolvable(m.name);
              return (
                <li key={i} className={`lvlgen-item ${ok ? '' : 'skipped'} ${m.unsure ? 'unsure' : ''}`}>
                  <span className="lvlgen-idx">{i + 1}</span>
                  <select value={m.name || ''} onChange={e => setAt(i, e.target.value)}>
                    {!m.name && <option value="">?</option>}
                    {ALL_NAMES.map(n => (
                      <option key={n} value={n}>{n}{isSolvable(n) ? '' : ' (no solver)'}</option>
                    ))}
                  </select>
                  <span className="lvlgen-tag">{!m.name ? 'NOT RECOGNISED — PICK IT' : ok ? (m.unsure ? 'CHECK' : m.auto === 'red' ? 'IN LEVEL · RED BOARD' : 'IN LEVEL') : 'SKIPPED'}</span>
                  <span className="lvlgen-actions">
                    <button type="button" title="Move up" onClick={() => move(i, -1)}>↑</button>
                    <button type="button" title="Move down" onClick={() => move(i, 1)}>↓</button>
                    <button type="button" title="Remove" onClick={() => removeAt(i)}>✕</button>
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="lvlgen-row">
            <input
              type="text"
              className="bg-url"
              placeholder={`Level name (default: Custom ${savedLevels.length + 1})`}
              value={levelName}
              onChange={e => setLevelName(e.target.value)}
              maxLength={40}
            />
          </div>
          <div className="lvlgen-row lvlgen-timer">
            <span className="lvlgen-timer-label">⏱ BOMB TIMER</span>
            <input
              type="text"
              className="bg-url"
              value={timerText}
              onChange={e => setTimerText(typeClock(e.target.value))}
              placeholder="none"
              inputMode="numeric"
              spellCheck="false"
              maxLength={5}
              aria-label="The bomb's timer at the start, like 6:00"
            />
            <span className={`lvlgen-timer-note ${timerText && timerSec == null ? 'bad' : ''}`}>
              {timerText && timerSec == null
                ? 'type it like 6:00 (or just 600)'
                : timerSec != null
                  ? <>
                      {timerRead && timerRead.text === timerText ? (timerRead.unsure ? 'read from the board — check it · ' : 'read from the board · ') : ''}
                      ▶ START LEVEL starts the top bar's timer at <b>{fmtClock(timerSec)}</b>, 3 seconds after you press it
                    </>
                  : 'no timer on the board — START LEVEL leaves the top bar\'s timer alone (type one, like 6:00, to start it)'}
            </span>
          </div>
          <div className="lvlgen-row">
            <button type="button" className="about-btn lvlgen-start" disabled={!kept.length}
              onClick={() => { const lvl = buildLevel(); startLevel(lvl); setLevelName(''); }}>
              ▶ START LEVEL ({kept.length} MODULES{timerSec != null ? ` · ⏱ ${fmtClock(timerSec)}` : ''})
            </button>
            <button type="button" className="bg-btn" disabled={!kept.length}
              title="Keeps it in My Levels (sidebar). START LEVEL alone doesn't: the sidebar only keeps the last level you played"
              onClick={() => { onSave(buildLevel()); setLevelName(''); showToast('LEVEL SAVED ✓'); }}>
              💾 Save level
            </button>
          </div>
        </div>
      )}

      {savedLevels.length > 0 && (
        <div className="about-panel lvlgen-panel">
          <div className="bg-panel-title lvlgen-saved-title">
            <span>SAVED LEVELS (ALSO IN THE MISSIONS SIDEBAR)</span>
            {onDeleteAll && (
              <button type="button" className={`bg-btn ${wipeArmed ? 'armed' : ''}`}
                onClick={() => { if (!wipeArmed) { setWipeArmed(true); return; } setWipeArmed(false); onDeleteAll(); }}>
                {wipeArmed ? 'PRESS AGAIN TO DELETE ALL' : `Delete all ${savedLevels.length}`}
              </button>
            )}
          </div>
          <div className="lvlgen-saved">
            {savedLevels.map(l => (
              <div key={l.id} className="lvlgen-saved-item">
                <div>
                  <b>{l.label}</b>{l.timer != null && <span className="lvlgen-saved-timer"> ⏱ {fmtClock(l.timer)}</span>}
                  <div className="lvlgen-saved-mods">{l.modules.join(' · ')}</div>
                </div>
                <span className="lvlgen-actions">
                  <button type="button" className="bg-btn" onClick={() => startLevel(l)}
                    title={l.timer != null ? `Starts the level and the top bar's timer at ${fmtClock(l.timer)}, 3 seconds after you press it` : undefined}>▶ Start</button>
                  <button type="button" className="bg-btn" onClick={() => onDelete(l.id)}>Delete</button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
