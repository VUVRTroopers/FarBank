<p align="center">
  <img src="docs/screenshots/hero.png" alt="A FarBank game in progress at golden hour: red timber decks and blue stone towers fight across a hex board that spans a river gorge, with a log cabin, pines and a campfire on the banks." width="100%">
</p>

<h1 align="center">FarBank</h1>

<p align="center">
  <b>Hex on the frontier.</b> A woodsman and a mason, one gorge, and room for only one of them to get across.
  <br><br>
  <a href="https://vuvrtroopers.github.io/FarBank/"><b>Play it in your browser</b></a>
  &nbsp;·&nbsp;
  <a href="#put-it-on-your-home-screen">Install it</a>
  &nbsp;·&nbsp;
  <a href="#run-it-yourself">Run it yourself</a>
  &nbsp;·&nbsp;
  <a href="#a-short-history-of-hex">A short history of Hex</a>
</p>

---

The Woodsman wants a bridge from the near bank to the far one. The Mason wants a wall from the upper falls to the lower. They build on the same board, one hex at a time, so every deck the Woodsman lays is a gap in the wall, and every tower the Mason raises is a hole in the bridge.

Someone always gets across. Hex is a game that can't end in a draw.

FarBank is about 25,000 lines of plain JavaScript, with no build step and no game assets: every model, texture, portrait and sound is made by code when the page loads. The only pictures are the icons and the link preview in `brand/`.

<p align="center">
  <img src="docs/screenshots/victory.gif" alt="The last deck goes down, a wave of light runs along the winning chain from bank to bank, and the result card slides up: the Woodsman wins." width="800">
  <br>
  <sub>The last plank goes down on a 9×9 board. The light runs bank to bank along the winning chain, and the Woodsman walks it.</sub>
</p>

<table>
  <tr>
    <td width="66%"><img src="docs/screenshots/closeup.png" alt="Zoomed in: the Woodsman at a chopping block by the campfire, six-sided timber decks joined by gangways, and a row of stone towers, one with a little hoist and its crew."></td>
    <td width="34%" rowspan="2"><img src="docs/screenshots/phone.png" alt="FarBank on a phone held upright: the board turned to fill the tall screen, with the toolbar along the bottom."></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/night.png" alt="The same kind of game at night: campfire and lanterns glowing, the river dark blue."></td>
  </tr>
  <tr>
    <td><sub><b>Top:</b> zoom in and the crews come out. Groups of three raise cranes and hoists, and older pieces gather moss, nests and visiting birds. <b>Bottom:</b> by night, lanterns burn along each side's longest chain.</sub></td>
    <td><sub>On a phone held upright the board turns to fill the screen. Turn the phone and the camera swings round with it. Pinch to zoom.</sub></td>
  </tr>
</table>

## How to play

1. Take turns building on any empty hex.
2. The Woodsman (red) joins the two red banks. The Mason (blue) joins the two blue edges, the upper falls and the lower.
3. The first to connect wins. The board can't fill up without one of you doing it.
4. **Swap rule:** after the Woodsman's first build, the Mason may claim it instead of replying. It's on by default, and it's the reason to open somewhere modest.

That's the whole rulebook, and on your first visit the old man from the cabin will show you round it in about two minutes. **Tutorial** on the menu has him do it again.

The depth is in shapes like the one Hex players call a *bridge*: two pieces that share two empty neighbours are as good as joined, because if your opponent blocks one gap you take the other. Strong players link whole chains of them before filling in a single gap.

## What's in it

