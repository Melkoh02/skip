# Skip

A speedcube timer that also trains your algorithms. It runs in the browser, works without internet, and keeps your solves on your own device. Sign in if you want them on every device.

**[skip.melkoh.dev](https://skip.melkoh.dev)**

Part of a family with [Snip](https://snip.melkoh.dev), [Snap](https://snap.melkoh.dev), [Swap](https://swap.melkoh.dev) and [Step](https://step.melkoh.dev).

## What it does

- **Times every WCA event**, and FTO, with scrambles like the ones in competitions and a picture of each. Hold space or touch anywhere, let go to start. A mouse can do it too, but only if you turn that on. Two hands on a phone or tablet work like a stackmat.
- **Fits where you cube**: full screen, half a screen, a narrow window beside a video, a small window on top of it, a phone or a tablet, upright or on its side.
- **Shows what you want**: turn each part of the timer page on or off, for each device on its own.
- **Training sets**: pick the PLL, OLL or F2L cases you know, and every scramble ends in one of them. Each comes up once before any comes back, or your slowest come up more often. Learn a new one and add it with one tap.
- **Speed check**: time each algorithm five in a row, and see which cases cost you most in real solves, counted by how often they come up.
- **Times**: ao5 to ao100, your best and your mean, and a graph of your last 50, 100 or 1,000 solves, or all of them. For the same solves: standard deviation, median and penalties, how your times spread, how often you're under each time, how often you use each cross colour and what it costs you, and how much you solve per day, week, month or year. Any average or solve opens to show what is in it. The list scrolls straight to any solve, sorts by date or time, and finds solves by time (`12.3`, `<10`), number (`#100`), day (`aug 2026`), penalty, comment, case, cross colour or moves of the scramble.
- **Cross colour**: turn it on and stop the timer with W, Y, R, O, B or G instead of space. Every other solve gets your usual colour, which is white until you change it in the settings.
- **Search** with `/`: a case, an event, an average, a setting, a time to add by hand, an algorithm to find out what it solves, or any solve of this session.
- **Scramble picture**: tap it to see it large.
- **Files**: bring in csTimer or [SolveArena](https://solvearena.net) solves, into a session of their own or one you pick, save a copy of everything, or save a file csTimer can open. A whole session can move into another one.

Fewest moves and multi-blind have scrambles and a timer, but not their own way of scoring yet.

## Keys

| Key | What it does |
| --- | --- |
| Space | Hold, start, stop |
| Esc | Cancel without saving |
| 1, 2, 3 | OK, +2, DNF |
| Backspace, Ctrl Z | Delete the last solve, undo |
| ← → | Other scrambles |
| E, T, A | What to solve, times, algorithms |
| H | Show the case, in training |
| S | Settings |
| `\` | Only the scramble and the time, and back |
| Ctrl C | Copy the scramble, or the time or average that is open |
| / and ? | Search, all shortcuts |

## Where your solves are kept

In this browser (IndexedDB). Without an account nothing leaves the device. With one they sync through Firestore, where the rules let only you read them. Two devices can solve at the same time without internet: everything joins up later. The cloud at the top shows whether something still has to go up, and opens to the newest solve on this device, so two devices are easy to compare. A download that is cut off goes on where it stopped.

Skip runs in one window at a time, so that space never starts two timers.

## Development

```
npm install
npm run dev
```

`npm run lint`, `npm test` and `npm run build` check everything that runs on its own. `npm run test:firebase` tests the database rules and needs Java 21 or newer.

To try accounts, run `npm run emulators` and start the app with `VITE_EMULATOR=1`.

| Where | What |
| --- | --- |
| `src/model` | Solves, averages, and reading and writing files |
| `src/cube` | The cube, the cases and their pictures |
| `src/scramble` | Making scrambles, ahead of time |
| `src/sync` | The database on the device, accounts and syncing |
| `src/ui` | What you see |

## Deploying

Firebase Hosting, by hand, from `main`:

```
npm ci
npm run build
npx firebase-tools@16.0.1 deploy --only hosting,firestore:rules
```

## Thanks

- [cubing.js](https://github.com/cubing/cubing.js) makes the scrambles and draws the puzzles that aren't cubes (MPL-2.0).
- [OneLookers](https://onelookers.com) gave the idea of weighing each case by how often it comes up.
- [csTimer](https://cstimer.net) for its training sets, and for years of solves.

MIT licensed.
