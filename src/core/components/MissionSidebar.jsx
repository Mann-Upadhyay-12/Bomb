import React, { useState, useEffect } from 'react';
import { SECTIONS_DATA, KNOWN_MODULE_NAMES } from '../sectionsData.js';

export const ALL_SELECTABLE_MODULES = [
  { name: 'Wire Sequences', icon: '🔌', id: 'wireseq' },
  { name: 'Chess', icon: '♔', id: 'chess' },
  { name: 'Maze', icon: '🧩', id: 'maze' },
  { name: 'Password', icon: '🔑', id: 'password' },
  { name: 'Switches', icon: '🎚️', id: 'switches' },
  { name: 'Search', icon: '🔍', id: 'search' },
  { name: 'Knobs', icon: '🎛️', id: 'knob' },
  { name: 'Piano', icon: '🎹', id: 'piano' },
  { name: 'Who\'s On First', icon: '🥊', id: 'wof' },
  { name: 'Complex Wires', icon: '⚡', id: 'complexwires' },
  { name: 'Logic', icon: '🔣', id: 'logic' },
  { name: 'Mines', icon: '💣', id: 'mines' },
  { name: 'Symbols', icon: '🔣', id: 'symbols' },
  { name: 'Simon Says', icon: '🔴', id: 'simons' },
  { name: 'Rubik\'s Cube', icon: '🧊', id: 'cube' },
  { name: 'Diagram', icon: '🔵', id: 'diagram' },
  { name: 'Morse Code', icon: '📡', id: 'morse' },
  { name: 'Queens', icon: '👑', id: 'queens' },
  { name: 'The Button', icon: '🔘', id: 'button' },
  { name: 'Balance', icon: '⚖️', id: 'balance' }
];