- **Opponents:** the computer at ten levels, a friend on the same screen, or someone online. The computer is a Monte Carlo tree search that thinks in a Web Worker, so the scene never stalls. It has a feel for the position too: a small neural network that learned Hex by playing itself, nothing else.
- **A climb of ten:** Apprentice I to III, Journeyman I to III, Foreman I to III, then the Master. Each is a measured step up from the last, so there's always an opponent just out of reach. They all learned from the same network; the lower ones look less far ahead and are less careful about what they see.
- **Watch mode:** set two computers on each other, pause, and step back through the moves to study them.
- **A coach, for getting better:** turn it on in the menu for games against the computer.
  - **Win bar:** a bar under the turn sign shows each side's chances as you play.
  - **Slip notes:** a move that throws yours away gets a short note saying what it missed ("The Mason had cut into your bridge between c4 and e3: it needed answering at d3"). Take it back to try again, or have the better move marked.
  - **Spots:** lights up the strong moves, brightest for the best.
  - **Where it turned:** after the game, your three biggest swings, each a tap away in the review. In a game between two people, online or on one device, and in any game you watched or opened, it shows the three biggest by either side.
  - **Hints:** they come from a search as strong as the Master's, with or without the coach, and say why ("it bridges to your deck on d6", "it blocks the Mason from a distance").
  - **Ladders:** the race along an edge where every step has to be answered, and whoever has a piece waiting at the end wins. It's what separates good players from very good ones. The coach reads each one to its end, tells you where it gets home or runs out, and draws the run on the board, step by step.
  - **Cells you can find:** when he names a cell, such as d3, it lights up on the board as he says it, with its name on it: red for the Woodsman's, blue for the Mason's, gold for an empty one. Tap the word to pick it out again.
  - **The coach himself:** he's the old man from the cabin. His portrait sits beside whatever he says, and his face goes with it: pleased, thoughtful, wincing, or hat off for a puzzle solved clean. His words write out as he says them, to notes on a hollowed log and one of the game's strings: up when he's pleased, sagging for a slip, left hanging when he's thinking, and always in the music's key. Tap to have the rest at once. If he's out on his step, he'll say it with his hands too.
- **A tutorial**, given by the old man himself. You build a bridge with him on a small board, then he takes you round the menu and the settings and sees you off to a first game, to Training, or to look around by yourself. The words that matter turn red, blue or gold as he says them, and what they're about lights up on the board or the menu; tap a word to pick out the one thing it's about. Go back a step, or skip it whenever you like. A game you had going is kept for you.
- **Two builders with faces of their own:** the Woodsman and the Mason, on their cards, on the menu and at the end. They blink, look the board over, stroke their beards while the computer thinks, sweat when the other is a move from crossing, cheer when they win and hang their heads when they don't. Tap one and he'll notice. With reduced motion they sit still, though a win or a loss still shows.
- **Training**: positions to solve, hardly ever the same twice. Pick a board and how far up the trail to climb. There are ten stages, and the higher you stand, the further ahead you have to see:
  - **Riverbank and Stepping Stones** finish off a chain: the last bridge or two, played out link by link.
  - **Footpath to Lookout** are about seeing ahead. There's a way to win, but it takes two moves to set up on the Footpath, three on the Hillside and the Switchback, four on the Ledge and the Ridge, and four or five at the Lookout. Once nothing can stop you, the rest of the way builds itself. From the Switchback on a single move wins and every other throws it away, and it's one a quick look tends to miss. At the Switchback, the Ledge and the Ridge, about one in four turns on a ladder: work out whether it gets home before you run (which can take a step more), or find where to put the piece it will run to.
  - **High Pass and Summit** ask for the strongest move, two to four in a row, with next to nothing on the board.
  - **Gold, silver:** where a second or third move is nearly as strong as the strongest, it counts too, in silver instead of gold. The higher the stage, the less slack there is.
  - **Told why:** each move found comes with the reason it's strong. A wrong one shows you how it would be answered, then comes off again. Stuck? The first hint lights a few cells to choose from, the second shows the one.

  Every position starts from a game the computer plays against itself. From the Footpath to the Lookout it's then worked on like a chess composer would, shifting and lifting a piece at a time, until the win is as deep as the stage asks and nothing else works. The win is proved, and the likely wrong moves are searched, before you see it. The ladders are rare enough in play that they're composed ahead of time, and come with the game: each is proved again, and turned about, before it comes up.

  On the two smaller boards the game makes each one as you ask for it. On 11×11 and 13×13 that can take a minute, so each of those comes with a stock of about 300 made ahead of time, some 30 a stage, and the ladders besides. They're on the board at once, they're checked harder than there's time for while you wait, and the Lookout is never less than five moves deep. When you've been through a stage's whole stock, each position both ways round, the game goes on making its own.
