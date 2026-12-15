import React, { createContext, useContext, useState } from 'react';
import { useInstance } from '../InstanceContext.jsx';
import { ReportButton } from './ReportButton.jsx';

// When a copy is laid out in two columns, ModuleInput's buttons (clear, sample …) are shown on the
// answer side: this is the DOM node they're portalled into (null = render them in place).
const ControlsSlot = createContext(null);
export const useControlsSlot = () => useContext(ControlsSlot);

/**
 * ModuleLayout enforces the strict top-to-bottom layout:
 * 1. Input Area (dropzone/controls)
 * 2. Answer Section (AnswerPanel)
 * 3. Copy-Paste Section (CopyLines)
 * 4. Working Section (WorkingPanel)
 *
 * One of several stacked copies (Password ×4 …) is laid out like Wire Sequences instead:
 * paste area on the left, answer + copy lines + buttons on the right, the working panel
 * (collapsed) full width underneath.
 *
 * Under the answer: ⚑ WRONG ANSWER? for the owner and the OGs (ReportButton; nobody else sees it).
 *
 * flank = { left, right } (stacked copies only): an answer in two halves with the paste area between
 * them, small, on a computer (Simon: EVEN | paste | ODD); `answers` then holds only the notes shown
 * under them. On a phone it looks like the split above: paste area first, the two halves side by side.
 */
export function ModuleLayout({
  input = null,
  answers = null,
  copylines = null,
  working = null,
  flank = null,
  children = null
}) {
  const inst = useInstance();
  const [slot, setSlot] = useState(null);

  if (inst && inst.multi && flank) {
    return (
      <div className="module-layout-container split flank">
        <div className="module-layout-flank">
          <div className="module-layout-flank-l">{flank.left}</div>
          <div className="module-layout-flank-in">
            <ControlsSlot.Provider value={slot}>
              {input && <div className="module-layout-input">{input}</div>}
            </ControlsSlot.Provider>
          </div>
          <div className="module-layout-flank-r">{flank.right}</div>
          {answers && <div className="module-layout-flank-notes">{answers}</div>}
          <div className="module-layout-flank-foot">
            <ReportButton />
            {copylines && <div className="module-layout-copylines">{copylines}</div>}
            <div className="module-layout-controls" ref={setSlot} />
          </div>
        </div>
        {working && <div className="module-layout-working">{working}</div>}
        {children}
      </div>
    );
  }

  if (inst && inst.multi) {
    return (
      <div className="module-layout-container split">
        <div className="module-layout-split">
          <div className="module-layout-left">
            <ControlsSlot.Provider value={slot}>
              {input && <div className="module-layout-input">{input}</div>}
            </ControlsSlot.Provider>
          </div>
          <div className="module-layout-right">
            {answers && <div className="module-layout-answers">{answers}</div>}
            {answers && <ReportButton />}
            {copylines && <div className="module-layout-copylines">{copylines}</div>}
            <div className="module-layout-controls" ref={setSlot} />
          </div>
        </div>
        {working && <div className="module-layout-working">{working}</div>}
        {children}
      </div>
    );
  }

  return (
    <div className="module-layout-container">
      {/* 1. Input area */}
      {input && <div className="module-layout-input">{input}</div>}

      {/* 2. Answer section */}
      {answers && <div className="module-layout-answers">{answers}</div>}
      {answers && <ReportButton />}

      {/* 3. Copy-paste section */}
      {copylines && <div className="module-layout-copylines">{copylines}</div>}

      {/* 4. Working section */}
      {working && <div className="module-layout-working">{working}</div>}

      {/* Custom slots / additional module-specific children if needed */}
      {children}
    </div>
  );
}
