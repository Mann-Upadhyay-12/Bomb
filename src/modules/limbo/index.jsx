import React, { useState, useRef } from 'react';
import { solveLimbo, parseLimboTable, SLOT_NAMES } from './limboSolver.js';
import { decodeGIFRGBA } from '../../utils/gif.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { usePictureQueue } from '../../core/usePictureQueue.js';
import { useToast } from '../../core/ToastContext.jsx';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useInstance } from '../../core/InstanceContext.jsx';
import { useCardState } from '../../core/room/useCardState.js';
import { useSharedSetting } from '../../core/sharedSetting.js';
import { useMissing } from '../../core/missing.js';
import { useStrikes } from '../../core/bombClock.js';
import { addPerStrike } from '../../core/strikeRules.js';
import { Dropzone } from '../../core/Dropzone.jsx';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';
import { LimboWorking, LimboBoard } from './working.jsx';

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const isGifBytes = (u8) => u8.length > 3 && u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46;

/** ImageData of one decoded frame → data URI (for the preview). */
function frameUri(fr, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(fr.data), W, H), 0, 0);
  return c.toDataURL();
}

// this game's colour → frequency table (the manual bar of ModuleGroup.jsx), for every Limbo on the bomb
export const LIMBO_TABLE_KEY = 'bombvision_limbo_table';

