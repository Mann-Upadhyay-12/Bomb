import React, { useState, useEffect, useId } from 'react';
import { preWarmOCR } from '../search/searchOCR.js';
import { parseEchoPairs, lookupEcho, echoStage } from './echoSolver.js';
import { readEchoImage } from './echoVision.js';
import { useAppState } from '../../core/AppStateContext.jsx';
import { usePictureQueue } from '../../core/usePictureQueue.js';
import { useStrikes } from '../../core/bombClock.js';
import { useClipboard } from '../../core/useClipboard.js';
import { useAnswerGate } from '../../core/useAnswerGate.js';
import { useSharedSetting, peekSharedSetting } from '../../core/sharedSetting.js';
import { manualBoxPaste } from '../../core/airPaste.js';
import { useInstance } from '../../core/InstanceContext.jsx';
import { Dropzone } from '../../core/Dropzone.jsx';
import { useMissing } from '../../core/missing.js';
import { useCardState, useShareWork, textId } from '../../core/room/useCardState.js';
import { useRoomFrom } from '../../core/room/roomSync.js';
import { ModuleLayout } from '../../core/components/ModuleLayout.jsx';
import { ModuleInput } from '../../core/components/ModuleInput.jsx';
import { AnswerPanel } from '../../core/components/AnswerPanel.jsx';
import { StrikeNote } from '../../core/components/StrikeNote.jsx';
import { CopyLines } from '../../core/components/CopyLines.jsx';
import { WorkingPanel } from '../../core/components/WorkingPanel.jsx';

export const ECHO_PAIRS_KEY = 'bombvision_echo_pairs';
const KEY = ECHO_PAIRS_KEY;

const listId = (parsed) => (parsed.pairs.length ? textId(parsed.pairs.map(p => `${p.from}>${p.to}`).join()) : '');
// took: ms the reading took (pasted that long before it got here)
const newShot = (word, { typed = false, took = 0 } = {}) => ({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, word, typed, took });
// The last list an Echo card answered with in this app: { shot, list, at }. One kept from before this page
// was opened is an earlier stage's (or bomb's) too.
const pastedAt = new Map(); // picture or list id → when it was pasted, by this app's clock
const seen = (id, ago = 0) => { if (id && !pastedAt.has(id)) pastedAt.set(id, performance.now() - ago); };
let used = { shot: 'before', list: listId(parseEchoPairs(peekSharedSetting(KEY) || '')), at: -Infinity };

