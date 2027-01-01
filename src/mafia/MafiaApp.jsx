import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SwitchGameLink } from '../core/GameChooser.jsx';
import { FACTIONS, ROLE, parseRich, rolesOf, searchRoles } from './roles.js';
import { GUIDES } from './guides.js';
import { TOS, TOS_LICENCE, TOS_WIKI } from './tos.js';
import { hrefOf, readPlace } from './place.js';

// The Mafia wiki: what every role does and how to win with and against it. It only explains (no solver, no
// notes about a running game). Every page has an address of its own, so a role can be linked in the chat:
//   #play=mafia · #play=mafia&role=medusa · #play=mafia&page=coven

const FACTION_NAME = Object.fromEntries(FACTIONS.map((f) => [f.id, f.name]));

function RoleLink({ id, children }) {
  return <a className={`mf-role f-${ROLE[id].faction}`} href={hrefOf({ role: id })}>{children || ROLE[id].name}</a>;
}

/** Text with its [[role]] links and **bold**. */
function Rich({ t }) {
  const draw = (parts) => parts.map((x, i) => {
    if (typeof x === 'string') return x;
    if (x.bold) return <b key={i}>{draw(x.bold)}</b>;
    return <RoleLink key={i} id={x.role}>{x.text}</RoleLink>;
  });
  return draw(parseRich(t));
}

const Bullets = ({ items }) => <ul className="mf-list">{items.map((t, i) => <li key={i}><Rich t={t} /></li>)}</ul>;

const Steps = ({ items }) => (
  <dl className="mf-steps">
    {items.map(([label, text]) => <div key={label}><dt>{label}</dt><dd><Rich t={text} /></dd></div>)}
  </dl>
);

/** A table that becomes one block per row on phones (each cell then shows its column's name). */
const Table = ({ head, rows }) => (
  <table className="mf-table">
    <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>
      {rows.map((r, i) => (
        <tr key={i}>{r.map((c, j) => (j === 0
          ? <th key={j} scope="row"><Rich t={c} /></th>
          : <td key={j} data-label={head[j]}><Rich t={c} /></td>))}</tr>
      ))}
    </tbody>
  </table>
);

/** Attack against defense: defense is yes or no, and only Unstoppable attacks go through it. */
const StrengthGrid = () => (
  <table className="mf-grid">
    <thead><tr><th scope="col">Attack</th><th scope="col">No defense</th><th scope="col">Any defense</th></tr></thead>
    <tbody>
      <tr><th scope="row">Basic or Powerful</th><td className="dies">dies</td><td className="lives">lives</td></tr>
      <tr><th scope="row">Unstoppable</th><td className="dies">dies</td><td className="dies">dies</td></tr>
    </tbody>
  </table>
);

function Section({ title, id, children }) {
  return <section className="mf-sec" id={id}><h2>{title}</h2>{children}</section>;
}

const RoleRows = ({ roles }) => (
  <ul className="mf-rows">
    {roles.map((r) => (
      <li key={r.id}>
        <a href={hrefOf({ role: r.id })}>
          <span className={`mf-row-name f-${r.faction}`}>{r.name}</span>
          <span className="mf-row-short">{r.short}</span>
        </a>
      </li>
    ))}
  </ul>
);

function Home() {
  return (
    <>
      <h1 tabIndex={-1}>Mafia roles, explained</h1>
      <p className="mf-lead">What each role really does, how to win with it, and how to beat it.</p>
      <div className="mf-start">
        <a href={hrefOf({ page: 'coven' })}><b>Confused by the Coven?</b><span>The Necronomicon explained once, and all six roles side by side.</span></a>
        <a href={hrefOf({ page: 'basics' })}><b>What is “Basic defense”?</b><span>The words the cards use: attack, defense, role block, visit.</span></a>
      </div>
      {FACTIONS.map((f) => (
        <section className="mf-sec" key={f.id}>
          <h2 className={`f-${f.id}`}>{f.name}</h2>
          <p className="mf-goal">{f.goal}</p>
          <RoleRows roles={rolesOf(f.id)} />
        </section>
      ))}
    </>
  );
}

function CopyLink() {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setSaid('LINK COPIED'); } catch { setSaid('COULDN’T COPY'); }
  };
  useEffect(() => {
    if (!said) return undefined;
    const t = setTimeout(() => setSaid(''), 1800);
    return () => clearTimeout(t);
  }, [said]);
  return <button type="button" className="reset-btn mf-copy" onClick={copy} aria-live="polite">{said || 'COPY LINK'}</button>;
}

const Out = ({ href, children }) => <a className="mf-link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/** What the Town of Salem 2 wiki adds: apart from our own text, because its rules aren't all ours. */
function FromTos({ id }) {
  const t = TOS[id];
  return (
    <Section title="From the Town of Salem 2 wiki">
      {t.tips && <Bullets items={t.tips} />}
      {t.open && (
        <>
          <p className="mf-note">Our card doesn’t say how this works. In Town of Salem 2 it goes like this, so it may be the same here:</p>
          <Bullets items={t.open} />
        </>
      )}
      <p className="mf-note">
        Another game with similar roles. Reworded from <Out href={TOS_WIKI + t.page}>{t.page.replace(/_/g, ' ')}</Out> on the Town of Salem Wiki, <Out href={TOS_LICENCE}>CC BY-SA 4.0</Out>.
      </p>
    </Section>
  );
}

