// Copying an answer while the player is in Discord. A page may only use the clipboard while it has the
// focus; the userscript may always, so an answer to a picture it brought is copied by it
// (discordBridge.js sets `send`, and says whether the copy is its business).
let send = null;
export function setCopyOut(fn) { send = fn; }

/** → true when the userscript copies this text. */
export function copyInDiscord(text) {
  if (!send || (typeof document !== 'undefined' && document.hasFocus())) return false;
  return send(text);
}
