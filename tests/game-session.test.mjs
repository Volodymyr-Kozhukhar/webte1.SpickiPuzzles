import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readCatalog } from "../src/game/catalog.ts";
import { isSolved } from "../src/game/engine.ts";
import { canGoNext, createSession, currentAttempt, nextPuzzle, playMove, previousPuzzle, resetCurrent,
  selectCategory } from "../src/game/session.ts";
import { loadSession, saveSession } from "../src/game/storage.ts";

const catalog = readCatalog(JSON.parse(readFileSync(new URL("../src/game/puzzles.json", import.meta.url), "utf8")));
const chooseLast = () => 0.99;
const fresh = () => selectCategory(catalog, createSession(), "logic", chooseLast);
const solve = { from: "spare", to: "target" };
const partial = { from: "spare", to: "spare-45" };

test("category order never repeats during a cycle and unfinished tasks cannot advance", () => {
  let session = fresh();
  assert.equal(nextPuzzle(catalog, session, chooseLast), session);
  const played = [];
  for (let i = 0; i < 5; i++) {
    played.push(currentAttempt(session).puzzleId);
    session = playMove(catalog, session, { from: "spare", to: "target" });
    session = nextPuzzle(catalog, session, chooseLast);
  }
  assert.equal(new Set(played).size, 5);
  assert.notEqual(currentAttempt(session).puzzleId, played[4]);
});

test("switching categories and reloading preserve the board and accepted history", () => {
  let session = playMove(catalog, fresh(), { from: "spare", to: "target" });
  const solved = currentAttempt(session);
  session = selectCategory(catalog, session, "roman", chooseLast);
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(saveSession(storage, session), true);
  const loaded = loadSession(storage, catalog);
  assert.deepEqual(loaded, session);
  const resumed = selectCategory(catalog, loaded, "logic", chooseLast);
  assert.deepEqual(currentAttempt(resumed), solved);
  const reset = resetCurrent(catalog, resumed);
  assert.deepEqual(currentAttempt(reset), currentAttempt(fresh()));
  assert.deepEqual(reset.progress.roman, loaded.progress.roman);
  assert.deepEqual(reset.progress.logic.remaining, loaded.progress.logic.remaining);
});

test("switching categories discards unfinished moves and keeps the selected puzzle and queue", () => {
  const initial = fresh();
  const started = playMove(catalog, initial, partial);
  assert.deepEqual(currentAttempt(started).history, [partial]);
  assert.equal(selectCategory(catalog, started, "logic"), started);

  const switched = selectCategory(catalog, started, "numeric", chooseLast);
  const resumed = selectCategory(catalog, switched, "logic");
  assert.deepEqual(resumed.progress.logic, initial.progress.logic);
  assert.equal(canGoNext(catalog, resumed), false);
  assert.equal(nextPuzzle(catalog, resumed), resumed);
});

test("previous and forward navigation restore attempts and keep completed puzzles unlocked", () => {
  const first = fresh();
  assert.equal(previousPuzzle(first), first);
  const solved = playMove(catalog, first, solve);
  let second = nextPuzzle(catalog, solved, chooseLast);
  second = playMove(catalog, second, partial);
  assert.equal(nextPuzzle(catalog, second), second);

  const back = previousPuzzle(second);
  assert.deepEqual(currentAttempt(back), currentAttempt(solved));
  const reset = resetCurrent(catalog, back);
  assert.deepEqual(currentAttempt(reset), currentAttempt(first));
  assert.equal(canGoNext(catalog, reset), true);

  let saved;
  saveSession({ setItem: (_, value) => { saved = value; } }, reset);
  const restored = loadSession({ getItem: () => saved }, catalog);
  const forward = nextPuzzle(catalog, restored, chooseLast);
  assert.deepEqual(currentAttempt(forward), currentAttempt(second));
  assert.deepEqual(restored.progress.logic.remaining, forward.progress.logic.remaining);
  assert.equal(nextPuzzle(catalog, forward), forward);
  assert.deepEqual(currentAttempt(previousPuzzle(forward)), currentAttempt(first));
});

