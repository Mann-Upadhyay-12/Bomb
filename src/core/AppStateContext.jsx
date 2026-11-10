import React, { createContext, useContext, useState, useEffect } from 'react';

const AppStateContext = createContext(null);

export const PREFIX_HASH_KEY = 'bomb_prefix_hash';
export const CLEAR_ON_RELOAD_KEY = 'bombvision_clear_on_reload';

export const PUZZLE_MEMORY_KEYS = [
  'maze_manual_walls_v2',
  'maze8_walls_v1',
  'bombvision_button_checklist',
  'bombvision_custom_manuals',
  'wireSeqManual_v3',
  'bombvision_wireseq_rules_v3',
  'bombvision_knob_rules',
  'bombvision_wof_rules',
  'bombvision_simon_rules',
  'bombvision_piano_codes',
  'bombvision_search_words',
  'bombvision_password_words'
];

export const PRESERVED_SETTINGS_KEYS = new Set([
  'bomb_prefix_hash',
  'bombvision_theme',
  'bombvision_bg_color',
  'bombvision_bg_image',
  'bombvision_clear_on_reload'
]);

export function clearPuzzleMemory() {
  try {
    PUZZLE_MEMORY_KEYS.forEach(k => localStorage.removeItem(k));
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && !PRESERVED_SETTINGS_KEYS.has(key)) {
        if (
          key.startsWith('maze') ||
          key.startsWith('wireSeq') ||
          key.startsWith('bombvision_') ||
          key.startsWith('chess_') ||
          key.startsWith('puzzle_')
        ) {
          toRemove.push(key);
        }
      }
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {
    console.error('Failed to clear puzzle memory:', e);
  }
}

// Automatically clear puzzle memory on startup/refresh if setting is enabled (default: true)
try {
  const setting = localStorage.getItem(CLEAR_ON_RELOAD_KEY);
  if (setting !== 'false') {
    clearPuzzleMemory();
  }
} catch (e) {}

export function AppStateProvider({ children }) {
  const [appMode, setAppMode] = useState('mines');
  const [copyOnDecode, setCopyOnDecode] = useState(true);
  const [prefixHash, setPrefixHashState] = useState(() => {
    try {
      const saved = localStorage.getItem(PREFIX_HASH_KEY);
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });
  const [clearOnReload, setClearOnReloadState] = useState(() => {
    try {
      const saved = localStorage.getItem(CLEAR_ON_RELOAD_KEY);
      return saved !== null ? saved === 'true' : true;
    } catch (e) {
      return true;
    }
  });
  const [lastCopyString, setLastCopyString] = useState('');
  const [lastImg, setLastImg] = useState(null);
  const [lastFile, setLastFile] = useState(null);

  const setPrefixHash = (val) => {
    const boolVal = Boolean(val);
    setPrefixHashState(boolVal);
    try {
      localStorage.setItem(PREFIX_HASH_KEY, String(boolVal));
    } catch (e) {}
  };

  const setClearOnReload = (val) => {
    const boolVal = Boolean(val);
    setClearOnReloadState(boolVal);
    try {
      localStorage.setItem(CLEAR_ON_RELOAD_KEY, String(boolVal));
    } catch (e) {}
  };

  const setLastImage = (img, file = null) => {
    setLastImg(img);
    setLastFile(file);
  };

  return (
    <AppStateContext.Provider value={{
      appMode,
      setAppMode,
      copyOnDecode,
      setCopyOnDecode,
      prefixHash,
      setPrefixHash,
      clearOnReload,
      setClearOnReload,
      clearPuzzleMemory,
      lastCopyString,
      setLastCopyString,
      lastImg,
      lastFile,
      setLastImage
    }}>
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
