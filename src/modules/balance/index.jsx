import React, { useState, useEffect, useId } from 'react';
import { preWarmOCR } from '../search/searchOCR.js';
import { balanceEquation, SAMPLE_EQUATION } from './balanceSolver.js';
import { readEquationImage } from './balanceVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { usePictureQueue } from '../../core/usePictureQueue.js';
import { useStrikes } from '../../core/bombClock.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { useCardState } from '../../core/room/useCardState.js';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { BalanceWorking } from './working.jsx';

export function BalanceModule({ isActive = true }) {
  // start the OCR engine while the screenshot is being taken, so the first read doesn't wait for it
  React.useEffect(() => { preWarmOCR(); }, []);
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();
  const uid = useId();

  // in a room, the equation (read from a picture or typed) is the room's: only the app that took the
  // picture reads it, the teammates get the equation (core/room/useCardState.js)
  const [equation, setEquation] = useCardState('equation', '');
  const [status, setStatus] = useCardState('status', { text: '', ok: null });
  const { busy, add: queuePicture, drop: dropPictures } = usePictureQueue();
  const [previewUri, setPreviewUri] = useState('');

  const result = equation.trim() ? balanceEquation(equation) : null;
  // each strike adds 1 to every coefficient
  const strikes = useStrikes();
  const entered = result && result.ok ? result.coefficients.map((c) => String(Number(c) + strikes)) : [];
  const answer = !entered.length ? '' : strikes ? entered.join(' ') : result.answer;

  useEffect(() => {
    const fresh = answerChanged(answer); // false when only isActive changed
    if (!isActive) return;
    setLastCopyString(answer);
    if (copyOnDecode && fresh && answer) copy(answer);
  }, [answer, isActive]);

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setLastImage(img, fileBlob);
    return queuePicture((wanted) => readPicture(img, wanted));
  };

  const readPicture = async (img, wanted) => {
    setEquation(''); // the last bomb's answer must not stay up next to a picture that can't be read
    setStatus({ text: 'Reading equation…', ok: null });
    try {
      const r = await readEquationImage(img, (t) => { if (wanted()) setStatus({ text: t, ok: null }); });
      if (!wanted()) return;
      if (!r.ok) { setStatus({ text: r.reason, ok: false }); return; }
      setEquation(r.equation);
      setStatus(r.parsed && r.warn
        ? { text: `⚠ Read "${r.equation}", but ${r.warn} against the screenshot.`, ok: false }
        : r.parsed
        ? { text: `✓ Read: ${r.equation}${r.repaired ? ` (${r.repaired === 1 ? 'one unclear character was' : `${r.repaired} unclear characters were`} filled in so it balances)` : ''} — check it matches the screenshot.`, ok: true }
        : r.doubtful
          ? { text: `⚠ Read "${r.equation}" — it balances, but part of it looks misread (a small number missing, or an element puzzles never use). Check it against the screenshot and fix the text below.`, ok: false }
          : { text: `⚠ Read "${r.equation}" but it doesn't balance — ${r.cutOff ? 'the text reaches the edge of the picture, so part of it is probably cut off. Take a slightly bigger screenshot, or ' : ''}fix the formula text below.`, ok: false });
      if (r.parsed && !r.warn) showToast('EQUATION READ ✓');
    } catch (e) {
      if (wanted()) setStatus({ text: `⚠ ${e.message} — type the equation below instead.`, ok: false });
    }
  };

  const handleSample = () => {
    setEquation(SAMPLE_EQUATION);
    setStatus({ text: '', ok: null });
    showToast('SAMPLE EQUATION LOADED ✓');
  };

  const handleClear = () => {
    dropPictures();
    setEquation('');
    setStatus({ text: '', ok: null });
    setPreviewUri('');
    setLastImage(null, null);
    setLastCopyString('');
    showToast('BALANCE CLEARED ✓');
  };

  const insert = (txt) => setEquation(prev => (prev ? `${prev.replace(/\s+$/, '')} ${txt} ` : `${txt} `));

  const copyItems = [];
  if (answer) {
    copyItems.push({ label: `COPY COEFFICIENTS (${answer})`, value: answer });
    copyItems.push({ label: `BALANCED (${result.balanced})`, value: result.balanced });
  }

  const stampStats = result && result.ok
    ? `${strikes ? `REAL: ${result.answer} · ` : ''}${result.species.length} SPECIES · ${result.elements.length} ELEMENTS${result.ambiguous ? ' · ⚠ MULTIPLE SOLUTIONS' : ''}`
    : 'LEFT → RIGHT, INCLUDING 1';

  const placeholder = busy ? '📷 READING…'
    : !equation.trim() ? 'PASTE THE BALANCE SCREENSHOT'
    : (result && result.error ? result.error.toUpperCase() : '— — —');

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone shareReading
              onImage={handleImage}
              icon="⚖️ KNO₃ → KNO₂ + O₂"
              title="Click here, then paste the Balance screenshot"
            />
          }
          preview={
            previewUri ? (
              <div className="preview-row show">
                <img src={previewUri} alt="balance screenshot" />
                <span>Balance screenshot</span>
                <button type="button" className="preview-clear-btn" onClick={() => setPreviewUri('')}>✕</button>
              </div>
            ) : null
          }
          controls={
            <>
              <button className="reset-btn" type="button" onClick={handleClear} data-card-clear>clear</button>
            </>
          }
        >
          {status.text && (
            <div className={`module-hint ${status.ok === false ? 'bad' : status.ok ? 'ok' : ''}`}>{status.text}</div>
          )}
          <div className="bal-config">
            <label className="search-config-label" htmlFor={`${uid}-eq`}>
              EQUATION (read from the screenshot, or type it — subscripts as plain digits):
            </label>
            <div className="bal-input-row">
              <input
                id={`${uid}-eq`}
                type="text"
                className={`search-words-field bal-input ${result && !result.ok ? 'bad' : ''}`}
                value={equation}
                placeholder="KNO3 -> KNO2 + O2"
                spellCheck="false"
                autoComplete="off"
                onChange={(e) => setEquation(e.target.value)}
              />
              <button type="button" className="bg-btn" onClick={() => insert('→')} title="Insert arrow">→</button>
              <button type="button" className="bg-btn" onClick={() => insert('+')} title="Insert plus">+</button>
            </div>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {answer && <StrikeNote id="balance" />}
        <AnswerPanel
          label="COEFFICIENTS (LEFT TO RIGHT)"
          stats={stampStats}
          answers={entered}
          copyValue={answer}
          placeholder={placeholder}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel title="BALANCED EQUATION — atom count per element on each side">
          <BalanceWorking result={result} />
        </WorkingPanel>
      }
    />
  );
}

export const balanceModule = {
  id: 'balance',
  tabId: 'tabBalance',
  tabLabel: '⚖️ BALANCE',
  eyebrow: 'CHEMICAL EQUATION BALANCER',
  title: 'Balance Vision',
  sub: 'Paste the Balance screenshot (or type the equation). Reads the formulas, balances the equation exactly and copies the <b>coefficients from left to right in simplest form</b> (e.g. <code>2 2 1</code>).',
  Component: BalanceModule
};