function RolePage({ role: r }) {
  const others = rolesOf(r.faction).filter((x) => x !== r);
  return (
    <article>
      <div className="mf-title">
        <h1 tabIndex={-1} className={`f-${r.faction}`}>{r.name}</h1>
        <CopyLink />
      </div>
      <div className="mf-type">{r.type}{r.unique && ' · only one per game'}</div>
      <p className="mf-lead">{r.short}</p>

      <Section title="What it does"><Bullets items={r.how} /></Section>

      {r.book && (
        <Section title="With and without the Necronomicon">
          <div className="mf-book">
            <div><h3>Without the book</h3><p><Rich t={r.book.before} /></p></div>
            <div className="with"><h3>With the book</h3><p><Rich t={r.book.after} /></p></div>
          </div>
          <p className="mf-note">One Coven member holds it from Night 3. <a href={hrefOf({ page: 'coven' })}>How the book works</a></p>
        </Section>
      )}
      {r.nights && <Section title="An example game"><Steps items={r.nights} /></Section>}

      <Section title={`How to win as ${r.name}`}><Bullets items={r.play} /></Section>
      <div className={r.team ? 'mf-pair' : undefined}>
        {r.team && <Section title={r.faction === 'neutral' ? 'Making a deal with one' : 'If one is on your side'}><Bullets items={r.team} /></Section>}
        <Section title="If one is against you"><Bullets items={r.against} /></Section>
      </div>

      {r.unclear && <Section title="Not on the card"><Bullets items={r.unclear} /></Section>}
      {TOS[r.id] && <FromTos id={r.id} />}

      <details className="mf-card">
        <summary>The card, word for word</summary>
        <p>{r.card}</p>
        <p><b>How they win.</b> {r.goal}</p>
      </details>

      <nav className="mf-others" aria-label={`Other ${FACTION_NAME[r.faction]} roles`}>
        <h2>Other {FACTION_NAME[r.faction]} roles</h2>
        <p>{others.map((x) => <RoleLink key={x.id} id={x.id} />)}</p>
      </nav>
    </article>
  );
}

function GuidePage({ guide: g }) {
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ block: 'start' });
  return (
    <article>
      <h1 tabIndex={-1}>{g.title}</h1>
      <p className="mf-lead">{g.lead}</p>
      <nav className="mf-toc" aria-label="On this page">
        {/* buttons, not #links: the address after # is the page's own */}
        {g.sections.map((s) => <button type="button" key={s.id} onClick={() => jump(s.id)}>{s.h}</button>)}
      </nav>
      {g.sections.map((s) => (
        <Section key={s.id} id={s.id} title={s.h}>
          {s.p?.map((t, i) => <p key={i}><Rich t={t} /></p>)}
          {s.strength && <StrengthGrid />}
          {s.steps && <Steps items={s.steps} />}
          {s.table && <Table {...s.table} />}
          {s.list && <Bullets items={s.list} />}
          {s.after?.map((t, i) => <p key={i} className="mf-note"><Rich t={t} /></p>)}
        </Section>
      ))}
    </article>
  );
}

const TABS = [['', 'ROLES'], ['coven', 'THE COVEN'], ['basics', 'BASICS']];

export function MafiaApp() {
  const [place, setPlace] = useState(readPlace);
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchRoles(query), [query]);
  const searching = query.trim() !== '';

  // Pages change with the address. A link starts its page at the top; going back returns to where it was.
  const scrolls = useRef({});
  const clicked = useRef(false);
  const key = hrefOf(place);
  useEffect(() => {
    const was = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const onHash = () => { setPlace(readPlace()); setQuery(''); };
    window.addEventListener('hashchange', onHash);
    return () => { history.scrollRestoration = was; window.removeEventListener('hashchange', onHash); };
  }, []);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) first.current = false;
    else {
      window.scrollTo(0, clicked.current ? 0 : scrolls.current[key] || 0);
      document.querySelector('.mf h1')?.focus({ preventScroll: true });
    }
    clicked.current = false;
    const role = ROLE[place.role];
    document.title = `${role ? role.name : GUIDES[place.page]?.title || 'Mafia roles'} · Mafia wiki`;
  }, [key]);

  const leave = useCallback(() => { scrolls.current[key] = window.scrollY; clicked.current = true; }, [key]);
  const onClick = (e) => {
    const a = e.target.closest('a[href^="#play=mafia"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    leave();
    if (a.getAttribute('href') === key) { setQuery(''); clicked.current = false; window.scrollTo(0, 0); } // already here
  };
  const open = (e) => {
    e.preventDefault();
    if (!found.length) return;
    const to = hrefOf({ role: found[0].id });
    if (to === key) setQuery('');
    else { leave(); location.hash = to; }
    e.target.querySelector('input').blur();
  };

  const tab = place.page || '';
  const role = ROLE[place.role];
  return (
    <div className="page mf" onClick={onClick}>
      <header className="bomb-head mf-head">
        <nav className="mf-tabs" aria-label="Mafia wiki">
          {TABS.map(([id, label]) => (
            <a key={id} className={`mode-btn-main ${tab === id ? 'active' : ''}`} href={hrefOf({ page: id })}
              aria-current={tab === id && !role ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <form role="search" onSubmit={open}>
          <input type="text" placeholder="Find a role… (sk, gf, medusa)" aria-label="Find a role"
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
            autoComplete="off" autoCapitalize="off" spellCheck="false" enterKeyHint="go" />
        </form>
      </header>
      <main>
        {searching ? (
          <section className="mf-sec" aria-live="polite">
            <h2>{found.length ? `${found.length} ${found.length === 1 ? 'role' : 'roles'}` : `No role matches “${query.trim()}”`}</h2>
            {found.length ? <RoleRows roles={found} /> : <p>Try part of its name, or <button type="button" className="mf-link" onClick={() => setQuery('')}>see all roles</button>.</p>}
          </section>
        ) : role ? <RolePage key={role.id} role={role} />
          : GUIDES[place.page] ? <GuidePage key={place.page} guide={GUIDES[place.page]} />
          : <Home />}
      </main>
      <SwitchGameLink />
    </div>
  );
}
