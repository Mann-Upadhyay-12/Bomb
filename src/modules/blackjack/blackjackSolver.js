// Blackjack: hit or stand. The helper sees the player's cards, the defuser sees the dealer's up card.
// No manual text yet, so this is standard blackjack basic strategy with only HIT / STAND (no double,
// split or surrender), counting an ace as 11 while that doesn't bust the hand.

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const rankValue = r => (r === 'A' ? 11 : ['10', 'J', 'Q', 'K'].includes(r) ? 10 : Number(r));

/** Total of a hand; soft = an ace is counted as 11. */
export function handTotal(ranks) {
  let t = 0, aces = 0;
  for (const r of ranks) {
    if (r === 'A') { aces++; t += 1; } else t += rankValue(r);
  }
  const soft = aces > 0 && t + 10 <= 21;
  return { total: soft ? t + 10 : t, soft };
}

const dealerName = d => (d === 11 ? 'A' : String(d));

/** STAND or HIT for a total against the dealer's up-card value (2–11), with the reason. */
function decide(total, soft, d) {
  if (total >= 21) return { action: 'STAND', why: total === 21 ? '21 — stand' : '' };
  if (soft) {
    if (total >= 19) return { action: 'STAND', why: `soft ${total}: always stand` };
    if (total === 18) return d <= 8
      ? { action: 'STAND', why: 'soft 18: stand against 2–8' }
      : { action: 'HIT', why: 'soft 18: hit against 9, 10, A' };
    return { action: 'HIT', why: `soft ${total}: always hit (an ace can't make you bust)` };
  }
  if (total >= 17) return { action: 'STAND', why: `${total}: always stand` };
  if (total <= 11) return { action: 'HIT', why: `${total}: always hit (no card can make you bust)` };
  if (total === 12) return d >= 4 && d <= 6
    ? { action: 'STAND', why: '12: stand against 4–6 (the dealer is likely to bust)' }
    : { action: 'HIT', why: '12: hit against 2, 3 and 7–A' };
  return d <= 6
    ? { action: 'STAND', why: `${total}: stand against 2–6 (the dealer is likely to bust)` }
    : { action: 'HIT', why: `${total}: hit against 7–A` };
}

// ── The House draws to more than 17 (strikes) ────────────────────────────────────────────────────
// Basic strategy is for a House that stands at 17, so for 18 and 19 hit and stand are both worked out:
// every rank equally likely each time (win = 1, push = 0, lose = -1), an ace as 11 while it doesn't bust.
const DRAWS = RANKS.map(rankValue);
const plus = (total, soft, v) => {
  if (v === 11) { v = 1; if (!soft && total + 11 <= 21) return { total: total + 11, soft: true }; }
  const t = total + v;
  return soft && t > 21 ? { total: t - 10, soft: false } : { total: t, soft };
};
const houseCache = new Map();
/** The House's final totals from an up card: { 18: chance, …, 21: chance, bust: chance }. */
export function houseEnds(up, stands) {
  const key = `${up}|${stands}`;
  if (houseCache.has(key)) return houseCache.get(key);
  const out = { bust: 0 };
  const draw = (h, p) => {
    for (const v of DRAWS) {
      const n = plus(h.total, h.soft, v), q = p / DRAWS.length;
      if (n.total > 21) out.bust += q;
      else if (n.total >= stands) out[n.total] = (out[n.total] || 0) + q;
      else draw(n, q);
    }
  };
  draw({ total: up, soft: up === 11 }, 1);
  houseCache.set(key, out);
  return out;
}
const valueCache = new Map();
/** What standing and hitting are worth on average (-1 … 1), playing on as well as possible after a hit. */
export function handValues(total, soft, d, stands) {
  const key = `${total}|${soft}|${d}|${stands}`;
  if (valueCache.has(key)) return valueCache.get(key);
  const ends = houseEnds(d, stands);
  let stand = ends.bust;
  for (let t = stands; t <= 21; t++) stand += (ends[t] || 0) * Math.sign(total - t);
  let hit = 0;
  for (const v of DRAWS) {
    const n = plus(total, soft, v);
    if (n.total > 21) { hit -= 1; continue; }
    const after = n.total === 21 ? { stand: handValues(21, false, d, stands).stand, hit: -1 } : handValues(n.total, n.soft, d, stands);
    hit += Math.max(after.stand, after.hit);
  }
  const res = { stand, hit: total === 21 ? -1 : hit / DRAWS.length };
  valueCache.set(key, res);
  return res;
}
function decideFor(total, soft, d, stands) {
  if (stands === 17 || total >= 21) return decide(total, soft, d);
  const v = handValues(total, soft, d, stands);
  const action = v.hit > v.stand ? 'HIT' : 'STAND';
  return { action, why: `${soft ? 'soft ' : ''}${total} against ${dealerName(d)}: ${action === 'HIT' ? 'hitting' : 'standing'} does better when the House draws to ${stands}` };
}

/**
 * player: ranks; dealer: rank | null.
 * stands: the total the House draws to (17; 18 and 19 after a strike or two).
 * → null (no cards) | { action: 'HIT'|'STAND'|null, total, soft, bust, why, needsDealer, ifLow, ifHigh }
 */
export function bjAdvice(player, dealer, stands = 17) {
  if (!player || !player.length) return null;
  const { total, soft } = handTotal(player);
  if (total > 21) return { action: null, total, soft, bust: true, why: `${total} — bust` };
  if (dealer) {
    const d = rankValue(dealer);
    return { ...decideFor(total, soft, d, stands), total, soft, bust: false, dealer: dealerName(d) };
  }
  // no dealer card yet: answer only if every dealer card gives the same answer
  const all = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(d => decideFor(total, soft, d, stands));
  if (all.every(a => a.action === all[0].action)) return { ...all[0], ...(stands !== 17 && total < 21 ? { why: `${soft ? 'soft ' : ''}${total}: ${all[0].action === 'HIT' ? 'hit' : 'stand'} against any card when the House draws to ${stands}` } : {}), total, soft, bust: false };
  return { action: null, total, soft, bust: false, needsDealer: true, why: 'depends on the dealer’s card' };
}

/** Chance the next card busts the hand (each rank equally likely). */
export function bustChance(player) {
  if (!player || !player.length) return 0;
  return RANKS.filter(r => handTotal([...player, r]).total > 21).length / RANKS.length;
}

/** The hit/stand table (rows: hard 12–16, soft 17–18) for the working panel. */
export const TABLE_DEALERS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export function tableRows(stands = 17) {
  // from … to: the totals a row stands for (every total in it has the same answers)
  const row = (label, soft, from, to, total = to) => ({ label, soft, from, to, total });
  const hard = (t) => row(String(t), false, t, t);
  const rows = stands === 17
    ? [row('≤ 11', false, 2, 11), ...[12, 13, 14, 15, 16].map(hard), row('17+', false, 17, 21, 17),
      row('soft ≤ 17', true, 12, 17), row('soft 18', true, 18, 18), row('soft 19+', true, 19, 21, 19)]
    : [row('≤ 11', false, 2, 11), ...[12, 13, 14, 15, 16, 17, 18, 19].map(hard), row('20+', false, 20, 21, 20),
      row('soft ≤ 17', true, 12, 17), row('soft 18', true, 18, 18), row('soft 19', true, 19, 19), row('soft 20+', true, 20, 21, 20)];
  return rows.map(r => ({ ...r, cells: TABLE_DEALERS.map(d => decideFor(r.total, r.soft, d, stands).action) }));
}
