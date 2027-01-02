import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { useAppMode } from './AppStateContext.jsx';
import { KNOWN_MODULE_NAMES } from './sectionsData.js';
import { ModuleTrie } from './moduleSearch.js';

// The list lives in moduleRegistry.js (settings read it too); re-exported for the old imports
export { MODULE_REGISTRY } from './moduleRegistry.js';
import { MODULE_REGISTRY } from './moduleRegistry.js';
import { useSetting, shownModules } from './settings.js';
import { useSolved } from './bombProgress.js';

// Memoised: re-renders when the module, level or picker settings change, not with the sidebar or Settings
export const ModeRouter = React.memo(function ModeRouter({
  currentMode,
  onSelectMode,
  activeMission = null,
  activeSlotIndex = 0,
  onSelectSlot = null,
  onClearMission = null
}) {
  const [appMode, setAppMode] = useAppMode();
  const [hiddenValue] = useSetting('hiddenModules'); // Settings → modules in the picker (levels show theirs regardless)
  const [autoCollapse] = useSetting('autoCollapsePicker');
  const activeMode = currentMode || appMode;
  const solved = useSolved(); // green on the bomb's picture (from Discord)
  const isSolved = (tab) => Boolean(tab.cards && tab.cards.every((c) => solved.has(`${tab.id}:${c}`)));

  const [findQuery, setFindQuery] = useState('');
  const [showAllTabs, setShowAllTabs] = useState(false);
  const searchInputRef = useRef(null);

  const handleSelect = useCallback((id) => {
    if (onSelectMode) onSelectMode(id);
    else setAppMode(id);
  }, [onSelectMode, setAppMode]);

  const selectTab = useCallback((tab) => {
    if (!tab || !tab.isImplemented) return;
    if (activeMission && onSelectSlot) {
      onSelectSlot(tab.slotIndex, tab.id);
    } else {
      handleSelect(tab.id);
      if (autoCollapse === 'on') setShowAllTabs(false);
    }
  }, [activeMission, onSelectSlot, handleSelect, autoCollapse]);

  // Determine which buttons to show
  // If activeMission is set, show the modules listed in that mission.
  // When a module is repeated (e.g. Piano, Piano), number them (#1, #2) so each window is distinct.
  const renderedTabs = useMemo(() => {
    if (activeMission && Array.isArray(activeMission.modules)) {
      const counts = {};
      activeMission.modules.forEach(m => {
        counts[m] = (counts[m] || 0) + 1;
      });
      const tracker = {};

      return activeMission.modules.map((modName, idx) => {
        tracker[modName] = (tracker[modName] || 0) + 1;
        const count = tracker[modName];
        const isRepeated = counts[modName] > 1;

        const known = KNOWN_MODULE_NAMES[modName];
        // repeated "same manual" modules share one grouped window → one tab, on the first copy
        // (not levelTabs modules: Pipes #1, Pipes #2 are tabs of their own)
        const grouped = Boolean(known && known.shared && !known.levelTabs);
        if (grouped && isRepeated && count > 1) return null;
        const reg = known && known.isImplemented ? MODULE_REGISTRY.find(m => m.id === known.id) : null;
        const baseLabel = reg ? reg.label : `⚠️ ${modName.toUpperCase()} (N/A)`;
        const displayLabel = !isRepeated ? baseLabel
          : grouped ? `${baseLabel} ×${counts[modName]}`
          : `${baseLabel} #${count}`;

        return {
          key: `${modName}-${idx}`,
          slotIndex: idx,
          id: reg ? reg.id : `unimplemented-${modName}`,
          label: displayLabel,
          isImplemented: Boolean(reg),
          name: modName,
          cards: grouped ? Array.from({ length: counts[modName] }, (_, i) => i) : [count - 1] // its copies on the bomb
        };
      }).filter(Boolean);
    }

    return shownModules(hiddenValue).map(m => ({
      key: m.id,
      slotIndex: null,
      id: m.id,
      label: m.label,
      isImplemented: true,
      name: m.name
    })).sort((a, b) => a.label.localeCompare(b.label));
  }, [activeMission, hiddenValue]);

  const moduleTrie = useMemo(() => new ModuleTrie(renderedTabs), [renderedTabs]);
  const hasQuery = findQuery.trim().length > 0;
  const matchedTabs = useMemo(
    () => (hasQuery ? moduleTrie.search(findQuery) : renderedTabs),
    [hasQuery, moduleTrie, findQuery, renderedTabs]
  );

  // Ctrl+F / Cmd+F focuses the Find module bar on PCs
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        const el = searchInputRef.current;
        if (!el) return;
        e.preventDefault();
        el.focus();
        el.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleFindChange = (e) => {
    const next = e.target.value;
    if (!next.trim()) {
      setFindQuery(next);
      return;
    }
    const hits = moduleTrie.search(next);
    if (hits.length === 1) {
      selectTab(hits[0]);
      setFindQuery('');
      searchInputRef.current?.blur();
      return;
    }
    setFindQuery(next);
  };

  const handleFindKeyDown = (e) => {
    if (e.key === 'Escape') {
      setFindQuery('');
      searchInputRef.current?.blur();
    } else if (e.key === 'Enter' && hasQuery && matchedTabs.length > 0) {
      e.preventDefault();
      selectTab(matchedTabs[0]);
      setFindQuery('');
      searchInputRef.current?.blur();
    }
  };

  const showFinder = !activeMission || renderedTabs.length > 10;
  const showGrid = Boolean(activeMission) || hasQuery || showAllTabs;

  return (
    <div className="mode-toggle-wrapper">
      {showFinder && (
        <div className="mode-finder-row">
          <div className="module-finder">
            <input
              ref={searchInputRef}
              type="text"
              className="module-finder-input"
              aria-label="Find module"
              placeholder="Find module… (Ctrl+F)"
              value={findQuery}
              onChange={handleFindChange}
              onKeyDown={handleFindKeyDown}
            />
            {hasQuery && (
              <div className="module-finder-meta">
                <span className={`module-finder-count ${matchedTabs.length === 0 ? 'empty' : ''}`}>
                  {matchedTabs.length === 0 ? 'No match' : `${matchedTabs.length} matches`}
                </span>
                <button
                  type="button"
                  className="module-finder-clear"
                  onClick={() => {
                    setFindQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear module search"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
          {!activeMission && (
            <button
              type="button"
              className={`mode-all-toggle ${showAllTabs ? 'on' : ''}`}
              aria-expanded={showAllTabs}
              onClick={() => setShowAllTabs(s => !s)}
            >
              {showAllTabs ? 'HIDE MODULES ▴' : `ALL MODULES (${renderedTabs.length}) ▾`}
            </button>
          )}
        </div>
      )}
      <div className="mode-tabs-row">
      {/* Phones: one dropdown instead of the wrapping row of tabs */}
      <select
        className="mode-select"
        aria-label="Module"
        value={(() => {
          const t = renderedTabs.find(tab => (activeMission
            ? tab.isImplemented && tab.slotIndex === activeSlotIndex
            : tab.isImplemented && activeMode === tab.id));
          return t ? t.key : '';
        })()}
        onChange={(e) => {
          const tab = renderedTabs.find(t => t.key === e.target.value);
          selectTab(tab);
        }}
      >
        {renderedTabs.map(tab => (
          <option key={tab.key} value={tab.key} disabled={!tab.isImplemented}>{isSolved(tab) ? '✓ ' : ''}{tab.label}</option>
        ))}
      </select>
      {showGrid && (
        <div className="mode-toggle-main">
          {matchedTabs.map(tab => {
            const isActive = activeMission
              ? tab.isImplemented && tab.slotIndex === activeSlotIndex
              : tab.isImplemented && activeMode === tab.id;

            return (
              <button
                key={tab.key}
                className={`mode-btn-main ${isActive ? 'active' : ''} ${!tab.isImplemented ? 'unimplemented' : ''} ${isSolved(tab) ? 'solved' : ''}`}
                id={tab.id.startsWith('unimplemented') ? undefined : `tab-${tab.id}-${tab.slotIndex ?? 'main'}`}
                type="button"
                disabled={!tab.isImplemented}
                onClick={() => selectTab(tab)}
                title={!tab.isImplemented ? `${tab.name} is not implemented yet` : isSolved(tab) ? 'Solved on the bomb' : undefined}
              >
                {isSolved(tab) && '✓ '}{tab.label}
              </button>
            );
          })}
        </div>
      )}
      {activeMission && onClearMission && (
        <button type="button" className="clear-mission-btn" onClick={onClearMission} title="Leave this level and show all modules">
          ✕ LEAVE LEVEL
        </button>
      )}
      </div>
    </div>
  );
});
