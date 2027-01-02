import React, { useState, useRef } from 'react';
import { VennCore } from './diagramCore.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { ReadError } from '../../core/readError.js';
import { useStrikes } from '../../core/bombClock.js';
import { strikeFlips } from '../../core/strikeRules.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { DiagramWorking, DG_LAYOUTS } from './working.jsx';
import { useInstance } from '../../core/InstanceContext.jsx';
import { dgSplitPanels, dgStripStore, useDiagramStrip } from './diagramStrip.js';
import { useCardState } from '../../core/room/useCardState.js';
import { useBombSerial, serialHasVowel } from '../../core/bombSerial.js';
import { useMissing } from '../../core/missing.js';

const DG_LETTERS = ['A', 'B', 'C'];

// Several Diagram cards side by side: the by-hand controls fold away so the answer stays on screen
function HandControls({ folded, children }) {
  if (!folded) return <>{children}</>;
  return (
    <details className="dg-hand">
      <summary>✎ Set circles / shading by hand</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '10px' }}>{children}</div>
    </details>
  );
}

// Render A/B/C in a few common fonts and add them as extra glyph templates
// (ported from the original single-file app) to improve circle-label recognition.
let fontTemplatesAdded = false;
function ensureFontTemplates() {
  if (fontTemplatesAdded) return;
  fontTemplatesAdded = true;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const x = c.getContext('2d', { willReadFrequently: true });
    ['Arial', 'Verdana', 'Georgia', '"IBM Plex Mono"', '"Trebuchet MS"'].forEach(font => {
      DG_LETTERS.forEach(letter => {
        x.fillStyle = '#000'; x.fillRect(0, 0, 96, 96);
        x.fillStyle = '#fff'; x.font = 'bold 64px ' + font + ', sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letter, 48, 50);
        const d = x.getImageData(0, 0, 96, 96).data;
        let x0 = 96, y0 = 96, x1 = -1, y1 = -1;
        for (let yy = 0; yy < 96; yy++) for (let xx = 0; xx < 96; xx++) {
          if (d[(yy * 96 + xx) * 4] > 110) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
        }
        if (x1 < 0) return;
        const w = x1 - x0 + 1, h = y1 - y0 + 1, cov = new Float32Array(w * h);
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) cov[yy * w + xx] = d[((y0 + yy) * 96 + x0 + xx) * 4] / 255;
        VennCore.addTemplate(letter, VennCore.resampleGlyph(cov, w, h));
      });
    });
  } catch (e) {}
}

