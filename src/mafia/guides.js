// The two guides beside the role pages. Same text marks as roles.js. Rules that aren't on the cards come from
// the site's owner (see the top of roles.js); what nobody knows yet is listed under "Not on the cards".
//
// A section: { h, id, p: [paragraphs], list: [bullets], steps: [[label, text]], table: {head, rows}, strength: true }

export const COVEN_GUIDE = {
  id: 'coven',
  title: 'How the Coven works',
  lead: 'Every Coven card ends with the same long paragraph about the Necronomicon, and that is what makes them hard to read. It is one shared rule. Learn it here once, and each role is only a sentence or two.',
  sections: [
    {
      id: 'team', h: 'The team',
      list: [
        'There are six Coven roles, and each can be in the game only once.',
        'They know each other and can talk in private at night.',
        'They have **no shared kill** like the Mafia\'s. Each member uses their own ability on their own target.',
        'The [[coven-leader]] is a leader in name only. The others don\'t need them, and nobody is promoted.',
        'They win when they outnumber the Town and no other killer can stop them.',
        'The [[sheriff]] sees all of them as **innocent**.',
      ],
    },
    {
      id: 'necronomicon', h: 'The Necronomicon, explained once',
      p: ['It is a book that makes one Coven member stronger. Only **one** member has it at a time. The others play with their normal ability.'],
      steps: [
        ['Nights 1 and 2', 'Nobody has it. Every Coven role is at its weakest.'],
        ['From Night 3', 'One member holds it. If there is a [[coven-leader]], they get it first.'],
        ['The holder', 'Gets Basic defense, so Basic attacks fail on them. The Mafia and the [[serial-killer]] hit harder and can still kill them. Their ability also gets better, in a different way for each role.'],
        ['The holder dies', 'The book moves to another living member. It is only gone when the whole Coven is.'],
      ],
    },
    {
      id: 'roles', h: 'The six roles side by side',
      table: {
        head: ['Role', 'Without the book', 'With the book', 'What stops them'],
        rows: [
          ['[[coven-leader]]', 'Makes one player use their ability on another, and learns their role.', 'Also attacks the player they control (Basic).', 'Jail or the vote. Role blocks don\'t work.'],
          ['[[hex-master]]', 'Marks one player. When all are marked, they all die.', 'Each mark also attacks (Basic).', 'Time: block or jail them so that no new marks come.'],
          ['[[medusa]]', 'Three nights in the game, kills everyone who visits her (Powerful).', 'Every night, and she can go out and stone someone.', 'Don\'t visit her. Vote.'],
          ['[[poisoner]]', 'Poisons someone, who is attacked the next night (Basic).', 'The poison can\'t be cured.', 'Before the book: a heal on either night. Always: the Poisoner dying first.'],
          ['[[potion-master]]', 'One potion a night: heal, reveal or kill (Basic). Each needs 3 nights to brew again.', 'No waiting between potions.', 'A heal on their target.'],
          ['[[necromancer]]', 'Uses a dead player\'s ability, once per body.', 'Can send a ghoul instead (Basic), no body needed.', 'Few deaths early. Find them before the graveyard fills up.'],
        ],
      },
    },
    {
      id: 'signs', h: 'Something odd happened. Who was it?',
      table: {
        head: ['What you notice', 'Most likely', 'Do this'],
        rows: [
          ['You are told that you were controlled', '[[coven-leader]]', 'Say so, and say what your ability was used on.'],
          ['You are told that you were hexed', '[[hex-master]]', 'Say so. Keep a shared list of everyone who is.'],
          ['You are told that you were poisoned', '[[poisoner]]', 'Ask for a heal tonight, or vote out the Poisoner today.'],
          ['A dead player with no role **and** no last will', '[[medusa]]', 'Find out who they were going to visit.'],
          ['A dead player with no role, but with a last will', '[[janitor]] (Mafia)', 'Read the will, and ask the [[medium]].'],
          ['A dead role seems to be at work', '[[necromancer]]', 'Count the dead killers they can still use.'],
          ['Someone survived an attack, and no one healed them', '[[potion-master]]', 'Ask who could have wanted them alive.'],
        ],
      },
    },
    {
      id: 'against', h: 'Beating the Coven',
      list: [
        '**Hurry.** Before Night 3 there is no book. Use the first votes, don\'t skip them.',
        '**Talk.** The bot tells you when you are controlled, hexed or poisoned. Said out loud, that shows which Coven roles are in the game.',
        '**Don\'t trust "innocent".** The [[sheriff]] can\'t see them. The [[investigator]] can, as their list covers every role.',
        '**From Night 3, use the vote or the [[jailor]].** The holder of the book has Basic defense, so a [[vigilante]] can\'t kill them. An execution is Unstoppable.',
        '**Killing the holder isn\'t the end.** The book moves on. Look for the next member straight away.',
        '**Say who you will visit.** If [[medusa]] gets you, it is the only clue left.',
        '**A [[doctor]] is worth protecting.** Apart from the last hex, and poison with the book, a heal stops every attack the Coven cards list.',
        'Mafia and Neutral killers have to beat the Coven as well. Let the Town know what you found, without saying how.',
      ],
    },
    {
      id: 'together', h: 'Winning as the Coven',
      list: [
        '**Spread out.** Agree on targets at night. Two attacks on one player waste one of them, and the [[doctor]] can only be in one place.',
        '**Poison one, attack another.** The poisoned player asks for the Doctor, so the Doctor isn\'t at the second door.',
        '**Learn, then kill.** The [[coven-leader]] and the [[potion-master]] find roles. Give those names to whoever can attack.',
        '**Attack those without a hex.** The [[hex-master]] needs every living player marked, so the dead don\'t count.',
        '**Stay away from [[medusa]]** on a gaze night. She stones her own team too.',
        '**Feed the [[necromancer]].** Killers and Doctors who die with their role shown are the best bodies. Medusa\'s victims are hidden.',
        '**Claim what the victims claim.** Once players say they were hexed, say it too. The Coven can\'t be hexed, and staying silent gives you away.',
        '**Keep the holder alive.** You are strongest from Night 3, so the first two days are about not being noticed.',
      ],
    },
    {
      id: 'unknown', h: 'Not on the cards',
      p: ['Nobody has confirmed these yet, so don\'t build a plan on them.'],
      list: [
        'Who gets the book if there is no [[coven-leader]], or after the holder dies. The cards only say "another living Coven member". It is probably random.',
        'Whether the hexes stay if the [[hex-master]] dies.',
      ],
    },
  ],
};