- **Music that follows the game:** a calm tune on plucked strings with a melody of its own, *The Crossing*, quiet on the menu and in the opening. As the two sides close in on each other it fills out a little with every bar: the bass begins to walk, and bars of timber and stone answer the tune from either side. The game's own tunes are played as part of it: it moves into a new game's key and waits for the board, so the opening tune comes in on the beat, and the winning move turns it towards home, so the run up the winning chain and the closing tune land on the beat too, and it settles from their last note. It has its own switch in the settings, apart from the sound effects and the river.
- **Crests:** beat the computer with no coach, no hints and no take-backs, and you earn a small pixel crest. The metal is the trade of the toughest computer you've beaten: wood for an Apprentice, copper over crossed tools for a Journeyman, silver on a sprig of pine for a Foreman, gold in a full wreath for the Master. One, two or three gems tell the step, and their colour is the biggest board you did it on: amber for 7×7, emerald for 9×9, aquamarine for 11×11, amethyst for 13×13. Hover it for your best win on each board. It sits on your card and travels with you online, so your opponent can see it. The computer wears one too: the crest you'd earn by beating it on that board. It's kept in your browser, purely for show.
- **A board that keeps up with the game:**
  - the Woodsman's six-sided decks join with plank gangways and the Mason's towers with stone walls, and tight clusters fuse into platforms and ramparts;
  - lanterns light along each side's longest chain and brighten when someone is a move from winning;
  - the day turns from morning to dusk as the board fills;
  - change the board's size and the old one drops into the river, the gorge is laid out afresh, and the new corners, borders and tiles fall into place, in a different pattern each time. Tap to hurry it along.

  None of it ever reaches into an empty hex, so you can read the position at a glance.
- **Life around the board:** deer, rabbits, ducks with their ducklings, a heron, frogs and, at dusk, a fox come and go on the banks and the river. Birds land on the pieces and squirrels run along the decks, but nothing ever stands on a cell. Reeds and water lilies grow along the shore, in new places every game, and thicken as the board fills; tap them to see who is at home. Some sights are rare enough that you may play a hundred games before you meet them.
- **Things to tap:** the scenery answers back. Knock on the cabin and the old keeper comes to the door to see who it was. The rest is yours to find.
- **The old man at home.** Through the cabin's window you may see him with his pipe or a mug of something, whittling, sweeping up, or leaning on the sill to look at your game. Often there's nobody there at all.
- **The old man's notebook.** When there is something to write down, a finished game, a new stage of Training or a creature nobody had seen yet, he sits down at the window and writes it in his book. Tap the window to read it:
  - **every game you finish**, with a small drawing of the board and a line or two of his own about it. Tap one to look back over it, move by move.
  - **your crests**, with the day you won each.
  - **the trail**, a map of Training from the Riverbank to the Summit, with a flag at every stage you've cleared and a stone for each size of board.
  - **what he has seen from the window**, in 28 sketches. The ones still to come are only hinted at.
  - **six photos**, inside the cover. They are really taken, in your game and at that hour of the day, when you bring something about. Of what, and how, is yours to find. Tap one to look at it closely.

  It is kept in your browser. The two small pictures on its first page save it as a file and open one, which adds what is in it to the book you have.
- **Your progress, kept safe.** Everything you've earned is kept in your browser, and browsers sometimes clear what they keep: Safari does after about a week without a visit. **Settings → Your progress** has a square to scan with your other device, a link to send yourself, and a file. The link holds your crests, the stages you've cleared, the sights, which photos you have and your totals; the file has every game and the photos themselves too. Opening either adds it to what is there and takes nothing away, so you can play on a computer and a phone and carry it back and forth: every game counts once. There is no account, and nothing is kept online: the link itself is the copy.
- **Online play** with a lobby. The host picks side, board size, swap rule and clock. Dropped connections and reloads pick the game back up, and rematches swap sides.
- **Names** are up to each player. A rude one isn't shown to others: its owner goes by the Woodsman or the Mason. Tap any name, in the lobby or at the board, to see that player's crest and to hide the name, or show it again. Private matches are left alone: how friends talk is up to them.
- **Invite a friend** to a private match with a link. It shows up in a message as a postcard of the gorge, with your board and the seat that's left for them. They open it, turn up at your table and take their seat; nobody else can see the game or join it. You can close the page or play something else while you wait.
- **Wave** at the other player: tap your own portrait, and they see your builder do it.
- **Look on** at any online game in progress: tap the eye beside it, the pieces fly up to where the game has got to, and you follow it live. The players aren't told.
- **Keep a game** when it ends: save it as an SGF file, the format other Hex programs read, or share it as a link that holds the whole game. Open one from the folder in the menu, by dropping the file on the page, or by pasting it, then step through the moves.
- **Play from here:** while you look back over a finished game, yours or one you opened, stop at any move and press **Play on**. Pick a side, how strong the computer is and whether the coach comes along, and see how it would have gone. The real game waits as it was: **Back** returns to the move you left it at.
- 7×7 to 13×13 boards, game clocks, undo, hints, move review, keyboard play and a reduced-motion setting for brisk play: pieces go straight into place, nothing waits for a flourish, and only the river, the fires and the flags still move.
- Four pixel sizes, from Chunky to Sharp, which draws the scene at your screen's own resolution.
- **An app for your home screen** that opens full screen and plays offline (see below).

