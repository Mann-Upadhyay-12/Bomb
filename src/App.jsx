import React, { useState, useMemo } from 'react';
import { useAppState } from './core/AppStateContext.jsx';
import { useTheme } from './core/ThemeContext.jsx';
import { useToast } from './core/ToastContext.jsx';
import { ModeRouter } from './core/ModeRouter.jsx';
import { MissionSidebar } from './core/components/MissionSidebar.jsx';
import { KNOWN_MODULE_NAMES } from './core/sectionsData.js';

// Import all puzzle modules
import { MinesModule, minesModule } from './modules/mines/index.jsx';
import { QueensModule, queensModule } from './modules/queens/index.jsx';
import { MorseModule, morseModule } from './modules/morse/index.jsx';
import { SearchModule, searchModule } from './modules/search/index.jsx';
import { MazeModule, mazeModule } from './modules/maze/index.jsx';
import { PasswordModule, passwordModule } from './modules/password/index.jsx';
import { SwitchesModule, switchesModule } from './modules/switches/index.jsx';
import { DiagramModule, diagramModule } from './modules/diagram/index.jsx';
import { PianoModule, pianoModule } from './modules/piano/index.jsx';
import { WofModule, wofModule } from './modules/wof/index.jsx';
import { KnobModule, knobModule } from './modules/knob/index.jsx';
import { CubeModule, cubeModule } from './modules/cube/index.jsx';
import { LogicModule, logicModule } from './modules/logic/index.jsx';
import { ChessModule, chessModule } from './modules/chess/index.jsx';
import { SimonsModule, simonsModule } from './modules/simons/index.jsx';
import { WireseqModule, wireseqModule } from './modules/wireseq/index.jsx';
import { ComplexWiresModule, complexwiresModule } from './modules/complexwires/index.jsx';
import { SymbolsModule, symbolsModule } from './modules/symbols/index.jsx';
import { ButtonModule, buttonModule } from './modules/button/index.jsx';
import { BalanceModule, balanceModule } from './modules/balance/index.jsx';

import { MASTER_PASSWORDS } from './modules/password/passwordSolver.js';
import { parseChecklist } from './modules/button/buttonSolver.js';
import { DEFAULT_RULES } from './modules/wof/wofSolver.js';
import { SIMON_DEFAULT_RULES } from './modules/simons/simonsSolver.js';

