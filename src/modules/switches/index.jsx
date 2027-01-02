import React, { useState, useEffect, useMemo } from 'react';
import { swNorm, swFlip, swBFS, swParseForbidden, swMoves } from './switchesSolver.js';
import { detectSwitchesAndGoals } from './switchesVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useStrikes } from '../../core/bombClock.js';
import { useMissing } from '../../core/missing.js';
import { strikeFlips } from '../../core/strikeRules.js';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useAirText } from '../../core/airPaste.js';
import { useCardState } from '../../core/room/useCardState.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { SwitchesWorking } from './working.jsx';

export function SwitchesModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();

  // One pool in a room (core/room/useCardState.js): the start, the goal and the forbidden list are the
  // card's, so whoever pastes the Defuser's picture and whoever pastes the Helper's list, every app
  // solves the same module. Only the app that took the picture reads it (<Dropzone shareReading>).
  const [initState, setInitState] = useCardState('start', 'UUUUU');
  const [goalState, setGoalState] = useCardState('goal', 'DDDDD');
  const [forbiddenText, setForbiddenText] = useCardState('forbidden', '');
  // the switches were read from a picture, loaded from the sample or set by hand: until then the
  // default UUUUU → DDDDD isn't a real module, so nothing is answered
  const [ready, setReady] = useCardState('ready', false);
  // every Helper has a forbidden list, and a route found without it can walk into one (boom), so
  // there's no answer until it's in — unless someone says this bomb really has none
  const [noList, setNoList] = useCardState('noList', false);
  const [editMode, setEditMode] = useState('init'); // 'init' or 'goal'
  const [stepIdx, setStepIdx] = useState(0);
  const [status, setStatus] = useCardState('status', { text: '', ok: null });
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');

  // Solved again whenever the start, goal or forbidden list changes — so the picture and the
  // manual can come in either order
  const forbidden = useMemo(() => swParseForbidden(forbiddenText), [forbiddenText]);
  // at 1 strike every switch goes to the opposite of its green light (goalState = the lights)
  const flipped = strikeFlips(useStrikes());
  const init = swNorm(initState), lights = swNorm(goalState);
  const goal = flipped ? swFlip(lights) : lights;
  const listIn = forbidden.length > 0 || noList;
  useMissing(!listIn && 'forbidden list');
  const path = useMemo(() => (ready && listIn ? swBFS(init, goal, forbidden) : null), [ready, listIn, init, goal, forbidden]);
  const moveSeq = swMoves(path);
  const answer = path ? (moveSeq || 'Already solved') : '';
  useEffect(() => { setStepIdx(0); }, [path && path.join()]);

  useEffect(() => {
    const fresh = answerChanged(answer);
    if (!isActive) return;
    setLastCopyString(answer);
    if (copyOnDecode && fresh && answer) copy(answer);
  }, [answer, isActive]);

  // The Helper's forbidden list pasted anywhere on the page (outside a text box) loads it, like the
  // manuals of the other modules (and goes to the room)
  useAirText(isActive, (t) => {
    if (!swParseForbidden(t).length) return false;
    setForbiddenText(t);
    return true;
  });

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
    setLastImage(img, fileBlob);
    const detected = detectSwitchesAndGoals(img);
    if (!detected) {
      setReady(false); // the last module's answer must not stay up
      setStatus({ text: '⚠ Could not read the switches — click them below to set the start and goal.', ok: false });
      return;
    }
    const a = swNorm(detected.detectedInit || detected.switches || 'UUUUU');
    const b = swNorm(detected.detectedGoal || detected.goals || 'DDDDD');
    setInitState(a);
    setGoalState(b);
    setReady(true);
    setStatus({ text: `✓ Start ${a} → goal ${b}`, ok: true });
  };

  const touch = () => { setReady(true); setStatus({ text: '', ok: null }); };

  const handleSwitchClick = (i) => {
    touch();
    if (editMode === 'init') {
      const cur = init.split('');
      cur[i] = cur[i] === 'U' ? 'D' : 'U';
      setInitState(cur.join(''));
    } else {
      const cur = lights.split('');
      cur[i] = cur[i] === 'U' ? 'D' : 'U';
      setGoalState(cur.join(''));
    }
  };

  const handleSample = () => {
    setInitState('UUDDU');
    setGoalState('DDUUD');
    setForbiddenText('UDUDU\nDUDUD');
    setReady(true);
    setStatus({ text: '', ok: null });
  };

  const handleClear = () => {
    setInitState('UUUUU');
    setGoalState('DDDDD');
    setForbiddenText('');
    setNoList(false);
    setReady(false);
    setStatus({ text: '', ok: null });
    setPreviewUri('');
    setPreviewMeta('');
    setLastImage(null, null);
    setLastCopyString('');
  };

  const movesCount = path ? path.length - 1 : 0;
  // why there is no answer
  const placeholder = !ready ? (forbidden.length ? 'LIST IN — PASTE THE SWITCHES PICTURE' : 'PASTE THE SWITCHES PICTURE')
    : !listIn ? 'WAITING FOR THE FORBIDDEN LIST — Ctrl+V IT ANYWHERE'
    : forbidden.includes(init) ? 'START POSITION IS FORBIDDEN — CHECK IT'
    : forbidden.includes(goal) ? 'GOAL IS A FORBIDDEN STATE — CHECK IT'
    : 'NO PATH AVOIDS THE FORBIDDEN STATES';

  const copyItems = [];
  if (moveSeq) {
    copyItems.push({ label: `COPY FULL FLIP ORDER (${moveSeq})`, value: moveSeq });
    if (path) {
      copyItems.push({ label: `COPY FINAL GOAL (${goal})`, value: goal });
    }
  }

  const stampStats = path
    ? `MOVES: ${movesCount} · ${forbidden.length} FORBIDDEN`
    : `SWITCHES: 5 · FORBIDDEN: ${forbidden.length}`;

  const currentDisplayState = path ? path[stepIdx] : initState;

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone shareReading
              onImage={handleImage}
              icon="🎚️ ⬆ ⬇ ⬆ ⬇ ⬆"
              title="Click here, then paste a screenshot of the 5 switches"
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
          {status.text && <div className={`module-hint ${status.ok === false ? 'bad' : status.ok ? 'ok' : ''}`}>{status.text}</div>}
          {ready && !listIn && (
            <div className="module-hint">
              No answer until the Helper's forbidden list is in — paste it (Ctrl+V anywhere).{' '}
              <button type="button" className="bg-btn" onClick={() => setNoList(true)}>THIS BOMB HAS NO LIST</button>
            </div>
          )}
          <div className="switches-config" style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '180px' }}>
                <label className="search-config-label">START POSITIONS (5 chars: U or D):</label>
                <input
                  type="text"
                  className="search-words-field"
                  value={initState}
                  maxLength={5}
                  onChange={(e) => { touch(); setInitState(e.target.value.toUpperCase().replace(/[^UD]/g, '')); }}
                />
              </div>
              <div style={{ flex: 1, minWidth: '180px' }}>
                <label className="search-config-label">GOAL LED POSITIONS (5 chars: U or D):</label>
                <input
                  type="text"
                  className="search-words-field"
                  value={goalState}
                  maxLength={5}
                  onChange={(e) => { touch(); setGoalState(e.target.value.toUpperCase().replace(/[^UD]/g, '')); }}
                />
              </div>
            </div>

            <div className="search-config-row">
              <label className="search-config-label">FORBIDDEN STATES — paste the Helper's list as-is, here or anywhere (Ctrl+V) · {forbidden.length} read:</label>
              <textarea
                className="password-rows-field"
                rows={2}
                value={forbiddenText}
                onChange={(e) => setForbiddenText(e.target.value)}
                placeholder="UDDUD&#10;DDUUU"
              />
            </div>

          </div>
        </ModuleInput>
      }
      answers={
        <>
        {ready && <StrikeNote id="switches" />}
        <AnswerPanel
          label="SOLVED SWITCH FLIP SEQUENCE"
          stats={stampStats}
          answers={path ? (moveSeq ? `✓ ${movesCount} MOVE${movesCount !== 1 ? 'S' : ''}: ${moveSeq}` : '✓ ALREADY AT THE GOAL') : []}
          copyValue={answer}
          placeholder={placeholder}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="SWITCH WORKSPACE — 5 toggles with target LEDs and step breakdown"
        >
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
            <span className="search-config-label">CLICKING SWITCH TOGGLES:</span>
            <button
              type="button"
              className={`bg-btn ${editMode === 'init' ? 'active' : ''}`}
              style={{ borderColor: editMode === 'init' ? 'var(--brass)' : '' }}
              onClick={() => setEditMode('init')}
            >
              Start Position
            </button>
            <button
              type="button"
              className={`bg-btn ${editMode === 'goal' ? 'active' : ''}`}
              style={{ borderColor: editMode === 'goal' ? 'var(--brass)' : '' }}
              onClick={() => setEditMode('goal')}
            >
              Goal Position
            </button>
          </div>
          <SwitchesWorking
            currentState={currentDisplayState}
            goalState={goalState}
            path={path}
            stepIdx={stepIdx}
            onSwitchClick={handleSwitchClick}
            onSelectStep={(idx) => setStepIdx(idx)}
          />
        </WorkingPanel>
      }
    />
  );
}

export const switchesModule = {
  id: 'switches',
  tabId: 'tabSwitches',
  tabLabel: '🎚️ SWITCHES',
  eyebrow: 'SWITCHES PUZZLE SOLVER',
  title: 'Switches Vision',
  sub: 'Upload a screenshot of the 5 switches or set positions manually. Calculates the <b>shortest valid flip sequence</b> avoiding forbidden states and copies flips to your clipboard!',
  Component: SwitchesModule
};
