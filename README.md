# Easy Does It

A game for one booth in a trades exhibition hall. A turn takes two to three minutes. You press START, take the crane, and lower a new liner into an old well. Then you join the pipes, wire the pumps and flush the whole town.

The place and its pump station are made up, with their own sizes and layout. Simplified for play. It is not a lifting plan or training, and nobody who works in these trades has checked it yet.

## Play it

You need [Node](https://nodejs.org) 22.6 or newer to build it, and nothing at all to play it.

```bash
npm install
```

```bash
npm run build
```

- Open `dist/Easy Does It.html` in any up-to-date web browser. It is one file and needs no internet.
- For a booth, put that file and the matching `Start booth` file from `dist` in one folder and double-click the starter. It opens full screen with sound on. The Mac one also keeps the screen awake. On Windows, turn off sleep yourself.

| | Left and right | The big button |
|---|---|---|
| Touch or mouse | The arrows, or drag the load | The middle button, or drag down |
| Keyboard | ← → | Space or ↓ |
| Game controller | Stick or pad | Any button, or stick down |
| Three arcade buttons | Wire left and right to the board's joystick terminals, or set `BOARD=3` at the top of the starter file and use buttons 1, 2 and 3 | Any button, or button 2 with `BOARD=3` |

Staff keys: **Shift+M** sound on or off, **Shift+R** back to START, **Shift+F** full screen. To quit, **Command-Q** on a Mac or **Alt+F4** on Windows.

It goes back to START by itself 28 seconds after the last touch, or 28 seconds after the score. The best score clears each day. No names, no accounts, nothing leaves the computer.

Tried so far in Edge on a Mac, with stand-ins for the touch screen and the controller. Not yet tried on Windows, a real touch screen, a real controller, Firefox or Safari.

## Change it

| File | What is in it |
|---|---|
| `src/sim.ts` | The rules, with no picture in them. Speeds, stops, points, time limits |
| `src/words.ts`, `src/facts.ts` | Nearly every word on screen. A few signs and shouts are in `ui.ts`, `main.ts`, `ground.ts` and `village.ts` |
| `src/scene.ts`, `ground.ts`, `crane.ts`, `village.ts`, `people.ts` | The picture |
| `src/ui.ts`, `style.css` | The buttons, prompts and score |
| `src/sound.ts` | Every sound, made in code |
| `docs/BRIEF.md` | What the game is meant to be, and the rules for changing it |
| `docs/FACTS.md` | Where each lifting and trade fact comes from, and what is simplified |

Another booth keeps `input.ts`, `ui.ts`, `sound.ts`, `people.ts`, `village.ts` and `main.ts`, and brings its own rules and set.

## Check it

`npm test` checks types, plays about 170 games with simulated people, sends 500 players through in a row and builds the file. The other checks were made on a Mac and need Edge or Chrome there:

- `node tools/shots.mjs` takes a picture at every stage.
- `node test/play.mjs` plays it for real, once each with a mouse, touch, a keyboard and a stand-in controller.
- `node test/soak.mjs 60` leaves it running for an hour.
- `node tools/cold.mjs serve 7801 touch test-results/cold` lets an AI helper play it knowing nothing. The top of that file says how to play.

## Who owns what

© 2026 Dan Fakkeldy. You're welcome to read the code. There is no licence to reuse, sell or show the game. Ask first.

It includes other people's work under its own terms: three.js (MIT), and the National Park and Atkinson Hyperlegible Next fonts (SIL Open Font License). It also carries the MIT notice of [Just Drive](https://github.com/dfakkeldy/just-drive), an earlier game of mine that it grew from. All four notices are in `docs/` and inside the built file.