export function EchoModule({ isActive = true }) {
  React.useEffect(() => { preWarmOCR(); }, []);
  const { copyOnDecode, setLastCopyString, setLastImage } = useAppState();
  const { copy } = useClipboard();
  const answerChanged = useAnswerGate();
  const uid = useId();
  // a card of the multiple page: the manual is the 📖 bar above the cards (pasted once for all)
  const inst = useInstance();
  const grouped = Boolean(inst && inst.grouped);
  const [list, setList] = useSharedSetting(KEY, '');
  // in a room, the word (read from a picture or typed) is the room's: only the app that took the
  // picture reads it, the teammates get the word (core/room/useCardState.js)
  const [shot, setShot] = useCardState('shot', null); // { id, word, typed, took }
  const word = shot ? shot.word : '';
  const [pair, setPair] = useCardState('pair', null); // the last answered stage: echoSolver.js echoStage
  const mine = React.useRef(new Set()); // the pictures read and the words typed in this app
  const told = React.useRef(null);
  const shareWork = useShareWork();
  const [log, setLog] = useState([]); // [{ shot, list, from, to }] one per stage answered
  const [status, setStatus] = useCardState('status', { text: '', ok: null });
  const { busy, add: queuePicture, drop: dropPictures } = usePictureQueue();
  const [previewUri, setPreviewUri] = useState('');

  const parsed = parseEchoPairs(list);
  useMissing(!parsed.pairs.length && 'word list');
  const strikes = useStrikes();
  const hit = lookupEcho(parsed, word, strikes); // each strike: the right word one row lower
  const list1 = listId(parsed);
  // after a reload in a room: a list pasted in this room's game isn't from "before". Whether it has been
  // answered with is in the room too (`pair`), so a helper can reload in the middle of a stage
  const roomList = useRoomFrom(`set:${KEY}`);
  const spent = used.shot === 'before' && roomList ? null : used;
  seen(list1);
  if (shot) seen(shot.id, shot.took);
  const stage = echoStage({
    at: (id) => pastedAt.get(id),
    pair, used: spent, list: list1, shot: shot && shot.id, word, typed: Boolean(shot && shot.typed), found: Boolean(hit && hit.to),
    age: pair && used.shot === pair.shot && used.list === pair.list ? performance.now() - used.at : Infinity,
  });
  const { wait } = stage; // 'list' / 'picture': that half is still the last stage's, so no answer
  const answer = !wait && hit && hit.to ? hit.to : '';

  // a stage answered. Every app in a room works this out; the one that read the picture sends it, for a
  // teammate who joins or reloads in between
  useEffect(() => {
    if (stage.pair === pair) return;
    // once for each: after a reload the room can keep its own value for now, and trying again every time
    // the card is drawn would never end
    const key = `${stage.pair.shot} ${stage.pair.list} ${stage.pair.word}`;
    if (told.current === key) return;
    told.current = key;
    if (mine.current.has(stage.pair.shot)) shareWork(() => setPair(stage.pair)); else setPair(stage.pair);
  });
  useEffect(() => {
    if (!pair || (used.shot === pair.shot && used.list === pair.list)) return;
    // (one that came with joining the room or a reload was answered some time ago)
    const ours = told.current === `${pair.shot} ${pair.list} ${pair.word}`;
    used = { shot: pair.shot, list: pair.list, at: ours ? performance.now() : -Infinity };
  }, [pair]);

  useEffect(() => {
    const fresh = answerChanged(answer);
    if (!isActive) return;
    setLastCopyString(answer);
    if (copyOnDecode && fresh && answer) copy(answer);
  }, [answer, isActive]);

  // a teammate's picture is the newest now: ours of an earlier stage isn't shown big beside it
  useEffect(() => { if (shot && !mine.current.has(shot.id)) setPreviewUri(''); }, [shot && shot.id]);

  // the stages so far (the same picture or list again: still that stage)
  useEffect(() => {
    if (!answer || !pair || pair.shot !== shot.id || pair.list !== list1) return;
    const now = { shot: pair.shot, list: pair.list, from: hit.from, to: hit.to };
    setLog(prev => {
      const last = prev[prev.length - 1];
      return [...(last && (last.shot === now.shot || last.list === now.list) ? prev.slice(0, -1) : prev), now].slice(-10);
    });
  }, [pair, answer]);

  const handleImage = (img, dataUri, fileBlob) => {
    setPreviewUri(dataUri);
    setLastImage(img, fileBlob);
    return queuePicture((wanted) => readPicture(img, wanted));
  };

  const readPicture = async (img, wanted) => {
    const start = performance.now();
    setShot(null); // the last stage's word must not answer for this picture
    setStatus({ text: 'Reading the word…', ok: null });
    try {
      const res = await readEchoImage(img);
      if (!wanted()) return;
      if (!res.ok) { setStatus({ text: `⚠ ${res.reason}`, ok: false }); return; }
      const next = newShot(res.word, { took: Math.round(performance.now() - start) });
      mine.current.add(next.id);
      setShot(next);
      setStatus({ text: '', ok: null }); // what it read is said below, by the list that's there now
    } catch (e) {
      if (wanted()) setStatus({ text: `⚠ ${e.message} — type the word below.`, ok: false });
    }
  };

  const typeWord = (text) => {
    const next = newShot(text.toUpperCase(), { typed: true });
    mine.current.add(next.id);
    setShot(next);
    setStatus({ text: '', ok: null });
  };
  // the half that is there is the right one after all (a misread picture pasted again …)
  const useAnyway = () => setPair({ shot: shot.id, list: list1, word });
  const handleClear = () => {
    dropPictures();
    used = { shot: '', list: '', at: -Infinity };
    setShot(null); setPair(null); setLog([]); setPreviewUri(''); setStatus({ text: '', ok: null });
    if (!grouped) setList(''); // (several cards share the list)
    setLastImage(null, null); setLastCopyString('');
  };

  const stageNo = Math.min(10, Math.max(1, log.length + (wait ? 1 : 0)));
  const placeholder = !parsed.pairs.length ? 'PASTE THE ECHO WORD LIST'
    : busy ? '📷 READING…'
    : !word ? `STAGE ${Math.min(10, log.length + 1)}: PASTE THE PICTURE`
    : wait === 'list' ? 'WAITING FOR THE NEW LIST'
    : wait === 'picture' ? 'WAITING FOR THE NEW PICTURE'
    : hit && hit.onRight ? `${word.toUpperCase()} IS ONLY ON THE RIGHT (${hit.onRight} → ${word.toUpperCase()})`
    : 'NOT ON THE LIST — CHECK THE WORD';
  const read = shot && !shot.typed ? `✓ Read ${word}. ` : '';
  const hint = status.text ? status
    : !word ? null
    : !parsed.pairs.length ? { text: `${read}Paste the word list to get its pair.`, ok: null }
    : wait === 'list' ? { text: `${read}Now paste this stage's word list: the one here is from the stage before.`, ok: null }
    : wait === 'picture' ? { text: `✓ New list, ${parsed.pairs.length} pairs. Now paste this stage's picture.`, ok: null }
    : !read ? null
    : answer ? { text: `✓ Read ${word}${hit.exact ? '' : ` — taken as ${hit.from} (the closest word on the list)`}.`, ok: hit.exact }
    : { text: `⚠ Read ${word}, which isn't on the left of the list — check the word.`, ok: false };

  return (
    <ModuleLayout
      input={
        <ModuleInput
          dropzone={<Dropzone shareReading onImage={handleImage} icon="CONGA → ?" title="Click here, then paste the Echo picture" sub={<>every stage: its <b>picture</b> and its <b>new word list</b>, in any order</>} />}
          preview={previewUri ? (
            <div className="preview-row show">
              <img src={previewUri} alt="echo picture" />
              <span>{word || 'Echo picture'}</span>
              <button type="button" className="preview-clear-btn" onClick={() => setPreviewUri('')}>✕</button>
            </div>
          ) : null}
          controls={
            <>
              <button className="reset-btn" type="button" onClick={handleClear} data-card-clear>clear</button>
            </>
          }
        >
          {hint && <div className={`module-hint ${hint.ok === false ? 'bad' : hint.ok ? 'ok' : ''}`}>{hint.text}</div>}
          <div className="btn-config">
            {(!grouped || parsed.dupes.length > 0) && (
            <div className="search-config-row">
              <div className="btn-config-head">
                {grouped ? <span className="search-config-label" style={{ margin: 0 }}>📖 MANUAL READ:</span>
                  : <label className="search-config-label" htmlFor={`${uid}-list`} style={{ margin: 0 }}>HELPER WORD LIST (paste as-is — shown word → word to enter):</label>}
                <span className={`maze-status-tag ${parsed.dupes.length ? 'warn' : ''}`}>{parsed.pairs.length} pairs{parsed.dupes.length ? ` · ⚠ ${parsed.dupes.join(', ')} twice` : ''}</span>
              </div>
              {!grouped && (
              <textarea id={`${uid}-list`} className="search-words-field manual-text" spellCheck={false}
                placeholder={'COYLY → CHACE\nHABIT → PLONK\n…'} value={list} onChange={(e) => setList(e.target.value)} onPaste={manualBoxPaste()} />
              )}
            </div>
            )}
            <div className="btn-pick-row">
              <label className="search-config-label" htmlFor={`${uid}-word`} style={{ margin: 0 }}>SHOWN WORD:</label>
              <input id={`${uid}-word`} list={`${uid}-words`} type="text" className="search-words-field btn-label-input"
                value={word} placeholder="e.g. CONGA" spellCheck="false" autoComplete="off" onChange={(e) => typeWord(e.target.value)} />
              <datalist id={`${uid}-words`}>{parsed.pairs.map(p => <option key={p.from} value={p.from} />)}</datalist>
            </div>
          </div>
        </ModuleInput>
      }
      answers={
        <>
        {answer && <StrikeNote id="echo" />}
        {wait && hit && hit.to && (
          <div className="strike-pick">
            <span>Still the same stage?</span>
            <button type="button" className="bg-btn" onClick={useAnyway}>{wait === 'list' ? 'USE THE LIST THAT’S HERE' : `USE THE WORD ${word}`}</button>
          </div>
        )}
        <AnswerPanel
          label={`ENTER — STAGE ${stageNo} OF 10`}
          stats={answer ? `${hit.from} → ${hit.to}${hit.exact ? '' : ' · CLOSEST MATCH'}${strikes ? ` · ${strikes} ROW${strikes === 1 ? '' : 'S'} LOWER` : ''}` : `${parsed.pairs.length} PAIRS`}
          answers={answer ? [answer] : []}
          copyValue={answer}
          placeholder={placeholder}
          team={{ last: log.length ? log[log.length - 1].to : '' }}
        />
        </>
      }
      copylines={<CopyLines items={answer ? [{ label: `COPY (${answer})`, value: answer }] : []} />}
      working={log.length ? (
        <WorkingPanel title="STAGES SO FAR">
          <div className="bsod-note">
            {log.map((e, i) => <div key={i}>Stage {i + 1}: {e.from} → <b>{e.to}</b></div>)}
            {!wait && hit && hit.near && hit.near.length ? <div>Close words on the list: {hit.near.join(', ')}</div> : null}
          </div>
        </WorkingPanel>
      ) : null}
    />
  );
}

export const echoModule = {
  id: 'echo',
  tabId: 'tabEcho',
  tabLabel: '🔁 ECHO',
  eyebrow: 'ECHO SOLVER',
  title: 'Echo Vision',
  sub: 'Each of the 10 stages has a new picture and a new word list: paste both, in any order (in a room, one of you each). Reads the shown word, finds it on the <b>left</b> of a pair and copies the <b>word on its right</b> to enter. No answer until both are new.',
  Component: EchoModule
};
