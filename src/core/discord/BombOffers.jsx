import React from 'react';
import { KNOWN_MODULE_NAMES } from '../sectionsData.js';
import { fmtClock } from '../bombClock.js';
import { useOffers, pickOffer, dropOffers } from './discordBridge.js';
import { bestPick, workOf } from './bestPick.js';

/**
 * The bombs Discord offers ("Choose a Bomb"), read from its picture by the userscript. Tapping one opens its
 * level and puts its time in the timer; choosing it in Discord does the same. The timer starts by itself
 * when the bomb goes live, and this goes away.
 */
export function BombOffers() {
  const { list, chosen } = useOffers();
  if (!list.length) return null;
  const { best, easiest } = bestPick(list);
  return (
    <section className="bomb-offers" aria-label="Bombs to choose from">
      <div className="bomb-offers-head">
        <span className="search-config-label">{chosen ? `${chosen.toUpperCase()} — THE TIMER STARTS WITH THE BOMB` : 'WHICH BOMB WILL YOU TAKE?'}</span>
        <button type="button" className="bg-btn" onClick={dropOffers} aria-label="Hide the bombs">✕</button>
      </div>
      <div className="bomb-offers-list">
        {list.map((o, i) => (
          <button key={`${o.name}-${i}`} type="button" className={`bomb-offer ${o.name && o.name === chosen ? 'on' : ''}`}
            aria-pressed={Boolean(o.name && o.name === chosen)} disabled={!o.name} onClick={() => pickOffer(o.name)}>
            <span className="bomb-offer-top"><b>{o.name || `Bomb ${i + 1}`}</b>{(o === best || o === easiest) && <span className="bomb-offer-tag">{o === best ? 'BEST PICK' : 'EASIEST'}</span>}<span className="bomb-offer-time">{fmtClock(o.sec)}</span></span>
            <span className="bomb-offer-pay" title="The time is our estimate for these modules with the answers from here, manuals included">
              {o.mora ? <><b>{o.mora.toLocaleString('en-US')} Mora</b> · </> : ''}about {fmtClock(workOf(o.modules))} of work
            </span>
            <span className="bomb-offer-mods">
              {o.modules.map((n, j) => {
                const ok = KNOWN_MODULE_NAMES[n] && KNOWN_MODULE_NAMES[n].isImplemented;
                return <span key={j} className={ok ? '' : 'none'} title={ok ? undefined : 'No solver: the Defuser handles it alone'}>{n}</span>;
              })}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