export function DiagramModule({ isActive = true }) {
  const inst = useInstance();
  const myIndex = inst ? inst.index : 0;
  const { copyOnDecode, setLastCopyString } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();

  // in a room: the room's. Each app reads the pictures itself (a strip fills several cards), and what is set
  // by hand (shading, circle names) goes to the teammates
  const [mode, setMode] = useCardState('mode', 3); // 2 or 3
  const [orient2, setOrient2] = useCardState('orient2', 'h'); // 'h' or 'v'
  // Which region is answered (and auto-copied). The rule is fixed (2026-11-27): the Defuser's shading and
  // the Helper's circle labels are two halves of one diagram — serial WITHOUT a vowel → the SHADED region,
  // serial WITH A/E/I/O/U → the UNSHADED one. 'auto' follows that rule from the top-bar serial; tapping
  // the other side of the switch pins it for this card ('shaded' / 'unshaded') until FOLLOW SERIAL or CLEAR.
  // In a room, the switch is the room's (core/room/useCardState.js).
  const [serial] = useBombSerial();
  const hasSerial = Boolean(serial);
  const swapped = strikeFlips(useStrikes()); // at 1 strike shaded and non-shaded are swapped
  const ruleUnshaded = (hasSerial && serialHasVowel(serial)) !== swapped;
  const [answerFor, setAnswerFor] = useCardState('answerFor', 'auto'); // 'auto' | 'shaded' | 'unshaded'
  const pinned = answerFor === 'shaded' || answerFor === 'unshaded';
  const showUnshaded = pinned ? answerFor === 'unshaded' : ruleUnshaded;
  const overridden = pinned && (!hasSerial || showUnshaded !== ruleUnshaded);
  // The side the serial already picks stays on 'auto' (so typing the serial later still counts)
  const pickSide = (unshaded) => setAnswerFor(hasSerial && unshaded === ruleUnshaded ? 'auto' : (unshaded ? 'unshaded' : 'shaded'));
  // without the serial nobody knows which side it is, so none is answered (it used to say SHADED) until
  // the serial is in or a side is picked by hand
  const needSerial = !hasSerial && !pinned;
  useMissing(needSerial && 'serial');

  const [lettersState, setLettersState] = useCardState('letters', {
    c3: Object.assign({}, DG_LAYOUTS.c3.defaults),
    c2h: Object.assign({}, DG_LAYOUTS.c2h.defaults),
    c2v: Object.assign({}, DG_LAYOUTS.c2v.defaults)
  });

  // the shaded regions, as lists (a room only shares plain data); read and set here as Sets
  const [selLists, setSelLists] = useCardState('shaded', { c3: [], c2h: [], c2v: [] });
  const selState = React.useMemo(() => Object.fromEntries(Object.entries(selLists).map(([k, l]) => [k, new Set(l)])), [selLists]);
  const setSelState = (next) => setSelLists((lists) => {
    const sets = typeof next === 'function' ? next(Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, new Set(l)]))) : next;
    return Object.fromEntries(Object.entries(sets).map(([k, set]) => [k, [...set]]));
  });

  // were this diagram's circle names read (or set by hand)? Until then they are the built-in ones, or the
  // last bomb's: the shading alone used to give, and copy, an answer in those letters
  const [named, setNamed] = useCardState('named', { c3: false, c2h: false, c2v: false });

  const [shots, setShots] = useState([]);

  const layoutKey = mode === 3 ? 'c3' : (orient2 === 'h' ? 'c2h' : 'c2v');
  const L = DG_LAYOUTS[layoutKey];
  const currentLetters = lettersState[layoutKey];
  const currentSel = selState[layoutKey];

  const letterNames = L.slots.map(s => currentLetters[s]).sort();

  const slotToLocal = (slotMask) => {
    let m = 0;
    L.slots.forEach((s, i) => {
      if (slotMask & (1 << i)) m |= 1 << letterNames.indexOf(currentLetters[s]);
    });
    return m;
  };

  const localToSlot = (localMask) => {
    let m = 0;
    L.slots.forEach((s, i) => {
      if ((localMask >> letterNames.indexOf(currentLetters[s])) & 1) m |= 1 << i;
    });
    return m;
  };

  const toggleSlot = (sm) => {
    const next = new Set(currentSel);
    if (next.has(sm)) next.delete(sm);
    else next.add(sm);
    setSelState({ ...selState, [layoutKey]: next });
  };

  // Compute Boolean Expression
  const localSet = new Set();
  currentSel.forEach(sm => localSet.add(slotToLocal(sm)));
  const total = 1 << letterNames.length;
  let targetSet = localSet;
  if (showUnshaded) {
    targetSet = new Set();
    for (let m = 0; m < total; m++) if (!localSet.has(m)) targetSet.add(m);
  }

  const expr = VennCore.expression(letterNames, targetSet);

  // Only a diagram with something on it is copied: a region shaded, or a picture of the shading.
  // An empty diagram's UNSHADED answer ("S", everything) used to be copied on opening the tab.
  const hasContent = currentSel.size > 0 || shots.some(sh => sh.type === 'shade' || sh.type === 'both');
  const needNames = !named[layoutKey] && shots.some(sh => sh.type === 'shade');
  const ready = hasContent && !needNames && !needSerial;
  React.useEffect(() => {
    const fresh = answerChanged(ready ? expr : null); // false when only isActive changed
    if (!isActive) return;
    if (ready && expr && expr !== 'Null') {
      setLastCopyString(expr);
      if (copyOnDecode && fresh) {
        copy(expr);
      }
    } else {
      setLastCopyString('');
    }
  }, [expr, isActive, ready]);

  // Tracks the current "round" of screenshots: the game shows the circle labels and
  // the shading in separate screenshots, so a labels-only shot must not wipe shading.
  const roundRef = useRef({ lk: null, labels: false, shade: false });
  const [hint, setHint] = useState({ text: '', kind: '' });

  const analyzeImage = (img, dataUri) => {
    try {
      ensureFontTemplates();
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const sc = Math.min(1, 480 / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * sc));
      const h = Math.max(1, Math.round(ih * sc));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#1f2228'; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
      const res = VennCore.analyze(ctx.getImageData(0, 0, w, h));

      if (!res || !res.ok) {
        const reason = (res && res.reason) || 'Could not analyse that image.';
        setShots(prev => [...prev.filter(sh => sh.type !== 'bad').slice(-1), { url: dataUri, type: 'bad', meta: reason }]);
        setHint({ text: reason, kind: 'bad' });
        showToast('DIAGRAM NOT RECOGNISED');
        return;
      }

      const lk = res.layout;
      const LL = DG_LAYOUTS[lk];
      const hasLetters = !!res.letters;
      const masks = (res.shade && res.shade.masks) || [];
      const shadedCount = masks.length;
      const type = hasLetters ? (shadedCount > 0 ? 'both' : 'labels') : 'shade';

      let rd = roundRef.current;
      let freshRound = false;
      if (rd.lk !== lk || (rd.labels && rd.shade)) {
        rd = { lk, labels: false, shade: false };
        freshRound = true;
      }

      if (lk === 'c3') setMode(3);
      else { setMode(2); setOrient2(lk === 'c2h' ? 'h' : 'v'); }

      if (hasLetters) {
        setLettersState(prev => ({ ...prev, [lk]: Object.assign({}, res.letters.slotLetters) }));
        rd.labels = true;
        setNamed(prev => ({ ...prev, [lk]: true }));
      }
      if (!hasLetters || shadedCount > 0 || !rd.shade) {
        setSelState(prev => ({ ...prev, [lk]: new Set(masks) }));
        if (!hasLetters || shadedCount > 0) rd.shade = true;
      }
      if (freshRound && !hasLetters) setNamed(prev => ({ ...prev, [lk]: false }));
      roundRef.current = rd;

      const parts = [];
      if (type !== 'labels') parts.push(`${shadedCount} region${shadedCount === 1 ? '' : 's'} shaded`);
      if (hasLetters) parts.push(LL.slots.map(sl => `${LL.names[sl]} = ${res.letters.slotLetters[sl]}`).join(' · '));
      const meta = (lk === 'c3' ? '3 circles' : '2 circles') + (parts.length ? ' · ' + parts.join(' · ') : '');

      setShots(prev => {
        let list = freshRound ? [] : prev.filter(sh => sh.type !== 'bad');
        list = list.filter(sh => sh.type !== type && sh.type !== 'both' && type !== 'both');
        return [...list, { url: dataUri, type, meta }].slice(-2);
      });

      let msg = '✓ ' + meta;
      if (!hasLetters) {
        msg += res.lettersTried
          ? ' — letters unclear, set the circle names manually if needed.'
          : (rd.labels ? '' : ' — add the lettered screenshot to set circle names.');
      }
      setHint({ text: msg, kind: 'ok' });
      showToast('DIAGRAM ANALYZED ✓');
    } catch (err) {
      setHint({ text: (err && err.message) || 'Could not analyse that image.', kind: 'bad' });
    }
  };

  // A screenshot with several DIAGRAM panels (the strip): panel #n goes to Diagram card #n
  const onPicture = (img, dataUri) => {
    let pieces = [];
    try {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const sc = Math.min(1, 2000 / Math.max(iw, ih));
      const W = Math.max(1, Math.round(iw * sc)), H = Math.max(1, Math.round(ih * sc));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H);
      pieces = dgSplitPanels(g.getImageData(0, 0, W, H).data, W, H).map(r => {
        const pc = document.createElement('canvas'); pc.width = r.w; pc.height = r.h;
        pc.getContext('2d').drawImage(cv, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        return { url: pc.toDataURL('image/png') };
      });
    } catch (e) { pieces = []; }
    if (pieces.length < 2) { analyzeImage(img, dataUri); return; }
    const room = inst && inst.grow ? inst.grow(pieces.length) : (inst ? inst.count : 1);
    dgStripStore.publish(pieces);
    if (pieces.length > room) throw new ReadError(`${pieces.length} diagrams in that picture, but there ${room > 1 ? `are only ${room} Diagram cards` : 'is only one Diagram card'} here.`);
  };

  // Take this card's piece of the latest strip (also when the card was just added for it)
  const strip = useDiagramStrip();
  React.useEffect(() => {
    const piece = dgStripStore.take(myIndex);
    if (!piece) return;
    const im = new Image();
    im.onload = () => analyzeImage(im, piece.url);
    im.src = piece.url;
  }, [strip.version, myIndex]);

  // Multiple screenshots (labels + shading) dropped/pasted at once: process sequentially
  const handleFiles = (files) => {
    Array.from(files)
      .filter(f => f && (!f.type || f.type.startsWith('image/')))
      .forEach(f => {
        const reader = new FileReader();
        reader.onload = ev => {
          const img = new Image();
          img.onload = () => onPicture(img, ev.target.result);
          img.src = ev.target.result;
        };
        reader.readAsDataURL(f);
      });
  };

  const handleSample = () => {
    setMode(3);
    setSelState(prev => ({
      ...prev,
      c3: new Set([3, 7])
    }));
    showToast('SAMPLE VENN DIAGRAM SHADED ✓');
  };

  // Clears only the shading of the current layout (used by the region CLEAR chip)
  const handleClearShading = () => {
    setSelState({ ...selState, [layoutKey]: new Set() });
  };

  // Full reset: shading, circle names, screenshots and the screenshot round
  const handleClear = () => {
    setSelState({ c3: new Set(), c2h: new Set(), c2v: new Set() });
    setLettersState({
      c3: Object.assign({}, DG_LAYOUTS.c3.defaults),
      c2h: Object.assign({}, DG_LAYOUTS.c2h.defaults),
      c2v: Object.assign({}, DG_LAYOUTS.c2v.defaults)
    });
    roundRef.current = { lk: null, labels: false, shade: false };
    setNamed({ c3: false, c2h: false, c2v: false });
    setAnswerFor('auto'); // a hand-set SHADED / UNSHADED was for that diagram; the next follows the serial
    setHint({ text: '', kind: '' });
    setShots([]);
    setLastCopyString('');
    showToast('SHADING CLEARED ✓');
  };

  const handleAll = () => {
    const all = new Set();
    for (let i = 0; i < (1 << L.n); i++) all.add(i);
    setSelState({ ...selState, [layoutKey]: all });
  };

  const handleInvert = () => {
    const inv = new Set();
    for (let i = 0; i < (1 << L.n); i++) {
      if (!currentSel.has(i)) inv.add(i);
    }
    setSelState({ ...selState, [layoutKey]: inv });
  };

  // Circle name change
  const handleLetterChange = (slot, newLetter) => {
    const oldLetter = currentLetters[slot];
    const otherSlot = L.slots.find(t => t !== slot && currentLetters[t] === newLetter);
    const updated = { ...currentLetters, [slot]: newLetter };
    if (otherSlot) updated[otherSlot] = oldLetter;
    setLettersState({ ...lettersState, [layoutKey]: updated });
    setNamed(prev => ({ ...prev, [layoutKey]: true }));
  };

  // "Null" is only an answer once the shading screenshot was read (or something was shaded by hand) —
  // not after a labels-only screenshot
  const shown = Boolean(expr) && (expr !== 'Null' || currentSel.size > 0 || roundRef.current.shade);
  const given = shown && !needNames && !needSerial;
  const copyItems = [];
  if (given) {
    copyItems.push({ label: `COPY FORMULA (${expr})`, value: expr });
  }

  const word = showUnshaded ? 'UNSHADED' : 'SHADED';
  const cnt = showUnshaded ? total - currentSel.size : currentSel.size;
  const why = overridden ? 'SET BY HAND' : hasSerial ? `${serialHasVowel(serial) ? 'SERIAL VOWEL' : 'SERIAL NO VOWEL'}${swapped ? ' + 1 STRIKE' : ''}` : 'NO SERIAL YET';
  const stampStats = `${word}: ${cnt} of ${total} regions | CIRCLES: ${letterNames.join(', ')} | ${why}`;

  const chipOrder = L.n === 3 ? [1, 2, 4, 3, 5, 6, 7, 0] : [1, 2, 3, 0];

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone
              onImage={(img, dataUri) => onPicture(img, dataUri)}
              onFiles={handleFiles}
              multiple
              icon="🔵 🔴 🟡"
              title="Paste a diagram — a strip of several DIAGRAM panels fills one card each"
            />
          }
          controls={
            <>
              <button className="reset-btn" type="button" onClick={handleClear} data-card-clear>
                clear
              </button>
            </>
          }
        >
          <div className="diagram-config" style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '16px' }}>
            {/* Which region the answer describes: picked by the serial's vowel, the switch overrides it */}
            <div className="seg-wrap">
              <span className="seg-label">ANSWER FOR</span>
              <div className="seg" role="group" aria-label="Answer for the shaded or the unshaded region">
                <button type="button" className={!needSerial && !showUnshaded ? 'on' : ''} aria-pressed={!needSerial && !showUnshaded} onClick={() => pickSide(false)}>SHADED</button>
                <button type="button" className={!needSerial && showUnshaded ? 'on' : ''} aria-pressed={!needSerial && showUnshaded} onClick={() => pickSide(true)}>UNSHADED</button>
              </div>
            </div>
            <div className={`dg-rule ${overridden ? 'manual' : ''} ${!hasSerial && !pinned ? 'need' : ''}`}>
              {overridden ? (
                <>
                  <span>✎ Set by hand — the serial{hasSerial ? <> <b>{serial}</b></> : ''}{swapped ? ' with 1 strike' : ''} says <b>{!hasSerial ? 'nothing yet' : ruleUnshaded ? 'UNSHADED' : 'SHADED'}</b>.</span>
                  <button type="button" className="bg-btn" onClick={() => setAnswerFor('auto')}>↺ FOLLOW SERIAL</button>
                </>
              ) : hasSerial ? (
                <span>Serial <b>{serial}</b> {serialHasVowel(serial) ? 'has a vowel' : 'has no vowel'}{swapped ? ', and 1 strike swaps it' : ''} → <b>{ruleUnshaded ? 'UNSHADED' : 'SHADED'}</b> region.</span>
              ) : (
                <span>No serial yet, so no answer. Type it in the top bar: a vowel (A E I O U) means <b>{swapped ? 'SHADED' : 'UNSHADED'}</b>, none <b>{swapped ? 'UNSHADED' : 'SHADED'}</b>{swapped ? ' (swapped by 1 strike)' : ''}.</span>
              )}
            </div>
            {hint.text && (
              <div className={`module-hint ${hint.kind === 'bad' ? 'bad' : 'ok'}`}>{hint.text}</div>
            )}
            <HandControls folded={Boolean(inst && inst.multi)}>
            <div className="mode-row" style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className={`bg-btn ${mode === 2 ? 'active' : ''}`}
                style={{ borderColor: mode === 2 ? 'var(--brass)' : '' }}
                onClick={() => setMode(2)}
              >
                2 CIRCLES
              </button>
              <button
                type="button"
                className={`bg-btn ${mode === 3 ? 'active' : ''}`}
                style={{ borderColor: mode === 3 ? 'var(--brass)' : '' }}
                onClick={() => setMode(3)}
              >
                3 CIRCLES
              </button>
              {mode === 2 && (
                <button
                  type="button"
                  className="bg-btn"
                  onClick={() => setOrient2(orient2 === 'h' ? 'v' : 'h')}
                >
                  {orient2 === 'h' ? 'HORIZONTAL' : 'VERTICAL'}
                </button>
              )}
            </div>

            {/* Circle Names */}
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="search-config-label">CIRCLE NAMES:</span>
              {L.slots.map(s => (
                <label key={s} className="name-pick" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--ink)' }}>{L.names[s]}:</span>
                  <select
                    value={currentLetters[s]}
                    onChange={(e) => handleLetterChange(s, e.target.value)}
                    style={{ background: 'var(--paper)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: '4px', padding: '2px 6px' }}
                  >
                    {DG_LETTERS.map(lt => (
                      <option key={lt} value={lt}>{lt}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {/* Quick Toggle Regions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span className="search-config-label">QUICK TOGGLE REGIONS:</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {chipOrder.map(m => {
                  const sm = localToSlot(m);
                  const active = currentSel.has(sm);
                  const label = m === 0 ? 'Outside' : letterNames.filter((_, i) => (m >> i) & 1).join(' ∩ ');

                  return (
                    <button
                      key={m}
                      type="button"
                      className={`chip-btn ${active ? 'active' : ''}`}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: active ? '1px solid var(--brass)' : '1px solid var(--line)',
                        background: active ? 'var(--brass-dim)' : 'var(--paper)',
                        color: active ? 'var(--brass)' : 'var(--ink)',
                        fontSize: '11px'
                      }}
                      onClick={() => toggleSlot(sm)}
                    >
                      {label}
                    </button>
                  );
                })}
                <button type="button" className="bg-btn" onClick={handleAll}>ALL (S)</button>
                <button type="button" className="bg-btn" onClick={handleInvert}>INVERT</button>
                <button type="button" className="bg-btn" onClick={handleClearShading}>CLEAR</button>
              </div>
            </div>
            </HandControls>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {needNames && shown && (
          <div className="module-hint bad">
            ⚠ The circle names weren't read yet: {letterNames.join(', ')} are only placeholders. Paste the picture with the letters, or set CIRCLE NAMES.{' '}
            <button type="button" className="bg-btn" onClick={() => setNamed(prev => ({ ...prev, [layoutKey]: true }))}>THEY ARE {letterNames.join(', ')}</button>
          </div>
        )}
        <AnswerPanel
          label={needSerial ? 'SET NOTATION' : `SET NOTATION — ${word} REGION`}
          stats={needSerial ? null : stampStats}
          answers={given ? [expr] : []}
          copyValue={given ? expr : ''}
          placeholder={!hasContent ? 'PASTE BOTH DIAGRAM PICTURES'
            : needSerial ? 'NEED: THE SERIAL (VOWEL OR NOT), OR TAP SHADED / UNSHADED'
            : needNames ? 'NEED: THE PICTURE WITH THE CIRCLE LETTERS' : `Null — nothing ${word.toLowerCase()}`}
        />
        </>
      }
      copylines={<CopyLines items={copyItems} />}
      working={
        <WorkingPanel
          title="VENN DIAGRAM WORKSPACE — Interactive circles & shaded regions"
        >
          <DiagramWorking
            layoutKey={layoutKey}
            letters={currentLetters}
            selectedSlots={currentSel}
            onToggleSlot={toggleSlot}
            shots={shots}
          />
        </WorkingPanel>
      }
    />
  );
}

export const diagramModule = {
  id: 'diagram',
  tabId: 'tabDiagram',
  tabLabel: '🔵 DIAGRAM',
  eyebrow: 'VENN DIAGRAM SOLVER',
  title: 'Diagram Vision',
  sub: 'Solve 2-circle or 3-circle Venn diagrams. Toggle shaded regions by clicking on the diagram or region buttons — computes the exact <b>Boolean logic expression</b> and copies it to your clipboard! The <b>serial</b> (top bar) picks the region: no vowel → <b>shaded</b>, a vowel (A E I O U) → <b>unshaded</b>. The SHADED / UNSHADED switch still overrides it.',
  Component: DiagramModule
};
