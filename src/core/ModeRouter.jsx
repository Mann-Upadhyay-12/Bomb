import React from 'react';
import { useAppState } from './AppStateContext.jsx';
import { KNOWN_MODULE_NAMES } from './sectionsData.js';

export const MODULE_REGISTRY = [
  { id: 'mines', tabId: 'tabMines', label: '💣 MINES (8×10)', name: 'Mines' },
  { id: 'queens', tabId: 'tabQueens', label: '👑 QUEENS (8×8)', name: 'Queens' },
  { id: 'morse', tabId: 'tabMorse', label: '📡 MORSE (GIF)', name: 'Morse Code' },
  { id: 'search', tabId: 'tabSearch', label: '🔍 SEARCH (5×5)', name: 'Search' },
  { id: 'maze', tabId: 'tabMaze', label: '🧩 MAZE (8×8)', name: 'Maze' },
  { id: 'password', tabId: 'tabPassword', label: '🔑 PASSWORD', name: 'Password' },
  { id: 'switches', tabId: 'tabSwitches', label: '🎚️ SWITCHES', name: 'Switches' },
  { id: 'diagram', tabId: 'tabDiagram', label: '🔵 DIAGRAM', name: 'Diagram' },
  { id: 'piano', tabId: 'tabPiano', label: '🎹 PIANO', name: 'Piano' },
  { id: 'wof', tabId: 'tabWof', label: '🥊 WHO\'S ON FIRST', name: 'Who\'s On First' },
  { id: 'knob', tabId: 'tabKnob', label: '🎛️ KNOBS', name: 'Knobs' },
  { id: 'cube', tabId: 'tabCube', label: '🧊 RUBIK\'S CUBE', name: 'Rubik\'s Cube' },
  { id: 'logic', tabId: 'tabLogic', label: '🔣 LOGIC', name: 'Logic' },
  { id: 'chess', tabId: 'tabChess', label: '♔ CHESS (8×8)', name: 'Chess' },
  { id: 'simons', tabId: 'tabSimons', label: '🔴 SIMON SAYS', name: 'Simon Says' },
  { id: 'wireseq', tabId: 'tabWireSeq', label: '🔌 WIRE SEQ', name: 'Wire Sequences' },
  { id: 'complexwires', tabId: 'tabComplexWires', label: '⚡ COMPLEX WIRES', name: 'Complex Wires' },
  { id: 'symbols', tabId: 'tabSymbols', label: '🔣 SYMBOLS', name: 'Symbols' },
  { id: 'button', tabId: 'tabButton', label: '🔘 THE BUTTON', name: 'The Button' },
  { id: 'balance', tabId: 'tabBalance', label: '⚖️ BALANCE', name: 'Balance' }
];

export function ModeRouter({
  currentMode,
  onSelectMode,
  activeMission = null,
  activeGroupIndex = 0,
  onSelectGroup = null,
  onClearMission = null,
  onEditMission = null
}) {
  const { appMode, setAppMode } = useAppState();
  const activeMode = currentMode || appMode;

  const handleSelect = (id) => {
    if (onSelectMode) onSelectMode(id);
    else setAppMode(id);
  };

  // Determine tabs
  // If activeMission is set, group identical modules together with their count
  let renderedTabs = [];

  if (activeMission && Array.isArray(activeMission.modules)) {
    const groups = [];
    const seenMap = {};
    activeMission.modules.forEach(modName => {
      if (seenMap[modName] !== undefined) {
        groups[seenMap[modName]].count++;
      } else {
        seenMap[modName] = groups.length;
        groups.push({ name: modName, count: 1 });
      }
    });

    renderedTabs = groups.map((g, idx) => {
      const known = KNOWN_MODULE_NAMES[g.name];
      const reg = known && known.isImplemented ? MODULE_REGISTRY.find(m => m.id === known.id) : null;
      const baseLabel = reg ? reg.label : `⚠️ ${g.name.toUpperCase()} (N/A)`;
      const displayLabel = g.count > 1 ? `${baseLabel} (×${g.count})` : baseLabel;

      return {
        key: `${g.name}-${idx}`,
        groupIndex: idx,
        id: reg ? reg.id : `unimplemented-${g.name}`,
        label: displayLabel,
        isImplemented: Boolean(reg),
        name: g.name,
        count: g.count
      };
    });
  } else {
    renderedTabs = MODULE_REGISTRY.map(m => ({
      key: m.id,
      groupIndex: null,
      id: m.id,
      label: m.label,
      isImplemented: true,
      name: m.name,
      count: 1
    }));
  }

  return (
    <div className="mode-toggle-wrapper">
      {activeMission && (
        <div className="active-mission-banner">
          <span className="active-mission-title">
            MISSION {activeMission.id} ({activeMission.modules.length} MODULES)
          </span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {activeMission.isCustom && onEditMission && (
              <button
                type="button"
                className="clear-mission-btn"
                onClick={onEditMission}
                title="Edit manuals selection"
              >
                ✏️ EDIT MANUALS
              </button>
            )}
            {onClearMission && (
              <button
                type="button"
                className="clear-mission-btn"
                onClick={onClearMission}
                title="Show all modules"
              >
                SHOW ALL (RESET) ✕
              </button>
            )}
          </div>
        </div>
      )}
      <div className="mode-toggle-main">
        {renderedTabs.map(tab => {
          const isActive = activeMission
            ? tab.isImplemented && tab.groupIndex === activeGroupIndex
            : tab.isImplemented && activeMode === tab.id;

          return (
            <button
              key={tab.key}
              className={`mode-btn-main ${isActive ? 'active' : ''} ${!tab.isImplemented ? 'unimplemented' : ''}`}
              id={tab.id.startsWith('unimplemented') ? undefined : `tab-${tab.id}-${tab.groupIndex ?? 'main'}`}
              type="button"
              disabled={!tab.isImplemented}
              onClick={() => {
                if (tab.isImplemented) {
                  if (activeMission && onSelectGroup) {
                    onSelectGroup(tab.groupIndex, tab.id, tab.count);
                  } else {
                    handleSelect(tab.id);
                  }
                }
              }}
              title={!tab.isImplemented ? `${tab.name} is not implemented yet` : undefined}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
