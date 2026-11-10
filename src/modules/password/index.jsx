import React, { useState, useEffect, useId } from 'react';
import { MASTER_PASSWORDS, filterPasswordCandidates } from './passwordSolver.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { PasswordWorking } from './working.jsx';

const DEFAULT_COUNT = MASTER_PASSWORDS.filter(w => w.length === 5).length;

export const PASSWORD_WORDS_KEY = 'bombvision_password_words';

export function PasswordModule({
  isActive = true,
  sharedWords,
  onSharedWordsChange,
  instanceIndex = 0
}) {
  const { copyOnDecode, setLastCopyString } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const uid = useId(); // per-instance ids: missions can show the same module several times

  const [rowsText, setRowsText] = useState('');
  const [localMasterText, setLocalMasterText] = useState(() => {
    try {
      return localStorage.getItem(PASSWORD_WORDS_KEY) || MASTER_PASSWORDS.join(' ');
    } catch (e) {
      return MASTER_PASSWORDS.join(' ');
    }
  });

  const masterText = sharedWords !== undefined ? sharedWords : localMasterText;

  const handleUpdateMaster = (newText) => {
    if (onSharedWordsChange) {
      onSharedWordsChange(newText);
    } else {
      setLocalMasterText(newText);
    }
    try {
      localStorage.setItem(PASSWORD_WORDS_KEY, newText);
    } catch (e) {}
  };

  // Accept one row per line, or rows separated by spaces / commas
  const rawRows = rowsText.split(/[\s,;]+/);
  const { rows, masterSet, matches, cols } = filterPasswordCandidates(rawRows, masterText);

  // Trigger copy on decode if single match
  useEffect(() => {
    if (!isActive) return;
    if (matches.length === 1) {
      const match = matches[0];
      setLastCopyString(match);
      if (copyOnDecode) {
        copy(match);
      }
    } else if (matches.length > 1) {
      setLastCopyString(matches[0]);
    } else {
      setLastCopyString('');
    }
  }, [rowsText, masterText, isActive]);

  const handleClear = () => {
    setRowsText('');
    setLastCopyString('');
    showToast('ROWS CLEARED ✓');
  };

  const handleRestoreWords = () => {
    const def = MASTER_PASSWORDS.join(' ');
    handleUpdateMaster(def);
    showToast(`RESTORED ${DEFAULT_COUNT} PASSWORDS ✓`);
  };

  const handleSample = () => {
    setRowsText('LHLOD\nLBANE\nTHAIR\nWIAIE\nCEUUW\nLOASW');
    showToast('SAMPLE ROWS LOADED ✓');
  };

  // Copy items
  const copyItems = matches.map(w => ({
    label: `COPY "${w}"`,
    value: w
  }));

  const stampStats = `CANDIDATES: ${matches.length} / ${masterSet.length} | ROWS: ${rows.length}`;
  const answerDisplay = matches.length === 1
    ? `🔑 ${matches[0]}`
    : matches.length > 1
    ? matches
    : [];

  return (
    <ModuleLayout
      input={
        <ModuleInput
          controls={
            <>
              <button className="reset-btn" type="button" onClick={handleClear}>
                clear
              </button>
              <button
                className="reset-btn"
                type="button"
                style={{ borderColor: 'var(--brass)', color: 'var(--brass)' }}
                onClick={handleSample}
              >
                ⚡ LOAD SAMPLE (LHLOD...)
              </button>
              <button
                className="reset-btn"
                type="button"
                onClick={handleRestoreWords}
              >
                🔄 RESTORE {DEFAULT_COUNT} WORDS
              </button>
            </>
          }
        >
          <div className="password-config" style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
            <div className="search-config-row">
              <label className="search-config-label" htmlFor={`${uid}-rows`}>
                SCROLLING LETTER ROWS (1 ROW PER LINE, e.g. "LHLOD"):
              </label>
              <textarea
                id={`${uid}-rows`}
                className="password-rows-field"
                rows={4}
                value={rowsText}
                onChange={(e) => setRowsText(e.target.value)}
                placeholder="LHLOD&#10;LBANE&#10;THAIR"
                spellCheck="false"
              />
            </div>

            <div className="search-config-row">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '6px' }}>
                <label className="search-config-label" htmlFor={`${uid}-master`} style={{ margin: 0 }}>
                  MASTER PASSWORDS LIST ({masterSet.length} WORDS, SPACE-SEPARATED):
                </label>
                {sharedWords !== undefined && (
                  <span className="shared-helper-badge">🔗 SHARED WORD LIST (ALL INSTANCES)</span>
                )}
              </div>
              <textarea
                id={`${uid}-master`}
                className="search-words-field"
                style={{ height: '70px', resize: 'vertical', fontSize: '12px', lineHeight: 1.45, fontFamily: 'monospace' }}
                value={masterText}
                onChange={(e) => handleUpdateMaster(e.target.value)}
                spellCheck="false"
                placeholder="Paste allowed passwords from manual..."
              />
            </div>

            <div className="search-btn-row">
              <button type="button" className="bg-btn" onClick={handleSample}>
                ⚡ LOAD SAMPLE ROWS
              </button>
              <button type="button" className="bg-btn" onClick={handleRestoreWords}>
                🔄 RESTORE {DEFAULT_COUNT} WORDS
              </button>
              <button type="button" className="bg-btn" onClick={handleClear}>
                🗑️ CLEAR ROWS
              </button>
            </div>
          </div>
        </ModuleInput>
      }
      answers={
        <AnswerPanel
          label="DECODED PASSWORD"
          stats={stampStats}
          answers={answerDisplay}
          copyValue={matches[0] || ''}
          placeholder={rows.length === 0 ? 'ENTER ROWS' : 'NO MATCHING PASSWORD'}
        />
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title={`PASSWORD COLUMNS — Available letters per position (${rows.length} row(s) entered)`}
        >
          <PasswordWorking cols={cols} rowsCount={rows.length} />
        </WorkingPanel>
      }
    />
  );
}

export const passwordModule = {
  id: 'password',
  tabId: 'tabPassword',
  tabLabel: '🔑 PASSWORD',
  eyebrow: 'PASSWORD DECODER',
  title: 'Password Vision',
  sub: 'Ask the Defuser to read each row of 5 letters as they scroll. Type or paste rows line-by-line — automatically finds the <b>unique 5-letter password</b> and copies it to your clipboard!',
  Component: PasswordModule
};
