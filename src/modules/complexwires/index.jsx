import React, { useState } from 'react';
import {
  CW_PRESETS,
  cwKey,
  cwRuleFor
} from './complexwiresConstants.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { useStrikes } from '../../core/bombClock.js';
import { useLevel, levelModuleCounts } from '../../core/LevelContext.js';
import { strikeFlips } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useBombSerial, serialLastDigit } from '../../core/bombSerial.js';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { ComplexWiresWorking } from './working.jsx';
import { Dropzone } from '../../core/Dropzone.jsx';
import { cwReadDiagramImage, cwReadWiresImage } from './complexwiresVision.js';
import { useCardState, useCardStateFor } from '../../core/room/useCardState.js';
import { useMissing } from '../../core/missing.js';

const NO_RULES = {}; // no letter is known before the rule diagram is in (it used to start on preset 1)
const CW_PRESET_NAMES = { preset1: 'Preset 1', preset2: 'Preset 2', preset3: 'Preset 3', preset4: 'Preset 4' };
const blankWires = () => Array.from({ length: 6 }, () => ({ active: true, color: 'white', star: false, led: false }));

export function ComplexWiresModule({ isActive = true }) {
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();

  // in a room, the edge conditions, the rules and the wires are the room's (core/room/useCardState.js):
  // a tap here shows on every teammate's Complex Wires. What a picture reads stays in each app (every
  // app reads the same mirrored picture), and EVEN/ODD follows the shared serial in each app
  const [rules, setRules] = useCardState('rules', NO_RULES);
  const [wires, setWires] = useCardState('wires', blankWires);
  // the rule letters a diagram picture left unsure, and what the last picture said: the card's (an array
  // in the room: plain data), so the teammates see them too (only the app that took the picture reads it)
  const [unsureList, setUnsureList] = useCardState('unsure', []);
  const unsure = React.useMemo(() => new Set(unsureList), [unsureList]);
  const setUnsure = (next) => setUnsureList(prev => [...(typeof next === 'function' ? next(new Set(prev)) : next)]);
  const [serial] = useBombSerial(); // game-wide, also in the top bar
  const [readStatus, setReadStatus] = useCardState('status', { text: '', ok: null });
  const [thumbs, setThumbs] = useState({ diagram: '', wires: '' });

  const presetName = Object.keys(CW_PRESETS).find(k => Object.keys(CW_PRESETS[k]).every(id => CW_PRESETS[k][id] === rules[id])) || 'custom';

  const handlePreset = (k) => {
    if (!CW_PRESETS[k]) return;
    setRules({ ...CW_PRESETS[k] });
    setUnsure(new Set());
    setReadStatus({ text: `Loaded ${CW_PRESET_NAMES[k]}.`, ok: true });
  };

  // The serial (here or in the top bar) sets EVEN/ODD from its last digit; a tap changes it for this serial
  const lastDigit = serialLastDigit(serial);
  const [even, setEven] = useCardStateFor('even', String(lastDigit), lastDigit === null ? null : lastDigit % 2 === 0);

  // The open level knows whether the bomb has a needy module and how many modules there are. Without a
  // level they aren't known (null) until tapped
  const counts = levelModuleCounts(useLevel());
  const needy = counts ? counts.needy > 0 : null, gte5 = counts ? counts.total >= 5 : null;
  const [bomb, setBomb] = useCardStateFor('bomb', `${needy} ${gte5}`, { needy, gte5 });
  const edge = { even, ...bomb };
  const setEdge = (e) => { setEven(e.even); setBomb({ needy: e.needy, gte5: e.gte5 }); };

  // Wide image = Venn rule diagram, tall/square = wires panel (same heuristic as the original)
  const handleImage = (img, dataUri, fileBlob) => {
    setLastImage(img, fileBlob);
    const isDiagram = img.naturalWidth / img.naturalHeight > 1.05;
    try {
      if (isDiagram) {
        setThumbs(prev => ({ ...prev, diagram: dataUri }));
        const res = cwReadDiagramImage(img);
        if (res.error) { setReadStatus({ text: res.error, ok: false }); return; }
        setRules(res.rules);
        setUnsure(res.unsure);
        setReadStatus({
          text: res.unsure.size
            ? `Diagram read (${res.count} letters), but ${res.unsure.size} look unsure — check the highlighted boxes.`
            : `Diagram read: ${res.count} letters, all matched clearly.`,
          ok: res.unsure.size === 0
        });
        showToast('RULE DIAGRAM READ ✓');
      } else {
        setThumbs(prev => ({ ...prev, wires: dataUri }));
        const found = cwReadWiresImage(img);
        // (none found: all switched off, so the last bomb's wires don't answer for this picture)
        setWires(blankWires().map((w, i) => (found[i] ? found[i] : { ...w, active: false })));
        setReadStatus({
          text: found.length === 6 ? 'Wires read: 6 wires found. Check them below.'
            : found.length ? `Found ${found.length} wire(s), expected 6. Extra slots are switched off — fix by hand if needed.`
            : 'No wires found — set them by hand below.',
          ok: found.length > 0
        });
        if (found.length) showToast('WIRES READ ✓');
      }
    } catch (e) {
      setReadStatus({ text: 'Could not read that image.', ok: false });
    }
  };

  // at 1 strike: cut the ones to leave, leave the ones to cut
  const swapped = strikeFlips(useStrikes());
  const results = wires.map((w) => {
    if (!w.active) return { cut: false, why: 'Inactive' };
    const rule = cwRuleFor(rules[cwKey(w)], edge);
    return swapped && rule.cut !== null ? { cut: !rule.cut, why: `${rule.why} → 1 strike: ${rule.cut ? 'LEAVE' : 'CUT'}` } : rule;
  });

  // nothing read or set yet: six plain white wires are no answer (with only the rules in, it said "cut all")
  const unread = !thumbs.wires && wires.every(w => w.active && w.color === 'white' && !w.star && !w.led);
  // No answer while a wire on the module can't be decided: the rule diagram, the serial or the level is
  // missing. (It used to answer by preset 1 and an odd serial.)
  const need = unread ? [] : [...new Set(results.map(r => r.need).filter(Boolean))];
  const noLetters = !Object.keys(rules).length;
  const usesSerial = noLetters || (unread ? Object.values(rules).includes('S') : need.includes('serial'));
  useMissing(noLetters && 'rule diagram', lastDigit === null && edge.even === null && usesSerial && 'serial');
  const open = unread || need.length > 0;
  const cuts = [];
  wires.forEach((w, i) => {
    if (!open && w.active && results[i].cut) cuts.push(i + 1);
  });

  const copyFormatted = open ? '' : cuts.length ? cuts.map(n => `Wire ${n}`).join(' ') : 'NONE';

  React.useEffect(() => {
    const fresh = answerChanged(copyFormatted); // false when only isActive changed
    if (!isActive) return;
    setLastCopyString(copyFormatted);
    if (copyOnDecode && fresh && cuts.length > 0) {
      copy(copyFormatted);
    }
  }, [copyFormatted, isActive]);

  const handleWireToggle = (i, val) => {
    const next = [...wires];
    next[i] = { ...next[i], active: val };
    setWires(next);
  };

  const handleWireColor = (i, color) => {
    const next = [...wires];
    next[i] = { ...next[i], color };
    setWires(next);
  };

  const handleWireStar = (i, val) => {
    const next = [...wires];
    next[i] = { ...next[i], star: val };
    setWires(next);
  };

  const handleWireLed = (i, val) => {
    const next = [...wires];
    next[i] = { ...next[i], led: val };
    setWires(next);
  };

  const handleRuleChange = (regId, letter) => {
    setRules(prev => ({ ...prev, [regId]: letter }));
    setUnsure(prev => { const n = new Set(prev); n.delete(regId); return n; });
  };

  const handleSample = () => {
    setWires([
      { active: true, color: 'red', star: true, led: false },
      { active: true, color: 'blue', star: false, led: true },
      { active: true, color: 'white', star: true, led: true },
      { active: true, color: 'striped', star: false, led: false },
      { active: true, color: 'white', star: false, led: false },
      { active: false, color: 'white', star: false, led: false }
    ]);
    setEdge({ even: true, needy: false, gte5: true });
    showToast('SAMPLE COMPLEX WIRES LOADED ✓');
  };

  const handleClear = () => {
    setWires(blankWires());
    setThumbs({ diagram: '', wires: '' });
    setReadStatus({ text: '', ok: null });
    setLastCopyString('');
    showToast('WIRES RESET ✓');
  };

  const copyItems = [];
  if (cuts.length > 0) {
    copyItems.push({ label: `COPY CUTS (${copyFormatted})`, value: copyFormatted });
    cuts.forEach(n => {
      copyItems.push({ label: `Wire ${n}`, value: `Wire ${n}` });
    });
  }

  const stampStats = open ? null : `CUTS: ${cuts.length} of ${wires.filter(w => w.active).length} active wires`;
  // a switch nobody has set yet: the first tap says yes / even
  const flip = (k) => setEdge({ ...edge, [k]: edge[k] === null ? true : !edge[k] });
  const said = (v, yes, no) => (v === null ? '?' : v ? yes : no);

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone shareReading
              onImage={handleImage}
              icon="⚡ ★ 💡 C D S P B"
              title="Click here, then paste the wires panel or the rule diagram"
              sub={<>wide image → read as the <b>Venn rule diagram</b>, tall/square → read as the <b>wires panel</b></>}
            />
          }
          preview={
            (thumbs.diagram || thumbs.wires) ? (
              <div className="preview-row show">
                {thumbs.wires && <img src={thumbs.wires} alt="wires panel" title="Wires panel" />}
                {thumbs.diagram && <img src={thumbs.diagram} alt="rule diagram" title="Rule diagram" />}
                <span>{[thumbs.wires && 'wires panel', thumbs.diagram && 'rule diagram'].filter(Boolean).join(' + ')} loaded</span>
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
          {readStatus.text && (
            <div className={`module-hint ${readStatus.ok === false ? 'bad' : 'ok'}`}>{readStatus.text}</div>
          )}

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
            <span className="search-config-label" style={{ margin: 0 }}>RULE PRESET:</span>
            <select
              className="bg-hex"
              style={{ width: 'auto', padding: '4px 8px' }}
              value={noLetters ? '' : presetName}
              onChange={(e) => handlePreset(e.target.value)}
            >
              <option value="" disabled>None: paste the rule diagram</option>
              {Object.keys(CW_PRESETS).map(k => <option key={k} value={k}>{CW_PRESET_NAMES[k]}</option>)}
              <option value="custom" disabled>Custom / read from screenshot</option>
            </select>
          </div>

          {/* Bomb edge work toggles */}
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' }}>
            <span className="search-config-label">EDGE CONDITIONS:</span>
            <button
              type="button"
              className={`bg-btn ${edge.even ? 'active' : ''}`}
              style={{ borderColor: edge.even ? 'var(--brass)' : '' }}
              onClick={() => flip('even')}
            >
              Serial Digit: {said(edge.even, 'EVEN', 'ODD')}
            </button>
            <button
              type="button"
              className={`bg-btn ${edge.needy ? 'active' : ''}`}
              style={{ borderColor: edge.needy ? 'var(--brass)' : '' }}
              onClick={() => flip('needy')}
            >
              Needy Module: {said(edge.needy, 'YES', 'NO')}
            </button>
            <button
              type="button"
              className={`bg-btn ${edge.gte5 ? 'active' : ''}`}
              style={{ borderColor: edge.gte5 ? 'var(--brass)' : '' }}
              onClick={() => flip('gte5')}
            >
              Modules ≥5: {said(edge.gte5, 'YES', 'NO')}
            </button>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {!open && <StrikeNote id="complexwires" />}
        <AnswerPanel
          label="COMPLEX WIRES TO CUT"
          stats={stampStats}
          answers={cuts.length ? cuts.map(n => `Wire ${n}`) : []}
          copyValue={copyFormatted}
          placeholder={unread ? (noLetters ? 'PASTE THE RULE DIAGRAM AND THE WIRES' : 'PASTE THE WIRES') : need.length ? `NEED: ${need.join(', ').toUpperCase()}` : 'NOTHING TO CUT'}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="COMPLEX WIRES SETTINGS — Configure wire colors, stars, LEDs, and Venn rules"
        >
          <ComplexWiresWorking
            wires={wires}
            rules={rules}
            unsure={unsure}
            edge={edge}
            results={results}
            onWireToggle={handleWireToggle}
            onWireColor={handleWireColor}
            onWireStar={handleWireStar}
            onWireLed={handleWireLed}
            onRuleChange={handleRuleChange}
          />
        </WorkingPanel>
      }
    />
  );
}

export const complexwiresModule = {
  id: 'complexwires',
  tabId: 'tabComplexWires',
  tabLabel: '⚡ COMPLEX WIRES',
  eyebrow: 'COMPLEX WIRES SOLVER',
  title: 'Complex Wires Vision',
  sub: 'Select colour, star and LED for up to 6 wires. Follows the <b>Venn diagram cut rules</b> (C, D, S, P, B) according to the serial digit, needy modules and module count. Paste the wires panel or the rule diagram to read them automatically!',
  Component: ComplexWiresModule
};
