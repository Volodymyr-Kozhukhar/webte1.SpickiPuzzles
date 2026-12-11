import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readCatalog } from "../src/game/catalog.ts";
import { createSession, selectCategory, nextPuzzle, playMove, resetCurrent, currentAttempt } from "../src/game/session.ts";
import { loadSession, saveSession } from "../src/game/storage.ts";

const catalog = readCatalog(JSON.parse(readFileSync(new URL("../src/game/puzzles.json", import.meta.url), "utf8")));
const chooseLast = () => 0.99;
const fresh = () => selectCategory(catalog, createSession(), "logic", chooseLast);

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
