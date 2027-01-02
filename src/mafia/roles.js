// The Mafia wiki's roles. `card` is the game's own text (from the bot, 27 Dec 2026), word for word; everything
// else is ours: what it means in plain words, and how to play it. This is a Discord version with its own rules, NOT
// Town of Salem: don't fill gaps from there (what its wiki adds is in tos.js, and shown apart). What the cards don't say was asked of the site's owner (1 Jan 2027):
//   - defense is yes or no: any defense (Basic or Powerful makes no difference) stops Basic and Powerful attacks.
//     Only Unstoppable ones go through it
//   - the Sheriff sees Coven members as innocent, and finds the Arsonist too (the card only names the Mafia and the SK)
//   - Coven members know each other and have a private night chat; there is no shared kill
//   - the Coven Leader is a leader in name only. When the holder dies, the book goes to a random living member
//   - poison does nothing if the Poisoner dies first (whether hexes stay without the Hex Master: not known)
//   - the Vigilante's shot is Basic: it kills the Mafioso or a Vampire, not the Godfather (so they have defense)
//     and not the holder of the book. The Veteran's alert and the Jailor's execution are Unstoppable
//   - an execution can be role blocked
//   - the Mafia's and the Serial Killer's kills are stronger than Basic (so Powerful), but defense stops them all
//     the same: a heal, a vest, the book. They can't kill each other
//   - a Pirate's duel (the bot's own message, 2 Jan 2027): Scimitar beats Sidestep, Rapier beats Chainmail, Pistol
//     beats Backpedal. The opponent is told a Pirate challenged them; no answer = their last stance, at first Sidestep
//   - controlled, hexed and poisoned players are told
//   - controlling someone whose ability can't be aimed does nothing, but the Coven Leader still learns their role
//   - a Lookout sees the Necromancer's dead player visit, not the Necromancer
//
// In the texts: [[medusa]] or [[medusa|Medusas]] links to a role, **bold** is bold.
//   how      what the role does, only what its card says or what follows from it
//   book     Coven only: the same power without and with the Necronomicon
//   nights   an example game, night by night
//   play     how to win as it · team: working with one · against: beating one
//   unclear  what the card leaves open (so nobody takes our guess for a rule)
// When the game changes a card: change `card`, then reread the rest of that role.

export const FACTIONS = [
  { id: 'town', name: 'Town', goal: 'Find and vote out everyone who is against the Town.' },
  { id: 'mafia', name: 'Mafia', goal: 'Outnumber the Town, with no rival left who could stop you.' },
  { id: 'coven', name: 'Coven', goal: 'Outnumber the Town, with no rival left who could stop you.' },
  { id: 'neutral', name: 'Neutral', goal: 'Each has a goal of its own. Some are deadly, some just want to live.' },
];

const TOWN_GOAL = 'Lynch every criminal and evildoer. The Town wins once the Mafia, the Serial Killer, and every other threat have been eliminated.';
const MAFIA_GOAL = 'Kill anyone who would oppose the Mafia. The Mafia wins once they outnumber the Town and nothing can stop them.';
const COVEN_GOAL = 'Kill anyone who would oppose the Coven. The Coven wins once they outnumber the Town and nothing can stop them.';
const BOOK = ' From Night 3 one Coven member holds the Necronomicon, which grants Basic defense and empowers their ability. When the holder dies it passes to another living Coven member.';