export function MissionSidebar({
  isOpen,
  onClose,
  activeMission,
  onSelectMission,
  onSelectAll
}) {
  const [sidebarTab, setSidebarTab] = useState('presets'); // 'presets' or 'custom'
  const [collapsedSections, setCollapsedSections] = useState({});

  // Custom module counts: { [name]: count }
  const [customCounts, setCustomCounts] = useState(() => {
    try {
      const sv = localStorage.getItem('bombvision_custom_manuals');
      if (sv) return JSON.parse(sv);
    } catch (e) {}
    return { 'Wire Sequences': 3 };
  });

  // Switch to custom tab if activeMission is custom
  useEffect(() => {
    if (activeMission?.isCustom) {
      setSidebarTab('custom');
    }
  }, [activeMission]);

  const toggleSection = (idx) => {
    setCollapsedSections(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  const updateCount = (name, delta) => {
    setCustomCounts(prev => {
      const cur = prev[name] || 0;
      const next = Math.max(0, Math.min(9, cur + delta));
      const updated = { ...prev, [name]: next };
      try { localStorage.setItem('bombvision_custom_manuals', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });
  };

  const setCountDirect = (name, count) => {
    setCustomCounts(prev => {
      const next = Math.max(0, Math.min(9, count));
      const updated = { ...prev, [name]: next };
      try { localStorage.setItem('bombvision_custom_manuals', JSON.stringify(updated)); } catch (e) {}
      return updated;
    });
  };

  const clearCustomCounts = () => {
    setCustomCounts({});
    try { localStorage.removeItem('bombvision_custom_manuals'); } catch (e) {}
  };

  const setPreset = (presetCounts) => {
    setCustomCounts(presetCounts);
    try { localStorage.setItem('bombvision_custom_manuals', JSON.stringify(presetCounts)); } catch (e) {}
  };

  // Build the list of selected modules
  const selectedModulesArray = [];
  ALL_SELECTABLE_MODULES.forEach(m => {
    const c = customCounts[m.name] || 0;
    for (let i = 0; i < c; i++) {
      selectedModulesArray.push(m.name);
    }
  });

  const totalSelectedCount = selectedModulesArray.length;

  const handleStartCustomLevel = () => {
    if (!totalSelectedCount) return;
    const customMission = {
      id: 'Custom',
      label: 'CUSTOM',
      isCustom: true,
      modules: selectedModulesArray
    };
    onSelectMission(customMission);
  };

  // Summary string
  const summaryParts = ALL_SELECTABLE_MODULES
    .filter(m => (customCounts[m.name] || 0) > 0)
    .map(m => `${m.name} ×${customCounts[m.name]}`);
  const summaryText = summaryParts.length
    ? `${summaryParts.join(', ')} (${totalSelectedCount} total)`
    : 'No manuals selected';

  return (
    <>
      {/* Backdrop overlay for mobile / click-away */}
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`mission-sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-title-area">
            <span className="sidebar-eyebrow">HEIST STAGES &amp; MANUALS</span>
            <h2 className="sidebar-title">Levels Mode</h2>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            ✕
          </button>
        </div>

        <div className="sidebar-content">
          {/* Segmented Control: Presets vs Custom Manual Selection */}
          <div className="sidebar-mode-toggle">
            <button
              type="button"
              className={`sidebar-mode-btn ${sidebarTab === 'presets' ? 'active' : ''}`}
              onClick={() => setSidebarTab('presets')}
            >
              📋 PRESETS
            </button>
            <button
              type="button"
              className={`sidebar-mode-btn ${sidebarTab === 'custom' ? 'active' : ''}`}
              onClick={() => setSidebarTab('custom')}
            >
              🛠️ SELECT MANUALS
            </button>
          </div>

          {sidebarTab === 'presets' ? (
            <>
              {/* ALL Option */}
              <div className="sidebar-all-row">
                <button
                  type="button"
                  className={`sidebar-all-btn ${!activeMission ? 'active' : ''}`}
                  onClick={() => onSelectAll()}
                >
                  <span className="all-icon">🌐</span>
                  <div className="all-info">
                    <span className="all-label">ALL MODULES</span>
                    <span className="all-desc">Show all available solvers</span>
                  </div>
                </button>
              </div>

              <div className="sidebar-divider" />

              {/* Sections List */}
              <div className="sidebar-sections-list">
                {SECTIONS_DATA.map((sec, secIdx) => {
                  const isCollapsed = Boolean(collapsedSections[secIdx]);

                  return (
                    <div key={sec.title} className="sidebar-section">
                      <button
                        type="button"
                        className="sidebar-section-header"
                        onClick={() => toggleSection(secIdx)}
                      >
                        <span className="sidebar-section-title">{sec.title}</span>
                        <span className="sidebar-section-caret">
                          {isCollapsed ? '▶' : '▼'}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="sidebar-missions-group">
                          {sec.missions.map(m => {
                            const isSelected = activeMission && activeMission.id === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                className={`sidebar-mission-card ${isSelected ? 'active' : ''}`}
                                onClick={() => onSelectMission(m)}
                              >
                                <div className="mission-card-top">
                                  <span className="mission-id-badge">{m.label}</span>
                                  <span className="mission-mod-count">
                                    {m.modules.length} {m.modules.length === 1 ? 'mod' : 'mods'}
                                  </span>
                                </div>
                                <div className="mission-modules-list">
                                  {m.modules.map((name, i) => {
                                    const info = KNOWN_MODULE_NAMES[name];
                                    const isImp = info && info.isImplemented;
                                    return (
                                      <span
                                        key={i}
                                        className={`mission-mod-pill ${!isImp ? 'unimplemented' : ''}`}
                                        title={!isImp ? `${name} (Not implemented)` : name}
                                      >
                                        {name}
                                      </span>
                                    );
                                  })}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* Custom Manuals Selection Mode */
            <div className="custom-level-container">
              {/* Quick Presets */}
              <div className="custom-presets-row">
                <button
                  type="button"
                  className="custom-preset-btn"
                  onClick={() => setPreset({ 'Wire Sequences': 3 })}
                >
                  ⚡ Wireseq ×3
                </button>
                <button
                  type="button"
                  className="custom-preset-btn"
                  onClick={() => setPreset({ 'Chess': 5 })}
                >
                  ♔ Chess ×5
                </button>
                <button
                  type="button"
                  className="custom-preset-btn"
                  onClick={() => setPreset({ 'Maze': 8 })}
                >
                  🧩 Maze ×8
                </button>
                <button
                  type="button"
                  className="custom-preset-btn"
                  onClick={() => setPreset({ 'Password': 9 })}
                >
                  🔑 Pass ×9
                </button>
                <button
                  type="button"
                  className="custom-preset-btn"
                  style={{ color: '#EF5350' }}
                  onClick={clearCustomCounts}
                >
                  ✕ Clear
                </button>
              </div>

              {/* Modules selection list with steppers and quick chips */}
              <div className="custom-modules-list">
                {ALL_SELECTABLE_MODULES.map(m => {
                  const count = customCounts[m.name] || 0;
                  return (
                    <div
                      key={m.name}
                      className={`custom-module-row ${count > 0 ? 'has-count' : ''}`}
                    >
                      <div
                        className="custom-mod-info"
                        onClick={() => updateCount(m.name, 1)}
                        title="Click to add 1"
                      >
                        <span style={{ fontSize: '15px' }}>{m.icon}</span>
                        <span className="custom-mod-name">{m.name}</span>
                        {count > 0 && <span className="custom-mod-badge">×{count}</span>}
                      </div>

                      <div className="custom-stepper-wrap">
                        <button
                          type="button"
                          className="custom-stepper-btn"
                          onClick={(e) => { e.stopPropagation(); updateCount(m.name, -1); }}
                          title="Decrease count"
                          disabled={count === 0}
                        >
                          −
                        </button>
                        <span className="custom-count-disp">{count}</span>
                        <button
                          type="button"
                          className="custom-stepper-btn"
                          onClick={(e) => { e.stopPropagation(); updateCount(m.name, 1); }}
                          title="Increase count"
                        >
                          +
                        </button>

                        {/* Quick Add Chips (1-click to set common quantities) */}
                        <div className="custom-quick-chips">
                          <button
                            type="button"
                            className="custom-chip"
                            onClick={(e) => { e.stopPropagation(); setCountDirect(m.name, 3); }}
                            title="Set to 3"
                          >
                            3
                          </button>
                          <button
                            type="button"
                            className="custom-chip"
                            onClick={(e) => { e.stopPropagation(); setCountDirect(m.name, 5); }}
                            title="Set to 5"
                          >
                            5
                          </button>
                          <button
                            type="button"
                            className="custom-chip"
                            onClick={(e) => { e.stopPropagation(); setCountDirect(m.name, 8); }}
                            title="Set to 8"
                          >
                            8
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Tray */}
              <div className="custom-action-tray">
                <div className="custom-summary-text">
                  {summaryText}
                </div>
                <button
                  type="button"
                  className="custom-start-btn"
                  onClick={handleStartCustomLevel}
                  disabled={!totalSelectedCount}
                >
                  START LEVEL ({totalSelectedCount} MANUALS) ▶
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
