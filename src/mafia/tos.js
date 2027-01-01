// What the Town of Salem 2 wiki adds to a role page (read 1 Jan 2027, at the owner's request). Reworded, and only what
// also fits this game's cards and the rules the owner confirmed (top of roles.js); where the two games differ,
// ours wins and the wiki's line is left out. Most of it differs: in ToS2 the Poisoner only blocks, the Pirate doesn't
// duel, the Sheriff finds the Coven, hexed players aren't told. It has no Mafia, Doctor, Medium, Guardian Angel or Survivor.
//
// The wiki's text is CC BY-SA 4.0: each page names its source and the licence (MafiaApp.jsx). These lines too.
// page: the wiki's page · tips: how to play it · open: how ToS2 settles something our card leaves open
// Same text marks as roles.js.

export const TOS_WIKI = 'https://townofsalem.wiki.gg/wiki/';
export const TOS_LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';

export const TOS = {
  sheriff: {
    page: 'Sheriff_(ToS2)',
    tips: [
      'Nothing but innocent results? Push everyone for a role, the quiet players first. Someone will struggle to hold a claim.',
      'If a Sheriff finds you, say you were framed, or that the Sheriff is an [[executioner]] after an easy vote. It doesn\'t always work.',
      'It is one of the easiest roles for an evil player to claim, because the results say so little.',
    ],
  },
  investigator: {
    page: 'Investigator_(ToS2)',
    tips: ['In the Coven, the [[potion-master]] is the best one to claim Investigator: Reveal gives them true roles to report.'],
  },
  lookout: {
    page: 'Lookout_(ToS2)',
    tips: [
      'Keep your result back at the start of the day. Show it when someone\'s story doesn\'t match it.',
      'Don\'t come forward with a night where nobody visited. It only tells the killers who you are.',
      'Against one: important Town roles are the ones being watched. Get rid of the Lookout early, or stay away from those players.',
    ],
  },
  veteran: {
    page: 'Veteran_(ToS2)',
    tips: [
      'Look worth killing, but not so important that a [[doctor]] comes to protect you.',
      'Take the lead in the day. Killers go for the person who runs the Town.',
      'Once everybody knows your role, save your alerts for late in the game.',
      'Against one: the [[coven-leader]] can send other players into a Veteran.',
      'It is a weak claim for an evil player. A "Veteran" who was quiet and never tried to draw visitors looks wrong.',
    ],
  },
  mayor: {
    page: 'Mayor_(ToS2)',
    tips: ['Never claim it falsely. The Town will simply ask you to reveal.'],
  },
  jailor: {
    page: 'Jailor_(ToS2)',
    tips: ['Claiming it falsely is a big risk: the real one can speak up, and the Town can ask you to execute someone.'],
  },
  bodyguard: {
    page: 'Bodyguard_(ToS2)',
    tips: [
      'With no important role to guard, pick someone who claims to investigate, so their results reach the Town.',
      'It is easy to claim falsely at first. Once somebody important dies while you live, people will ask why.',
    ],
  },
  'hex-master': {
    page: 'Hex_Master_(ToS2)',
    tips: [
      'It is all or nothing: before the final hex you do little for your team.',
      'Neutral killers are your biggest obstacle.',
    ],
    open: ['The final hex needs a living Hex Master. If they are dead, a [[necromancer]] can use their body to set it off.'],
  },
  'coven-leader': {
    page: 'Witch_(ToS2)',
    open: ['Someone with an ability that can\'t be aimed, or with no uses left, can\'t be made to use it. You still learn their role.'],
  },
  'potion-master': {
    page: 'Sheriff_(ToS2)',
    tips: ['Claiming [[sheriff]] works well for you: Reveal tells you who is safe to call guilty.'],
  },
  necromancer: {
    page: 'Necromancer_(ToS2)',
    open: ['A [[lookout]] sees the dead player visit the target.'],
  },
  arsonist: {
    page: 'Arsonist_(ToS2)',
    tips: [
      'Act like a Town protector or investigator, so that your visits look harmless.',
      'Being loud brings visitors, and each one is doused. Too loud looks like bait.',
      'If you may be doused yourself, wipe it off the night before you ignite.',
      'Against one: a Neutral killer should be in the game, but days pass without a kill? Think of an Arsonist.',
      'Against one: watch players who claim to protect but visit odd people. A [[lookout]] is the best role to catch it.',
      'After a fire, read the last wills of the dead. Someone they all visited, and who is still alive, is probably the Arsonist.',
    ],
  },
  jester: {
    page: 'Jester_(ToS2)',
    tips: [
      'Claim to have seen who visited whom, but only report visits that people have already admitted.',
      'Claim [[bodyguard]] and say you were attacked on Night 1 but lived.',
    ],
  },
  executioner: {
    page: 'Executioner_(ToS2)',
    tips: ['Don\'t let it show that you are after one player.'],
  },
  amnesiac: {
    page: 'Amnesiac_(ToS2)',
    tips: ['Against one: if you killed an important Town role early, be ready for an Amnesiac to come back as it.'],
  },
};
