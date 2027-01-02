import React, { useRef, useState, useEffect } from 'react';
import { extractImageSource, extractImageFromPaste, loadImageSource, warmImageHosts, dragHasLink, isInternalDrag, textBesidePicture, dropEffectFor } from '../utils/image.js';
import { linkInText, isPictureLink, isMessageLink } from '../utils/links.js';
import { discordPlain } from '../utils/discordText.js';
import { useInstance } from './InstanceContext.jsx';
import { useTouchScreen, phoneTitle } from '../utils/touch.js';
import { AIR_PASTE_EVENT, pasteInAir } from './airPaste.js';
import { noteInput } from './report.js';
import { attachCardZone, useCardPictures, useCardUpdatingKey, pictureUrl } from './room/roomCards.js';
import { nameOf } from './room/roomClient.js';
import { inspectPicture, otherModules, ownStrip, framed, framedFile } from './pictureCheck.js';
import { takeBoardPicture, useBoardCard, BOARD_WHOLE } from './level/boardDrop.js';
import { MODULE_REGISTRY } from './moduleRegistry.js';
import { ReadError } from './readError.js';
import { later } from '../utils/later.js';

const moduleTitle = (id) => { const m = MODULE_REGISTRY.find((x) => x.id === id); return m ? m.name : id; };


// Phones can't Ctrl+V or drag & drop. This is a real text box: long-press it → Paste works with no
// clipboard permission (a normal paste event). It takes a pasted image, or an image link (Discord
// "Copy Link" works — cdn.discordapp.com allows other sites to read its images).
export function PasteBox({ onSource, busy, placeholder = 'Long-press → Paste image / link', label = 'Paste an image or image link here' }) {
  const ref = useRef(null);
  const [msg, setMsg] = useState('');
  const clear = () => { if (ref.current) ref.current.innerHTML = ''; };
  // the "Loading…" note goes away once the image has loaded
  useEffect(() => { if (!busy) setMsg(m => (m.startsWith('Loading') ? '' : m)); }, [busy]);

  // a link pasted as text (alone, wrapped by Discord, or among words) is loaded; what's wrong with it
  // (a message link, expired …) is said by the picture box
  const takeUrl = (text) => {
    const link = linkInText(text);
    if (!link) return false;
    setMsg('Loading image link…');
    onSource({ type: 'url', ...link });
    return true;
  };

  const onPaste = (e) => {
    e.stopPropagation(); // handled here, not by the page-wide Ctrl+V listener
    e.preventDefault();
    clear();
    const src = extractImageFromPaste(e.clipboardData);
    if (!src) { setMsg('No picture or picture link in the clipboard'); return; }
    setMsg(src.type === 'url' ? 'Loading image link…' : '');
    onSource(src);
  };

  // keyboards' clipboard bars insert text / images without a paste event, a long link sometimes in
  // pieces: it is read a moment after the last one
  const typing = useRef(0);
  useEffect(() => () => clearTimeout(typing.current), []);
  const onInput = () => {
    clearTimeout(typing.current);
    typing.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const img = el.querySelector('img');
      const text = img ? img.getAttribute('src') || '' : el.textContent;
      if (!text.trim()) return;
      clear();
      if (img && /^data:image\//.test(text)) {
        fetch(text).then(r => r.blob()).then(blob => onSource({ type: 'file', file: blob }));
        return;
      }
      if (!takeUrl(text)) setMsg('No picture link in that');
    }, 250);
  };

  // The 📋 button: the clipboard API needs permission and is blocked on many phones —
  // then the long-press box is the way.
  const fromClipboard = async (e) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const type = it.types.find(t => t.startsWith('image/'));
          if (type) { setMsg(''); onSource({ type: 'file', file: await it.getType(type) }); return; }
        }
      }
      if (navigator.clipboard && navigator.clipboard.readText) {
        if (takeUrl(await navigator.clipboard.readText())) return;
      }
      setMsg('No image or image link in the clipboard');
    } catch (err) {
      setMsg('The browser blocked the clipboard — long-press the box → Paste instead');
      if (ref.current) ref.current.focus();
    }
  };

  return (
    <div className="dz-paste" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <div className="dz-paste-row">
        <div
          ref={ref}
          className="dz-paste-box"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-label={label}
          data-placeholder={busy ? 'Loading…' : placeholder}
          onPaste={onPaste}
          onInput={onInput}
          onFocus={() => { setMsg(''); warmImageHosts(); }}
        />
        <button type="button" className="dz-paste-btn" onClick={fromClipboard} title="Paste from clipboard">📋</button>
      </div>
      {msg && <div className="dz-paste-msg">{msg}</div>}
    </div>
  );
}

