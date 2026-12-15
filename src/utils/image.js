// Image source extraction and async loading utilities

// A dropped or pasted Discord link has to open a connection to Discord's CDN before the download
// starts (DNS + TCP + TLS + first response: ~0.7 s median on a slow line, measured). Sending a tiny
// request while the drag is still in the air, or when the page gets focus just before a Ctrl+V,
// leaves a warm connection for the real fetch: ~0.25 s median. A <link rel=preconnect> did not
// help in the same test, so this is a real HEAD request (no-cors, no cookies, nothing read back).
// Each one asks for a tiny public file that answers 200: the bare host roots answer 403, which the
// browser console showed as two red "403" errors on every drag (only the warm-up — the image
// fetch itself was fine). Expired / broken image links answer 404, not 403.
const IMAGE_HOSTS = ['https://cdn.discordapp.com/embed/avatars/0.png', 'https://media.discordapp.net/robots.txt'];
let warmedAt = -Infinity;
export function warmImageHosts() {
  if (typeof fetch !== 'function') return;
  const now = Date.now();
  if (now - warmedAt < 20000) return; // an open connection stays usable for a while
  warmedAt = now;
  for (const url of IMAGE_HOSTS) {
    fetch(url, { method: 'HEAD', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).catch(() => {});
  }
}
// Drags that START on this page (selected text, a thumbnail) carry this extra type, so a drop
// handler can tell them from a screenshot or link dragged in from Discord — per drag, from the
// drag's own data. It used to be a page-wide "a drag started here" flag, set on dragstart and
// cleared on dragend; when the dragged element was redrawn mid-drag its dragend never reached the
// window, the flag stayed on, and every link dropped afterwards was refused until a reload.
export const INTERNAL_DRAG_TYPE = 'application/x-bombvision-internal';
let tagging = false;
function tagInternalDrags() {
  if (tagging || typeof document === 'undefined') return;
  tagging = true;
  document.addEventListener('dragstart', (e) => {
    try { if (e.dataTransfer) e.dataTransfer.setData(INTERNAL_DRAG_TYPE, '1'); } catch (_) { /* read-only: ignore */ }
  }, true);
}
tagInternalDrags();
/** The drag started on this page (not a new image from outside). */
export const isInternalDrag = dt => Array.from((dt && dt.types) || []).includes(INTERNAL_DRAG_TYPE);

/** The drop effect to answer a drag with (dragover): copy when the drag's source allows it, else what
 *  it does allow. Answering "copy" to a source that only allows a link makes the browser refuse the
 *  drop (the picture box never got it). */
export function dropEffectFor(dt) {
  const a = String((dt && dt.effectAllowed) || '').toLowerCase();
  // only a source that allows a link or a move and not a copy gets anything but "copy" (as before)
  if (a.includes('copy') || !/link|move/.test(a)) return 'copy';
  return a.includes('link') ? 'link' : 'move';
}

// A drag that carries a link (not a file from disk) is about to need the network.
export const dragHasLink = dt => {
  const types = Array.from((dt && dt.types) || []);
  return !types.includes('Files') && !types.includes(INTERNAL_DRAG_TYPE) && types.some(t => t === 'text/uri-list' || t === 'text/html' || t === 'text/plain');
};

// fetch with a time limit: a stalled download must not leave "Downloading image…" up forever
async function fetchImageBlob(url, ms = 15000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  } finally { clearTimeout(timer); }
}