export function LimboModule({ isActive = true }) {
  const inst = useInstance();
  const multi = Boolean(inst && inst.multi);
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { showToast } = useToast();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();

  const gifRef = useRef(null); // { frames, w, h } of the last GIF, to re-run with a picked start key
  const [read, setRead] = useState(null); // what this app read from the GIF
  // the start key tapped by hand (null: the one that glowed). In a room, the room's: every app reads the
  // GIF itself and follows this key
  const [startKey, setStartKey] = useCardState('startKey', null);
  const result = React.useMemo(() => (startKey != null && read && gifRef.current
    ? solveLimbo(gifRef.current.frames, gifRef.current.w, gifRef.current.h, startKey) : read), [read, startKey]);
  const [error, setError] = useState('');
  const { busy, add: queuePicture, drop: dropPictures } = usePictureQueue();
  const [thumbs, setThumbs] = useState({ start: '', end: '' });
  const [meta, setMeta] = useState('');

  // The colour is looked up in the manual, and its frequency is what gets entered (+ 0.001 per strike): no answer
  // without this game's table
  const strikes = useStrikes();
  const [tableText] = useSharedSetting(LIMBO_TABLE_KEY, '');
  const table = React.useMemo(() => parseLimboTable(tableText), [tableText]);
  const tableIn = Object.keys(table).length > 0;
  useMissing(!tableIn && 'manual');
  const colour = result && result.answer ? cap(result.answer) : '';
  const answer = result && result.answer && table[result.answer] ? addPerStrike(table[result.answer], 0.001, strikes) : '';

  React.useEffect(() => {
    const fresh = answerChanged(answer);
    if (!isActive) return;
    setLastCopyString(answer);
    if (copyOnDecode && fresh && answer) copy(answer);
  }, [answer, isActive]);

  const handleImage = (img, dataUri, fileBlob) => {
    setLastImage(img, fileBlob);
    setError('');
    // the last shuffle's key must not stay up next to a GIF that can't be read
    gifRef.current = null;
    setRead(null);
    setStartKey(null);
    if (!fileBlob) { setError('Drop or paste the Limbo .gif file itself — a still image has no shuffle to follow.'); return undefined; }
    return queuePicture((wanted) => readGif(fileBlob, wanted));
  };

  const readGif = async (fileBlob, wanted) => {
    try {
      const buf = await fileBlob.arrayBuffer();
      if (!wanted()) return;
      if (!isGifBytes(new Uint8Array(buf, 0, Math.min(4, buf.byteLength)))) {
        setError('That is a still image — Limbo needs the GIF (the whole shuffle).');
        return;
      }
      const g = decodeGIFRGBA(buf);
      if (!g.frames.length) throw new Error('no frames');
      gifRef.current = g;
      const r = solveLimbo(g.frames, g.w, g.h, null);
      setRead(r);
      const secs = (g.frames.reduce((a, x) => a + (x.delay || 0), 0) / 1000).toFixed(1);
      setMeta(`${g.w}×${g.h} · ${g.frames.length} frames · ${secs}s`);
      setThumbs({
        start: frameUri(g.frames[Math.min(1, g.frames.length - 1)], g.w, g.h),
        end: frameUri(g.frames[g.frames.length - 1], g.w, g.h)
      });
      if (!r.ok) { setError(r.reason); return; }
      if (r.answer) showToast(`LIMBO: ${r.answer.toUpperCase()} ✓`);
      else if (r.start === null) setError('No glowing key found at the start — tap the start key below.');
      else setError('No colours at the end of that GIF — was it cut short?');
    } catch (e) {
      setError(`Could not read that GIF (${e.message || e}).`);
    }
  };

  const pickStart = (k) => {
    const g = gifRef.current;
    if (!g) return;
    setStartKey(k);
    const r = solveLimbo(g.frames, g.w, g.h, k);
    if (r.answer) showToast(`START = ${SLOT_NAMES[k].toUpperCase()} → ${r.answer.toUpperCase()} ✓`);
  };

  const handleClear = () => {
    dropPictures();
    gifRef.current = null;
    setRead(null);
    setStartKey(null);
    setError('');
    setThumbs({ start: '', end: '' });
    setMeta('');
    setLastImage(null, null);
    setLastCopyString('');
  };

  const r = result && result.ok ? result : null;
  const stats = r
    ? `${SLOT_NAMES[r.start] || '?'} → ${SLOT_NAMES[r.end] || '?'} · ${r.moves.length} moves${r.unsureMoves ? ` · ${r.unsureMoves} unsure` : ''}`
    : null;

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={
            <Dropzone
              onImage={handleImage}
              icon={busy ? '⏳' : '🗝️'}
              title={multi ? 'Drop / paste this Limbo GIF' : 'Click here, then paste the Limbo GIF'}
              sub={<>the whole GIF: the glowing key at the start, the shuffle, the colours at the end</>}
            />
          }
          controls={<button className="reset-btn" type="button" onClick={handleClear} data-card-clear>clear</button>}
        >
          {error && <div className="limbo-status warn">{error}</div>}
          {r && !r.startSure && (
            <div className="limbo-status warn">
              {r.detectedStart === null ? 'No glowing key found at the start' : 'The start glow is faint'} — tap the key that glowed on the board below.
            </div>
          )}
          {r && !r.colors && <div className="limbo-status warn">The GIF has no colour frame at the end — the answer is the slot: <b>{SLOT_NAMES[r.end]}</b>.</div>}
        </ModuleInput>
      }
      answers={
        <>
          <StrikeNote id="limbo" />
          <AnswerPanel
            label={answer ? 'KEY COLOUR · FREQUENCY' : 'FREQUENCY'}
            stats={stats}
            answers={answer ? [colour, answer] : []}
            copyValue={answer || null}
            placeholder={colour ? (tableIn ? `${colour.toUpperCase()} ISN’T IN THE TABLE` : `${colour.toUpperCase()} — PASTE THE LIMBO MANUAL FOR ITS FREQUENCY`)
              : tableIn ? 'TABLE IN — PASTE THE LIMBO GIF' : 'PASTE THE LIMBO MANUAL AND THE GIF'}
          />
          {colour && <CopyLines items={[...(answer ? [{ label: `COPY FREQUENCY (${answer})`, value: answer }] : []), { label: `COPY COLOUR (${colour})`, value: colour }]} />}
          {r && (
            <LimboBoard result={r} onPickStart={pickStart} />
          )}
        </>
      }
      working={
        <WorkingPanel title={r ? `SHUFFLE (${r.moves.length} MOVES)` : 'SHUFFLE'} defaultExpanded={false}>
          <LimboWorking result={r} thumbs={thumbs} meta={meta} />
        </WorkingPanel>
      }
    />
  );
}

export const limboModule = {
  id: 'limbo',
  tabId: 'tabLimbo',
  tabLabel: '🗝️ LIMBO',
  eyebrow: 'LIMBO SOLVER',
  title: 'Limbo Vision',
  sub: 'Paste the Limbo <b>GIF</b>. The key that <b>glows</b> at the start is followed through every swap, and its colour in the <b>last frame</b> is looked up in this game\'s <b>manual</b> (colour → frequency), pasted anywhere. If the start glow is missing, tap the start key on the board.',
  Component: LimboModule
};
