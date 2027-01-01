// Visitor counts and page speed (Vercel → Analytics and Speed Insights). Only on the website: its unlock step sets
// __BB_SITE__ (scripts/lock-site.mjs); a saved copy, a local build and the dev server send nothing.
import { inject, pageview } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

// All games share one address (#play=…), so each is counted as a page of its own; '/' is the chooser
const pathOf = (game) => '/' + (game || '');

// Both scripts send the whole address. What follows the # stays here: a room link has the room's code in it.
export const withoutHash = (event, path) => {
  const u = new URL(event.url);
  return { ...event, url: u.origin + (path || u.pathname) };
};

let started = false;
/** A game (or the chooser: null) is on the screen. */
export function countGame(game) {
  if (typeof window === 'undefined' || !window.__BB_SITE__) return;
  const path = pathOf(game);
  if (!started) {
    started = true;
    inject({ mode: 'production', disableAutoTrack: true, beforeSend: (e) => withoutHash(e) });
    injectSpeedInsights({ beforeSend: (e) => withoutHash(e, path) }); // speed is that of the page that was opened
  }
  pageview({ path, route: path });
}