export function extractImageSource(dt) {
  if (!dt) return null;
  // 1. Local file or blob
  if (dt.files && dt.files.length > 0) {
    for (const f of dt.files) {
      if (!f.type || f.type.startsWith('image/')) return { type: 'file', file: f };
    }
    return { type: 'file', file: dt.files[0] };
  }
  if (dt.items && dt.items.length > 0) {
    for (const it of dt.items) {
      if (it.kind === 'file') {
        const f = it.getAsFile();
        if (f) return { type: 'file', file: f };
      }
    }
  }
  // 2. URL from uri-list or text
  const uriList = dt.getData('text/uri-list');
  if (uriList) {
    const urls = uriList.split(/[\r\n]+/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    if (urls.length > 0) return { type: 'url', url: urls[0] };
  }
  const text = dt.getData('text/plain') || dt.getData('text');
  if (text) {
    const trimmed = text.trim();
    if (/^https?:\/\//i.test(trimmed)) return { type: 'url', url: trimmed };
  }
  // 3. HTML img tag or link
  const html = dt.getData('text/html');
  if (html) {
    const pic = pictureInHtml(html);
    if (pic) return { type: 'url', url: pic };
    const aMatch = html.match(/<a[^>]+href=["']([^"']+)["']/i);
    if (aMatch && aMatch[1] && /^https?:\/\//i.test(aMatch[1])) return { type: 'url', url: aMatch[1] };
  }
  return null;
}

/**
 * The words that came WITH a picture in one paste or drop (a Discord message selected with its image:
 * "Stage 1/3 … Key Signature: B♭ Major." + the staff). '' when there are none, or the text is only the
 * picture's link. Discord's markdown is not taken off here (discordText.js does that).
 */
export function textBesidePicture(dt) {
  if (!dt || typeof dt.getData !== 'function') return '';
  let text = '';
  try { text = dt.getData('text/plain') || dt.getData('text') || ''; } catch (e) { return ''; }
  text = String(text).trim();
  if (!text && dt.getData) {
    // only HTML (some browsers): its words, without the tags
    let html = '';
    try { html = dt.getData('text/html') || ''; } catch (e) { html = ''; }
    text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').trim();
  }
  if (!text || /^https?:\/\/\S+$/i.test(text)) return '';
  return text.slice(0, 4000);
}

export function extractImageFromPaste(cd) {
  if (!cd) return null;
  if (cd.items) {
    for (const item of cd.items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) return { type: 'file', file: blob };
      }
    }
  }
  if (cd.files && cd.files.length > 0) return { type: 'file', file: cd.files[0] };
  const text = cd.getData('text/plain') || cd.getData('text');
  if (text) {
    const trimmed = text.trim();
    if (/^https?:\/\//i.test(trimmed)) return { type: 'url', url: trimmed };
  }
  // a Discord message copied with its picture (words + image): the picture is an <img> in the HTML
  const url = pictureInHtml(cd.getData('text/html'));
  return url ? { type: 'url', url } : null;
}

/** The picture in copied / dragged HTML: an attachment first, never an emoji or an avatar. */
export function pictureInHtml(html) {
  if (!html) return '';
  const srcs = [...String(html).matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map(m => m[1].replace(/&amp;/g, '&'))
    .filter(u => /^(https?:|data:image\/)/i.test(u) && !/\/emojis?\/|twemoji|\/avatars\/|\/icons\//i.test(u));
  return srcs.find(u => /\/attachments\//i.test(u)) || srcs[0] || '';
}

export function loadImageSource(srcObj, onLoaded, onError) {
  if (!srcObj) return;
  const hint = typeof document !== 'undefined' ? document.getElementById('hint') : null;

  if (srcObj.type === 'file') {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => onLoaded(img, ev.target.result, srcObj.file);
      img.onerror = () => {
        const msg = "That file doesn't look like a readable image.";
        if (hint) hint.textContent = msg;
        if (onError) onError(msg);
      };
      img.src = ev.target.result;
    };
    reader.onerror = () => {
      const msg = "Could not read image file.";
      if (hint) hint.textContent = msg;
      if (onError) onError(msg);
    };
    reader.readAsDataURL(srcObj.file);
  } else if (srcObj.type === 'url') {
    if (hint) hint.textContent = 'Fetching image from URL…';
    fetchImageBlob(srcObj.url)
      .then(blob => {
        const reader = new FileReader();
        reader.onload = ev => {
          const img = new Image();
          img.onload = () => {
            if (hint) hint.textContent = '';
            onLoaded(img, ev.target.result, blob);
          };
          img.onerror = () => {
            const msg = "Could not parse image from URL.";
            if (hint) hint.textContent = msg;
            if (onError) onError(msg);
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        // Fallback: crossOrigin anonymous Image loading
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (hint) hint.textContent = '';
          onLoaded(img, srcObj.url, null);
        };
        img.onerror = () => {
          const msg = '⚠️ Could not load image from URL (blocked by CORS or link expired). Tip: In Discord, right-click image → Copy Image → Ctrl+V here.';
          if (hint) hint.textContent = msg;
          if (onError) onError(msg);
        };
        img.src = srcObj.url;
      });
  }
}