export const BASICS_GUIDE = {
  id: 'basics',
  title: 'Words the cards use',
  lead: 'The cards say things like "Basic defense", "Unstoppable" and "role block" without explaining them. This is all you need to read any card.',
  sections: [
    {
      id: 'strength', h: 'Attack and defense',
      p: ['An attack only kills if it is **stronger** than the defense. At the same level, the player lives.'],
      strength: true,
      table: {
        head: ['Level', 'Who attacks with it', 'Who has it as defense'],
        rows: [
          ['**Basic**', '[[vigilante]], [[bodyguard]], [[poisoner]], [[vampire]], [[potion-master]]\'s Kill, a ghoul, and the [[coven-leader]] and [[hex-master]] with the book', 'Always: [[godfather]], [[bodyguard]], [[serial-killer]], [[arsonist]]. Sometimes: [[veteran]] on alert, [[survivor]] in a vest, the holder of the Necronomicon'],
          ['**Powerful**', 'The Mafia\'s kill, [[serial-killer]], [[medusa]], and a [[pirate]] who wins the duel', 'Anyone healed by a [[doctor]] or by the [[potion-master]]'],
          ['**Unstoppable**', '[[jailor]]\'s execution, [[veteran]] on alert, [[arsonist]]\'s fire, and the [[hex-master]]\'s final hex', 'Nobody. Only a [[guardian-angel]] says they ward off **any** attack'],
        ],
      },
      after: ['One exception: the Mafia and the [[serial-killer]] can\'t kill each other, whatever the table says.'],
    },
    {
      id: 'visits', h: 'Visiting',
      p: ['Using your ability on someone usually means going to them. A [[lookout]] can see that, and some players are dangerous to visit:'],
      list: [
        '[[veteran]] on alert: every visitor dies.',
        '[[medusa]] on a gaze night: every visitor is turned to stone.',
        '[[arsonist]]: every visitor is doused.',
        '[[serial-killer]]: kills whoever role blocks them.',
      ],
    },
    {
      id: 'blocks', h: 'Role blocks and jail',
      list: [
        'A **role block** means your ability does nothing that night. The [[escort]], the [[bootlegger]] and the [[pirate]] do it, and the [[necromancer]] with the right body.',
        'Immune to it: the [[bootlegger]], the [[coven-leader]] and the [[pirate]].',
        '**Jail** is stronger. The player can\'t act and can\'t be visited, so they are also safe from visitors.',
      ],
    },
    {
      id: 'results', h: 'When a check is wrong',
      table: {
        head: ['Check', 'What can fool it'],
        rows: [
          ['[[sheriff]]', 'The [[godfather]], every Coven member and [[vampire|Vampires]] look innocent. A framed Townie looks like Mafia.'],
          ['[[investigator]]', 'A framed player looks like Mafia.'],
          ['[[consigliere]]', 'Sees through frames. A doused player looks like an [[arsonist]].'],
          ['[[lookout]]', 'Shows who visited, not what they did there.'],
        ],
      },
    },
    {
      id: 'sides', h: 'Who can win together',
      list: [
        '**Town, Mafia, Coven and Vampires** each win as a team, against everyone else.',
        'The [[serial-killer]] and the [[arsonist]] win alone.',
        'The [[jester]] and the [[executioner]] only need their one vote. Nobody else has to lose for it.',
        'The [[survivor]], the [[guardian-angel]] and the [[pirate]] can win next to any side.',
        'The [[amnesiac]] wins the way their new role wins.',
      ],
    },
    {
      id: 'words', h: 'Other words',
      steps: [
        ['Unique', 'There is at most one of this role in the game. Two players claiming it means one is lying.'],
        ['Claim', 'To say in the chat which role you are, true or not.'],
        ['Townie', 'Any player on the Town\'s side.'],
        ['Cleaned', 'Killed while marked by the [[janitor]], so the role isn\'t shown.'],
        ['Doused', 'Covered in gasoline by the [[arsonist]]. Harmless until they ignite.'],
      ],
    },
  ],
};

export const GUIDES = { coven: COVEN_GUIDE, basics: BASICS_GUIDE };