/**
 * Phones: a box for this game's manual picture or its link (pasted "in air" on a computer). What is
 * pasted goes to the module's picture box, which tells the manual from a module picture as for a
 * Ctrl+V. `card`: this card's index in a group (null = the selected card, for a bar above the cards).
 * Hidden with a mouse (the same rule as the paste box in the picture box).
 */
export function ManualPasteBox({ what = 'manual', card = null }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const onSource = (src) => {
    setNote('');
    setBusy(true);
    const taken = pasteInAir(src, {
      card,
      done: (ok, msg) => {
        setBusy(false);
        setNote(ok ? '' : msg || 'Could not load that link. Copy it again.');
      }
    });
    if (!taken) { setBusy(false); setNote('Open the module first, then paste here.'); }
  };
  return (
    <div className="manual-paste">
      <div className="manual-paste-label">📖 {what} — picture or link</div>
      <PasteBox onSource={onSource} busy={busy} placeholder="Long-press → Paste link here" label={`Paste the ${what} picture or its link here`} />
      {note && <div className="dz-paste-msg">{note}</div>}
    </div>
  );
}

// A module's onImage / onFiles may return a Promise (an OCR read): "read" is when it settles, plus a
// moment for React to show what it set
function whenRead(result, fn) {
  Promise.resolve(result).catch(() => {}).then(() => { later(fn, 60); });
}

/** A teammate's picture in a shared-reading card: shown last (after their reading is in), small; a tap
 *  shows it big. */
function RoomPicture({ entry, wait }) {
  const [url, setUrl] = useState('');
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (wait) return undefined; // the reading first: the picture is the last thing that matters
    let gone = false;
    const t = setTimeout(() => { pictureUrl(entry).then((u) => { if (!gone) setUrl(u); }, () => {}); }, 250);
    return () => { gone = true; clearTimeout(t); };
  }, [entry.id, entry.pic, wait]);
  if (!url) return <span className="dz-room-pic waiting">{wait ? 'reading…' : 'picture…'}</span>;
  return (
    <img
      className={`dz-room-pic ${big ? 'big' : ''}`} src={url} alt={`picture from ${nameOf(entry.from)}`} referrerPolicy="no-referrer"
      title={big ? 'tap to make it small' : 'tap to see it big'}
      onClick={(e) => { e.stopPropagation(); setBig((b) => !b); }}
    />
  );
}

