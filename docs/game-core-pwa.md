# SpickiPuzzles developer guide

The `codex/game-core-pwa` branch owns puzzle rules, the catalog, progress, sensors, the offline build, and release preparation. The `codex/board-ui-video` branch owns the final interface, 3D board and camera, hand animation, help and print views, and video export. See the [full requirements](../AGENTS.md).

## Your first run

Follow the [setup instructions](../README.md) with Node.js 24 or newer. On the integration screen:

1. Select **Logické úlohy** (Logic puzzles).
2. Select `spare` in **Zdrojový slot** (Source slot) and `target` in **Cieľový slot** (Target slot).
3. Click **Presunúť** (Move). The move count becomes 1, the puzzle is marked solved, and **Ďalšia úloha** (Next puzzle) is enabled.
4. Reload. The same puzzle, layout, and move should still be there.

The dropdowns simulate the source and target selection that the final board will provide through dragging and rotation.

## Source map

| File | Responsibility |
|---|---|
| [main.tsx](../src/main.tsx) | Mounts React and registers the service worker for production builds. |
| [IntegrationApp.tsx](../src/integration/IntegrationApp.tsx) | Reference screen for selecting a category, placing a match, and using hints, solutions, and reset. |
| [useGame.ts](../src/game/useGame.ts) | Creates the controller once, connects browser storage, and subscribes React to snapshot changes. |
| [controller.ts](../src/game/controller.ts) | Exposes game state and actions. Locks input during an accepted transfer. |
| [types.ts](../src/game/types.ts), [engine.ts](../src/game/engine.ts) | Defines the shared data model and implements the move and solution rules. |
| [puzzles.json](../src/game/puzzles.json), [catalog.ts](../src/game/catalog.ts) | Stores 15 puzzles and validates the catalog structure. |
| [session.ts](../src/game/session.ts), [storage.ts](../src/game/storage.ts) | Manages each category's queue, saves accepted moves, and restores attempts. |
| [gestures.ts](../src/game/gestures.ts), [GestureControl.tsx](../src/integration/GestureControl.tsx) | Detects tilt and double shake. The reference control requests permission and cleans up listeners. |
| [src/pwa/](../src/pwa/) | Generates the asset list, registers the service worker, and serves the cached site. |

## What a puzzle contains

A slot has an ID, a center `x/y`, and an angle in degrees. The current convention uses a 100 × 100 logical board with the origin at the top left. Angles run clockwise and the head points right at 0°. Catalog layouts assume a match length of 10 logical units. Two slots can share a center at different angles, so matches can cross. The board controls snap tolerance.

A puzzle contains an ID, a category (`numeric`, `roman`, or `logic`), a Slovak prompt and hint, available slots, an `initial` layout, and one or more `solutions`. A layout is a list of occupied slot IDs. The engine compares layouts by which slots are occupied, so the order of IDs does not affect the result. Add a puzzle by adding a JSON entry with its own ID and valid slot references. [Small example puzzle](../tests/fixtures/cross.json)

## How to connect the board

Call `useGame(puzzles)` to get `{ game, state }`. Render the active puzzle and layout from `state.puzzle` and `state.attempt?.occupied`. Use `state.locked` to block new input and `state.solved` to show completion.

1. **Preview.** During a drag, the board owns the translucent preview, coordinates, angle, and snap calculation. Use `game.canPreview({ from, to })` to check a candidate move. Both values are slot IDs.
2. **Accept a drop.** Call `game.beginMove({ from, to })`. It returns `null` for an invalid move. An accepted move returns a `placement` object and locks the game. The match still occupies its original slot at this point.
3. **Place the match.** Call `placement.place()` when the animation puts the match down. The controller applies the new layout, records one move, checks the solution, and saves progress. Repeated calls on the same placement return `false`.
4. **Finish or cancel.** Always call `placement.finish()` when the animation ends or is cancelled. Before `place()`, this releases the lock and preserves the previous layout. After `place()`, it releases the lock with the recorded move in place. A callback from an old animation cannot affect a later move.

Category controls call `game.select(category)` and `game.next()`. The hint, solution, and reset controls call `game.showHint()`, `game.showSolution()`, and `game.reset()`. The board can close the hint or solution with `game.closeView()`. The sensor module should call the same actions. Request sensor permission from a user click and clean up the listeners when the control unmounts. [Reference gesture control](../src/integration/GestureControl.tsx)

## Progress and replay

The browser stores a versioned snapshot under `spickipuzzles.progress` in `localStorage`. It contains the active category and each category's current puzzle, remaining queue, and accepted moves. The engine restores a layout by replaying the accepted moves from `puzzle.initial`. A damaged attempt can be discarded separately from the other categories.

Each category has its own shuffled queue. Players advance after solving the current puzzle and complete the queue before puzzles repeat. Opening a hint or solution leaves the attempt and history intact. Reset starts the current puzzle from its initial layout with an empty history and preserves the queue.

For video export, take `puzzle.initial` and `attempt.history`. The latter includes accepted moves made before reload. Replay those moves using the same board and hand animation as live play.

## Offline build and checks

`npm test` checks moves, solutions, category queues, progress restore, animation locks, sensor handling, and offline request handling. `npm run build` runs TypeScript and Vite, then generates `dist/sw.js` with a version key and a list of local build files.

Open the production build with `npm run preview`. After the first successful visit over HTTPS or on localhost, the service worker caches the site. To check offline behavior, solve a puzzle, stop the preview server, reload the browser, and try opening the next puzzle. The build uses relative paths for the school hosting subdirectory. Upload the contents of `dist/` to that directory.

## Current status

| Area | Status |
|---|---|
| Game rules, catalog, progress, and replay history | Implemented and covered by automated tests. |
| React and board contract | Implemented and exercised through the integration screen. Review the geometry and drop tolerance with the board developer before connecting the final board. |
| Mobile gestures | Implemented and tested with simulated sensor events. Check direction, sensitivity, and permissions on Android Chrome and iPhone Safari. |
| Offline build | The integration screen reopened in Chromium after the local server stopped, restored a solved puzzle, and advanced offline. Check installation and offline restart on the target phones. |
| Final integration and release | Connect the board branch, replace the provisional icons, run the browser, device, video, print, and validation checks, then prepare the ZIP and verify the school HTTPS URL. |

Before making a change, read [AGENTS.md](../AGENTS.md), check the branch and working tree, and run `npm test`. The [implementation plan](superpowers/plans/2026-12-09-game-core-pwa.md) tracks pending work. For a practical example of the placement contract, open the [controller tests](../tests/game-controller.test.mjs).
