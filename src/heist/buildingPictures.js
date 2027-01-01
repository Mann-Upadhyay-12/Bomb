// Which building pictures belong together. The heist posts two of them in one message (heist-maps-0 and heist-maps-1,
// three buildings each), so there are six buildings to choose from.
const DISCORD_EPOCH = 1420070400000;
const ONE_MESSAGE_MS = 10 * 1000;      // both pictures of a message are uploaded within a second
const PASTED_APART_MS = 5 * 60 * 1000; // pictures pasted without their Discord link only say when they were pasted

/** What a picture's name or link (and the extension's id) say about it: { page: 0, 1 … or null, posted: ms or 0 }. */
export function pictureSource(names, id = '') {
  const text = names.filter(Boolean).map(s => String(s).slice(0, 500)).join(' ');
  const page = text.match(/heist-maps-(\d+)/i);
  const link = text.match(/\/attachments\/\d+\/(\d{15,20})\//);
  const attachment = /^\d{15,20}$/.test(id) ? id : link ? link[1] : '';
  return {
    page: page ? Number(page[1]) : null,
    posted: attachment ? Number(BigInt(attachment) >> 22n) + DISCORD_EPOCH : 0
  };
}

const sameBuildings = (a, b) => a.length === b.length && a.every((x, i) =>
  ['name', 'floors', 'guards', 'wealth', 'minutes', 'difficulty'].every(k => x[k] === b[i][k]));

function sameHeist(a, b, started) {
  if (a.page !== null && a.page === b.page) return false;
  if (a.posted && b.posted) return Math.abs(a.posted - b.posted) < ONE_MESSAGE_MS;
  return !started && Math.abs(a.read - b.read) < PASTED_APART_MS;
}

/**
 * The heist's pictures with this one added: the second picture of a message joins the first, any other starts over.
 * A picture: { buildings, page, posted, read }. started: this heist's map already has screenshots.
 */
export function addPicture(pictures, next, started = false) {
  if (pictures.some(p => sameBuildings(p.buildings, next.buildings))) return pictures;
  if (pictures.length !== 1 || !sameHeist(pictures[0], next, started)) return [next];
  const [first] = pictures;
  return first.page !== null && next.page !== null && next.page < first.page ? [next, first] : [first, next];
}