## Put it on your home screen

From the [GitHub Pages site](https://vuvrtroopers.github.io/FarBank/), FarBank installs like an app. It opens full screen, follows your phone as you turn it, and plays without a connection: everything but online games.

- **Android, or Chrome and Edge on a computer:** open the game's menu and choose **Install app**.
- **iPhone and iPad:** in Safari, tap **Share**, then **Add to Home Screen**. **Install app** in the menu shows the same steps.
- **Mac:** in Safari, choose **File › Add to Dock**.

## A short history of Hex

**1942, Copenhagen.** The Danish poet and mathematician Piet Hein shows a new game at the Niels Bohr Institute, under the name *Polygon*. The newspaper *Politiken* prints it and sells pads of blank boards to play on.

**1948, Princeton.** John Nash, a graduate student, comes up with the same game independently, two years before the thesis on equilibria that later brought a Nobel prize in economics. It catches on in the Fine Hall common room, where people call it *Nash*, or *John*. Hein later doubted that Nash had arrived at it independently.

**Around 1950, Bell Labs.** Claude Shannon and Edward F. Moore build a machine that plays Hex. It has no program: the board is a network of resistors, and it picks its move by measuring voltages.

**1952 and 1957.** Parker Brothers sells the game as *Hex*. Five years later Martin Gardner writes it up in *Mathematical Games*, the *Scientific American* column, and it has been a mathematicians' favourite since.

### Why it holds up

- **It can't be drawn.** However the board fills, exactly one player ends up connected. In 1979 David Gale showed that this fact is equivalent to the Brouwer fixed-point theorem.
- **The first player can always win, but the proof won't say how.** Nash's proof steals the strategy. Suppose the second player had a winning strategy. Then the first player could make any move and follow that strategy from there, since an extra piece never hurts in Hex. So the second player has none, and since there are no draws, the first player must. The argument shows a winning strategy exists without saying anything about what it is. That's why the swap rule exists: open too strongly and your move gets taken.
- **The strategy is still unknown at full size.** Computers have solved every opening up to 9×9. On 11×11, the size Hein first published, the answer is out of reach.

In FarBank the swap rule is on by default. When the computer opens with it in play, it builds on the rim, because anything stronger would only be swapped.

## Run it yourself

```bash
git clone https://github.com/VUVRTroopers/FarBank.git
cd FarBank
python3 -m http.server 8000
```

Then open http://localhost:8000. There's nothing to install or build: edit a file and reload the page. It has to be served over HTTP rather than opened from disk, because it uses ES modules. three.js comes from a CDN, so it needs an internet connection; the font is in `fonts/`.

The offline copy (`sw.js`) stays off on localhost, so a saved copy never hides the change you just made. To try it, open http://localhost:8000/?sw.

The rules, the board analysis, the computer player and the online protocol have tests, which run on Node.js 18 or later:

```bash
npm test
```

`tests/browser` plays the game itself, in a real browser: whole games with a mouse and by touch, Training, the tutorial, the notebook, progress going from one device to another, two people online, and the menu and the cards on windows and phones of many sizes. These need Node.js 20 or later and, the first time, a browser to play in:

```bash
cd tests/browser
npm install
npx playwright install chromium
npm test
```

They take a few minutes. When a check fails, it leaves a picture of the page in `tests/browser/pictures`. The online service is a stand-in, so nothing they do reaches the real lobby.

GitHub runs both sets on every push (`.github/workflows/tests.yml`) and shows the results under [Actions](https://github.com/VUVRTroopers/FarBank/actions). By itself, a failed test doesn't keep a change off the site. To have GitHub update the site only once every test has passed, set **Settings → Pages → Source** to **GitHub Actions**.

Before you publish a change to `js/` or `style.css`, stamp the page with a new version code, so visitors' browsers fetch the new files instead of mixing them with cached old ones. The same code tells installed copies to replace their offline files. `npm test` fails until you do.

```bash
npm run stamp
```

### Where to start

| To change… | Look in |
| --- | --- |
| how the computer plays, how long it thinks, and how strong each of the ten levels is | `js/ai.js` (`LEVELS` at the top) |
| what the Master has learned | `tools/judge/` (see [Teaching the Master](#teaching-the-master)) |
| the coach's words: hints, notes, tips and the tutorial | `js/coach-words.js` (only phrases, made to be edited; the tutorial is `TOUR`, at the end) |
| the steps of the tutorial, and what each coloured word lights up | `js/tour.js` (`STEPS`, `LIGHTS`) |
| how the coach finds the reason for a move | `js/reasons.js` |
| the coach's faces, how fast he talks, how loud, and the tune of each mood | `js/coach-face.js`, `js/telling.js` (`PACE`), `js/coach-voice.js` (`LEVEL`, `MOODS`) |
| the Woodsman's and the Mason's portraits, and what they do in each mood | `js/builder-face.js` (the art), `js/builder-life.js` (`MOODS`, `MOMENTS`) |
| the ten stages of Training: their names, and what makes each one harder | `js/puzzles.js` (`GRADES` at the top) |
| the birds, or the squirrels and marmots, that visit the board | `js/birds.js`, `js/runners.js` |
| how moss, lichen and creepers spread over the pieces | `js/growth.js` |
| the creatures on the banks and the river | `js/fauna.js` |
| the reeds and water lilies | `js/reeds.js`, `js/reedplan.js` |
| the cabin's keeper, and what a tap on the scenery does | `js/keeper.js`, `js/taps.js` |
| what the water, the reeds, the trees and the creatures sound like | `js/gorge.js` |
| what the old man writes in his notebook, and how he hints at a sight you haven't had | `js/notebook-words.js` (only phrases, made to be edited) |
| the notebook's pages, its desk and the way it opens | `js/book.js`, and `.nb` in `style.css` |
| the card for your progress, and what it says | `js/progress.js`, and `.pg` in `style.css` |
| the cabin's windows, and what the old man does at them | `js/window-seat.js`, `js/keeper.js` (`WINDOWS`, `sitDown`) |
| the postcard an invitation comes on, and the pictures messaging apps show of it | `js/postcard.js`, and `.pc` in `style.css`; `tools/postcards/make.cjs` |
| the shape of the Woodsman's decks, gangways and plank colours | `js/timber.js` |
| what grows out of clusters: rims, platforms, lanterns | `js/structures.js`, `js/cranes.js` |
| the gorge, the water and the light through the day | `js/world.js` |
| the pixel look: resolution, outlines, colour grade | `js/pixel.js` |
| how a new size of board goes up: its pace and patterns | `js/raise.js`, `js/orders.js` |
| the sounds (all synthesised with Web Audio) | `js/audio.js` |
| the tunes that open, swap, win and lose a game | `js/tunes.js` |
| the music: its melodies and chords, and what joins in as a game warms up | `js/score.js` |
| how loud the music is, and how its instruments sound | `js/music.js` (`LEVEL` and `VOICES` at the top) |
| how loud the river and the creatures are next to it | `js/audio.js` (`STREAM_LEVEL` for the river, `GORGE_LEVEL` for all of it) |
| the rules, board sizes and swap rule | `js/hex.js` |
| the menu's rails, seats and pictures | `js/controls.js` |
| the ten levels' names | `js/levels.js` |
| which names are too rude for the lobby | `js/manners.js` (its words are turned by thirteen letters, so nobody has to read them: `node tools/manners.mjs "Some Name"` says whether a name would be hidden, and `--turn word` turns one for the list) |
| what earns a crest, and how it is drawn | `js/marks.js`, `js/sprites.js` (`markArt`) |

<details>
<summary>Every file</summary>

- `index.html`, `style.css`: the page, menus and HUD.
- `js/main.js`: game flow, menus, input and saving.
- `js/controls.js`: the menu's controls: the rails to slide along, the seats, and the pictures that change with them.
- `js/hex.js`: the rules (moves, swap rule, win detection).
- `js/ai.js`, `js/ai-worker.js`, `js/brain.js`: the computer player (MCTS with RAVE) and its worker.
- `js/judge.js`, `js/judge-weights.js`, `js/coach-weights.js`: the neural network that guides the computer and the coach, and what each of them has learned. It runs in WebAssembly, or in plain JavaScript where that isn't allowed.
- `js/finish.js`: proves a win once its links can't be stopped, so the computer takes the shortest way home.
- `js/coach.js`: the coach's own search, in a second worker, so studying your position never slows the computer's reply.
- `js/reasons.js`: finds the reason for a move: bridges, cuts and their answers, edge links, blocks, ladders.
- `js/ladders.js`: finds the ladders on a board and runs each to its end; `js/trail.js` draws the run for a hint.
- `js/coach-words.js`: what the coach says about each of them.
- `js/named.js`, `js/spot.js`: the names on the cells he talks about, and where his bubble goes so it doesn't cover the board.
- `js/builder-face.js`, `js/builder-life.js`: the two builders' portraits in layers, their moods, and the small things they do.
- `js/coach-face.js`, `js/telling.js`, `js/coach-voice.js`: the coach's portrait in seven moods, his words written out as he says them, and the notes he talks in.
- `js/tour.js`: the tutorial: its steps, the little game in it, and what the coloured words light up; `js/ring.js` draws the light round a button.
- `js/ahead.js`: reads ahead to prove wins that take several moves to bring about; Training's positions are made with it.
- `js/puzzles.js`, `js/puzzle-worker.js`: makes Training's positions and weighs the moves tried in them, in a worker of its own.
- `js/drills.js`, `js/ladder-set.js`: Training's ladders: how a kept position is set up, and the positions themselves.
- `js/stock.js`, `js/stock-set.js`: positions for the 11×11 and 13×13 boards, made ahead of time: how a kept one is read, and the positions themselves.
- `js/setter.js`: keeps the next position of a kind ready, from that stock or freshly made, and remembers which have been played.
- `js/solve.js`: a position being solved: what has been found, and how.
- `js/analysis.js`: reads the board after each move (neighbour masks, groups, chains, threats) for the scenery. Nothing in it affects the rules.
- `js/stage.js`: the scene, camera, zoom and pan.
- `js/pace.js`: how often the picture is redrawn. About 60 times a second while you play and 30 when nobody has touched anything for six seconds (`ALONE`), to spare the battery; any touch, key or move brings it back at once.
- `js/hung.js`: the sheets that hang on ropes like the home menu (Settings, the rules and Your progress), let down and hauled up.
- `js/world.js`, `js/props.js`: the gorge, river, falls, cabin, camps and lighting.
- `js/board.js`, `js/structures.js`, `js/cranes.js`: the board, the pieces, and what grows out of them.
- `js/raise.js`, `js/orders.js`: one board giving way to another of a different size, and the patterns the tiles fall in.
- `js/timber.js`: the Woodsman's six-sided decks, gangways and clump floors, all cut from one board-wide plank grid.
- `js/characters.js`: the two builders and the victory walk.
- `js/wildlife.js`: everything alive on the board: it keeps the visitors, the moths and butterflies, the nests and the growth.
- `js/birds.js`, `js/runners.js`: the birds, and the squirrels and marmots, which find their own way over the pieces and home again.
- `js/growth.js`: one map of damp and shade per game, from which moss, lichen, creepers and flowers spread over older pieces.
- `js/fauna.js`: the creatures of the banks and the river, and what may come out of the reeds.
- `js/reedplan.js`: where the reeds grow and how a bed spreads, new for every game; `js/reeds.js` draws them and bends them.
- `js/keeper.js`: the old keeper of the cabin, who is also the coach: his door, his comings and goings, and what he does while the coach is talking.
- `js/window-seat.js`: the cabin's windows, and the room behind them.
- `js/notebook.js`: what his notebook remembers, kept in the browser, and how it is saved to a file and read back.
- `js/book.js`: the notebook itself: the cover, the leaves that turn, its pages and drawings; `js/notebook-words.js` has the words in it, `js/paper.js` its sounds and `js/sketch-set.js` the sketches.
- `js/progress.js`: the card for the player's progress. `js/carry.js` packs it into a link and unpacks it, and `js/qr.js` makes the square to scan. New sights go at the end of `SIGHT_IDS` in `js/carry.js`: their order is part of every link already sent.
- `js/taps.js`: what a tap on the scenery does; `js/pebble.js` is the stone that skips over the water and `js/bow.js` the rainbow.
- `js/gorge.js`: the voices of the scenery and its creatures, made from the same few materials as the music.
- `js/hurry.js`: when a clock running low is worth a warning: a minute, thirty seconds, then each of the last ten.
- `js/safely.js`: the guard round everything that is only for show, so a slip in a bird, a flower or a sound can never hold up a move or stop the picture. What it caught is listed in `__farbank.stumbles` in the console.
- `js/album.js`: takes the photos inside the notebook's cover: when, of whom, and from where (`SHOTS`); `js/photo-set.js` has the ones that stand in for a photo whose picture isn't there.
- `js/sightings.js`: a private tally of what the player has seen over all their games, which keeps the rare sights rare. The notebook counts from it.
- `js/fx.js`: particles (dust, spray, smoke, sparks).
- `js/pixel.js`: the pixel-art pipeline (low-resolution render, outlines, colour grade, hard-edged upscale).
- `js/geo.js`, `js/textures.js`, `js/sprites.js`: geometry helpers, pixel textures, and the icons, crests and emblem.
- `js/three.js`: loads three.js from jsDelivr, falling back to unpkg.
- `js/audio.js`: sound effects, tunes and ambience (the stream is a soft, slowly breathing hush of shaped noise, drawn fresh as it plays, so it is never a recording or a loop).
- `js/tunes.js`: the songbook, 42 short tunes written as `note@beat`. Each game picks its own key, and no tune comes back until at least half the others of its kind have played. Add a line to add a tune.
- `js/score.js`: the music as it is written: eight parts of eight bars, their chords, and which notes are played at each heat, from a quiet opening to the end of a close game.
- `js/music.js`: plays it, a bar at a time, about a second ahead. It asks `gameHeat` in `js/main.js` how near the end the game is, and fits the opening, swap and closing tunes onto its beat (`ready`, `lead` and `cue`).
- `js/strings.js`: the plucked string that the tunes and the music are both played on.
- `js/manners.js`, `js/namecard.js`: which names aren't shown, and the card that opens when you tap one.
- `js/online.js`, `js/netplay.js`: online play (the lobby, the match, looking on at other people's, and the protocol under them).
- `js/invite.js`: an invitation as a link: the key in it, and how the two players prove they both have it. `js/postcard.js` is the card it is sent and opened on.
- `join/`: the pages those links open, one for each board and seat. Each is only there for the title and picture a messaging app shows, and goes straight on to the game.
- `js/record.js`: games as SGF files and as links, written and read.
- `js/fork.js`: playing on from a move of a finished game, and the way back to it.
- `js/firebase-room.js`, `js/firebase-config.js`, `firebase/database.rules.json`: online play over Firebase.
- `brand/`: the tab and app icons, and the picture shown when a link to the game is shared. If you host your own copy, change the `og:url` and `og:image` addresses in `index.html` and in the pages under `join/` to yours.
- `manifest.webmanifest`: what makes it installable: the name, icons, colours and full-screen display. Its `id`, `/FarBank/`, is how browsers tell the installed app apart from any other app on the same site. If you host your copy under another folder, or alongside another installable app, give it an `id` of its own, such as `/YourFolder/`. A relative one like `./` means the site's root, so two apps with it are taken for one.
- `sw.js`: the service worker that keeps an offline copy. Its list of files is written by `npm run stamp`.
- `tests/`: the Node tests. `tests/browser/`: the checks that play the game in a real browser, with what they share in `kit.js`.
- `tools/judge/`: how the network is taught: self-play, training, and the build that packs it for the page.
- `tools/ladders/`: how those ladders are composed (`compose.mjs`), then checked, mended and packed for the game (`collect.mjs`).
- `tools/positions/`: how the 11×11 and 13×13 stock is made and checked (`compose.mjs`).
- `tools/postcards/`: makes the pages and pictures in `join/` from the game itself (`make.cjs`).
- `tools/sketches/`: draws the notebook's sketches from the game's own models (`make.cjs`).
- `tools/photos/`: takes the notebook's stand-in photos in the game itself (`make.cjs`).
- `tools/stamp.mjs`: stamps `index.html` and `sw.js` with a version code, so browsers never mix old and new files (`npm run stamp`).

</details>

### Teaching the Master

Random playouts are enough to read a 7×7 board, but on 13×13 they mostly see noise, and thinking longer barely helps. So the computer asks a network of about 72,000 weights (119 KB) two questions about each position: where would a strong player look, and who stands better? It learned the answers only from games against itself, about 6,900 of them in two rounds, the second played by the pupil of the first.

The coach asks a network of its own, a later pupil. It plays no better than the Master's, but it reads who stands better more truly and gives better advice (add `coach` to the `build.mjs` line below to replace that one).

To raise the next pupil on the current Master's games, you need Node.js, Python with PyTorch, and clang:

```bash
node tools/judge/selfplay.mjs 1200 games.bin
python tools/judge/train.py pupil 600 games.bin
node tools/judge/build.mjs pupil.net
npm run stamp
```

That plays for 20 minutes and trains for 10. Run several copies of `selfplay.mjs` at once, one per core, each writing its own file, and give them all to `train.py`: it wants a few thousand games.

## Online play

The page finds its own way online. Opened as a Claude artifact, it uses the artifact's built-in live channel, and players need to be signed in to Claude. Anywhere else, such as GitHub Pages, it uses a Firebase Realtime Database. Players are signed in anonymously behind the scenes and type the name they want to show. Without either, the Online option says it isn't set up, and everything else works as usual.

An invitation to a friend goes the same way, but isn't listed. The link holds a key of twelve random letters, after the `#`, so no server ever sees it. The two pages show each other a seal made from the key, and neither will play with anyone who can't.

`js/firebase-config.js` points at this project's Firebase database. If you fork FarBank and host it yourself, point it at your own.

<details>
<summary>Setting up Firebase for your own copy (about five minutes, free plan)</summary>

1. Open the [Firebase console](https://console.firebase.google.com/) and create a project. Any name works, and Google Analytics isn't needed.
2. **Authentication** → Get started → **Sign-in method** → **Anonymous** → Enable → Save. Then go to **Settings** → **Authorized domains** and add the domain you'll serve from, for example `yourname.github.io`.
3. **Realtime Database** → Create database → pick a location → start in **locked mode**.
4. In the database's **Rules** tab, replace everything with the contents of [`firebase/database.rules.json`](firebase/database.rules.json), then press **Publish**. The rules let each player write only their own small record, cap its size, and keep everyone else out.
5. **Project settings** (the gear) → General → **Your apps** → add a **Web** app and copy the `firebaseConfig` values. Firebase Hosting isn't needed. Check that the values include `databaseURL`; if they don't, the database was created after the app, so copy them again.
6. Put those values in `js/firebase-config.js` and commit.

The config values are public by design; the database rules are what keep the data safe. The free plan allows 100 players connected at once.

</details>

## Credits

- Hex was invented by Piet Hein in 1942 and, independently, by John Nash in 1948.
- Rendering by [three.js](https://threejs.org/). Lettering in [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) by the Pixelify Sans Project Authors, under the SIL Open Font License ([`fonts/OFL.txt`](fonts/OFL.txt)). FarBank's copy has a redrawn 2, 5 and 7, so they can't be taken for S, 8 or 1, and a dotted j that keeps clear of the 1 in a cell's name; [`tools/redraw-digits.py`](tools/redraw-digits.py) makes it.
- For more on the game: [Hex on Wikipedia](https://en.wikipedia.org/wiki/Hex_(board_game)), Ryan Hayward's [Hex page](https://webdocs.cs.ualberta.ca/~hayward/hex/), and *Hex: The Full Story* by Ryan Hayward and Bjarne Toft.

## Licence

FarBank is released under the [MIT licence](LICENSE): fork it, change it, ship your own version. Just keep the copyright notice.
