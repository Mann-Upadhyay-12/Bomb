// the version the browser has loaded (not the one on disk), so a refresh that didn't take is visible
document.getElementById('version').textContent = 'v' + browser.runtime.getManifest().version;

const power = document.getElementById('power');
const box = document.getElementById('blackout');
let enabled = true;
const show = () => { power.textContent = enabled ? 'ON — click to switch off' : 'OFF — click to switch on'; };
browser.storage.local.get(['enabled', 'blackout']).then(v => { enabled = v.enabled !== false; box.checked = !!v.blackout; show(); });
power.addEventListener('click', () => { enabled = !enabled; show(); browser.storage.local.set({ enabled }); });
box.addEventListener('change', () => browser.storage.local.set({ blackout: box.checked }));

const openLink = document.getElementById('openApp');
if (openLink) {
  openLink.addEventListener('click', async (e) => {
    e.preventDefault();
    const url = 'https://bomb-tan-one.vercel.app/#play=heist';
    try {
      const tabs = await browser.tabs.query({ url: ['https://bomb-tan-one.vercel.app/*', 'http://localhost/*'] });
      if (tabs.length > 0) {
        await browser.tabs.update(tabs[0].id, { active: true, url });
        if (tabs[0].windowId) await browser.windows.update(tabs[0].windowId, { focused: true });
        window.close();
        return;
      }
    } catch (_) {}
    browser.tabs.create({ url, active: true });
    window.close();
  });
}

// Run log (background.js addLog): every Discord image handled, why it was or wasn't copied, and the
// picture for the ones that weren't. "Save log" downloads it as a .json file to send along with a bug.
const logInfo = document.getElementById('logInfo');
const showLog = async () => {
  const { log = [], skipped = [] } = await browser.storage.local.get(['log', 'skipped']);
  const missed = log.filter(e => !e.copied).length;
  logInfo.textContent = (log.length ? `Log: ${log.length} runs, ${missed} not copied` : 'Log: no puzzles handled yet')
    + (skipped.length ? ` · ${skipped.length} skipped (last: ${skipped[skipped.length - 1].name}, ${skipped[skipped.length - 1].why})` : '');
};
showLog();
document.getElementById('saveLog').addEventListener('click', () => {
  browser.runtime.sendMessage({ type: 'save-log' })
    .then(r => { if (!r || !r.ok) throw new Error((r && r.error) || 'no answer'); logInfo.textContent = 'Saved to your Downloads folder'; })
    .catch(e => { logInfo.textContent = 'Save failed: ' + e.message; });
});
document.getElementById('clearLog').addEventListener('click', async () => {
  await browser.storage.local.set({ log: [], skipped: [] });
  showLog();
});