test("leaving a category clears an unfinished attempt parked ahead of a completed puzzle", () => {
  const solved = playMove(catalog, fresh(), solve);
  const second = nextPuzzle(catalog, solved, chooseLast);
  const back = previousPuzzle(playMove(catalog, second, partial));
  const away = selectCategory(catalog, back, "roman", chooseLast);
  const returned = selectCategory(catalog, away, "logic");
  assert.deepEqual(currentAttempt(returned), currentAttempt(solved));
  assert.deepEqual(currentAttempt(nextPuzzle(catalog, returned)), currentAttempt(second));
});

test("previous stays available at the start of a new cycle without repeating saved entries", () => {
  let session = fresh();
  for (let i = 0; i < 5; i++) session = nextPuzzle(catalog, playMove(catalog, session, solve), chooseLast);
  const newCycle = currentAttempt(session);
  const back = previousPuzzle(session);
  assert.equal(currentAttempt(back).puzzleId, "logic-5");

  let saved;
  saveSession({ setItem: (_, value) => { saved = value; } }, back);
  const restored = loadSession({ getItem: () => saved }, catalog);
  assert.deepEqual(restored, back);
  assert.deepEqual(currentAttempt(nextPuzzle(catalog, restored)), newCycle);
  assert.equal(canGoNext(catalog, session), true);
  const visited = [...session.progress.logic.previous, newCycle].map(attempt => attempt.puzzleId);
  assert.equal(visited.length, new Set(visited).size);
});

test("a solved current layout from an older save still unlocks the next puzzle after reset", () => {
  const saved = { version: 1, category: "logic", progress: { logic: {
    puzzleId: "logic-1", remaining: ["logic-2"], history: [solve],
  } } };
  const restored = loadSession({ getItem: () => JSON.stringify(saved) }, catalog);
  assert.deepEqual(currentAttempt(restored).history, [solve]);
  assert.equal(previousPuzzle(restored), restored);
  const reset = resetCurrent(catalog, restored);
  assert.equal(currentAttempt(nextPuzzle(catalog, reset)).puzzleId, "logic-2");
});

test("invalid saved moves drop only the damaged category and storage failure is safe", () => {
  const session = selectCategory(catalog, fresh(), "roman", chooseLast);
  let saved;
  assert.equal(saveSession({ setItem: (_, value) => { saved = JSON.parse(value); } }, session), true);
  saved.progress.logic.history = [{ from: "spare", to: "missing" }];
  const restored = loadSession({ getItem: () => JSON.stringify(saved) }, catalog);
  assert.equal(restored.progress.logic, undefined);
  assert.deepEqual(restored.progress.roman, session.progress.roman);
  assert.deepEqual(loadSession({ getItem: () => "{" }, catalog), createSession());
  assert.deepEqual(loadSession({ getItem: () => { throw new Error("disabled"); } }, catalog), createSession());
  assert.equal(saveSession({ setItem: () => { throw new Error("quota"); } }, session), false);
});

test("adding a solution preserves older moves past that layout", () => {
  const session = fresh();
  let saved;
  assert.equal(saveSession({ setItem: (_, value) => { saved = JSON.parse(value); } }, session), true);

  const puzzle = catalog.find(entry => entry.id === "logic-1");
  const history = saved.progress.logic.history;
  const reload = () => currentAttempt(loadSession({ getItem: () => JSON.stringify(saved) }, catalog));
  history.push({ from: "fixed-0", to: "spare-90" });
  assert.equal(isSolved(puzzle, reload()), true);

  history.push({ from: "spare-90", to: "center-45" });
  const restored = reload();
  assert.deepEqual(restored.history, history);
  assert.deepEqual(restored.occupied, ["center-45", "spare"]);
  assert.equal(isSolved(puzzle, restored), false);
});