export function Dropzone({
  onImage,
  onFiles,
  // onText(text): the words that came with the picture in the same paste / drop (a Discord message
  // selected with its image: Piano's "Key Signature: B♭ Major." + the staff). Called before the
  // picture is read, in the paste / drop itself (so a room counts it as this person's change)
  onText = null,
  multiple = false,
  // in a room: only the app that takes a picture reads it; the module keeps what it reads in
  // useCardState, and the teammates get that (room/roomCards.js) and see the picture last
  shareReading = false,
  icon = '💣 🚩 1 2 3',
  title = 'Click here or paste image',
  sub = null
}) {
  const fileInputRef = useRef(null);
  const containerRef = useRef(null);
  const touch = useTouchScreen();
  const [isDrag, setIsDrag] = useState(false);
  const [loading, setLoading] = useState(false);

  // every picture this box takes is noted for the ⚑ wrong-answer report (report.js), and in a room
  // it goes to the same card in every teammate's app (room/roomCards.js) — unless it came from there
  const roomZone = useRef(null);
  const [roomFrom, setRoomFrom] = useState(null);
  const [roomWhere, setRoomWhere] = useState(null);
  const roomPics = useCardPictures(shareReading ? roomWhere : null);
  const updating = useCardUpdatingKey(roomWhere ? roomWhere.key : '');
  // a teammate's picture came: what went wrong with our own last paste is over
  const newestPic = roomPics.length ? roomPics[roomPics.length - 1].id : '';
  useEffect(() => { if (newestPic) { setLoadErrorText(''); setAgain(null); } }, [newestPic]);
  const took = (src, origin, remote) => {
    noteInput(containerRef.current, src);
    if (remote) return null;
    setRoomFrom(null);
    return roomZone.current ? roomZone.current.took(origin, src) : null;
  };
  // the module's reading of a picture this app took is done: a shared reading goes to the room
  const readDone = (result, ids) => whenRead(result, () => { if (roomZone.current) roomZone.current.readDone(ids.filter(Boolean)); });
  // which module this box belongs to (its window's data-module) and which copy of it (data-card, or
  // the card in a group): '' outside a module window (the level generator)
  const whereAmI = () => {
    const el = containerRef.current;
    const win = el && el.closest ? el.closest('[data-module]') : null;
    const cardEl = el && el.closest ? el.closest('[data-card]') : null;
    const index = inst && inst.grouped ? inst.index : cardEl ? Number(cardEl.dataset.card) || 0 : 0;
    return { module: win ? win.dataset.module : '', index };
  };
  // a picture the check refused (another module's): READ IT ANYWAY reads it
  const [refused, setRefused] = useState(null);
  const [boardNote, setBoardNote] = useState('');

  // the module's reader failed on a picture: said in the box, and the rest of the site carries on
  // (or what the module has to say about the picture: readError.js)
  const failed = useRef(''); // why the last reading failed, for whoever waits for it (srcObj.wait)
  const readFailed = (e) => {
    failed.current = e instanceof ReadError ? e.message : 'couldn’t read that picture';
    if (e instanceof ReadError) { setLoadError(e.message); return; }
    console.error('Reading the picture failed', e);
    setLoadError('Couldn’t read that picture — is it this module’s? (paste it again, or another one)');
  };
  const runReader = (fn) => {
    failed.current = '';
    let result;
    try { result = fn(); } catch (e) { readFailed(e); return undefined; }
    if (result && typeof result.then === 'function') result = result.catch((e) => { readFailed(e); });
    return result;
  };

  // the module's reader as it is now, not when the picture was pasted: of two pictures pasted together,
  // the second must see what the first one set (Chess's white and black boards)
  const reader = useRef({});
  reader.current = { onImage, onFiles };

  const takeImage = (img, dataUri, fileBlob, origin, remote, force = false) => {
    setRefused(null);
    setBoardNote('');
    // a picture pasted here (not a teammate's, already looked at in their app): is it this module's?
    const { module } = whereAmI();
    let info = null;
    // (a teammate's too, and READ IT ANYWAY: looked at only to cut the card out the same way)
    try { info = module && onImage ? inspectPicture(img) : null; } catch (e) { info = null; }
    if (!remote && !force && onImage) {
      if (info && info.kind === 'board' && !ownStrip(info, module)) {
        // a module that reads the whole bomb itself (Bluescreen: the lights) reads it here too, and is
        // offered it as well (making the level can reopen this window: the new one reads it then)
        const whole = BOARD_WHOLE.has(module);
        setBoardNote('Whole-bomb picture: reading it…');
        takeBoardPicture(info).then((line) => setBoardNote(line), (e) => { console.error(e); setBoardNote(''); });
        if (!whole) return undefined;
      }
      const others = otherModules(info, module);
      if (others) {
        setRefused({ names: others, args: [img, dataUri, fileBlob, origin] });
        return undefined;
      }
    }
    if (!remote && roomZone.current && roomZone.current.has(origin, fileBlob)) return undefined;
    const id = took(fileBlob || dataUri, origin || (fileBlob ? { type: 'file', file: fileBlob } : null), remote);
    const result = onImage ? runReader(() => (fileBlob && fileBlob.type === 'image/gif'
      ? reader.current.onImage(img, dataUri, fileBlob)
      : reader.current.onImage(framed(img, info), dataUri, framedFile(img, info, fileBlob)))) : undefined;
    if (!remote) readDone(result, [id]);
    return result;
  };
  // cut: the same files with the card cut out of its surroundings (the room gets them as they came)
  const readFiles = (given, remote, givenCut = null) => {
    const fresh = given.map((f) => remote || !roomZone.current || !roomZone.current.has(null, f));
    const files = given.filter((f, i) => fresh[i]), cut = givenCut && givenCut.filter((f, i) => fresh[i]);
    if (!files.length) return undefined;
    const ids = files.slice(-3).map((f) => took(f, { type: 'file', file: f }, remote));
    const result = runReader(async () => reader.current.onFiles(cut || await Promise.all(files.map(async (f) => (await lookAt(f)).cut))));
    if (!remote) readDone(result, ids);
    return result;
  };
  const lookAt = async (file) => {
    if (!whereAmI().module || (file.type && !file.type.startsWith('image/')) || file.type === 'image/gif') return { cut: file, info: null };
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const info = inspectPicture(img);
      return { cut: framedFile(img, info, file), info };
    } catch (e) { return { cut: file, info: null }; } finally { URL.revokeObjectURL(url); } // not a picture: the module says so
  };
  // Is this file for this module? (another module's: said in the box; the whole bomb: its cards go out)
  const isMine = async (file, info) => {
    const { module } = whereAmI();
    if (!info) return true;
    if (info.kind === 'board' && !ownStrip(info, module)) {
      setBoardNote('Whole-bomb picture: reading it…');
      takeBoardPicture(info).then((line) => setBoardNote(line), (e) => { console.error(e); setBoardNote(''); });
      return BOARD_WHOLE.has(module);
    }
    const others = otherModules(info, module);
    if (others) setRefused({ names: others, file });
    return !others;
  };
  // The files a module takes several of at once. Until 2026-12-31 these weren't looked at: another
  // module's picture was read as Wire Sequences' (with an answer), and the whole bomb never shared out.
  // Looked at in the order they came, so two quick pastes stay in order.
  const looks = useRef(Promise.resolve());
  const takeFiles = (files, remote, force = false) => {
    const list = Array.from(files || []); // copied now: the file box empties its own list
    if (remote || force) return readFiles(list, remote);
    setRefused(null);
    setBoardNote('');
    setLoadError('');
    const looked = looks.current.then(async () => {
      const keep = [], cut = [];
      for (const f of list) {
        const look = await lookAt(f);
        if (await isMine(f, look.info)) { keep.push(f); cut.push(look.cut); }
      }
      return { keep, cut };
    });
    looks.current = looked.catch(() => {});
    return looked.then(({ keep, cut }) => (keep.length ? readFiles(keep, remote, cut) : undefined));
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length) {
      if (multiple && onFiles) {
        takeFiles(e.target.files);
        e.target.value = '';
        return;
      }
      loadFile(e.target.files[0]);
      e.target.value = '';
    }
  };

  const loadFile = (file) => loadFromSource({ type: 'file', file });

  const [loadError, setLoadErrorText] = useState('');
  const [again, setAgain] = useState(null); // the link that failed: TRY AGAIN loads it once more
  const setLoadError = (text, source = null) => { setLoadErrorText(text); setAgain(source); };

  // Several pictures can be on their way at once (two links pasted one after the other): they are handed
  // to the module in the order they were pasted, or a slow first one would replace the second.
  const loads = useRef({ n: 0, shown: 0, busy: 0, list: [] });
  const loadStarts = (kind) => { loads.current.busy++; setLoading(kind); };
  const loadEnds = () => { if (--loads.current.busy <= 0) { loads.current.busy = 0; setLoading(false); } };

  // done(ok, message): told when the picture has loaded or failed (a manual link box waiting on it)
  // remote: it came from the room (a teammate pasted it), so it isn't sent back
  // srcObj.wait: done is told when the module has read it, not just loaded it (a picture from Discord)
  const loadFromSource = (srcObj, done = null, remote = false, force = false) => {
    const told = (result) => {
      if (!done) return;
      if (remote) whenRead(result, () => done(true));
      else if (srcObj.wait) whenRead(result, () => done(!failed.current, failed.current));
      else done(true);
    };
    const L = loads.current;
    // a pasted file goes through onFiles when the module takes several at once
    if (srcObj.type === 'file' && multiple && onFiles) {
      setLoadError('');
      told(takeFiles([srcObj.file], remote, force));
      return;
    }
    // the same link pasted again while it is still loading: a fresh try instead of the stuck one
    if (!remote && srcObj.type === 'url') for (const l of L.list) if (l.url === srcObj.url) l.drop();
    const me = { n: ++L.n, url: srcObj.type === 'url' ? srcObj.url : '' };
    me.over = new Promise((resolve) => { me.end = resolve; });
    const leave = () => { if (me.left) return; me.left = true; L.list = L.list.filter((l) => l !== me); me.end(); loadEnds(); };
    if (!remote) L.list.push(me);
    loadStarts(srcObj.type === 'url' ? 'url' : true);
    setLoadError('');

    const cancel = loadImageSource(
      srcObj,
      async (img, dataUri, fileBlob) => {
        if (!remote) {
          const before = L.list.filter((l) => l.n < me.n).map((l) => l.over);
          // (not for long: a dead link must not hold up the picture that did load)
          if (before.length) await Promise.race([Promise.all(before), new Promise((r) => { setTimeout(r, 3000); })]);
          if (me.left) return; // the same link was pasted again meanwhile
          if (me.n < L.shown) {
            leave();
            const late = 'An earlier picture finished loading after a newer one, so it was left out. Paste it again if you need it.';
            setLoadError(late);
            if (done) done(false, late);
            return;
          }
          L.shown = me.n;
        }
        leave();
        const result = takeImage(img, dataUri, fileBlob, srcObj, remote, force);
        // a teammate's picture: done once the module has read it (the card stops saying UPDATING)
        told(result);
        // several links in one paste: the next one, for a module that takes several pictures
        const more = (!remote && srcObj.more) || [];
        if (more.length && multiple) latest.current.loadFromSource({ type: 'url', url: more[0], more: more.slice(1) });
        else if (more.length) setBoardNote(`${more.length + 1} picture links pasted: only the first was used.`);
      },
      (msg) => {
        leave();
        setLoadError(msg, srcObj.type === 'url' && !isMessageLink(srcObj.url) ? srcObj : null);
        if (done) done(false, msg);
      }
    );
    me.drop = () => { cancel(); leave(); if (done) done(false, ''); };
  };

  // a slow download says so after a few seconds
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (loading !== 'url') return undefined;
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, [loading]);

  const giveText = (dt) => {
    if (!onText || !dt) return;
    const t = discordPlain(textBesidePicture(dt)).trim();
    if (t) { try { onText(t); } catch (e) { console.error('Reading the words beside the picture failed', e); } }
  };

  const handleDataTransfer = (dt) => {
    if (!dt) return;
    giveText(dt);
    if (multiple && onFiles && dt.files && dt.files.length) {
      takeFiles(dt.files);
      return;
    }
    const src = extractImageSource(dt);
    if (src) loadFromSource(src);
    else setLoadError('There was no picture in that drop. Copy the picture in Discord and press Ctrl+V instead.');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDrag(false);
    handleDataTransfer(e.dataTransfer);
  };

  const handlePaste = (e) => {
    const cd = e.clipboardData;
    if (!cd) return;

    if (multiple && onFiles && cd.items) {
      const files = [];
      for (const it of cd.items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        takeFiles(files);
        return;
      }
    }

    const src = extractImageFromPaste(cd);
    if (src) {
      e.preventDefault();
      giveText(cd);
      loadFromSource(src);
    }
  };

  // A screenshot (file or image link) dropped on this copy's box in a module group is loaded here
  const inst = useInstance();
  const injectNonce = inst && inst.inject ? inst.inject.nonce : 0;
  useEffect(() => {
    if (!injectNonce) return;
    const src = inst.inject.src || (inst.inject.file ? { type: 'file', file: inst.inject.file } : null);
    if (inst.inject.text && onText) { try { onText(inst.inject.text); } catch (e) { console.error(e); } }
    if (!src) return;
    if (src.type === 'file' && multiple && onFiles) takeFiles([src.file]);
    else loadFromSource(src);
  }, [injectNonce]);

  // a whole-bomb picture dropped anywhere: this card's part of it, cut out (level/boardDrop.js)
  const [where, setWhere] = useState({ module: '', index: 0 });
  useEffect(() => { setWhere(whereAmI()); }, [inst && inst.index]);
  // (the whole board, for a module that reads it whole, skips the picture check: it is a board)
  useBoardCard(onImage ? where.module : '', where.index, (c) => loadFromSource({ type: 'file', file: c.file, wait: Boolean(c.done) }, c.done || null, false, Boolean(c.whole || c.sure)));

  // The window listeners are registered once; they call the latest handlers through this ref
  // (re-registering on every render reset the drag counter mid-drag and made the highlight flicker).
  const latest = useRef({});
  // In a module group every card is visible: only the selected card takes Ctrl+V, and drops are
  // handled per card (the card you drop on), not window-wide.
  latest.current = { handleDataTransfer, loadFromSource, inst, giveText, setLoadError };

  // In a room: this box is one card's drop box (its module window + card number); the room's
  // pictures for it are loaded here, in order (room/roomCards.js)
  useEffect(() => {
    const zone = attachCardZone(
      containerRef.current,
      (src, done) => latest.current.loadFromSource(src, (ok) => done(ok), true),
      (who) => setRoomFrom(who),
      { shared: shareReading }
    );
    roomZone.current = zone;
    setRoomWhere(zone.where);
    return () => { zone.detach(); roomZone.current = null; };
  }, []);

  // Window-wide drag and drop & paste listeners
  // CRITICAL: Only process events if this specific dropzone is currently visible (not hidden in an inactive mission slot)
  useEffect(() => {
    let dragDepth = 0;

    const isVisible = () => {
      const el = containerRef.current;
      if (!el) return false;
      // If element or any ancestor is display: none, offsetParent is null
      if (el.offsetParent === null) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    // a drag that started on this page (selected text, a thumbnail) is not a new image
    const isDroppable = (dt) => {
      if (!dt) return false;
      const types = Array.from(dt.types || []);
      return types.includes('Files') || !isInternalDrag(dt);
    };

    const inGroup = () => Boolean(latest.current.inst && latest.current.inst.multi);
    const handleWindowDragEnter = (e) => {
      if (dragHasLink(e.dataTransfer)) warmImageHosts();
      if (!isVisible() || inGroup()) return;
      if (!isDroppable(e.dataTransfer)) return;
      e.preventDefault();
      dragDepth++;
      setIsDrag(true);
    };

    const handleWindowDragOver = (e) => {
      if (!isVisible() || inGroup()) return;
      if (!isDroppable(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = dropEffectFor(e.dataTransfer);
      }
      setIsDrag(true);
    };

    const handleWindowDragLeave = () => {
      if (!isVisible() || inGroup()) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        setIsDrag(false);
      }
    };

    const handleWindowDragEnd = () => {
      dragDepth = 0;
      setIsDrag(false);
    };

    const handleWindowDrop = (e) => {
      if (!isVisible() || inGroup()) return;
      // e.defaultPrevented: something on the page (a module card) already took this drop
      if (e.defaultPrevented || !isDroppable(e.dataTransfer)) {
        dragDepth = 0;
        setIsDrag(false);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      dragDepth = 0;
      setIsDrag(false);
      latest.current.handleDataTransfer(e.dataTransfer);
    };

    const handleWindowPaste = (e) => {
      if (!isVisible()) return;
      if (inGroup() && !latest.current.inst.selected) return;

      const active = document.activeElement;
      const cd = e.clipboardData;
      if (!cd) return;

      const src = extractImageFromPaste(cd);
      const inField = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') && active.type !== 'file';
      if (!src) {
        // nothing took it (a manual's text is taken before this) and nobody is typing: say so
        if (!inField && !e.defaultPrevented && !e.fromDiscord && !(active && active.isContentEditable)) latest.current.setLoadError('No picture or picture link in what you pasted. In Discord, right-click the picture → Copy Image or Copy Link.');
        return;
      }
      // The cursor is still in a text box (SERIAL, the timer, a number …): a picture never belongs there,
      // nor does a link to one. Any other link does (a room invite), and all of them in a dialog
      if (inField && src.type === 'url') {
        if (!src.lone || !(isPictureLink(src.url) || isMessageLink(src.url)) || active.closest('[role="dialog"], .report-note-input')) return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!inField) latest.current.giveText(cd);
      latest.current.loadFromSource(src);
    };

    // A manual pasted into a box instead of "in air" (airPaste.js): taken like a Ctrl+V with nothing
    // focused — by this card when it was pasted in this card, else by the selected card.
    const handleAirPaste = (e) => {
      const d = e.detail;
      if (!d || d.taken || !isVisible()) return;
      const inst = latest.current.inst;
      if (inGroup()) {
        if (d.card != null ? inst.index !== d.card : !inst.selected) return;
      }
      d.taken = true;
      e.stopImmediatePropagation();
      latest.current.loadFromSource(d.src, d.done);
    };

    // coming back to the page (from Discord) usually comes right before a Ctrl+V of a link
    const handleWindowFocus = () => { if (isVisible()) warmImageHosts(); };

    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('dragend', handleWindowDragEnd);
    window.addEventListener('drop', handleWindowDrop);
    window.addEventListener('paste', handleWindowPaste);
    window.addEventListener(AIR_PASTE_EVENT, handleAirPaste);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('dragend', handleWindowDragEnd);
      window.removeEventListener('drop', handleWindowDrop);
      window.removeEventListener('paste', handleWindowPaste);
      window.removeEventListener(AIR_PASTE_EVENT, handleAirPaste);
    };
  }, []);

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        style={{ display: 'none' }}
        accept="image/*"
        multiple={multiple}
        onChange={handleFileChange}
      />
      <div
        ref={containerRef}
        className={`dropzone ${isDrag ? 'drag' : ''} ${loading ? 'loading' : ''} ${inst && inst.multi ? 'compact' : ''}`}
        tabIndex={0}
        role="button"
        aria-label="Upload or paste image"
        onClick={() => {
          fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && fileInputRef.current) {
            e.preventDefault();
            fileInputRef.current.click();
          }
        }}
        onDrop={handleDrop}
      >
        <div className="dz-icon">{loading ? '⏳' : icon}</div>
        <div className="dz-title">{loading === 'url' ? (slow ? 'Still downloading… it’s slow to answer' : 'Downloading image…') : loading ? 'Processing image…' : touch ? phoneTitle(title) : title}</div>
        {touch && !loading && <div className="dz-touch">long-press the box → <b>Paste</b> · or tap here to pick a saved picture</div>}
        {loadError && (
          <div className="dz-error" role="alert">
            {loadError}
            {again && <>{' '}<button type="button" className="dz-anyway" onClick={(e) => { e.stopPropagation(); loadFromSource(again); }}>TRY AGAIN</button></>}
          </div>
        )}
        {refused && (
          <div className="dz-error" onClick={(e) => e.stopPropagation()}>
            That’s a <b>{refused.names.join(' / ').toUpperCase()}</b> picture, not {moduleTitle(where.module).toUpperCase()} — nothing was read.{' '}
            <button type="button" className="dz-anyway" onClick={(e) => { e.stopPropagation(); const { args: a, file } = refused; setRefused(null); if (file) takeFiles([file], false, true); else takeImage(a[0], a[1], a[2], a[3], false, true); }}>READ IT ANYWAY</button>
          </div>
        )}
        {boardNote && <div className="dz-board-note">{boardNote}</div>}
        {roomFrom && <div className="dz-room-from">👥 FROM {nameOf(roomFrom).toUpperCase()}</div>}
        {roomPics.length > 0 && (
          <div className="dz-room-pics" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            {roomPics.map((p) => <RoomPicture key={p.id} entry={p} wait={Boolean(updating && updating.id === p.id)} />)}
          </div>
        )}
        <div className="dz-sub">
          {sub || (
            <>
              press <kbd>Ctrl</kbd>+<kbd>V</kbd> (or <kbd>⌘</kbd>+<kbd>V</kbd>) anywhere — drag &amp; drop or click to browse
            </>
          )}
        </div>
        <PasteBox onSource={loadFromSource} busy={loading} />
      </div>
    </>
  );
}
