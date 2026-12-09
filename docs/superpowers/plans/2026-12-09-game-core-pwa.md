# Game Core and PWA Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Deliver game rules, original Slovak puzzles, persistence, mobile gestures and an offline build on `codex/game-core-pwa`.

**Architecture:** A pure TypeScript core owns accepted moves and their results. A React integration layer passes state and actions to the board. The board owns previews, hand animation and video.

**Tech stack:** React, TypeScript, Vite, Web Storage, browser motion events and a service worker.

**Spec:** [Course requirements and team agreement](../../../AGENTS.md).

## 1. Shared contract and first playable rules

- [x] Define `Slot`, `Move`, `Puzzle` and `Attempt` in `src/game/types.ts`. The proposed convention is a 100 × 100 square board, origin at the top left, center coordinates, and clockwise angles with the match head pointing right at 0°.
- [x] Implement `startAttempt`, `canMove`, `commitMove` and `isSolved` in `src/game/engine.ts`. Reject invalid transfers; append one accepted transfer and compare occupied slots with each solution independently of ordering.
- [x] Test rotation into a slot that crosses another match, invalid transfers, matching multiple solutions and opening a fresh attempt. Run `node --test` from the repository root with Node 24.
- [ ] Review the proposed contract with the board developer using `tests/fixtures/cross.json` before integration. Agree on match length, snap tolerance and slot coordinate conventions together.

## 2. Puzzle catalog

- [x] Create `src/game/puzzles.json` with five original Slovak puzzles in each category, with hints, slots and answers. The layouts assume a proposed match length of 10 logical units.
- [x] Validate puzzle and slot IDs and layout references in `readCatalog`. Tests check category counts, all declared solutions, rotation and overlap.
- [x] Expose `puzzlesInCategory` so category queues use catalog entries without engine changes. Connect it to the UI during integration.

## 3. Category progress and replay

- [x] Add an independent shuffled queue per category. Advance after solving the current puzzle, finish each cycle before repeating, and resume the current attempt when returning to a category.
- [x] Add versioned storage functions compatible with localStorage, with replay and validation. Connect them to browser storage in the React integration.
- [x] Add `resetCurrent` to clear the active attempt's history while preserving category progress.
- [ ] Expose reset, hint and solution actions. Reset starts an empty move history. Hint and solution viewing leave the attempt unchanged. Pass the original layout and accepted moves to the board's replay integration.

## 4. React and board integration

- [ ] Agree on the shared Vite entry point and React state adapter with the board developer. Route preview checks to `canMove` and call `commitMove` once at placement. Keep further input locked until the hand animation finishes.
- [ ] Wire category, hint, solution, reset and completion actions. Verify the same move sequence can be rendered live and exported after reload.

## 5. Mobile gestures

- [ ] Implement left tilt to show the solution and two short shakes to reset. Use a user-triggered permission request where required. Bound repeated triggers with a cooldown and ignore gestures while placement is in progress.
- [ ] Verify on Android Chrome and iPhone Safari. Controls remain available when permission is denied or sensors are unavailable.

## 6. PWA and delivery

- [ ] Add the web manifest and versioned offline cache. Cache the production shell and required local assets, use paths that work in the school subdirectory, and test installation and offline restart after the first online visit.
- [ ] Integrate core first, then reconcile the board branch. Run the required Chrome, Firefox and mobile checks, HTML/CSS validation and the joint replay and print scenarios from the spec.
- [ ] Document launch, deployment and AI use. Prepare `ZZ_priezvisko.zip` with the built site, README, AI_PROMPTS.md and separate sources plus lockfile. Verify the HTTPS school URL before submission.
