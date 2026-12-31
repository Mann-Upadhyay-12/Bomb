// Picture links as people really paste them, and what to tell them when one doesn't load.
//
// Discord attachment links are signed: ?ex=<when it ends, hex seconds>&is=<issued>&hm=<signature>. They last
// about a day, but the file is gone at once when its message is deleted, or edited to another picture (the
// game's bot does that all the time) — the person who copied it still sees the picture, because their Discord
// keeps a saved copy. Discord answers 404 "This content is no longer available" to both, without the header
// that lets a page read the answer, so fetch() only says "failed". linkProblem() works out which it was.

const LINK_RE = /https?:\/\/[^\s<>"'`]+/gi;
const BARE_RE = /(^|[\s<|(])((?:cdn\.discordapp\.com|media\.discordapp\.net)\/[^\s<>"'`]+)/gi;
const DISCORD_FILES = /^https?:\/\/(cdn\.discordapp\.com|media\.discordapp\.net|images-ext-\d+\.discordapp\.net)\//i;
const ATTACHMENT = /^https?:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/(ephemeral-)?attachments\//i;

/** A link to a Discord MESSAGE, not to the picture in it. */
export const isMessageLink = (url) => /^https?:\/\/([\w-]+\.)?discord(app)?\.com\/channels\//i.test(String(url || ''));

/** Surely a picture: a file on Discord, or an address that ends like one. */
export const isPictureLink = (url) => DISCORD_FILES.test(String(url || '')) || /^https?:\/\/[^?#]+\.(png|jpe?g|gif|webp|avif|bmp)([?#]|$)/i.test(String(url || ''));

// what Discord's markup or a sentence leaves stuck to the end of a link
function tidy(link) {
  let l = link.replace(/&amp;/g, '&');
  for (;;) {
    const cut = l.replace(/(\|\||\*\*|[\],.;:!])$/, '');
    const cut2 = /\)$/.test(cut) && (cut.match(/\(/g) || []).length < (cut.match(/\)/g) || []).length ? cut.slice(0, -1) : cut;
    if (cut2 === l) return l;
    l = cut2;
  }
}

/**
 * The picture links in pasted text → { url, more: [the other ones], lone } or null.
 * lone: the text is nothing but links (any link counts then, a message link too). Among other words only
 * links that are surely pictures count, so a manual's text with some link in it stays text.
 */
export function linkInText(text) {
  const t = String(text || '').trim().replace(BARE_RE, '$1https://$2');
  const found = [...t.matchAll(LINK_RE)].map((m) => tidy(m[0]));
  if (!found.length) return null;
  const lone = !t.replace(LINK_RE, '').replace(/[\s<>|()*_~`"'[\]\-]/g, '');
  const pics = found.filter(isPictureLink);
  const use = [...new Set(pics.length ? pics : lone ? found : [])];
  return use.length ? { url: use[0], more: use.slice(1), lone } : null;
}

/** When a Discord link stops working (ms), or null. */
export function linkExpiry(url) {
  const m = /[?&]ex=([0-9a-f]{6,10})(?=&|$)/i.exec(String(url || ''));
  return m ? parseInt(m[1], 16) * 1000 : null;
}

const agoText = (ms) => {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} hour${h === 1 ? '' : 's'} ago` : `${Math.round(h / 24)} days ago`;
};

export const MESSAGE_LINK_HELP = (touch) => `That’s a link to the message, not to the picture. ${touch ? 'Open the picture, long-press it → Copy Link' : 'Right-click the picture itself → Copy Link, or Copy Image'}.`;
// The picture itself instead of its link: Discord still shows its saved copy (Copy Image makes a GIF a still)
const HAND_OVER = (touch, url = '') => (touch ? 'Still see it in Discord? Save it, then tap here to pick it.'
  : /\.gif([?#]|$)/i.test(url) ? 'Still see it in Discord? Right-click it → Save Image, then drop the file here.'
  : 'Still see it in Discord? Right-click it → Copy Image, then paste.');

// can this browser reach Discord's pictures at all? A small public one that always answers.
async function discordAnswers() {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 5000);
  try {
    return (await fetch('https://cdn.discordapp.com/embed/avatars/0.png', { method: 'HEAD', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal })).ok;
  } catch (e) { return false; } finally { clearTimeout(timer); }
}

/** Why a link didn't load, in words for the player. `why`: 'timeout', 'page' (it loaded, but isn't a picture) or ''. */
export async function linkProblem(url, { why = '', touch = false, now = Date.now(), reach = discordAnswers } = {}) {
  if (isMessageLink(url)) return MESSAGE_LINK_HELP(touch);
  if (why === 'page') return `That link is not a picture. ${touch ? 'Long-press the picture itself → Copy Link.' : 'Right-click the picture itself → Copy Image, then paste.'}`;
  if (DISCORD_FILES.test(url)) {
    const end = linkExpiry(url);
    if (end != null && end < now) return `This Discord link expired ${agoText(now - end)}. ${HAND_OVER(touch, url)}`;
    if (!(await reach())) return 'Can’t reach Discord’s pictures from here (connection, VPN or ad blocker). Paste the picture itself instead of a link.';
    if (why === 'timeout') return 'Discord took too long to send the picture. Try again, or paste the picture itself.';
    if (ATTACHMENT.test(url) && (end == null || !/[?&]hm=/i.test(url))) return 'Part of that Discord link is missing. Copy the whole link again.';
    return `Discord no longer has this picture: its message was probably edited or deleted. ${HAND_OVER(touch, url)}`;
  }
  let host = 'that site';
  try { host = new URL(url).hostname; } catch (e) { /* not a real address */ }
  if (why === 'timeout') return `${host} took too long to send the picture. Try again, or paste the picture itself.`;
  return `Couldn’t load a picture from ${host}. ${touch ? 'Save the picture, then tap here to pick it.' : 'Right-click the picture → Copy Image, then paste.'}`;
}
