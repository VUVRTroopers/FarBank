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

Online play runs on the presence channel that Claude artifacts provide (`room`), with player names from the `user` capability. Each page publishes its match (settings, moves, clocks and requests) as a small presence record, and both sides reconcile what they see. There is no server of FarBank's own, so online play works only when the game is opened as a Claude artifact by people who are signed in and can open it. Served from this repository on its own, the Online option explains that it is unavailable, and everything else works as usual.

The protocol (move encoding, validation and reconciling the two sides) is in `js/netplay.js` and has its own tests.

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
- `js/online.js`, `js/netplay.js`: online play (the match over the artifact's room, and the protocol underneath it).
- `js/audio.js`: sound effects and ambience, synthesised with the Web Audio API.

## Credits

Hex was invented by Piet Hein in 1942 and, independently, by John Nash in 1948.