export const ROLES = [
  // ── Town ──────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'sheriff', name: 'Sheriff', faction: 'town', type: 'Town Investigative', aka: ['sher', 'cop'],
    short: 'Checks one person a night: Mafia, Serial Killer, Arsonist, or not?',
    card: 'Each night you may check one person. You will learn if they are a member of the Mafia or a Serial Killer, but the Godfather will always seem innocent.',
    goal: TOWN_GOAL,
    how: [
      'You find the **Mafia**, the [[serial-killer]] and the [[arsonist]], who isn\'t named on the card. Every Coven member looks **innocent** to you.',
      'The [[godfather]] and [[vampire|Vampires]] always look innocent.',
      'A player marked by the [[framer]] looks like Mafia even when they are Town.',
    ],
    play: [
      '"Innocent" never means "safe". The [[godfather]], Vampires and the whole Coven get that result too.',
      'Write every result in your last will, with the night. If you die, the Town still gets them.',
      'Stay hidden while you only have innocent results. Come forward when you have a guilty one, or when you are about to be voted out.',
      'Before the vote, ask your guilty player for their role. If their story holds up, check them again: a frame is used up by the first check.',
    ],
    team: ['Once a Sheriff has come forward, they are a target. [[doctor|Doctors]] and [[bodyguard|Bodyguards]] should cover them, and a [[lookout]] should watch their door.'],
    against: ['The [[framer]] can turn a Sheriff\'s results against the Town. Otherwise kill them early: every night they live is another check.'],
  },
  {
    id: 'doctor', name: 'Doctor', faction: 'town', type: 'Town Protective', aka: ['doc', 'healer'],
    short: 'Heals one person a night, so most attacks on them fail.',
    card: 'Each night you may heal one person, giving them Powerful defense for that night. You may heal yourself only once per game.',
    goal: TOWN_GOAL,
    how: [
      'Your heal stops every attack that isn\'t Unstoppable. That includes the Mafia\'s kill and the [[serial-killer]]\'s.',
      'It does not stop **Unstoppable** ones: the [[arsonist]]\'s fire and the [[hex-master]]\'s final hex.',
      'A healed player also isn\'t turned into a [[vampire]], and is cured of the [[poisoner]]\'s poison (unless the Poisoner has the Necronomicon).',
      'You can\'t heal a [[mayor]] who has revealed.',
    ],
    play: [
      'Heal the person the killers want tonight: whoever just claimed [[sheriff]], [[investigator]] or [[jailor]].',
      'If someone says they are poisoned, heal them tonight. It is the last night that helps.',
      'Keep your one self-heal for the night after you claim.',
      'Don\'t say who you will heal. The killers would just pick someone else.',
      'Don\'t visit someone who acts as if they want visitors. They may be a [[veteran]] on alert or a [[medusa]].',
    ],
    team: ['If you were attacked and lived, say so. It tells the Town that a Doctor is alive, and who the killers fear.'],
    against: ['Attack people a Doctor wouldn\'t expect, or a revealed [[mayor]]. Role blocking the Doctor the same night also works.'],
  },
  {
    id: 'bodyguard', name: 'Bodyguard', faction: 'town', type: 'Town Protective', aka: ['bg', 'guard'],
    short: 'Guards someone, and trades their own life for the attacker\'s.',
    card: 'Each night you may guard one person. If they are attacked, you will fight off the attacker with a Basic attack and die in the process. You have Basic defense.',
    goal: TOWN_GOAL,
    how: [
      'If your person is attacked, you step in, hit the attacker back, and die.',
      'An attacker who has defense survives your hit: the [[godfather]], the [[serial-killer]], the [[arsonist]], or whoever holds the Necronomicon.',
      'You have defense yourself, so an attack aimed at you fails unless it is Unstoppable.',
    ],
    play: [
      'Guard a revealed [[mayor]]. Doctors can\'t heal them, so you are their best protection.',
      'Guard people who will almost certainly be attacked. One of you for one killer is a good trade for the Town.',
      'Keep your last will up to date with who you guarded. If you die and nobody else does, the attacker probably had defense.',
    ],
    team: ['If a Bodyguard is alive, let the [[doctor]] cover someone else. Two protectors on one person is a waste.'],
    against: ['Don\'t send your most important killer at a player who is clearly being guarded.'],
  },
  {
    id: 'investigator', name: 'Investigator', faction: 'town', type: 'Town Investigative', aka: ['inv', 'invest', 'invest.'],
    short: 'Narrows a player down to a short list of possible roles.',
    card: 'Each night you may investigate one person to narrow down their possible role to a small list.',
    goal: TOWN_GOAL,
    how: [
      'You get a list, not an answer. One role on it is the real one.',
      'Your check covers more than the [[sheriff]]\'s, so you can also turn up Coven and other Neutral roles.',
      'The [[framer]] can make a Townie look like Mafia to you.',
    ],
    play: [
      'Let people claim first, then compare. A claim that isn\'t on your list is a lie or a frame.',
      'If you suspect Coven, you are the one to check. The Sheriff only sees them as innocent.',
      'Share the whole list, not just the scariest name on it. Half a list gets Townies voted out.',
    ],
    team: ['Claim your real role when an Investigator asks. Their list only helps if the honest players match it.'],
    against: ['Claim a Town role that could sit on the same list as yours, and keep that claim the whole game.'],
    unclear: ['Which roles share a list. If you get a result, it is worth noting down for the next game.'],
  },
  {
    id: 'jailor', name: 'Jailor', faction: 'town', type: 'Town Killing', unique: true, aka: ['jail', 'jailer'],
    short: 'Locks one person up each night, and may execute them.',
    card: 'Each night you may choose one person to jail. That night they cannot act, cannot be visited, and you may speak with them privately and execute them. You only have three executions and you lose them all if you execute a Townie.',
    goal: TOWN_GOAL,
    how: [
      'A jailed player can\'t do anything that night, and nobody can reach them. It stops a killer and protects a friend equally well.',
      'Jail stops players who can\'t be role blocked. The [[bootlegger]]\'s card says so outright.',
      'An execution is **Unstoppable**, so no defense helps against it. A [[guardian-angel]] can still ward it off.',
      'You have three executions. Execute one Townie and you lose the rest.',
      'You can be role blocked, and then you can\'t execute.',
    ],
    play: [
      'Ask your prisoner for their role and what they did each night, then compare it with what was said in the day.',
      'Only execute when two things point at them. A wrong execution costs you every one you have left.',
      'Jail the same suspect again if you aren\'t sure. If the killing stops while they are locked up, that is your answer.',
      'Execute a suspected [[jester]] instead of voting them out. They only win through the vote.',
      'With nobody to suspect, jail a claimed [[sheriff]] to keep them alive. They lose their check that night.',
    ],
    team: ['Tell the Jailor the truth when you are jailed. They are your strongest role against the Coven: see [[coven-leader]] and [[medusa]].'],
    against: ['Have a Town claim ready before you are jailed, with what you did each night. Hesitating gets you executed.', 'A role block stops the execution, so the [[bootlegger]] can save a jailed teammate.'],
  },
  {
    id: 'medium', name: 'Medium', faction: 'town', type: 'Town Support', aka: ['med'],
    short: 'Talks with the dead at night.',
    card: 'Each night you may speak with the graveyard. The dead can hear you and reply through Paimon.',
    goal: TOWN_GOAL,
    how: [
      'You hear what dead players know: who they visited, what they saw, what their role was.',
      'You can undo a hidden role. Someone cleaned by the [[janitor]] or turned to stone by [[medusa]] can still tell you who they were.',
    ],
    play: [
      'Ask each new dead player three things: your role, who you visited, who you suspected.',
      'Ask first about the players whose role was hidden. Nobody else can find that out.',
      'The dead can lie too. Trust those whose Town role was shown when they died.',
      'Pass on facts ("the Lookout saw Ben visit Ana"), and claim Medium when the fact is worth it.',
    ],
    team: ['If you die, answer the Medium. Your results are still worth a lot.'],
    against: ['Hiding a role with a clean or stone works less well while a Medium lives. Remove them first.'],
  },
  {
    id: 'escort', name: 'Escort', faction: 'town', type: 'Town Support', aka: ['esc'],
    short: 'Role blocks one person, so their ability does nothing that night.',
    card: 'Each night you may distract one person, role blocking them so their ability does nothing. Beware: distracting a Serial Killer will get you killed.',
    goal: TOWN_GOAL,
    how: [
      'Your target loses their night. That stops a killer, and it stops a Doctor too.',
      'Block the [[serial-killer]] and they kill you.',
      'Immune to you: the [[bootlegger]], the [[coven-leader]] and the [[pirate]].',
    ],
    play: [
      'Block your best suspect and watch the morning. No death means you may have found the killer. Block them again to be sure.',
      'Don\'t block people the Town trusts. You would only be taking away one of its abilities.',
      'Write down every block. "I blocked Ben, and nobody died" is the sort of proof that wins votes.',
      'If you die to the person you blocked, your last will has just named the Serial Killer.',
    ],
    team: ['Tell the Town if you were role blocked. The Escort can then say whether it was them, and if not, it was probably a [[bootlegger]]. A [[pirate]]\'s duel is no mystery: the game tells you about it.'],
    against: ['If you are the [[serial-killer]], an Escort\'s visit is a free kill. Everyone else should have a reason ready for a night without a kill.'],
  },
  {
    id: 'lookout', name: 'Lookout', faction: 'town', type: 'Town Investigative', aka: ['lo'],
    short: 'Watches one person and sees everyone who visits them.',
    card: 'Each night you may watch one person to see everyone who visits them.',
    goal: TOWN_GOAL,
    how: [
      'If your person is killed, the killer is very likely among the visitors you saw.',
      'Being on the list proves a visit, not a murder. Doctors and Sheriffs visit as well.',
      'A dead player on the list was sent by a [[necromancer]]. You don\'t see the Necromancer themselves.',
    ],
    play: [
      'Watch whoever the killers want most: a claimed [[sheriff]], or a revealed [[mayor]].',
      'Don\'t say who you are watching until you have seen something.',
      'Ask a visitor "where were you last night?" before you show what you know. A liar will name someone else.',
      'If your person was poisoned, the [[poisoner]] visited them the night **before**. Keep your old lists.',
    ],
    team: ['If you visited someone who then died, say so first. It saves the Town from chasing you.'],
    against: ['Send a different killer, or attack someone nobody would bother to watch.'],
  },
  {
    id: 'mayor', name: 'Mayor', faction: 'town', type: 'Town Support', unique: true, aka: ['maire'],
    short: 'Can reveal, and then counts as three votes.',
    card: 'Once revealed, your vote counts as three. After revealing you can no longer be healed by Doctors.',
    goal: TOWN_GOAL,
    how: [
      'Revealing proves you are Town. Hardly any other role can prove itself.',
      'After that your vote counts three times, and [[doctor|Doctors]] can\'t heal you.',
    ],
    play: [
      'Reveal when your three votes will decide something: a close vote, or a Sheriff\'s guilty result.',
      'Don\'t reveal on the first day for nothing. You would have no target to vote for, and every killer would know yours.',
      'Once revealed, lead. People can safely tell you their roles, because you are proven.',
      'If a [[bodyguard]] is alive, ask for them: they still can protect you.',
    ],
    team: ['Tell a revealed Mayor what you know. One trusted player who hears every claim catches most liars.'],
    against: ['Kill a revealed Mayor at once. No Doctor can save them, which also makes them the perfect target for the [[poisoner]].'],
  },
  {
    id: 'vigilante', name: 'Vigilante', faction: 'town', type: 'Town Killing', aka: ['vig', 'vigi'],
    short: 'Can shoot people from Night 2, but dies if they shoot a Townie.',
    card: 'Starting on Night 2, you may shoot one person each night. If you shoot a Townie you will be wracked with guilt and take your own life the following night.',
    goal: TOWN_GOAL,
    how: [
      'No shooting on Night 1. From Night 2, one shot a night.',
      'Your shot kills anyone without defense, such as a [[mafioso]] or a [[vampire]].',
      'It doesn\'t kill anyone who has defense: the [[godfather]], the [[serial-killer]], the [[arsonist]], or the Coven member who holds the Necronomicon.',
      'Shoot a Townie and you die the next night. The Town has then lost two.',
    ],
    play: [
      'Shoot on evidence, such as a Sheriff\'s result or a claim that has fallen apart. Never on a feeling.',
      'Shoot suspected [[jester|Jesters]]. Being shot isn\'t a win for them, being voted out is.',
      'Use your gun when the vote went wrong. If someone guilty got away by one vote, finish it at night.',
      'If your target lives, that is a clue: they were protected, or they have defense of their own. Tell the Town and vote.',
    ],
    team: ['Give the Vigilante names with reasons. An informed one is a second vote every night.'],
    against: ['Make them shoot a Townie: push suspicion onto someone innocent, or force them with the [[coven-leader]].'],
    unclear: ['Whether guilt counts if the [[coven-leader]] forced you to shoot.'],
  },
  {
    id: 'veteran', name: 'Veteran', faction: 'town', type: 'Town Killing', unique: true, aka: ['vet'],
    short: 'Goes on alert and kills everyone who visits that night.',
    card: 'You may go on alert up to three times. While on alert you gain Basic defense and kill anyone who visits you that night.',
    goal: TOWN_GOAL,
    how: [
      'You have three alerts. On those nights every visitor dies, friends included. The attack is **Unstoppable**, so a heal doesn\'t save them.',
      'You have defense, but only on alert.',
    ],
    play: [
      'You need visitors, so look important: hint at having results, without claiming Veteran.',
      'Go on alert the night after you have drawn attention to yourself.',
      'Don\'t use all three at once. A Veteran with alerts left still scares people.',
      'Once you have to claim, the trap is gone. Tell the Town to stay away, and only killers will come.',
    ],
    team: ['If someone claims Veteran, don\'t visit them. Not even to heal.'],
    against: ['Be careful with a loud player who seems to want your visit. Attack a claimed Veteran last, or use the vote.'],
  },

  // ── Mafia ─────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'godfather', name: 'Godfather', faction: 'mafia', type: 'Mafia Killing', unique: true, aka: ['gf'],
    short: 'Picks who the Mafia kills, and looks innocent to the Sheriff.',
    card: 'Each night you choose the Mafia\'s target. If a Mafioso is alive they carry out the kill, otherwise you do it yourself. You appear innocent to the Sheriff.',
    goal: MAFIA_GOAL,
    how: [
      'You choose the target. The [[mafioso]] makes the visit while they are alive, and you do it after that.',
      'The [[sheriff]] always sees you as innocent.',
      'You have defense, so a [[vigilante]]\'s shot doesn\'t kill you.',
      'The Mafia\'s kill fails on anyone with defense: a healed player, a [[survivor]] in a vest, the [[serial-killer]], the [[arsonist]], or the Coven member with the Necronomicon.',
    ],
    play: [
      'Remove the ones who can find you. The Sheriff can\'t, but an [[investigator]] or a [[lookout]] can.',
      'Let the [[mafioso]] take the risks. They are the one a [[lookout]] sees and a [[veteran]] kills.',
      'You can be the public face of the team. Invite the Sheriff to check you, and use the result to lead votes.',
      'Get the [[serial-killer]], the [[arsonist]] and the holder of the Necronomicon voted out. A kill on them is wasted.',
      'Agree the target with the [[janitor]], or the clean is wasted.',
      'Kill a revealed [[mayor]] quickly. Doctors can\'t heal them.',
    ],
    team: ['Tell the Godfather what you find out. They can only choose well if they know who is who.'],
    against: [
      'A Sheriff\'s "innocent" does not clear anyone. Look at who a dead Mafia member defended, and who they voted with.',
      'An [[investigator]]\'s list and the [[jailor]]\'s questions are the best ways to catch them.',
      'Don\'t leave them to the [[vigilante]]. Vote them out, or let the [[jailor]] execute them.',
    ],
  },
  {
    id: 'mafioso', name: 'Mafioso', faction: 'mafia', type: 'Mafia Killing', unique: true, aka: ['maf', 'goon'],
    short: 'Carries out the Mafia\'s kill, and takes over if the Godfather dies.',
    card: 'Each night you carry out the Mafia kill. If the Godfather chooses a target, you attack them. If the Godfather dies you are promoted.',
    goal: MAFIA_GOAL,
    how: [
      'You make the kill, so you are the one who visits.',
      'It fails on anyone with defense, and that always includes the [[serial-killer]].',
      'The Godfather\'s choice beats yours. If they die, you are promoted.',
      'The [[sheriff]] sees you as Mafia.',
    ],
    play: [
      'Have a place you "were" every night. A [[lookout]] may have seen you at the victim\'s door.',
      'Claim a Town role with a reason to visit people, such as [[doctor]] or [[escort]].',
      'Don\'t defend the Godfather loudly. If one of you is caught, the other should look like a stranger.',
      'If the Sheriff has you, accuse them of being fooled by a [[framer]]. That does happen.',
    ],
    team: ['The Mafioso is the one most likely to be caught. Frame others for the [[sheriff]], and block whoever protects the target.'],
    against: ['A [[sheriff]] check works here. So does a [[lookout]] on the most likely victim, or a [[bodyguard]].'],
  },
  {
    id: 'framer', name: 'Framer', faction: 'mafia', type: 'Mafia Deception', aka: ['frame'],
    short: 'Makes an innocent player look like Mafia the next time they are checked.',
    card: 'Each night you may frame one person. The next time they are investigated they appear to be a member of the Mafia.',
    goal: MAFIA_GOAL,
    how: [
      'The frame waits for the **next** investigation, so it doesn\'t have to come the same night.',
      'The [[consigliere]] sees through it.',
    ],
    play: [
      'Frame the people a [[sheriff]] would want to check: loud players, and anyone accused today.',
      'Frame a new person each night. Every frame you leave behind is another trap.',
      'Don\'t frame tonight\'s victim. They won\'t be checked.',
      'When a framed player is accused, don\'t be the first to vote. Let the Town do it.',
    ],
    team: ['Ask the Framer who is framed. Then you know which "guilty" result to support in the day.'],
    against: ['Check a guilty player **twice** before voting. The frame is for the next check only, so a second check should come back clean, unless they were framed again.'],
  },
  {
    id: 'janitor', name: 'Janitor', faction: 'mafia', type: 'Mafia Support', aka: ['jan'],
    short: 'Hides a victim\'s role from the Town, and learns it.',
    card: 'Each night you may mark one person. If the Mafia kills your marked target that night, their role is hidden from the Town and you privately learn their true role. You have three cleans.',
    goal: MAFIA_GOAL,
    how: [
      'It only works if the Mafia kills the **same person** on the **same night**.',
      'The Town doesn\'t see the role. You do.',
      'You have three cleans for the whole game.',
    ],
    play: [
      'Agree the target with the [[godfather]] first. A mark on anyone else does nothing.',
      'Clean players who probably have a strong role. The Town will keep waiting for a [[doctor]] who is already dead.',
      'You or a teammate can then claim that dead player\'s role. Nobody can say it is taken.',
    ],
    team: ['Use what the Janitor learns. Knowing that the [[jailor]] is dead changes how boldly you can play.'],
    against: [
      'A dead player with no role shown means a Janitor, or [[medusa]] if their last will is missing too.',
      'Ask the [[medium]]. The dead player can still say who they were.',
      'Be suspicious of a role claimed for the first time just after a hidden death.',
    ],
    unclear: ['Whether a clean is used up when the kill fails.'],
  },
  {
    id: 'consigliere', name: 'Consigliere', faction: 'mafia', type: 'Mafia Support', aka: ['consig', 'cons'],
    short: 'Learns one player\'s exact role each night.',
    card: 'Each night you may check one person for their exact role. You see through framing, but a doused target will appear to be an Arsonist.',
    goal: MAFIA_GOAL,
    how: [
      'You get the exact role, not a list.',
      'If the result is [[arsonist]], it may only be a player who has been doused.',
    ],
    play: [
      'Find the players who can stop you, and give the Godfather a name each night: [[jailor]], [[doctor]], [[lookout]], [[sheriff]].',
      'You will also find rivals, such as Coven members or the [[serial-killer]]. Help the Town vote them out instead of spending your kill.',
      'You can claim [[investigator]]. Your results are true, so they hold up.',
      'Don\'t know too much in the day. Work out how a Townie could have got there, then say that.',
    ],
    team: ['Ask for a check before you spend a clean or a block on someone.'],
    against: ['If exactly the right Townies die night after night, someone is reading roles. Look for the player whose guesses are always right.'],
  },
  {
    id: 'bootlegger', name: 'Bootlegger', faction: 'mafia', type: 'Mafia Support', aka: ['boot', 'consort'],
    short: 'The Mafia\'s role blocker. Can\'t be role blocked back.',
    card: 'Each night you may distract one non-Mafia player, preventing their night ability unless they are immune. You are immune to ordinary role blocks, but being jailed still stops you. Visiting a Serial Killer makes them attack you, and visiting a Veteran on alert can kill you. You share the Mafia\'s private chat and can be promoted when the Mafia needs a killer.',
    goal: MAFIA_GOAL,
    how: [
      'You do what the [[escort]] does, for the Mafia.',
      'Role blocks don\'t work on you, but jail does.',
      'Dangerous to visit: the [[serial-killer]], and a [[veteran]] on alert.',
      'If the Mafia runs out of killers, you can become one.',
    ],
    play: [
      'Block the one who could ruin tonight\'s kill: the [[doctor]], or a [[lookout]] watching the victim.',
      'If a teammate is accused and may be jailed, block the [[jailor]]. That stops the execution.',
      'Claim [[escort]]. Your blocks look exactly the same.',
      'Late in the game, block the last rival killer, so that only your side\'s kill goes through.',
    ],
    team: ['Tell the Bootlegger who the target is, and who is likely to protect them.'],
    against: ['If someone was blocked and the real [[escort]] says it wasn\'t them, there is a Bootlegger. Two Escort claims mean one is probably lying.'],
  },

  // ── Coven ─────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'coven-leader', name: 'Coven Leader', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['cl', 'leader', 'witch'],
    short: 'Takes over one player and makes them use their ability on someone else.',
    card: 'Each night you may control one non-Coven player and force them to use their ability on a second player you choose. You learn the role of the player you control. You are immune to role blocks. You receive the Necronomicon first; with it, you also deal a Basic attack to the player you control.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      'You pick two people. The **first** is your puppet. The **second** is who the puppet\'s ability is used on.',
      'The puppet does whatever their role does. A [[vigilante]] shoots the second person, a [[doctor]] heals them.',
      'You learn the puppet\'s role every time.',
      'If their ability can\'t be aimed at someone, nothing happens. You still learn their role.',
      'Role blocks don\'t work on you.',
      'You are a leader in name only. If you die, the others play on as before.',
    ],
    book: {
      before: 'Control a puppet and learn their role. You don\'t hurt anyone yourself.',
      after: 'The same, and your puppet is **attacked**. You have defense. You are the first to get the book.',
    },
    nights: [
      ['Night 1', 'You pick Ana, then Ben. Ana is a [[doctor]], so she heals Ben and not the person she wanted. You now know Ana is the Doctor, and she knows she was controlled.'],
      ['Night 2', 'You pick Cleo, then Ana. Cleo is a [[vigilante]], so Cleo shoots Ana. The Doctor is dead, and Cleo has to explain it.'],
      ['Night 3', 'You have the book. You pick Dev, then Eli. Dev\'s ability goes to Eli, and Dev is attacked as well.'],
    ],
    play: [
      'Use Nights 1 and 2 to learn roles, and share them with your Coven. You find out an exact role each night.',
      'Once you have found a killer, use them again. Point them at the Town\'s best role.',
      'No killer? Waste a good ability. Send the [[doctor]] to someone who isn\'t in danger.',
      'You can protect a friend too: make the Doctor heal your teammate the night they might be attacked.',
      'Your puppet is told, and will say so. Your plan still worked, but the Town now knows there is a Leader.',
      'With the book, the puppet is the one you attack. Pick someone you want dead **first**, and a useful target second.',
    ],
    team: [
      'Ask for the roles they have learned. It tells the [[potion-master]] and the [[poisoner]] who to hit.',
      'Don\'t attack a puppet the Leader wants to use again.',
      'The Leader has the book first, so the rest of you play without it until they die. Then it goes to one of you at random.',
    ],
    against: [
      'If a trusted player did something senseless ("I shot Ana, but I never chose her"), ask if they were controlled before you vote them out.',
      'You are **told** when you were controlled. Say so at once: it explains what you did, and shows that the Leader is alive.',
      'Don\'t rely on the [[escort]]: the Leader can\'t be role blocked. Jail them instead.',
      'From Night 3 they have defense, so shots and night kills fail. Use the vote or an execution.',
    ],
  },
  {
    id: 'hex-master', name: 'Hex Master', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['hm', 'hex', 'hexmaster'],
    short: 'Marks one player a night. When everyone is marked, they all die at once.',
    card: 'Each night you may hex one non-Coven player. Hexes last for the rest of the game. When every living non-Coven player is hexed, your final hex deals an Unstoppable attack to all of them at once. With the Necronomicon, each hex also deals a Basic attack.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      'A hex does no harm by itself. It is a mark that never goes away, and the player is told they have it.',
      'The moment every **living** player outside the Coven is marked, they all die.',
      'Dead players don\'t count. Each death of an unmarked player brings you one night closer.',
      'No heal stops the final hex: it is Unstoppable.',
    ],
    book: {
      before: 'Mark one player. They aren\'t hurt.',
      after: 'The mark is also an **attack**, so you get a mark and maybe a kill every night. You have defense.',
    },
    nights: [
      ['Start', 'Five players are not Coven: Ana, Ben, Cleo, Dev and Eli.'],
      ['Night 1', 'You hex Ana. She isn\'t hurt, but she is told.'],
      ['Night 2', 'You hex Ben. The next day the Town votes out Cleo, so Cleo no longer needs a hex.'],
      ['Night 3', 'You hex Dev. Only Eli is left unmarked.'],
      ['Night 4', 'You hex Eli. Everyone alive outside the Coven is now marked, and all four die.'],
    ],
    play: [
      'Hex every single night. A skipped night is a whole extra night to survive.',
      'Keep a list of who is hexed, and hex those who are likely to **live**. Someone who is about to be voted out doesn\'t need it.',
      'In the day, push votes onto players you haven\'t hexed. Losing a hexed one wastes your work.',
      'Hexed players know it and will talk, so the Town can count too. Say that you were hexed as well: the Coven never is, so it makes you look innocent.',
    ],
    team: [
      'Kill the players who are **not** hexed yet. That is the fastest way to the end.',
      'Protect them, and take suspicion for them if you must. They can win the game alone.',
      'Claim that you were hexed too. If only the Coven says "not me", the Town can read off who you are.',
    ],
    against: [
      'You are told when you are hexed. **Say it in the day**, every one of you, and keep a list.',
      'Coven members can\'t be hexed. As the list grows, look hard at those who still aren\'t on it, and at those who say they are without having mentioned it before.',
      'The [[escort]] and the [[jailor]] buy a night each time. Without a new hex, the count stands still. Time is on their side, so don\'t skip votes.',
      'A [[guardian-angel]] says they ward off **any** attack. Everyone else dies in the final hex, the Mafia and Neutrals included, so they should want to help.',
    ],
    unclear: ['Whether the hexes stay if the Hex Master dies. Their card only says they last for the rest of the game.'],
  },
  {
    id: 'medusa', name: 'Medusa', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['dusa', 'stone', 'gaze'],
    short: 'Stays home and turns everyone who visits her to stone.',
    card: 'You may use Stone Gaze up to 3 times. Anyone who visits you that night is turned to stone, a Powerful attack that hides their role and last will. With the Necronomicon, your gaze has no limit and you may also visit one player to stone them.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      'You don\'t choose a victim. You choose a **night**, and whoever visits you then dies.',
      'Only visitors with defense live, such as a healed player or a [[bodyguard]].',
      'The Town sees neither their role nor their last will.',
      '"Anyone" includes your own Coven.',
    ],
    book: {
      before: 'Three gazes in the whole game, and you can only wait at home.',
      after: 'Gaze every night, **and** go out to turn one player to stone yourself. You have defense.',
    },
    nights: [
      ['Day 2', 'You act a little suspicious. The [[sheriff]] and the [[investigator]] both decide to check you.'],
      ['Night 2', 'You gaze, with two left after this. Both are turned to stone.'],
      ['Day 3', 'Two players are dead, and nobody can see what they were or what they had written.'],
      ['Night 3', 'The Town is wary now. Nobody would come, so you keep your gaze.'],
    ],
    play: [
      'Pick the night people have a reason to come: after you were accused, or after you claimed something important.',
      'Be suspicious enough to get checked, but not enough to get voted out.',
      'Don\'t gaze on a night when nobody would visit. You only have three.',
      'Have a story ready for why your visitors die. Claiming [[veteran]] fits, but dead visitors with hidden roles give it away.',
    ],
    team: [
      '**Never visit her on a gaze night**, not even with a Heal. Agree in advance which nights she gazes.',
      'Accuse her lightly in the day to send visitors to her, then stop before the vote.',
      'If you have a [[necromancer]], warn them. A stoned player\'s role is hidden, so they probably can\'t be used.',
    ],
    against: [
      'Say in the **day chat** who you will visit tonight. Your last will gets hidden, what you said in chat doesn\'t.',
      'No role **and** no last will means Medusa. Find out who the dead players meant to visit: that is her.',
      'Stop visiting her and vote. She can\'t stone a vote.',
      'Jail is safe: a jailed player can\'t act and can\'t be visited.',
      'The [[medium]] can ask the stoned players who they visited.',
    ],
    unclear: ['Whether an [[escort]] who visits on a gaze night blocks her, or is turned to stone.'],
  },
  {
    id: 'poisoner', name: 'Poisoner', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['poison', 'pois'],
    short: 'Poisons someone tonight. The attack comes tomorrow night.',
    card: 'Each night you may poison one non-Coven player. The poison deals a Basic attack the following night. A heal or protection on either night cures it. With the Necronomicon, your poison cannot be cured.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      'Your kill is one night late. You visit on one night, and they are attacked on the next. They are told, so they have a day to ask for help.',
      'A heal or protection on **either** of those nights cures it.',
      'You can poison someone new every night, so after Night 1 there can be an attack every night.',
      'A target with defense survives it.',
      'If you die before the attack comes, the poison does nothing.',
    ],
    book: {
      before: 'Attack one night later. The [[doctor]] has two chances to cure it.',
      after: 'The same delay, but **nothing cures it**. You have defense.',
    },
    nights: [
      ['Night 1', 'You poison Ana. She lives, and is told that she is poisoned.'],
      ['Night 2', 'Ana asked for a heal, so the [[doctor]] goes to her and she lives. You poison Ben.'],
      ['Night 3', 'Ben asks too, so the Doctor goes to Ben. Your teammate attacks Dev that same night, and nobody is there to save them.'],
    ],
    play: [
      'Poison someone every night, starting on Night 1. The delay only hurts you once.',
      'Your poison tells you where the [[doctor]] goes: to the poisoned player. Have your Coven attack **someone else** that same night.',
      'The best target without the book is a revealed [[mayor]], as Doctors can\'t heal them. The second best is someone the Town won\'t spend a heal on.',
      'Your poison needs you alive until the next night. Don\'t be the one who gets voted out the day after.',
      'Save well-protected targets for when you have the book.',
      'Don\'t waste poison on those who always have defense: the [[godfather]], the [[bodyguard]], the [[serial-killer]], the [[arsonist]].',
    ],
    team: [
      'Attack someone who isn\'t poisoned. The Doctor can\'t be in two places.',
      'Find the [[doctor]] for them. Without a Doctor, nearly every poison kills.',
      'Defend them in the day. If they are voted out, last night\'s poison is gone too.',
    ],
    against: [
      'You are told when you are poisoned. **Say it in the day** and ask for a heal tonight.',
      '[[lookout|Lookouts]]: keep your old lists. Yesterday\'s visitor is the killer.',
      '[[doctor|Doctors]]: heal the poisoned player tonight. If there are two in danger, a [[bodyguard]] can take one.',
      'Once the Poisoner has the book, heals don\'t cure it. Getting rid of the Poisoner does.',
      '**Vote the Poisoner out the same day** and the poisoned player is saved, even if the Poisoner had the book.',
    ],
  },
  {
    id: 'potion-master', name: 'Potion Master', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['pm', 'potion', 'pot'],
    short: 'Has three potions: heal, reveal and kill. Each needs time to brew again.',
    card: 'Each night you may use one potion on a player. Heal grants Powerful defense, Reveal shows their exact role, and Kill deals a Basic attack. Each potion needs 3 nights to brew again after use. With the Necronomicon, your potions have no cooldown.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      '**One** potion a night, and each one has its own timer.',
      '**Heal** protects like a [[doctor]]. **Reveal** gives an exact role. **Kill** attacks.',
      'Using one potion doesn\'t slow down the others, so you can use a different one three nights in a row.',
    ],
    book: {
      before: 'After you use a potion, that one needs 3 nights to brew. You can\'t kill two nights in a row.',
      after: '**No waiting.** Kill every night if you like. You have defense.',
    },
    nights: [
      ['Night 1', 'Reveal on Ana: she is the [[jailor]].'],
      ['Night 2', 'Kill on Ana. Nobody protected her, so she dies.'],
      ['Night 3', 'Heal on your teammate. The [[vampire|Vampires]] bite them that night, and they live.'],
      ['After that', 'The potions come back in the same order. Reveal first, then Kill, then Heal.'],
    ],
    play: [
      'Go **Reveal, then Kill**: find out who matters, then attack that player the next night.',
      'Use a potion every night. A ready potion you don\'t use is a wasted night.',
      'You can claim [[doctor]] and mean it. Heal someone in the Town once, and they will back you up.',
      'Keep Heal for the night your teammate is in danger.',
    ],
    team: [
      'Share what you need. They can protect one of you, or check one player, but not both on the same night.',
      'They gain a lot from the book: from one kill every few nights to one every night.',
    ],
    against: [
      'Before the book they can\'t kill on two nights in a row. A kill, a gap, then another kill fits them.',
      'If a suspect survived an attack and no [[doctor]] healed them, it may have been this Heal.',
      'A "Doctor" who knows exact roles isn\'t a Doctor.',
      'Killing or jailing them early is worth it. They are three roles in one.',
    ],
    unclear: ['Whether a potion used on Night 1 is back on Night 4 or Night 5.'],
  },
  {
    id: 'necromancer', name: 'Necromancer', faction: 'coven', type: 'Coven Evil', unique: true, aka: ['necro', 'nec', 'ghoul'],
    short: 'Uses a dead player\'s ability, once per body.',
    card: 'Each night you may reanimate a visible dead player and use their ability on a target. Killers attack, Doctors heal, Escorts and Bootleggers role block, Framers frame, and investigators report what they find to you. Each corpse can only be used once. With the Necronomicon, you may instead summon a ghoul to deal a Basic attack.' + BOOK,
    goal: COVEN_GOAL,
    how: [
      'You pick a dead player, then a living target. The dead player\'s ability is used on that target.',
      'Each body works **once**, then it is used up.',
      'A [[lookout]] sees the dead player visit your target, not you.',
      'Nobody dead means nothing to do, so Night 1 is usually empty.',
      'The body must be **visible**. One hidden by the [[janitor]] or [[medusa]] probably doesn\'t count.',
    ],
    book: {
      before: 'You need a body, and you get what that player could do.',
      after: 'You can still do that, **or** send a ghoul to **attack**, with no body needed. You have defense.',
    },
    nights: [
      ['Night 1', 'Nobody is dead yet. You wait.'],
      ['Night 2', 'Ana, a [[vigilante]], was voted out today. You use her body on Ben, and Ben is attacked.'],
      ['Night 3', 'Ana\'s body is used up. Cleo, an [[investigator]], died last night. You use Cleo on Dev and get the result.'],
      ['With the book', 'No useful bodies left? Send the ghoul at Eli.'],
    ],
    play: [
      'Read every death as a new tool. Write down the dead, their roles, and which ones you have used.',
      'Save dead killers for the nights that matter, such as a claimed [[sheriff]] or the last few players.',
      'Use a dead [[doctor]] on a teammate who is about to be attacked, and a dead [[escort]] on the Town\'s protector.',
      'Spend the investigators early. Information is worth most at the start.',
      'With the book, send the ghoul when your bodies are weak, and keep the good ones.',
    ],
    team: [
      'Help get killers killed. A dead [[vigilante]] or [[mafioso]] is an attack for your side.',
      'They start slowly. Cover for them on the first two nights.',
      '[[medusa]] hides the roles of her victims, which can leave the Necromancer with nothing. Talk about it.',
    ],
    against: [
      'If someone is role blocked or attacked by a role that is **already dead**, or a [[lookout]] sees a dead player visit, there is a Necromancer.',
      'Count the dead killers. Each is one more attack to expect, and only one.',
      'They get stronger with every death, so look for them early in the game.',
      'An [[amnesiac]] wants the graveyard too, and can say what is in it.',
    ],
    unclear: ['Whether an [[amnesiac]] can still remember a used body.'],
  },

  // ── Neutral ───────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'serial-killer', name: 'Serial Killer', faction: 'neutral', type: 'Neutral Killing', aka: ['sk'],
    short: 'Attacks every night, alone against everyone.',
    card: 'Each night you may attack one person. You have Basic defense and you kill anyone who role blocks you. You win when nothing can stop you.',
    goal: 'Live to see everyone else dead. You win once no one is left who could stand against you.',
    how: [
      'One attack a night, from Night 1. It fails on anyone with defense, such as a healed player.',
      'You and the Mafia can\'t kill each other at night.',
      'You always have defense. Only an Unstoppable attack or the vote gets you.',
      'Role blocking you gets the blocker killed.',
      'The [[sheriff]] can find you.',
    ],
    play: [
      'Kill the [[sheriff]] early. They are the role most likely to name you.',
      'Let the Mafia take the blame. Two deaths in a night look like their work and someone else\'s, so stay out of that talk.',
      'Your real enemy is the vote. Have a Town claim with a believable story for each night.',
      'Don\'t wipe out the Town too early. You can\'t kill the Mafia yourself, so you need the Town\'s votes to get rid of them.',
    ],
    against: [
      'More than one death a night usually means a second killer. Tell the [[sheriff]] to look for it.',
      'Don\'t send the [[escort]] or count on the [[vigilante]]. Use the [[jailor]] or the vote.',
      'If an Escort dies, read who they blocked.',
    ],
    unclear: ['Whether every Mafia member is safe from the Serial Killer, or only the [[godfather]].'],
  },
  {
    id: 'arsonist', name: 'Arsonist', faction: 'neutral', type: 'Neutral Killing', aka: ['arso', 'ars', 'fire'],
    short: 'Covers people in gasoline night after night, then burns them all at once.',
    card: 'Each night you may douse one person in gasoline, or ignite to kill everyone you have doused. Igniting deals an Unstoppable attack to every doused target. Choose yourself to wipe the gasoline off your skin. Anyone who visits you tonight is doused as well. You have Basic defense.',
    goal: 'Live to see everyone else burn. You win once no one is left who could stand against you.',
    how: [
      'Each night is **either** a douse **or** the fire, not both.',
      'The fire is Unstoppable, so heals and vests don\'t help.',
      'People who visit you get doused for free.',
      'You always have defense, so night kills on you fail unless they are Unstoppable.',
      'The [[sheriff]] can find you.',
    ],
    play: [
      'Be patient. One big fire beats three small ones, because after the first the Town knows about you.',
      'Ignite early if you are about to be voted out. Gasoline you never light is worth nothing.',
      'Attract visitors. Each one is a free douse.',
      'Keep a list of who is doused, and count whether one fire would win the game.',
    ],
    against: [
      'A [[consigliere]] may see a doused player as an Arsonist, so that result isn\'t proof.',
      'A [[sheriff]] can find them, and so can an [[investigator]].',
      'A quiet start and then many deaths at once is the sign. Find them before the second fire.',
      'A [[doctor]] can\'t stop it. A [[guardian-angel]] can, for the player they protect.',
    ],
  },
  {
    id: 'jester', name: 'Jester', faction: 'neutral', type: 'Neutral Evil', aka: ['jest'],
    short: 'Wins by being voted out.',
    card: 'Your goal is to be lynched by the Town. If you succeed, you will haunt one of the people who voted you guilty.',
    goal: 'Get yourself lynched by the Town. You win the moment they vote you guilty.',
    how: [
      'Being voted out is your win. Being killed at night is not.',
      'Afterwards you haunt one of the players who voted guilty.',
    ],
    play: [
      'Look like a bad liar, not like a Jester. Give a claim with one mistake in it, and defend it badly.',
      'Act like the Mafia would: vote late, defend a guilty player, dodge questions.',
      'Never ask to be voted out. Everyone knows what that means.',
      'Don\'t be so loud that a [[vigilante]] shoots you or the [[jailor]] executes you.',
    ],
    against: [
      'If someone seems to want the vote, don\'t give it to them. Leave them to the [[jailor]] or the [[vigilante]].',
      'If you do have to vote, remember that only those who vote guilty can be haunted.',
      'Mafia and Coven: a Jester takes a vote that could have been yours. Let them have it.',
    ],
  },
  {
    id: 'executioner', name: 'Executioner', faction: 'neutral', type: 'Neutral Evil', aka: ['exe', 'exec'],
    short: 'Has one target, and needs the Town to vote them out.',
    card: 'Your goal is to get your target lynched by the Town no matter what. If your target dies any other way, you become a Jester.',
    goal: 'Get your target lynched by the Town. You win if they are voted out, no matter how the rest of the game ends.',
    how: [
      'You win as soon as your target is voted out, even if you die later.',
      'If they die any other way you become a [[jester]], and now need the vote yourself.',
    ],
    play: [
      'Build the case slowly. Start with a small doubt, and let others repeat it.',
      'Claim [[sheriff]] with a guilty result on your target. First make sure no real one has come forward.',
      'Vote for other people too, so it doesn\'t look personal.',
      'You need your target alive until the vote, so act before the killers do.',
      'If you turn into a [[jester]], use the bad name you already have.',
    ],
    against: [
      'Someone who pushes the same player every day with thin proof may be an Executioner. Ask for that proof.',
      'If you are the target, claim early and give the Town something it can check.',
    ],
  },
  {
    id: 'guardian-angel', name: 'Guardian Angel', faction: 'neutral', type: 'Neutral Benign', aka: ['ga', 'angel'],
    short: 'Protects one given player, and wins if they survive.',
    card: 'You are assigned a target. Each night you may protect them, warding off any attack, a Jailor\'s execution, and an Arsonist\'s flames, and washing away any gasoline. You have 3 protections. If your target dies, you fall to earth as a Survivor with no vests.',
    goal: 'Keep your target alive until the end of the game. You win if they survive, whether you live or die, no matter who else claims victory.',
    how: [
      'You have three protections, and only for your target.',
      'They stop **any** attack, even an execution or the [[arsonist]]\'s fire.',
      'They don\'t stop the vote.',
      'You win if your target lives to the end, even if you are dead.',
      'If your target dies you become a [[survivor]] without vests.',
    ],
    play: [
      'Don\'t protect on Night 1 without a reason. You only have three.',
      'Protect after your target has claimed something important or been accused.',
      'The vote is the biggest danger, so spend your days defending them.',
      'Your own life matters less than theirs. Take the blame if it saves them.',
    ],
    team: ['A Guardian Angel will vote with whoever helps their target. Offer that, and you gain a vote.'],
    against: ['An Angel defends their target whatever that player is. It doesn\'t prove that the target is Town.', 'If your attack keeps failing, use the vote. They can\'t ward that off.'],
  },
  {
    id: 'survivor', name: 'Survivor', faction: 'neutral', type: 'Neutral Benign', aka: ['surv', 'vest'],
    short: 'Just has to be alive when the game ends.',
    card: 'Each night you may put on a bulletproof vest, giving you Basic defense until morning. You have 4 vests. You side with no one and win alongside whoever wins, as long as you are alive when the game ends.',
    goal: 'Survive until the end of the game. You win with whichever faction wins, so long as you are still breathing.',
    how: [
      'You have four vests. Each gives you defense for one night.',
      'A vest stops nearly everything: the Mafia, the [[serial-killer]], the [[vigilante]] and the Coven\'s attacks.',
      'It doesn\'t stop what is Unstoppable: an execution, a [[veteran]] on alert, the [[arsonist]]\'s fire or the final hex.',
      'You win with any side.',
    ],
    play: [
      'Save your vests for the second half, when fewer players are left and you are more likely to be hit.',
      'Wear one the night after you spoke up, claimed or were accused.',
      'Be useful but not important. Nobody kills a player who threatens no one.',
      'Late in the game, your vote can decide it. Side with whoever is winning.',
    ],
    team: ['Promise a Survivor that they will live, and they will usually vote with you.'],
    against: ['Evil players love to claim Survivor, as it explains having no results. Ask about the vests, and keep an eye on them.'],
  },
  {
    id: 'amnesiac', name: 'Amnesiac', faction: 'neutral', type: 'Neutral Benign', aka: ['amne', 'amnesia'],
    short: 'Takes over the role of a dead player.',
    card: 'Each night you may select a dead player from the graveyard and remember their exact role. Cleaned players cannot be remembered. When you remember, your new role is announced to the Town.',
    goal: 'Remember a role, then complete that role\'s win condition. You lose if the game ends while you still cannot remember who you were.',
    how: [
      'You become that role, and now win the way it wins.',
      'The Town is **told** which role you took.',
      'You can\'t take a role hidden by the [[janitor]].',
      'If the game ends before you choose, you lose.',
    ],
    play: [
      'Choose the side that is winning, not the role that sounds fun.',
      'A Town role is the safe choice: the announcement makes you trusted.',
      'An evil role is announced too, so the Town will come for you. Only take one when your new side is about to win.',
      'Don\'t wait too long. A short game can end before you have picked.',
    ],
    team: ['Tell an Amnesiac which dead role your side needs most.'],
    against: ['When the announcement is an evil role, ask everyone what they were before. The Amnesiac has to lie.'],
    unclear: ['Whether the announcement says **who** remembered, or only the role.'],
  },
  {
    id: 'pirate', name: 'Pirate', faction: 'neutral', type: 'Neutral Chaos', unique: true, aka: ['pir', 'duel'],
    short: 'Duels people at night, and wins after two won duels.',
    card: 'Choose a player during the day to duel that night. Your opponent is role blocked unless immune, and winning deals a Powerful attack. You cannot duel the same player twice in a row. You are immune to role blocks.',
    goal: 'Win two duels. You then win alongside any faction, even if you die before the game ends.',
    how: [
      'You pick your opponent in the **day**. The duel is that night.',
      'You pick a weapon and they pick a defense. Each weapon beats one defense: **Scimitar** beats Sidestep, **Rapier** beats Chainmail, **Pistol** beats Backpedal. With any other pair, you lose the duel.',
      'If nobody can read the other, that is a one in three chance.',
      'They are told that a Pirate has challenged them. If they don\'t choose, their last defense is used again. The first time, that is **Sidestep**.',
      'They are role blocked, unless they are immune. If you win, they are attacked as well.',
      'You need two duel wins. After that you have won, even if you die.',
    ],
    play: [
      'Duel every night, from the first day. At one win in three, two wins can take a while.',
      'Use the **Scimitar** on someone who is away or slow to answer. If they have never been dueled and don\'t choose, they get Sidestep, and you win.',
      'Lost to someone? Bring a different weapon next time. If they don\'t choose, they use the same defense again, so the same weapon would lose again.',
      'Duel people the Town won\'t miss. If you kill its [[doctor]], it will hunt you down.',
      'Dueling a suspected killer also blocks them that night, which the Town will like.',
    ],
    team: ['The Pirate needs two wins and has no side. Suggest opponents that suit you.'],
    against: ['**Always choose a defense.** If you don\'t, you get your last one again, or Sidestep the first time, and a Pirate can count on that.', 'Only one weapon beats each defense: Scimitar beats Sidestep, Rapier beats Chainmail, Pistol beats Backpedal. So you win two out of three by luck alone.', 'If you lose, defense still saves you, such as a [[doctor]]\'s heal.', 'The duel blocks your ability that night, unless you are immune. Tell the Town, so nobody waits for your result.'],
  },
  {
    id: 'vampire', name: 'Vampire', faction: 'neutral', type: 'Neutral Chaos', aka: ['vamp', 'vamps'],
    short: 'Bites players to turn them into Vampires too.',
    card: 'Each night the Vampires vote on someone to bite. One vote is picked at random and the youngest Vampire visits the target. A Townie, Survivor, Amnesiac, or Jester with no defense is converted into a Vampire. Anyone else, or anyone once four Vampires are alive, suffers a Basic attack instead. After a successful conversion the Vampires must rest for one night. You share a private Vampire chat with your brood and appear innocent to the Sheriff.',
    goal: 'Convert everyone who would oppose you. The Vampires win once the Town, the Mafia, and every rival killer have been dealt with.',
    how: [
      'A bite **converts** Townies, [[survivor|Survivors]], [[amnesiac|Amnesiacs]] and [[jester|Jesters]] who have no defense.',
      'Everyone else is attacked. So is everyone once four Vampires are alive.',
      'After a conversion you rest for one night.',
      'The youngest Vampire makes the visit, and takes the risk.',
      'The [[sheriff]] sees you as innocent.',
    ],
    play: [
      'Agree on one target. A vote is picked at random, so split votes mean a random bite.',
      'Convert quiet Townies first. They bring a real claim with them, and nobody is watching them.',
      'Stay away from anyone who may be a [[veteran]] on alert.',
      'Keep your old claim after you are turned. Your past nights were true, so they are easy to tell.',
      'At four, you stop growing and start killing. Be ready for the Town to notice.',
    ],
    against: [
      'A player who was cleared earlier can have been turned since. Old results wear out.',
      'Act early. Every conversion is one for them and one less for you.',
      'A [[lookout]] sees the youngest Vampire visit. A heal stops a conversion, because it gives defense.',
    ],
  },
];

