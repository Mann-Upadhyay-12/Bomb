// The bomb app's changelog, shown under About → CHANGELOG (like the Heist page's).
// Written for players: what changed for them, newest first. CHANGELOG.md has the full details.
// Add a line here whenever a bomb change ships.
export const BOMB_CHANGELOG = [
  {
    date: '2 Jan',
    items: [
      ['Discord script for the bomb', 'a Tampermonkey script (bomb-solver.js) brings the bot\'s messages here by itself. The bombs you can choose are listed at the top with their time and modules, the timer starts when the bomb goes live, each module\'s picture goes to its own card (#1, #2 …), and the answer shows under the module in Discord. Manuals and the serial come along too.'],
      ['Nothing is answered without its manual', 'every module that needs this game\'s manual, the serial or a rule diagram now asks for it instead of answering from an old game\'s table or a guess. Wire Sequences, Piano, Hangman, Logic, Complex Wires, Diagram and Batteries used to.'],
      ['Morse Code has a manual', 'its frequencies change every game, and the ones built in were an old game\'s. Paste the manual: the answer is the frequency now, with the strikes counted in.'],
      ['Limbo gives the frequency', 'paste its colour table (it changes every game) and the GIF: the answer is the frequency of the key\'s colour, with the strikes counted in. Without the table it still says the colour.'],
      ['Needy modules', 'with the script, a red line at the bottom of the screen, in Discord too, says what they want: the Breaker is OFF, the one module the Eye allows, and which module to power cycle when Bluescreen crashes, with the seconds left. It goes when that is over.'],
      ['Bluescreen', 'when the lights alone don\'t settle the answer, it asks for the crash message (its counts decide) instead of naming a module.'],
      ['Still needed', 'under the tabs of a level: the serial and every manual nobody has given yet. Tap one to open its module.'],
      ['Solved modules', 'with the script, a module whose light turns green on the bomb gets a ✓. When the bomb detonates, the timer stops and it says why.'],
      ['Two of the same module', 'press "Enter Movements" on Maze #1 in Discord and #1\'s answer is copied, never #2\'s.'],
      ['Best pick', 'the bombs on offer show their Mora and about how long their modules take. BEST PICK is the most Mora you can still do in time. The times are estimates.'],
      ['Complex Wires: no answer before the wires are in', 'with only the rules pasted it said to cut all six.'],
      ['Wire Sequences and Simon on the room\'s answers board', 'their answers were missing there.'],
      ['Opening #2 from the answers board', 'for modules shown as cards side by side it opened an empty page. It opens the card now.'],
    ],
  },
  {
    date: '1 Jan',
    items: [
      ['Rooms: an old page is found out', 'a tab opened before an update keeps the old version, and then it can miss what teammates paste: a helper\'s Echo stayed on the first word for a whole bomb. Now that player gets a RELOAD NOW bar, and the others see whose page is old.'],
      ['Echo: see that your teammate has the answer', 'under the answer it says "✓ … SEES THIS TOO". If only their page has one, yours shows it. Reloading in the middle of a stage is fine now.'],
      ['Echo: a new picture and a new list every stage', 'paste both in any order, one of you each. The answer only shows when both are new. Before, the first of the two was answered with the other half of the last stage, which could be a wrong word.'],
      ['Screenshots and phone pictures', 'a JPEG, a zoomed picture or a screenshot with Discord around the module could be read wrong without a word: Mines got wrong numbers, Hangman one blank too few, Pipes extra rows, Piano the wrong clef, and a whole-bomb picture lost modules. The module is now cut out of the picture first. If it still can\'t be read for sure, it says so.'],
      ['Rooms: five more modules share what you change by hand', 'Chess pieces, Mines squares, Blackjack cards, Simon colours, and the buttons and counts in Symbols. Symbols cells you correct inside a grid still stay on your own screen.'],
      ['Rooms: corrections stay when a teammate opens the module', 'in Symbols and Batteries, someone opening it later could be shown an answer without your corrections.'],
      ['Rooms: several pictures at once', 'dropping a few files together, or pasting a second one while the first was still being read, could take half a minute to reach your teammates. They get it as soon as it is read now.'],
      ['Simon puts the stages in order', 'GIFs pasted out of order are sorted by their stage, and it tells you when a stage is missing.'],
      ['Rooms: what you tap or type reaches everyone', 'in Hangman, Logic, Queens, Maze, Diagram, Circuit, Limbo, Wires, Wire Sequences, Wire Placement, Pipes and Astrology, only pictures were shared: a letter tapped in Hangman, a formula typed in Logic or a corrected colour stayed on your own screen. Now your teammates see it at once, and it is still there after a reload.'],
      ['Hangman takes five-letter lists', 'a manual made of common words (LARGE, WORLD, HOUSE …) was taken for the Password list and refused, so nobody in the room got it. It also no longer notes a missed letter that was only suggested from the last bomb\'s list.'],
      ['Paste a manual from any module', 'the text goes to the module it belongs to, and a line says where it went. Before, it only worked with that module open.'],
      ['Whole-bomb pictures with Queens in them', 'some were refused as "a QUEENS / COMPLEX WIRES picture", because of the orange squares on the Queens board. Logic is now filled from the whole-bomb picture too.'],
      ['Complex Wires: no more false "look unsure"', 'every letter of the rule diagram was right, but ten of them were marked to check.'],
      ['Balance reads small and cropped pictures', 'a small crop of C₉H₂₀ came out as XH20, because the tiny ₉ was taken for part of the C. Pictures cropped right around the equation used to lose letters at the edges, and are read whole now. It also warns you when a small number wasn\'t clear and balancing can\'t confirm it, or when the text is cut off at the edge.'],
      ['Wires shows its working', 'the rules are listed under the module like on The Button: what is true, what isn\'t and what is still unknown. Without an answer it says what is missing (the serial, the number of needy modules, the colour of wire 2 …), and before the picture is in you see every list.'],
      ['The Button: "Button region too small"', 'some labels (ABORT, for one) have a letter right in the middle of the picture, and the search for the button got stuck inside it. It reads them now. A new picture also no longer keeps the last button\'s number.'],
      ['Queens finds the board', 'a screenshot of any size or crop is read now; before, the board had to be in exactly one place or the colours came out wrong. A picture of the whole bomb fills Queens too, and the board below is drawn in its real colours so you can compare. Without 8 colours it gives no answer.'],
      ['Wires reads screenshots', 'about a third of the ways to crop or zoom a screenshot of it were misread.'],
      ['Hangman reads the letters', 'it used to take a new letter for the one it had suggested and remember its shape, so after a strike it could see K as R in every game from then on. Now the letters are read from the picture, wrong ones noted earlier are corrected, and the old remembered shapes are gone.'],
      ['Hangman and strikes', 'with a strike between two pictures it asks which letter missed instead of assuming. When the letter that showed means there was a strike nobody set, it offers to set it. When no word fits, it offers the words that do if a miss counted as an earlier letter.'],
      ['Rooms: a manual that didn\'t show', 'with the site open in two tabs, a teammate\'s manual could reach one of them and leave the other on NOT LOADED.'],
    ],
  },
  {
    date: '31 Dec',
    items: [
      ['Word Search reads from the whole-bomb picture', 'its 5×5 letters are read by shape from the card in the picture, and the cards are now cut out at exactly the right size. Password reads its letters by shape too: quicker, and it no longer needs the text reader to have loaded.'],
      ['Pictures pasted quickly aren\'t lost', 'a picture that came while another was still being read used to be dropped without a word (a Password row, for example). Now every one is read, in order; where a picture replaces the last one, the newest counts.'],
      ['The whole bomb and wrong pictures, on every module', 'Simon Says, Wire Sequences, Batteries, Diagram, Laundry and Wire Placement took any pasted picture as their own: a whole-bomb picture wasn\'t shared out, and Wire Sequences even gave an answer for a Memory picture. They check it first now, like the others.'],
      ['No old answer next to a new picture', 'when a picture can\'t be read, the module says so in red and the last bomb\'s answer goes away. Before, some modules said nothing and left the old answer up.'],
      ['Smaller fixes', 'Mines starts over by itself on a new bomb\'s board. Chess doesn\'t mix a new puzzle with the last one\'s other colour. Complex Wires takes the needy module and the number of modules from the level, and says when it still needs the serial. Diagram warns when the circle letters weren\'t read, instead of answering with placeholder letters. Wires asks for the colour of a wire it couldn\'t read (it counted as black), and "there is a red wire" is true with two of them as well. Queens says when the colours were probably misread. Laundry\'s manual pages can come in any order.'],
      ['Pasting picture links', 'a link now loads even if the cursor is still in SERIAL, the timer or another box, and it is found among other words, in ||spoilers|| or <brackets>. Two links pasted one after the other are read in that order.'],
      ['When a link doesn\'t load, the box says why', 'it expired (and how long ago), the bot deleted or replaced the picture, it is a link to the message, Discord can\'t be reached, or it was too slow. TRY AGAIN loads it once more. If you still see a picture in Discord but its link is dead, right-click it → Copy Image: that always works.'],
      ['Astrology: the "23 stars" label', 'the module now writes its number of stars in the corner, and those letters were counted as stars too. They are skipped, and the label is shown next to the count so you can compare the two.'],
      ['A calmer page', 'laid out like the Heist page now: one box at the top for the bomb (timer, strikes, serial, New game) and the modules, then the answer first, and the drop box and details under it. Things that were on the page twice are gone: the serial is only typed in the top bar, and there is one clear button per module. The last picture sits next to the drop box.'],
      ['Timer and needy reminder are one button', '▶ TIMER starts both, and the needy countdown shows next to the clock. To correct the time, click the clock and type what the bomb shows (642 is 6:42), then Enter.'],
      ['Several copies', 'HOW MANY is a small menu at the end of the title line, next to 📖 MANUAL. "✕ LEAVE LEVEL" is at the end of the level\'s modules.'],
      ['The game\'s Paperfix patch', 'Maze is 6×6 (an 8×8 picture is still read as one), Mines counts on 10 mines, Word Search no longer looks along diagonals. Morse shows one word: the red and blue lights are gone. Piano has no key signature field. Chess shows the best moves only, without the blunders, and copies the move by itself when only one side has a checkmate.'],
      ['Strikes', 'the bomb now forgives two mistakes. STRIKES 0 / ✗ / ✗✗ in the top bar sets how many there are (tap it by hand after a mistake, or to correct it); the running timer loses 1:00 for the first and 2:00 more for the second. A picture of the whole bomb sets it by itself from the lit ✗ at the top. New game and a new level start at 0.'],
      ['Every module follows the strikes', 'each answer is changed by the game\'s strike rule for it (the password backwards, the next wire, the maze turned around, 0.01 more on Piano …), and a red line above the answer says what was changed. Mines keeps the count from when its picture was pasted, with a switch if that\'s wrong. Memory: if you pressed a stage\'s button before the strike, say so with the button under the answer. Knobs keep the rule of the lights they were read with, until you say the lights changed. Limbo only shows the reminder.'],
      ['Simon Says: the new table', 'the manual with a row for 0, 1 and 2 strikes is read from its picture, so there is one answer, PRESS, instead of EVEN and ODD. An older table still gives both.'],
      ['Laundry only in levels that have it', 'regular bombs don\'t have it any more, so it\'s gone from the module list. A level with Laundry in it (from Generate Level or a bomb picture) still shows it.'],
    ],
  },
  {
    date: '30 Dec',
    items: [
      ['Type the timer without the ":"', 'phone number keypads don\'t have one, so just type the digits: 642 becomes 6:42 (the last two are the seconds). In the top bar, Generate Level and Batteries. Typing the ":" still works.'],
    ],
  },
  {
    date: '28 Dec',
    items: [
      ['Symbols reads from the whole-bomb picture', 'a picture of the bomb during the game now fills Symbols\' four keypad buttons too. The helpers\' grids still need their own pictures.'],
    ],
  },
  {
    date: '15 Dec',
    items: [
      ['Wires: two new kinds of rules', '"all characters are unique" (and "no character repeats", "not all characters are unique" …) is checked against the serial. Rules on the number of modules ("more than 5 modules on the bomb", "an odd number of modules", needy modules) take the count from the level you opened: every card on the bomb counts, the ones this app can\'t solve too. Type a number in MODULES ON THE BOMB to change it, or when no level is open. The Button\'s module counts fill themselves from the level too.'],
      ['Generate Level waits for you', 'a board picture with the timer under it (the level\'s selection screen) dropped into Generate Level no longer starts the level straight away. It fills the module list and the timer box so you can check, name or save it; ▶ START LEVEL starts it. Dropped on a module, it still opens the level at once.'],
    ],
  },
  {
    date: '14 Dec',
    items: [
      ['Levels aren\'t saved by starting them', '▶ START LEVEL (and a dropped selection screen) no longer adds the level to My Levels every time. Press 💾 Save level to keep one. The sidebar keeps the last level you played, marked NOT SAVED, with ☆ SAVE; the next level replaces it. Generate Level\'s saved list has Delete all for the old pile. My Levels also shows in the sidebar again (it was squeezed out of sight).'],
      ['The sidebar opens smoothly in Firefox', 'opening the missions sidebar froze Firefox for a moment (a blur effect behind it). It\'s gone, and the sidebar now slides in at full speed.'],
      ['A drop can\'t replace the page any more', 'a picture or link dropped where no picture box takes it (Battleship, About, the open sidebar, or a picture dragged from the page itself) used to be opened by the browser instead of the app, losing your pictures and answers. Now nothing happens. Drops into picture boxes work as before.'],
      ['Rooms: nothing gets lost any more', 'a paste that didn\'t reach the room (a hiccup in the connection, or too many changes at once, like a whole-bomb picture) is now sent again by itself until it gets there; the room bar says "Sending a change again" meanwhile. Before, it was dropped: your teammate might have seen it, but a reload or a late joiner didn\'t get it. Also fixed: changes from a teammate could be undone by an older copy when your app read the room again, things pasted in the second after a reload were never sent, and joining from an invite link stopped your app catching up after you switched tabs.'],
      ['Rooms: one level for everyone', 'whoever opens a level (from MISSION, GENERATE LEVEL or a dropped bomb picture) moves the whole room to it, not only the host. If two people pick at once, the later pick wins for everyone.'],
      ['Rooms: anyone can start a New game', 'any player can press NEW GAME (twice) to clear the room for the next bomb. The DEFUSER / HELPER tags are gone: everyone can paste everything anyway.'],
      ['Wire Placement: a table for each module', 'every Wire Placement on a bomb has its own table, and the app used to keep one table for all of them, so pasting the second module\'s table changed the first module\'s answer. Now each card keeps the table pasted into it: paste each module\'s table and its picture into its own card (any order). CLEAR empties both.'],
      ['Pipes: a tab for each one in a level', 'a level with two Pipes now has a PIPES #1 tab and a PIPES #2 tab, each its own page, instead of one page with two cards. ALL MODULES keeps the cards and the modules-to-solve bar.'],
    ],
  },
  {
    date: '13 Dec',
    items: [
      ['Drop the whole bomb on any module', 'a picture of the bomb during the game (all its module cards) can be dropped or pasted on any module. The app makes the level from it if the one open isn\'t this bomb, then hands each card to its module as if you had pasted it there: The Button (colour and label), Circuit, Knobs (the lights), Switches (where they are and where they go), both Passwords (a row each), Piano (the notes) and Echo (the word), and since 14 Dec Balance (the equation), Wires, Astrology (stars and the 4 symbols), Wire Placement, Complex Wires (colours, lights, stars), Memory (display and buttons), Diagram, Hangman (how many letters), Blackjack (the dealer\'s card) and Maze (the yellow goal: the red start isn\'t on the bomb view, so tap it or paste the maze\'s own picture). Bluescreen gets the whole picture and counts the green and red lights, also when you paste it into Bluescreen itself. Mines shows its open squares without numbers there and Who\'s on First is blank, so those still need their own pictures. Rubik\'s Cube and Pipes are grey on your side, Simon / Limbo / Morse are GIFs, so those still need their own pictures.'],
      ['The level picker screen makes the level', 'drop the level\'s selection screen (the board with the red timer under it) on any module, or in Generate Level: the level opens at once with its modules in board order, and the top bar\'s timer is set to the board\'s time. The cards on that screen don\'t show the real puzzles, so nothing else is read from it.'],
      ['A typed time no longer starts the timer', 'typing what the bomb\'s timer shows (6:42) and Enter now only sets it: press ▶ to start from there. While the timer runs, a typed time still corrects it.'],
      ['Wrong picture? The module says so', 'every picture is checked first (it takes a few milliseconds): a MAZE picture pasted into Piano now says "That\'s a MAZE picture, not PIANO" and reads nothing, with READ IT ANYWAY if you meant it. And if a module ever crashes, only that module shows the error with a ↻ RESET MODULE button: the rest of the site keeps working (a wrong picture in Rubik\'s Cube once took the whole page down).'],
      ['Piano: the bot\'s message and the picture together', 'select the bot\'s message with its picture in Discord and paste (or drop) it: the key signature comes from the text and the notes from the picture. The message alone, pasted anywhere, sets the key too.'],
      ['Maze from screenshots', 'the defuser\'s maze picture is read wherever the grid is, at any size. It used to be read at the fixed spot of the 440×440 picture, so a screenshot put the dots in the wrong cells. The helper\'s screenshot with Discord\'s red icon above it is no longer mistaken for the defuser\'s.'],
      ['Rooms: direct links', 'teammates\' apps now also connect straight to each other (WebRTC) when your networks allow it: changes skip the relay. The room panel shows ⚡ DIRECT next to a teammate with a link; the DIRECT LINK switch turns it off on your device (a direct link shows your IP address to the others). The relay and the site\'s server stay as the backup, so nothing gets lost when a link can\'t be made.'],
      ['Rooms: typing shows as you type', 'text you type in a room (Memory\'s labels, manuals, lists …) now reaches teammates as you type, not in 0.3-second steps. And two people changing the same thing no longer lose a change: the newest one wins in everyone\'s app. Before, a change from a teammate that came in while your own was still being saved was dropped until someone typed again.'],
      ['Rooms: Word Search list and Logic', 'the Word Search word list now reaches teammates (it stayed on each device), and Logic\'s box shows a teammate\'s P–T values (they were used, but the box kept your old text).'],
    ],
  },
  {
    date: '28 Nov',
    items: [
      ['After nuking 69 bombs # prefix is finally gone!'],
      ['Generate Level reads the bomb\'s timer', 'paste a board with its timer (the red 06:00 under the modules) and the level keeps that time: ▶ START LEVEL then starts the top bar\'s timer at 6:00, 3 seconds after you press it (it shows "in 3, 2, 1" and waits), and the needy reminder with it. The time is in a box under the level\'s modules if it needs fixing, and a saved level\'s ▶ Start does the same. A board with no timer on it leaves the timer alone.'],
      ['Chess answers in UCI', 'the move is now given as d1f7 instead of Qxf7#: the game\'s bot sometimes misreads the + and # in SAN. It\'s what gets copied too. SAN is still under the answer, with its own copy button.'],
      ['The Button reads yellow right', 'the game\'s yellow button is a warm amber, and the app called it ORANGE, so a yellow rule was skipped (7s instead of 12s). It now reads YELLOW. A button whose colour sits right between orange and yellow says "check" on the colour.'],
      ['Switches in a room: one answer for everyone', 'the switches picture and the Helper\'s forbidden list now land in every teammate\'s Switches, whoever pastes them, so everyone gets the same flip order. No answer shows until the forbidden list is in (a route without it can walk into a forbidden state); if this bomb really has none, press THIS BOMB HAS NO LIST.'],
      ['Rooms: changing how many modules no longer crashes', 'in a room, after a Diagram strip added a second card, tapping 1 (or any other number) in the modules-to-solve bar made the count jump back and forth until the page crashed. Your own change was being read back as a teammate\'s. Now only a teammate\'s change is copied to your app, and yours goes to the room once.'],
    ],
  },
  {
    date: '27 Nov',
    items: [
      ['Simon Says: EVEN on the left', 'EVEN is now on the left and ODD on the right, on phones too (the COPIES: buttons follow). With several Simons on a computer, each one\'s paste box sits small in the middle: EVEN | paste | ODD.'],
      ['Diagram follows the serial again', 'the serial in the top bar picks the region: no vowel → the SHADED region, a vowel (A E I O U) → the UNSHADED one (the old rule had these the wrong way round). A line under the switch says why. Tap the other side of SHADED / UNSHADED to override it for that diagram; ↺ FOLLOW SERIAL or CLEAR goes back to the serial.'],
      ['Morse', 'reads GIFs whose dashes are only about twice as long as a dot. The app counted anything up to twice the shortest flash as a dot, so a 600 ms dash next to 300 ms dots was read as a dot and a red-light QUEST came out as "QCUT". It now learns the dot, dash and gap lengths from each GIF.'],
      ['Word Search in Chrome', 'an I was read as E in Chrome, so words with an I were missed ("NO WORDS FOUND" for DISH). I is now read by its shape, like most letters, so every browser reads it the same. The backup letter reader (still used for B and Q) also gets a second try when it isn\'t sure, which is what read the I right.'],
      ['Bomb timer', 'a timer in the top bar counts down from 8:00, for modules that may only be disarmed while a digit is on the timer (a 5 shows at 5:xx, x:5x and x:x5). Press ▶ TIMER as the bomb starts, or type what the bomb\'s timer shows (6:42) and Enter to start or correct it. It starts and stops together with the NEEDY REMINDER, and with Batteries\' ▶ 8:00: press any of them and all run. In a room, one player\'s ▶ starts everyone\'s. NEW GAME stops it; picking another level no longer stops the needy reminder.'],
      ['MISSION', 'the levels button at the top says MISSION (it said MISSIONS / SECTIONS).'],
      ['Balance reads letters by their shape', 'the app now knows what this game\'s letters, digits, brackets and + look like, cut from the 18 Balance pictures players sent, and reads them by shape first. Tesseract is only asked about a letter it hasn\'t seen yet. "Sn + CH₃COOH → Sn(CH₃COO)₂ + H₂", "Ca(NO₃)₂ → CaO + NO₂ + O₂" and "Al + ZnSO₄ → Al₂(SO₄)₃ + Zn" read right now (they came out as SrNi…, Ca(NO)₂ and …+ An), and most equations are read without Tesseract at all, so it answers faster. A letter cut in pieces (the n of "Sn(") is put back together, and the foot of a bracket stuck to a small number is taken off. If a Balance picture still reads wrong, press ⚑ WRONG ANSWER?: each new picture teaches it more letters.'],
    ],
  },
  {
    date: '26 Nov',
    items: [
      ['Laundry shows only what to press', 'a button that is already on the right symbol is left out of the answer, the copy line and the cards (the note under them names it). This only happens when the app knows where the tiles start: Load 1, or after a module picture. On a later load without a picture all four still show, with the * caveat.'],
      ['Rooms: whoever pastes, reads', 'in a room, the app of the person who pastes a module picture reads it and sends everyone what it read (the notes, the cube, the letters …) and the answer. Your app no longer reads a teammate\'s picture. The picture itself shows last, small, under the picture box (tap it to see it big). Works for Piano, Rubik\'s Cube, Memory, Password, Who\'s on First, Button, Batteries, Word Search, Echo, Balance, Knobs, Bluescreen, Laundry and Complex Wires; the others work as before. Everyone in the room: reload once after this update.'],
      ['Rooms: no more old answers', 'when a teammate pastes a new picture, the module\'s answer shows ⏳ UPDATING until the new answer is in, so nobody enters the old one.'],
      ['Room reports', 'a ⚑ WRONG ANSWER? sent in a room also sends the room\'s copy of that module: every picture pasted into it, who pasted each, and everyone\'s answer.'],
      ['Rooms: quicker small things', 'which module each teammate is on shows at once (it lagged up to 6 seconds), and answers reach the answers board straight away.'],
      ['Paste text manuals anywhere', 'Who\'s on First\'s manual pasted with Ctrl+V anywhere on the page now loads. Before, it was only taken when it had both "Step 1" and "Step 2" in it. Paste Step 1 and Step 2 together or one at a time, in either order: one step keeps the other. Laundry (manual and load message), Logic (P–T values), Battleship (enemy fleet), Bluescreen (crash message), Search (word list) and Knobs (the table as text) take a Ctrl+V anywhere too, and Piano, Wires and Memory recognise more ways their manuals are written.'],
      ['Several Rubik\'s Cubes', 'Rubik\'s Cube opens as one page with a card per cube, like Balance: pick how many under MODULES TO SOLVE (a level picks it for you), then paste each cube\'s picture into its own card.'],
      ['Room timings', 'the room panel shows how long things take on your device: the link to each teammate, and for each picture how it came, how long it took to arrive and when its answer showed. COPY TIMINGS copies them, to send the owner after a game.'],
      ['Rooms are much faster', 'what you paste or tap now goes straight to your teammates over the live connection, from the server nearest each of you, instead of through the site\'s server first. The site still saves everything for reloads and late joiners.'],
      ['Module settings are shared in a room', 'Complex Wires\' EDGE CONDITIONS, rules and wire switches, the Knobs lights and disarmed count, and the modules ticked in Bluescreen now change for everyone in the room as you tap them.'],
      ['"# " before copied answers is off by default', 'copied answers no longer start with "# " unless you tick it in Settings. If you ticked it (or unticked it) before, your choice stays, and whatever you pick is kept on this device until you change it.'],
      ['Rooms play the host\'s level', 'make a room while on a level (1.2, or one you made with GENERATE LEVEL) and everyone who joins opens that level instead of all the modules; make it in ALL MODULES and they get all modules. When the host picks another level, everyone goes with them. You can still look at another level yourself: the room panel shows the room\'s level and a GO TO IT button.'],
      ['Memory and Simon: one drop, one stage', 'a picture dropped on the module\'s card but outside its picture box was taken twice, so Memory saved a stage twice (stage 2 answered as stage 3) and Simon added the same GIF as two stages. It is taken once now. Memory also goes by the stage lights on the picture: one lit light is stage 2 whatever was pasted before, and the same picture pasted again changes nothing. A Simon GIF of a stage already in the list replaces it instead of adding one.'],
      ['No login needed', 'the solver now opens for everyone, no Discord login. A login is only needed for rooms (👥 ROOM → LOG IN WITH DISCORD); an invite link keeps its room through the login.'],
      ['⚑ WRONG ANSWER? for everyone', 'anyone can send a wrong answer to the owner now, logged in or not (up to 10 an hour without a login).'],
      ['Mines', 'a 5 is no longer read as a 3. The game\'s 5 is a darker red than its 3, and the app read both as 3, so it could call squares next to a 5 safe. If a board still reads wrong, press ⚑ WRONG ANSWER?.'],
      ['Rooms: answers board, kick, shared taps', 'the room panel lists every module\'s answer from every player: "✓ 2 agree", or each answer in red when two apps disagree (a misread picture on one side); tap a row to open that module. The host can remove a player (✕). Battleship\'s hits and misses, Piano\'s clef and key, the Diagram SHADED / UNSHADED switch and Laundry\'s counts are shared too, so a tap on one phone shows on the others.'],
      ['Rooms: play one bomb together (new)', 'press 👥 ROOM in the top bar to make a room for 2, 3 or 4 players, then 📋 COPY INVITE and paste it in Discord; friends open the link (or type the code) to join. In a room everyone gets what anyone pastes: the serial, every manual and word list, the module counts, and each module\'s pictures in the same card (Password #2 is everyone\'s Password #2), so the helper pastes the manuals, the defuser pastes the modules, and everyone\'s app shows the answers. A card\'s CLEAR clears it for the room. Only the host starts a NEW GAME, for everyone. Solo play works as before.'],
    ],
  },
  {
    date: '25 Nov',
    items: [
      ['Several of the same module', 'Wires, Memory, Echo, Balance, Limbo, Pipes, Blackjack and Hangman now open as one page with a card per copy, like Password: pick how many under MODULES TO SOLVE (a level picks it for you). Wires, Memory, Echo and Hangman share one manual — paste it once (Ctrl+V anywhere) and every card uses it; the others are independent, a picture or GIF per card.'],
      ['Switches', 'answers as soon as it has the switches, in any order: paste the picture first and the forbidden list after (or the other way round) and it solves again by itself — no SOLVE button. Paste the Helper\'s forbidden list anywhere on the page; it finds the UDDUD states in any wording.'],
      ['Tidier new modules', 'Blackjack, Battleship, Batteries, Wire Placement and Laundry lay out like the older modules: their settings sit in a panel, Laundry\'s manual folds into a one-line 📖 MANUAL bar once loaded (edit opens it), and Blackjack has a SAMPLE.'],
      ['Wires, Memory and Echo (new)', 'three modules the app didn\'t have. Wires: paste the manual\'s 3–6 wire lists once, then the Wires picture: it reads every wire\'s colour (black ones too) and says which one to cut. Memory: paste the manual once, then each stage\'s picture: it reads the display and the four buttons and remembers every press for the later stages. Echo: paste the word list once, then each picture: it reads the word and copies its pair. These manuals haven\'t been seen yet, so if a rule shows as ⚠ unclear, send the manual.'],
      ['Bluescreen (new, needy)', 'when the screen crashes, paste the bot\'s crash message (or the crash picture: it reads the error number) and it applies the rules with the serial from the top bar: "power cycle the 2nd disarmed module". In a level, tap the modules that were disarmed at the crash and it names the module ("Maze"). With one disarmed module the answer is that one straight away.'],
      ['Balance', 'reads all 15 game pictures players sent, including "HCl + Cu(OH)₂ → CuCl₂ + H₂O", "K + H₂O", "Li₂O + HCl", "NiO + HCl" and "Cr(OH)₃" (H₂O read as "HgO" before), and many equations like them: Cu / Au / Mn / Zn letters that touch, a curled "l" before a small number (Cl₂, AlCl₃), Li / Ni / Si, Mg / Ag / Hg, CH₄ / NH₄ / SO₄, "Cl" letters that touch. A reading that balances but can\'t be right (a small number missing, an element puzzles never use, "Cl12") is no longer taken as the answer: it is shown with a warning to check it against the picture.'],
      ['Cyberpunk 2077 theme', 'the backdrop is now the Samurai picture (it replaces the skyline drawing). Settings → THEME & COLORS → Dim dims it like your own background picture, and a background picture of your own still replaces it. Heist\'s Cyberpunk theme has it too.'],
      ['Astrology', 'a star list that spells a name a little differently is read now: this game\'s list says "Chameleon" (the first game\'s said Chamaeleon) and it showed "not recognised: Chameleon". A name one or two letters off is matched to the one constellation it is closest to, never guessed between two. A sky map whose orange borders came through faded is read right too: the borders were read as 4 extra symbols and Vela went missing.'],
    ],
  },
  {
    date: '24 Nov',
    items: [
      ['Logic', 'a false result is now a red chip, and its copy button is red too (true ones stay green), instead of a FALSE word above it. The P–T values are kept after a reload until New game, and a phone\'s copy of them from Discord (with the **bold** marks) is read. The workbench shows each formula with every letter green or red by its value, so a misread letter stands out. A stage that needs an earlier one says it is waiting for it. ⇒, &&, ||, * and + are understood as →, ^, V.'],
      ['Yuza and Dixie themes', 'two new themes in Settings → THEME & COLORS (and in Heist\'s Theme Colors), named after the site\'s first two players. Yuza: mainly black with blood red and purple, a vampire night with a full moon, bats, a cathedral and roses. Dixie: light blue and lavender, a starry night above the clouds. Their names are in About → Credits too.'],
      ['Faster', 'opening the missions sidebar, switching modules and opening Settings no longer redraw every module you have open, so they respond right away even late in a game. Hangman opens about 3× faster (same answers).'],
      ['Manuals on phones', 'every manual picture now has its own 📖 box on a phone, right where the module asks for it: long-press it → Paste the manual\'s Discord link (or the picture). On a computer you paste a manual anywhere on the page, but a phone has nowhere to paste outside a box, so the manual link had no obvious home. Knobs, Simon, Astrology sky map, Laundry, Batteries, Wire Placement, Symbols, and the Wire Sequences / Circuit / Maze manual bars. A box in a card loads into that card; the bar\'s box into the selected card. A link pasted into a manual\'s text box (also on a computer) now loads the picture instead of becoming text.'],
      ['Cyberpunk 2077 theme', 'a new theme in Settings → THEME & COLORS (and in Heist\'s Theme Colors), in the game\'s own colours: yellow #FCEE0A, cyan #00F0FF and red #FD0130 from cyberpunk.net, the menus\' red text and near-black from the game. Rajdhani lettering, square panels with a red corner, cut-corner buttons, cyan drop boxes, and a Night City skyline with scanlines behind the page. A background picture of your own replaces the skyline; changing a colour by hand turns the look off.'],
      ['Mines', 'the last step of a board can be settled by the mine count: the game always hides 16 mines. When the numbers allow two layouts (like "J7 is a mine, or else J5 and J8 are"), the one with 16 mines is the answer, and a note says which squares only the count decided. MINES shows how many of the 16 are found; if a reading can\'t hold 16 mines, a warning asks you to check the board.'],
      ['Button', 'rules that compare two kinds of serial character are understood now: "serial has at least as many letters as digits" was shown as ⚠ unclear. Also "more / fewer … than …", "no more … than …", "as many … as …", "the same number of … and …", for letters, digits, vowels, consonants and odd / even digits.'],
      ['Hangman', 'a screenshot with no letter filled in now counts as a miss even when it is the first one you paste: after a first guess that missed (just the head drawn), the guessed letter is marked as not in the word, so you no longer have to tap "No X" by hand.'],
      ['Auto-copy', 'an answer that arrives after you have left the page (a manual still being read when you went to Discord) is no longer copied over what you copied there — pasting a manual used to put the previous stage\'s answer in instead. The answer says ⚠ NOT COPIED — CLICK HERE; one click copies it. While you stay on the page, auto-copy works as before.'],
      ['Balance', 'the equation reader handles pictures of any size much better. Touching letters are pulled apart ("Al", "i(", "CO" were read as one letter); a small ₈ is no longer read as 6; a subscript glued to the line\'s last letter is cut off ("CO₂ +" before a wrap read as "CO"); a full-height P is no longer "p". When no reading balances, one or two characters OCR often confuses (a ₃ read as S or g, an unread digit, a lost bracket) are swapped for the version that balances, and the status line says so. If several different fills would balance it doesn\'t guess: you get the "doesn\'t balance" warning instead.'],
      ['Batteries', 'the table reader no longer turns a 3 into an 8 ("Under 3V total" read as "Under 8V") or 4.5V into 4.6V: the condition words are now cut out of the picture so bold white text keeps its shape. A short "Has" / "No" row with one letter misread ("Hag") is still understood, and a voltage no batteries can add up to (anything but 1.5, 3, 4.5, 6, …) gets "⚠ check the number".'],
      ['Laundry', 'a Load 1 answer now always says how many presses each button needs, also without the module picture: Load 1 always starts on 30°C, High heat, 150°C, Bleach, and each press steps to the next symbol in the sheet\'s order (both confirmed by players\' worked example: 40°C, Low heat, Iron, Non-chlorine bleach = 1, 4, 2 and 11 presses).'],
      ['Theme & colors', 'Settings → THEME & COLORS replaces CUSTOMIZE BACKGROUND, like Heist\'s Theme Colors: a background colour now recolours the panels, borders and text too (a light colour gets dark text), plus an accent colour, 10 ready themes (Midnight, Parchment, Slate, Forest, Wine, Ocean, Violet, Paper, Sand, Mint), a checked picture link with a Dim slider, and Reset all colors. The accent reaches every highlight and glow, and 5-Chess follows the theme too.'],
      ['Chess', 'fixed a wrong answer now and then (like c4 for Black where Qc1# was mate): when a solve was replaced by a new one (the second picture arriving while it still thought), a search could get the move of the search before it. Each search now waits for its own answer from Stockfish, and a move that is not legal on its board is never shown.'],
      ['5-Chess (level 6.4)', 'every answer comes from Stockfish now (the old CSV answer book is gone), through the same fixed engine as Chess.'],
      ['Diagram', 'the serial no longer picks SHADED / UNSHADED: the switch does, SHADED to start.'],
      ['Search', 'the word list is now the full 628-word bank (it had 48 words), for everyone. Each device starts from the new list; edits in the box are still saved.'],
      ['New game', 'one button in the top bar (and in Settings) forgets everything that changes per game: the serial, the Astrology map and list, the Circuit / Knobs / Wire Sequence / Piano / Simon / Batteries / Wire Placement / Laundry tables, the Button checklist, the Hangman list, the maze strip, the Symbols grids and every screenshot. Press it twice: a single press does nothing.'],
      ['More settings', 'needy reminder 3, 5, 8 or 10 seconds before each 30-second mark, with an optional beep (▶ Test beep). Choose which modules the picker shows (levels still show all of theirs). The page opens on the module you used last (can be turned off). Working panels: as each module sets them, always open or always closed.'],
      ['Phones', 'every module checked on a phone. Bigger buttons, and text boxes that no longer zoom the page on an iPhone. The answer says TAP TO COPY, COPIED ✓, or ⚠ NOT COPIED when the phone refused the auto-copy (iPhones only copy on a tap). The maze has a START / GOAL switch, since phones have no right-click. The maze, chess and Who\'s on First boards fit the screen. Paste boxes say how to paste on a phone. Knobs and Battleship manuals copied on a phone are read too.'],
      ['Settings', 'Auto-copy answers (COPY ON DECODE): one switch for every module and Heist, remembered on this device. Untick it in About & Settings to keep it off.'],
      ['Manuals on phones', 'a list copied from Discord on a phone (like the Astrology star list) comes with Discord\'s ** marks, so it wasn\'t read and step 2 stayed red. Now it is, wherever you paste it, for every pasted manual. On a phone the 📖 MANUAL box opens by itself until a manual is loaded.'],
      ['Website', 'log in with Discord to use the solver on the website. The page only runs there: a saved copy shows a message instead of the app.'],
      ['Phones', 'picking Heist or Bombs, and the ⇄ HEIST / BOMBS link, no longer reload the page. A phone opening the downloaded .html may refuse to read the file a second time, so the page never got past the choice. The back button now goes back to the choice too.']
    ]
  },
  {
    date: '23 Nov',
    items: [
      ['Needy reminder', 'now a notification, so it shows over Discord or any other window, 5 seconds before each 30-second mark (the countdown still restarts every 30 s). Allow notifications when the browser asks; if they are blocked, the old pop-up is used and the button shows 🔕.'],
      ['New modules (in progress)', 'Wire Placement, Laundry, Batteries and Battleship. Wire Placement: paste this game\'s table once, then the module picture, and it lists the wires to cut. Laundry: paste the manual once per game, then each load\'s bot message. Batteries: paste the rules table and the batteries picture for the order to disarm the modules in, and when each timer digit shows. Battleship: paste the fleet list, mark hits and misses, and it says where to fire next.'],
      ['Logic', 'a false result says FALSE above it in red, so α=F can\'t be mistaken for a true one. A stage that is only β (nothing else in the grid) was read as Q; fixed.'],
      ['Symbols', 'the defuser\'s picture is read right with the mouse cursor on a tile, in small or blurry screenshots (☆ was read as Ω, © as Ѿ), and with © in a big screenshot (it read the wrong order). Checked on 46 real keypads.'],
      ['Mines', 'says "THIS INPUT SOLVES MINES" when the squares it gives finish the board.'],
      ['Piano', 'one answer: the distance between the two notes as drawn. Once this game\'s code table is pasted, it copies the interval with its code. A drawn ♮ now cancels the key (G♯4 then A♮4 in A♭ major was "Unison", now Minor 2nd). The staff is drawn as it was read: tap it to move a note or change its ♯ ♭ ♮.'],
      ['Diagram', 'the serial picks the region: a vowel → shaded, no vowel → unshaded. An empty diagram is no longer copied.'],
      ['Level generator', 'reads every title on the 36-module board, and a red board (a bomb with batteries) puts Batteries first.'],
      ['Drag and drop', 'no longer stops working until a reload (mostly Discord links, in level 6.4).']
    ]
  },
  {
    date: '22 Nov',
    items: [
      ['One serial per game', 'typed once in the top bar and used by every module, mission and level. It is kept across reloads; ✕ clears it for a new game.'],
      ['New modules', 'Limbo (paste the GIF: the glowing key is followed through every swap), Astrology (paste this game\'s sky map and star list, then the defuser\'s screenshot), Pipes (paste the helper\'s coloured picture; answers for both turning directions, ↻ and ↺), Hangman (suggests the letter that narrows the word list fastest, and reads the defuser\'s screenshot after each guess) and Blackjack (HIT or STAND from both pictures).'],
      ['Chess', 'White\'s and Black\'s move side by side, plus each side\'s blunder (its worst move). A side that can\'t be to move shows NOT POSSIBLE.'],
      ['Manuals that change every game', 'are read from their pictures: Simon Says, Knobs and Circuit\'s colour legend. The old built-in tables are gone, so an earlier game\'s table is never used by mistake.'],
      ['Morse', 'a red light swaps long and short flashes, and that is undone automatically. The ⇄ SWAPPED reading is always shown too.'],
      ['Also', 'the new Wire Sequences table is built in; Piano has a key signature field (paste the bot\'s message or pick the key); Knobs reads its lamps from pixels; Symbols and the Rubik\'s Cube sample fixed; the level generator recognises Mines, Queens and Laundry, and shows "?" for a title it can\'t read instead of dropping it; pop-ups removed except the needy reminder.']
    ]
  },
  {
    date: '19 Nov',
    items: [
      ['Start page', 'asks Heist or Bombs; each game loads on its own.'],
      ['New module', 'Circuit: reads the resistors, wires and terminals and solves the network exactly.'],
      ['Speed', 'Discord image links start downloading sooner, and a stuck download gives up after 15 s ("Downloading image…" shows meanwhile). Text reading runs in parallel without mixing up modules (Word Search about 2.5× faster). Chess answers a mate in 1 in under half a second, and Stockfish is built in.'],
      ['Also', 'Search letters are matched by shape; Balance handles wrapped equations; level 6.4 opens the 5-board chess solver; phones no longer say "File couldn\'t be accessed".']
    ]
  },
  {
    date: '18 Nov',
    items: [
      ['Tester feedback', 'fixes for Simon, Wire Sequences, Logic, Search, Maze, Diagram, Symbols and Balance.'],
      ['Grouped modules', 'copies of Maze, Symbols, Diagram and Chess share one page, 2–3 cards across on a laptop.'],
      ['Phones', 'module tabs become a dropdown under 700 px, and every drop area has a paste box.']
    ]
  },
  {
    date: '10 Nov',
    items: [
      ['Shared manuals', 'modules that share one manual show as one window with a card per copy.'],
      ['Password', 'reads a screenshot row. Generate Level builds a level by clicking modules.'],
      ['Fixes', 'Mines solves much faster; Chess searches from different windows wait their turn instead of cancelling each other.']
    ]
  }
];
