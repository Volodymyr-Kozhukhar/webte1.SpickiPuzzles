# SpickiPuzzles developer guide

The `codex/game-core-pwa` branch owns puzzle rules, the catalog, progress, sensors, the offline build, and release preparation. The `codex/board-ui-video` branch owns the final interface, 2D board, match animation, help and print views, and video export. See the [full requirements](../AGENTS.md).

## Your first run

Follow the [setup instructions](../README.md) with Node.js 24 or newer. On the integration screen:

1. Select **Logické úlohy** (Logic puzzles).
2. Drag a match to a marked slot. For **Vytvor zo zápaliek znak plus.** (Make a plus sign from matches), drag the spare match over the center of the other match and press Shift once.
3. Release the match. An accepted move increases the move count. A correct solution marks the puzzle solved and enables **Ďalšia úloha** (Next puzzle).
4. Reload. The same puzzle, layout, and move should still be there.

The slot selectors under **Presun pomocou zoznamu** (Move by list) offer a keyboard-accessible alternative. For the plus-sign puzzle, choose `spare` as the source and `target` as the destination.

## Source map

| File | Responsibility |
|---|---|
| [main.tsx](../src/main.tsx) | Mounts React and registers the service worker for production builds. |
| [IntegrationApp.tsx](../src/integration/IntegrationApp.tsx) | Reference screen for selecting a category, placing a match, and using hints, solutions, and reset. |
| [PuzzleBoard.tsx](../src/integration/PuzzleBoard.tsx), [boardGeometry.ts](../src/integration/boardGeometry.ts) | Maps pointer input to the SVG board, matches it to a free slot, and animates a transfer. |
| [useGame.ts](../src/game/useGame.ts) | Creates the controller once, connects browser storage, and subscribes React to snapshot changes. |
| [controller.ts](../src/game/controller.ts) | Exposes game state and actions. Locks input during an accepted transfer. |
| [types.ts](../src/game/types.ts), [engine.ts](../src/game/engine.ts) | Defines the shared data model and implements the move and solution rules. |
| [puzzles.json](../src/game/puzzles.json), [catalog.ts](../src/game/catalog.ts) | Stores 15 puzzles and validates the catalog structure. |
| [session.ts](../src/game/session.ts), [storage.ts](../src/game/storage.ts) | Manages each category's queue, saves accepted moves, and restores attempts. |
| [gestures.ts](../src/game/gestures.ts), [GestureControl.tsx](../src/integration/GestureControl.tsx) | Detects tilt and double shake. The reference control requests permission and cleans up listeners. |
| [src/pwa/](../src/pwa/) | Generates the asset list, registers the service worker, and serves the cached site. |

## What a puzzle contains

A slot has an ID, a center `x/y`, and an angle in degrees. The current convention uses a 100 × 100 logical board with the origin at the top left. Angles run clockwise and the head points right at 0°. Catalog layouts assume a match length of 10 logical units. The catalog reader adds an opposite orientation for each slot that needs one, usually with the `:reverse` suffix. Both orientations share one center and axis, so they can hold only one match between them. Slots with distinct axes at the same center let matches cross.

During a drag, the board shows one dotted guide per available center and axis. Numeric puzzles include all seven segments in each digit. Roman numeral puzzles include vertical, horizontal, diagonal, and angled positions in each glyph. Logic puzzles include additional positions for experiments. The board snaps to the closest free slot within 5 logical units of the preview center and 25° of its angle. When two slots are equally close, it chooses the one with the closer angle.

A puzzle contains an ID, a category (`numeric`, `roman`, or `logic`), a Slovak prompt and hint, available slots, an `initial` layout, and one or more `solutions`. A layout is a list of occupied slot IDs. Moves and saved layouts retain the selected head direction. The engine compares solutions by occupied centers and axes regardless of head direction or slot order. Add a puzzle by adding a JSON entry with its own ID and valid slot references. [Small example puzzle](../tests/fixtures/cross.json)

For a shape puzzle, list each location where the allowed slots can form the requested shape. A listed layout can also be reached in several transfers, such as forming the `X` at the spare match's starting location. For an arithmetic puzzle that asks for a single transfer, check each possible transfer against the stated equation.

## How to connect the board

Call `useGame(puzzles)` to get `{ game, state }`. Render the active puzzle and layout from `state.puzzle` and `state.attempt?.occupied`. Use `state.locked` to block new input and `state.solved` to show completion.

1. **Preview.** During a drag, the board owns the translucent preview, coordinates, angle, and snap calculation. Use `game.canPreview({ from, to })` to check a candidate move. Both values are slot IDs.
2. **Accept a drop.** Call `game.beginMove({ from, to })`. It returns `null` for an invalid move. An accepted move returns a `placement` object and locks the game. The match still occupies its original slot at this point.
3. **Place the match.** Animate the match directly to the target slot and rotate it to the target angle. Call `placement.place()` when it reaches the slot. The controller applies the new layout, records one move, checks the solution, and saves progress. Repeated calls on the same placement return `false`.
4. **Finish or cancel.** Always call `placement.finish()` when the animation ends or is cancelled. Before `place()`, this releases the lock and preserves the previous layout. After `place()`, it releases the lock with the recorded move in place. A callback from an old animation cannot affect a later move.

Category controls call `game.select(category)`. Puzzle navigation calls `game.previous()` and `game.next()` and uses `state.canGoPrevious` and `state.canGoNext` for button availability. The hint, solution, and reset controls call `game.showHint()`, `game.showSolution()`, and `game.reset()`. The board can close the hint or solution with `game.closeView()`. The sensor module should call the same actions. Request sensor permission from a user click and clean up the listeners when the control unmounts. [Reference gesture control](../src/integration/GestureControl.tsx)

## Progress and replay

The browser stores a versioned snapshot under `spickipuzzles.progress` in `localStorage`. It contains the active category and each category's current puzzle, remaining queue, and accepted moves. The engine restores a layout by replaying legal transfers from `puzzle.initial`, then checks the final layout using the current catalog. This preserves old attempts when a catalog update adds solutions. A damaged attempt can be discarded separately from the other categories.

Each category has its own shuffled queue and navigation history. Back and forward restore the most recent attempt for each visited puzzle. The next unvisited puzzle comes from the queue, which completes before a new shuffled cycle begins. Switching categories clears unfinished attempts in the category the player leaves. Opening a hint or solution leaves the attempt and history intact. Reset clears the current layout and move history. A puzzle ID stays unlocked once solved, including after reload and across shuffled cycles. Older saves restore the active puzzle and its queue. Navigation history starts with the visits recorded from this version onwards.

Each accepted move can carry optional `drag` samples alongside its source and target IDs. The board samples the preview from pickup to drop and preserves rotation changes. The controller stores the samples at placement with the move. Older moves and moves made with the slot selectors replay using the shared transfer animation. Invalid samples are discarded without losing the underlying move.

**Pozrieť video** uses `puzzle.initial` and `attempt.history` to rebuild the replay locally. Long pauses are shortened. The canvas uses the same match geometry and transfer animation as the live board. The browser encodes the result on demand as MP4 or WebM. View or download an unfinished attempt before resetting it or changing categories.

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