export const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
export const rolesOf = (faction) => ROLES.filter((r) => r.faction === faction);

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Roles for what was typed: nicknames (sk, gf, vet) and names first, then kinds ("neutral killing"), then descriptions. */
export function searchRoles(query) {
  const q = plain(query);
  if (!q) return [];
  const score = (r) => {
    const name = plain(r.name);
    if (name === q || r.aka.includes(q)) return 0;
    if (name.startsWith(q)) return 1;
    if (name.split(' ').some((w) => w.startsWith(q))) return 2;
    if (q.length > 2 && r.aka.some((a) => a.startsWith(q))) return 3;
    if (q.length > 2 && name.includes(q)) return 4;
    if (q.length > 2 && plain(r.type).includes(q)) return 5;
    if (q.length > 2 && plain(`${r.short} ${r.card.replace(BOOK, '')}`).includes(q)) return 6;
    return -1;
  };
  return ROLES.map((r, i) => [score(r), i, r]).filter(([s]) => s >= 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , r]) => r);
}

/** '[[id]]', '[[id|text]]' and '**bold**' → [string | {role, text} | {bold: parts}] */
export function parseRich(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(/\[\[([a-z-]+)(?:\|([^\]]+))?\]\]|\*\*(.+?)\*\*/g)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    if (m[1]) out.push({ role: m[1], text: m[2] || (ROLE[m[1]] ? ROLE[m[1]].name : m[1]) });
    else out.push({ bold: parseRich(m[3]) });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
