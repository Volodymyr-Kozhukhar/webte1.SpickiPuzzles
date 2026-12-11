import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createGame } from "../src/game/controller.ts";

const puzzle = JSON.parse(readFileSync(new URL("./fixtures/cross.json", import.meta.url), "utf8"));
const move = { from: "spare", to: "cross-vertical" };

test("the hand can place only once and holds the lock until it finishes", () => {
  const game = createGame([puzzle]);
  game.select("logic");
  assert.equal(game.canPreview(move), true);
  const placement = game.beginMove(move);
  assert.ok(placement);
  assert.equal(game.getSnapshot().locked, true);
  assert.deepEqual(game.getSnapshot().attempt.history, []);
  assert.equal(game.beginMove(move), null);
  assert.equal(game.reset(), false);
  assert.equal(game.showSolution(), false);
  assert.equal(placement.place(), true);
  assert.equal(placement.place(), false);
  assert.equal(game.getSnapshot().solved, true);
  assert.equal(game.getSnapshot().locked, true);
  assert.deepEqual(game.getSnapshot().attempt.history, [move]);
  placement.finish();
  assert.equal(game.getSnapshot().locked, false);
});

test("finishing an unplaced transfer cancels it and stale callbacks stay inactive", () => {
  const game = createGame([puzzle]);
  game.select("logic");
  const cancelled = game.beginMove(move);
  cancelled.finish();
  const replacement = game.beginMove(move);
  assert.equal(cancelled.place(), false);
  cancelled.finish();
  assert.equal(game.getSnapshot().locked, true);
  assert.deepEqual(game.getSnapshot().attempt.history, []);
  replacement.finish();
  assert.equal(game.getSnapshot().solved, false);
});

test("only committed progress persists between page loads, and views preserve the attempt", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const game = createGame([puzzle], storage);
  game.select("logic");
  const placement = game.beginMove(move);
  assert.deepEqual(createGame([puzzle], storage).getSnapshot().attempt.history, []);
  placement.place();
  placement.finish();
  const reloaded = createGame([puzzle], storage);
  assert.deepEqual(reloaded.getSnapshot().attempt.history, [move]);
  let notifications = 0;
  const unsubscribe = reloaded.subscribe(() => { notifications++; });
  const attempt = reloaded.getSnapshot().attempt;
  assert.equal(reloaded.showHint(), true);
  assert.equal(reloaded.showSolution(), true);
  assert.equal(reloaded.getSnapshot().attempt, attempt);
  assert.equal(reloaded.getSnapshot().view, "solution");
  unsubscribe();
  reloaded.reset();
  assert.equal(notifications, 2);
  assert.deepEqual(reloaded.getSnapshot().attempt.history, []);
  assert.equal(reloaded.getSnapshot().view, null);
});

test("a stale tab can select another category without overwriting saved moves", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const puzzles = [puzzle, { ...puzzle, id: "roman-cross", category: "roman" }];
  const first = createGame(puzzles, storage);
  const second = createGame(puzzles, storage);
  first.select("logic");
  const placement = first.beginMove(move);
  placement.place();
  placement.finish();

  assert.equal(second.select("roman"), true);
  assert.equal(second.select("logic"), true);
  assert.deepEqual(second.getSnapshot().attempt.history, [move]);

  const reloaded = createGame(puzzles, storage);
  assert.deepEqual(reloaded.getSnapshot().attempt.history, [move]);
});

test("a stale placement cannot overwrite moves saved by a second tab", () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const first = createGame([puzzle], storage);
  first.select("logic");
  const second = createGame([puzzle], storage);
  const stale = first.beginMove(move);
  const otherMove = { from: "spare", to: "cross-diagonal" };
  const fresh = second.beginMove(otherMove);
  assert.equal(fresh.place(), true);
  fresh.finish();
  assert.equal(stale.place(), false);
  stale.finish();
  assert.deepEqual(first.getSnapshot().attempt.history, [otherMove]);
  assert.deepEqual(createGame([puzzle], storage).getSnapshot().attempt.history, [otherMove]);
});
