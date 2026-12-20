# FarBank

A game of Hex on a pixel-art frontier gorge. The Woodsman builds a timber bridge from one bank to the other; the Mason raises a stone wall from the upper falls to the lower falls. The first to join their two sides wins, and someone always does.

Play against the computer (Apprentice, Journeyman or Master), with a friend on the same device, against someone on another device, or watch two computers of any skill play each other.

## Features

- Hex on 7×7, 9×9, 11×11 or 13×13 boards, with an optional swap rule and game clock.
- A Monte Carlo tree search (MCTS with RAVE) computer player that runs in a Web Worker.
- An isometric 3D diorama rendered as chunky pixel art with three.js: waterfalls, a log cabin, campfires and two little builders.
- A board that reacts to play: neighbouring pieces join with walkways and walls, tight clusters fuse into platforms and ramparts, groups of three or more raise small cranes and hoists, lanterns light along each side's longest chain, and the day turns from morning to dusk as the game goes on.
- An animated victory: a wave of light runs along the winning chain and the winner walks across it.
- Wildlife and weathering: birds land on pieces, squirrels and marmots visit, and moss, ivy and nests creep over older pieces, all kept inside each piece's own hex.
- Pinch, scroll and keyboard zoom, with finer detail and tiny work crews that show up close.
- Watch mode with pause, pace control and stepping back through the moves while paused.
- Online play: an open-games lobby, host settings (side, board size, swap rule, clock), takebacks by agreement, rematches with sides swapped, and recovery from dropped connections and reloads.
- Move review, undo, hints, keyboard play and a reduced-motion setting.

## Running it

FarBank is a static site with no build step. It uses ES modules, so serve the folder over HTTP rather than opening `index.html` from disk:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. three.js 0.180 is loaded from a public CDN (jsDelivr, falling back to unpkg), and the font from Google Fonts, so the page needs an internet connection.

## Online play

Online play has an open-games lobby: one player hosts (choosing side, board size, swap rule and clock) and anyone who opens the page can join. Each page publishes its match (settings, moves, clocks and requests) as a small presence record, and both sides reconcile what they see, so dropped connections and reloads recover the game. Two services can carry it, and the page picks one by itself:

- **On Claude**, as a Claude artifact, it uses the artifact's own presence channel (`room`) with player names from the `user` capability. Players must be signed in to Claude and able to open the artifact.
- **Anywhere else** (GitHub Pages, say), it uses a Firebase Realtime Database, if one is set up in `js/firebase-config.js`. Players sign in anonymously behind the scenes and type the name they want to be shown. Without a Firebase project, the Online option says that online play isn't set up, and everything else works as usual.

The protocol (move encoding, validation and reconciling the two sides) is in `js/netplay.js` and has its own tests.

### Setting up Firebase for GitHub Pages

This takes about five minutes on Firebase's free plan, with no billing needed.

1. Open the [Firebase console](https://console.firebase.google.com/) and create a project (any name; Google Analytics isn't needed).
2. **Authentication** → Get started → **Sign-in method** → **Anonymous** → Enable → Save. Then, under **Settings** → **Authorized domains**, add your GitHub Pages domain (for example `yourname.github.io`).
3. **Realtime Database** → Create database → pick a location → start in **locked mode**.
4. In the database's **Rules** tab, replace everything with the contents of [`firebase/database.rules.json`](firebase/database.rules.json) and press **Publish**. The rules let each player write only their own small record, cap its size, and keep everyone else out.
5. **Project settings** (the gear) → General → **Your apps** → add a **Web** app (Firebase Hosting isn't needed) and copy the `firebaseConfig` values it shows. Make sure they include `databaseURL`; if they don't, the database was created after the app, so copy them again.
6. In `js/firebase-config.js`, replace `export default null;` with those values (the file shows the shape) and commit. GitHub Pages picks it up within a minute or two.

The config values are public by design; the database rules are what keep the data safe. The free plan allows 100 players connected at once, which is plenty for playing with friends.

## Tests

The rules engine, the board analysis, the computer player and the online protocol have tests that run on Node.js 18 or later:

```bash
npm test
```

## Layout

- `index.html`, `style.css`: the page, menus and HUD.
- `js/hex.js`: the rules (moves, swap rule, win detection).
- `js/ai.js`, `js/ai-worker.js`, `js/brain.js`: the computer player and its worker.
- `js/analysis.js`: reads the board after each move (neighbour masks, groups, chains, threats).
- `js/stage.js`, `js/world.js`, `js/board.js`, `js/structures.js`, `js/cranes.js`, `js/characters.js`, `js/props.js`, `js/fx.js`: the 3D scene, pieces, set pieces and effects.
- `js/wildlife.js`: the visiting birds and critters, and the growth on older pieces.
- `js/pixel.js`: the pixel-art pipeline (low-resolution render, outlines, colour grading, hard-edged upscale).
- `js/geo.js`, `js/textures.js`, `js/sprites.js`: board geometry, pixel textures, and the portraits, icons and emblem.
- `js/three.js`: loads three.js from a CDN.
- `js/main.js`: game flow, menus, input and saving.
- `js/online.js`, `js/netplay.js`: online play (the lobby and match, and the protocol underneath them).
- `js/firebase-room.js`, `js/firebase-config.js`, `firebase/database.rules.json`: online play over Firebase when the page runs outside Claude.
- `js/audio.js`: sound effects and ambience, synthesised with the Web Audio API.

## Credits

Hex was invented by Piet Hein in 1942 and, independently, by John Nash in 1948.