export function App() {
  const {
    appMode,
    setAppMode,
    prefixHash,
    setPrefixHash,
    clearOnReload,
    setClearOnReload,
    clearPuzzleMemory
  } = useAppState();
  const { isDark, bgColor, setBgColor, bgImage, setBgImage } = useTheme();
  const { toastMsg, show: showToast } = useToast();
  const [view, setView] = useState('main'); // 'main' or 'about'
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeMission, setActiveMission] = useState(null);
  const [activeGroupIndex, setActiveGroupIndex] = useState(0);
  const [activeInstances, setActiveInstances] = useState({});

  // Shared state across multi-instance modules
  const [sharedPasswordWords, setSharedPasswordWords] = useState(() => {
    try {
      return localStorage.getItem('bombvision_password_words') || MASTER_PASSWORDS.join(' ');
    } catch (e) {
      return MASTER_PASSWORDS.join(' ');
    }
  });

  const [sharedButtonChecklist, setSharedButtonChecklist] = useState(() => {
    try {
      return localStorage.getItem('bombvision_button_checklist') || '';
    } catch (e) {
      return '';
    }
  });

  const [sharedButtonFacts, setSharedButtonFacts] = useState(() => {
    const f = { serial: '', total: '', nonNeedy: '', needy: '', buttonMods: '' };
    try {
      const parsed = parseChecklist(localStorage.getItem('bombvision_button_checklist') || '').facts;
      if (parsed.serial) f.serial = parsed.serial;
      ['total', 'nonNeedy', 'needy', 'buttonMods'].forEach(k => {
        if (Number.isFinite(parsed[k])) f[k] = String(parsed[k]);
      });
    } catch (e) {}
    return f;
  });

  const [wofPrimaryManual, setWofPrimaryManual] = useState(() => {
    try {
      const sv = localStorage.getItem('bombvision_wof_rules_v2');
      return sv && sv.trim() ? sv : DEFAULT_RULES;
    } catch (e) {
      return DEFAULT_RULES;
    }
  });

  const [simonPrimaryManual, setSimonPrimaryManual] = useState(() => {
    try {
      const sv = localStorage.getItem('bombvision_simon_rules');
      return sv && sv.trim() ? sv : SIMON_DEFAULT_RULES;
    } catch (e) {
      return SIMON_DEFAULT_RULES;
    }
  });

  // Group identical modules within a mission so repeated instances belong to a single tab/group
  const missionGroups = useMemo(() => {
    if (!activeMission || !Array.isArray(activeMission.modules)) return [];
    const groups = [];
    const seenMap = {};
    activeMission.modules.forEach(modName => {
      if (seenMap[modName] !== undefined) {
        groups[seenMap[modName]].count++;
      } else {
        const known = KNOWN_MODULE_NAMES[modName];
        seenMap[modName] = groups.length;
        groups.push({
          name: modName,
          count: 1,
          id: known ? known.id : null,
          isImplemented: Boolean(known && known.isImplemented)
        });
      }
    });
    return groups;
  }, [activeMission]);

  const handleSelectMission = (mission) => {
    setActiveMission(mission);
    setActiveGroupIndex(0);
    if (mission && Array.isArray(mission.modules)) {
      // Find first implemented group
      const groups = [];
      const seenMap = {};
      mission.modules.forEach(modName => {
        if (seenMap[modName] !== undefined) {
          groups[seenMap[modName]].count++;
        } else {
          const known = KNOWN_MODULE_NAMES[modName];
          seenMap[modName] = groups.length;
          groups.push({
            name: modName,
            count: 1,
            id: known ? known.id : null,
            isImplemented: Boolean(known && known.isImplemented)
          });
        }
      });
      const firstImplIdx = groups.findIndex(g => g.isImplemented);
      if (firstImplIdx >= 0) {
        setActiveGroupIndex(firstImplIdx);
        setAppMode(groups[firstImplIdx].id);
      }
    }
    setIsSidebarOpen(false);
  };

  const handleSelectGroup = (groupIdx, modId) => {
    setActiveGroupIndex(groupIdx);
    if (modId) {
      setAppMode(modId);
    }
  };

  const handleSelectAll = () => {
    setActiveMission(null);
    setActiveGroupIndex(0);
    setIsSidebarOpen(false);
  };

  // Map of module metadata
  const moduleMeta = {
    mines: minesModule,
    queens: queensModule,
    morse: morseModule,
    search: searchModule,
    maze: mazeModule,
    password: passwordModule,
    switches: switchesModule,
    diagram: diagramModule,
    piano: pianoModule,
    wof: wofModule,
    knob: knobModule,
    cube: cubeModule,
    logic: logicModule,
    chess: chessModule,
    simons: simonsModule,
    wireseq: wireseqModule,
    complexwires: complexwiresModule,
    symbols: symbolsModule,
    button: buttonModule,
    balance: balanceModule
  };

  const currentMeta = moduleMeta[appMode] || minesModule;

  // Render module component by ID
  const renderModuleById = (id, isActive = true, count = 1, instIdx = 0, totalInst = 1) => {
    switch (id) {
      case 'mines':
        return <MinesModule isActive={isActive} />;
      case 'queens':
        return <QueensModule isActive={isActive} />;
      case 'morse':
        return <MorseModule isActive={isActive} />;
      case 'search':
        return <SearchModule isActive={isActive} />;
      case 'maze':
        return <MazeModule isActive={isActive} initialCount={count} />;
      case 'password':
        return (
          <PasswordModule
            isActive={isActive}
            sharedWords={sharedPasswordWords}
            onSharedWordsChange={setSharedPasswordWords}
            instanceIndex={instIdx}
          />
        );
      case 'switches':
        return <SwitchesModule isActive={isActive} />;
      case 'diagram':
        return <DiagramModule isActive={isActive} />;
      case 'piano':
        return <PianoModule isActive={isActive} />;
      case 'wof':
        return (
          <WofModule
            isActive={isActive}
            instanceIndex={instIdx}
            totalInstances={totalInst}
            primaryManual={wofPrimaryManual}
            onPrimaryManualChange={setWofPrimaryManual}
          />
        );
      case 'knob':
        return <KnobModule isActive={isActive} />;
      case 'cube':
        return <CubeModule isActive={isActive} />;
      case 'logic':
        return <LogicModule isActive={isActive} />;
      case 'chess':
        return <ChessModule isActive={isActive} initialCount={count} />;
      case 'simons':
        return (
          <SimonsModule
            isActive={isActive}
            instanceIndex={instIdx}
            totalInstances={totalInst}
            primaryManual={simonPrimaryManual}
            onPrimaryManualChange={setSimonPrimaryManual}
          />
        );
      case 'wireseq':
        return <WireseqModule isActive={isActive} initialCount={count} />;
      case 'complexwires':
        return <ComplexWiresModule isActive={isActive} />;
      case 'symbols':
        return <SymbolsModule isActive={isActive} />;
      case 'button':
        return (
          <ButtonModule
            isActive={isActive}
            sharedChecklist={sharedButtonChecklist}
            onSharedChecklistChange={setSharedButtonChecklist}
            sharedFacts={sharedButtonFacts}
            onSharedFactsChange={setSharedButtonFacts}
            instanceIndex={instIdx}
          />
        );
      case 'balance':
        return <BalanceModule isActive={isActive} />;
      default:
        return <MinesModule isActive={isActive} />;
    }
  };

  return (
    <div className="page">
      {/* Toast Notification */}
      <div
        className={`copied-toast ${showToast ? 'show' : ''}`}
        id="copiedToast"
        role="status"
        aria-live="polite"
      >
        {toastMsg}
      </div>

      {/* Closable Mission Sidebar */}
      <MissionSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activeMission={activeMission}
        onSelectMission={handleSelectMission}
        onSelectAll={handleSelectAll}
      />

      {view === 'main' ? (
        <div className="view" id="mainView">
          {/* Top Controls Bar */}
          <div className="top-bar-controls">
            <button
              type="button"
              className={`sidebar-toggle-btn ${activeMission ? 'has-mission' : ''}`}
              onClick={() => setIsSidebarOpen(true)}
              title="Open missions sidebar"
            >
              <span className="toggle-icon">☰</span>
              <span>{activeMission ? `MISSION: ${activeMission.id}` : 'MISSIONS / SECTIONS'}</span>
            </button>
          </div>

          {/* Top navigation router */}
          <ModeRouter
            currentMode={appMode}
            onSelectMode={(id) => setAppMode(id)}
            activeMission={activeMission}
            activeGroupIndex={activeGroupIndex}
            onSelectGroup={handleSelectGroup}
            onClearMission={handleSelectAll}
            onEditMission={() => setIsSidebarOpen(true)}
          />

          {/* Module Header */}
          <div className="eyebrow" id="appEyebrow">{currentMeta.eyebrow}</div>
          <h1 id="appTitle">{currentMeta.title}</h1>
          <div
            className="sub"
            id="appSub"
            dangerouslySetInnerHTML={{ __html: currentMeta.sub }}
          />

          {/* Active Module UI: In mission mode, render grouped modules */}
          {activeMission && missionGroups.length > 0 ? (
            <div className="mission-modules-container">
              {missionGroups.map((group, groupIdx) => {
                if (!group.isImplemented || !group.id) return null;
                const isGroupActive = activeGroupIndex === groupIdx;
                return (
                  <div
                    key={`mission-${activeMission.id}-group-${groupIdx}-${group.id}`}
                    className="mission-module-window"
                    style={{ display: isGroupActive ? 'block' : 'none' }}
                  >
                    {/* If module natively supports multi-count (wireseq, chess, maze) or count is 1 */}
                    {['wireseq', 'chess', 'maze'].includes(group.id) || group.count === 1 ? (
                      renderModuleById(group.id, isGroupActive, group.count, 0, group.count)
                    ) : (
                      /* For other modules repeated N times, render sleek instance switcher */
                      <div className="multi-instance-container">
                        <div className="instance-switcher-bar">
                          <div className="instance-switcher-left">
                            <span className="instance-switcher-title">
                              {moduleMeta[group.id]?.tabLabel?.split(' ')[0] || '⚡'} INSTANCES:
                            </span>
                            <div className="instance-pills">
                              {Array.from({ length: group.count }, (_, instIdx) => {
                                const isCurrentInst = (activeInstances[group.id] || 0) === instIdx;
                                return (
                                  <button
                                    key={`pill-${group.id}-${instIdx}`}
                                    type="button"
                                    className={`instance-pill ${isCurrentInst ? 'active' : ''}`}
                                    onClick={() => setActiveInstances(prev => ({ ...prev, [group.id]: instIdx }))}
                                    title={`Switch to Instance #${instIdx + 1}`}
                                  >
                                    #{instIdx + 1}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div className="instance-switcher-meta">
                            Solving {(activeInstances[group.id] || 0) + 1} of {group.count}
                          </div>
                        </div>

                        {Array.from({ length: group.count }, (_, instIdx) => {
                          const isCurrentInst = (activeInstances[group.id] || 0) === instIdx;
                          return (
                            <div
                              key={`inst-${group.id}-${instIdx}`}
                              style={{ display: isCurrentInst ? 'block' : 'none' }}
                            >
                              {renderModuleById(
                                group.id,
                                isGroupActive && isCurrentInst,
                                group.count,
                                instIdx,
                                group.count
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            renderModuleById(appMode, true, 1)
          )}

          {/* About / Settings Footer */}
          <div className="about-row" style={{ marginTop: '24px' }}>
            <button
              className="about-btn"
              type="button"
              onClick={() => setView('about')}
            >
              ABOUT &amp; SETTINGS →
            </button>
          </div>
        </div>
      ) : (
        <div className="view about-view" id="aboutView">
          <button
            className="back-btn"
            type="button"
            onClick={() => setView('main')}
          >
            ← BACK
          </button>
          <div className="eyebrow">ABOUT</div>
          <h1>Bomb &amp; Queens &amp; Morse &amp; Logic Vision</h1>
          <div className="about-panel">
            <p className="about-text">
              <b>Bomb &amp; Queens &amp; Morse &amp; Logic Vision</b> is an automated computer vision &amp; constraint solver for GTA Heist puzzles. Includes automated modules for Minesweeper, Queens, Morse Code, Word Search, Mazes, Passwords, Switches, Venn Diagrams, Piano Intervals, Who's on First, Knobs, Rubik's Cube, Logic (¬ &gt; ^ &gt; V &gt; →), <b>Chess</b> (Stockfish), The Button and Balance.
            </p>
          </div>
          <div className="about-panel bg-panel">
            <div className="bg-panel-title">MESSAGE &amp; CLIPBOARD SETTINGS</div>
            <div className="bg-row">
              <label className="setting-check-label" htmlFor="prefixHashToggle">
                <input
                  type="checkbox"
                  id="prefixHashToggle"
                  className="setting-checkbox"
                  checked={prefixHash}
                  onChange={(e) => setPrefixHash(e.target.checked)}
                />
                <span className="setting-check-text">
                  Prefix copied message with <code># </code> (e.g. <code># A5 C4</code>)
                </span>
              </label>
            </div>
          </div>
          <div className="about-panel bg-panel">
            <div className="bg-panel-title">PUZZLE MEMORY &amp; REFRESH SETTINGS</div>
            <div className="bg-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
              <label className="setting-check-label" htmlFor="clearOnReloadToggle">
                <input
                  type="checkbox"
                  id="clearOnReloadToggle"
                  className="setting-checkbox"
                  checked={clearOnReload}
                  onChange={(e) => setClearOnReload(e.target.checked)}
                />
                <span className="setting-check-text">
                  <b>Auto-clear puzzle memory on refresh (F5 / Ctrl+F5)</b> &mdash; Clears previously read manuals, maze walls, button checklists, and stage memory so each stage opens completely clean.
                </span>
              </label>
              <div>
                <button
                  type="button"
                  className="bg-btn"
                  style={{ color: '#EF5350', borderColor: 'rgba(239, 83, 80, 0.4)' }}
                  onClick={() => {
                    clearPuzzleMemory();
                    showToast('All puzzle memory cleared ✓');
                    setTimeout(() => window.location.reload(), 350);
                  }}
                  title="Immediately wipes all stored manuals, walls, and stage state"
                >
                  🗑️ CLEAR ALL PUZZLE MEMORY NOW
                </button>
              </div>
            </div>
          </div>
          <div className="about-panel bg-panel">
            <div className="bg-panel-title">CUSTOMIZE BACKGROUND</div>
            <div className="bg-row">
              <label className="bg-label" htmlFor="bgColorPicker">Color</label>
              <input
                type="color"
                id="bgColorPicker"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
              />
              <input
                type="text"
                id="bgColorHex"
                className="bg-hex"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                maxLength={7}
                spellCheck="false"
              />
              <button
                type="button"
                className="bg-btn"
                onClick={() => setBgColor('#13151A')}
              >
                Reset
              </button>
            </div>
            <div className="bg-row">
              <label className="bg-label" htmlFor="bgImageUrl">Image URL</label>
              <input
                type="text"
                id="bgImageUrl"
                className="bg-url"
                value={bgImage}
                onChange={(e) => setBgImage(e.target.value)}
                placeholder="https://i.imgur.com/example.jpeg"
                spellCheck="false"
              />
              <button
                type="button"
                className="bg-btn"
                onClick={() => setBgImage('')}
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
