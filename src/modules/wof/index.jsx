import React, { useState } from 'react';
import { preWarmOCR } from '../search/searchOCR.js';
import {
  DEFAULT_RULES,
  POS_NAMES,
  BLANK,
  parseRules,
  solveCore
} from './wofSolver.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { usePictureQueue } from '../../core/usePictureQueue.js';
import { useStrikes } from '../../core/bombClock.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useSharedSetting } from '../../core/sharedSetting.js';
import { useInstance } from '../../core/InstanceContext.jsx';
import { Dropzone } from '../../core/Dropzone.jsx';
import { useCardState } from '../../core/room/useCardState.js';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { WofWorking } from './working.jsx';
import { wofReadImage } from './wofOCR.js';

export const KEY = 'bombvision_wof_rules_v2';

export function WofModule({ isActive = true }) {
  // start the OCR engine while the screenshot is being taken, so the first read doesn't wait for it
  React.useEffect(() => { preWarmOCR(); }, []);
  const inst = useInstance();
  const grouped = Boolean(inst && inst.grouped);
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();

  // The manual is the same for every copy of this module, so all windows share it
  const [rulesText, setRulesText] = useSharedSetting(KEY, DEFAULT_RULES);
  const rules = React.useMemo(() => parseRules(rulesText), [rulesText]);
  // in a room, the words on the module (read from a picture or picked) are the room's: only the app
  // that took the picture reads it, the teammates get the words (core/room/useCardState.js)
  const [disp, setDisp] = useCardState('disp', '');
  const [btns, setBtns] = useCardState('btns', ['', '', '', '', '', '']);
  const [previewUri, setPreviewUri] = useState('');
  const [previewMeta, setPreviewMeta] = useState('');
  const [warnDisp, setWarnDisp] = useCardState('warnDisp', false);
  const [warnBtn, setWarnBtn] = useCardState('warnBtn', [false, false, false, false, false, false]);
  const [ocrStatus, setOcrStatus] = useCardState('status', '');
  const { busy: ocrBusy, add: queuePicture, drop: dropPictures } = usePictureQueue();

  const res = solveCore(rules, disp, btns, useStrikes()); // each strike: the next position in Step 1
  const lookIdx = res.look !== undefined ? res.look : -1;
  const hitIdx = res.ok ? res.hit : -1;

  React.useEffect(() => {
    const fresh = answerChanged(res.ok ? res.ans : ""); // false when only isActive changed
    if (!isActive) return;
    if (res.ok && res.ans) {
      setLastCopyString(res.ans);
      if (copyOnDecode && fresh) {
        copy(res.ans);
      }
    } else {
      setLastCopyString('');
    }
  }, [res.ok, res.ans, isActive]);

  const handleRulesChange = (text) => {
    setRulesText(text);
  };

  const handleRestoreDefaultRules = () => {
    setRulesText(DEFAULT_RULES);
    showToast('RESTORED DEFAULT WOF RULES ✓');
  };

  // Manual edits clear the low-confidence warning for that slot
  const handleDispChange = (val) => { setDisp(val); setWarnDisp(false); };
  const handleBtnChange = (idx, val) => {
    const next = [...btns];
    next[idx] = val;
    setBtns(next);
    setWarnBtn(prev => prev.map((w, i) => (i === idx ? false : w)));
  };

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setPreviewMeta(`${img.naturalWidth}×${img.naturalHeight} px source`);
    setLastImage(img, fileBlob);
    return queuePicture((wanted) => readPicture(img, wanted));
  };

  const readPicture = async (img, wanted) => {
    // the last stage's words must not answer for this picture
    setDisp('');
    setBtns(['', '', '', '', '', '']);
    try {
      const r = await wofReadImage(img, rules, (t) => { if (wanted()) setOcrStatus(t); });
      if (!wanted()) return;
      setDisp(r.disp);
      setBtns(r.btns);
      setWarnDisp(r.warnDisp);
      setWarnBtn(r.warnBtn);
      const anyWarn = r.warnDisp || r.warnBtn.some(Boolean);
      setOcrStatus(anyWarn
        ? '✅ OCR done — ⚠️ gold-bordered slots were read with low confidence, double-check them.'
        : '✅ OCR done — all slots read confidently.');
      showToast('WHO\'S ON FIRST READ ✓');
    } catch (err) {
      if (wanted()) setOcrStatus(`⚠️ ${err.message} — pick the words from the dropdowns instead.`);
    }
  };

  const handleSample = () => {
    setWarnDisp(false);
    setWarnBtn([false, false, false, false, false, false]);
    setDisp('YES');
    setBtns(['OKAY', 'WHAT', 'LEFT', 'READY', 'HOLD ON', 'PRESS']);
    showToast('SAMPLE WHO\'S ON FIRST LOADED ✓');
  };

  const handleClear = () => {
    dropPictures();
    setDisp('');
    setBtns(['', '', '', '', '', '']);
    setWarnDisp(false);
    setWarnBtn([false, false, false, false, false, false]);
    setOcrStatus('');
    setPreviewUri('');
    setPreviewMeta('');
    setLastImage(null, null);
    setLastCopyString('');
    showToast('WOF CLEARED ✓');
  };

  const copyItems = [];
  if (res.ok && res.ans) {
    copyItems.push({ label: `COPY ANSWER (${res.ans})`, value: res.ans });
    copyItems.push({ label: `POSITION (${POS_NAMES[res.hit]})`, value: POS_NAMES[res.hit] });
  }

  const stampStats = res.ok
    ? `DISPLAY "${disp}" → ${POS_NAMES[lookIdx]} = "${res.label}"`
    : `DISPLAY: ${disp || 'NONE'} | BUTTONS: ${btns.filter(Boolean).length}/6`;

  const dw = rules.displayWords.slice().sort((a, b) => (a === BLANK ? -1 : b === BLANK ? 1 : a.localeCompare(b)));
  const bw = rules.buttonLabels.slice().sort();

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone shareReading
              onImage={handleImage}
              icon="🥊 WHO WHAT YES"
              title="Click here, then paste Who's on First screenshot"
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
          {ocrStatus && <div className="module-hint">{ocrStatus}</div>}
          {!grouped && (
          <details className="wof-manual-details" style={{ marginTop: '8px' }}>
            <summary style={{ cursor: 'pointer', fontFamily: 'monospace', fontWeight: 600, fontSize: '12px', letterSpacing: '0.08em', color: 'var(--ink-soft)', marginBottom: '8px' }}>
              📖 PASTE MANUAL RULES (STEP 1 &amp; STEP 2)
            </summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <label className="search-config-label" style={{ margin: 0 }}>
                  PASTE NEW MANUAL RULES HERE (AUTO-SAVED &amp; REAL-TIME):
                </label>
                <span className="maze-status-tag" style={{ fontSize: '11px', padding: '3px 8px' }}>
                  {dw.length} display words · {bw.length} button lists
                </span>
              </div>
              <textarea
                className="search-words-field"
                style={{ height: '160px', resize: 'vertical', fontSize: '12px', lineHeight: 1.45, fontFamily: 'monospace' }}
                spellCheck={false}
                placeholder="Paste Who's on First manual text (Step 1 & Step 2) here..."
                value={rulesText}
                onChange={e => handleRulesChange(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="bg-btn"
                  style={{ fontSize: '11px', padding: '4px 10px' }}
                  onClick={handleRestoreDefaultRules}
                >
                  🔄 RESTORE DEFAULT RULES
                </button>
              </div>
            </div>
          </details>
          )}
        </ModuleInput>
      }
      answers={
        <>
        {lookIdx >= 0 && <StrikeNote id="wof" />}
        <AnswerPanel
          label="CORRECT BUTTON TO PRESS"
          stats={stampStats}
          answers={res.ok ? [`${res.ans} (${POS_NAMES[res.hit]})`] : []}
          copyValue={res.ans || ''}
          placeholder={ocrBusy ? '📷 READING…' : (res.msg || 'SELECT DISPLAY & BUTTONS')}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="WHO'S ON FIRST CONSOLE — Display word and 6 button positions"
        >
          <WofWorking
            disp={disp}
            btns={btns}
            lookIdx={lookIdx}
            hitIdx={hitIdx}
            onDispChange={handleDispChange}
            onBtnChange={handleBtnChange}
            displayWords={dw}
            buttonLabels={bw}
            warnDisp={warnDisp}
            warnBtn={warnBtn}
          />
        </WorkingPanel>
      }
    />
  );
}

export const wofModule = {
  id: 'wof',
  tabId: 'tabWof',
  tabLabel: '🥊 WHO\'S ON FIRST',
  eyebrow: 'WHO\'S ON FIRST SOLVER',
  title: 'Who\'s on First Vision',
  sub: 'Select or OCR the display word and the 6 keypad buttons. Automatically follows the manual logic to reveal the <b>exact correct button to press</b> and copies it to your clipboard!',
  Component: WofModule
};
