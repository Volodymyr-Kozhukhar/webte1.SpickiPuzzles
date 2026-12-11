import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canMove, commitMove, isSolved, startAttempt } from "../src/game/engine.ts";

const puzzle = JSON.parse(readFileSync(new URL("./fixtures/cross.json", import.meta.url), "utf8"));

test("a rotated match can overlap another match and solve the puzzle", () => {
  const attempt = startAttempt(puzzle);
  const move = { from: "spare", to: "cross-vertical" };
  assert.equal(canMove(puzzle, attempt, move), true);
  assert.deepEqual(attempt.history, []);
  const next = commitMove(puzzle, attempt, move);
  assert.deepEqual(next.occupied, ["cross-horizontal", "cross-vertical"]);
  assert.deepEqual(next.history, [move]);
  assert.equal(isSolved(puzzle, next), true);
  assert.equal(commitMove(puzzle, next, move), null);
});

test("an invalid transfer never changes the attempt", () => {
  const attempt = startAttempt(puzzle);
  for (const move of [
    { from: "spare", to: "cross-horizontal" },
    { from: "missing", to: "cross-vertical" },
    { from: "spare", to: "missing" },
    { from: "spare", to: "spare" },
    { from: "spare", to: "blocked" },
  ]) {
    assert.equal(canMove(puzzle, attempt, move), false);
    assert.equal(commitMove(puzzle, attempt, move), null);
  }
  assert.deepEqual(attempt, { puzzleId: puzzle.id, occupied: puzzle.initial, history: [] });
});

test("solution order does not matter and a second solution is accepted", () => {
  const attempt = commitMove(puzzle, startAttempt(puzzle), { from: "spare", to: "cross-diagonal" });
  assert.equal(isSolved(puzzle, attempt), true);
  assert.equal(isSolved(puzzle, { ...attempt, occupied: [...attempt.occupied].reverse() }), true);
  assert.equal(isSolved(puzzle, { ...attempt, occupied: ["cross-horizontal", "cross-horizontal"] }), false);
  assert.equal(isSolved(puzzle, startAttempt(puzzle)), false);
});

test("a fresh attempt restores the layout and clears history", () => {
  const attempt = startAttempt(puzzle);
  const solved = commitMove(puzzle, attempt, { from: "spare", to: "cross-vertical" });
  assert.equal(solved.history.length, 1);
  assert.deepEqual(startAttempt(puzzle), attempt);
  assert.notEqual(attempt.occupied, puzzle.initial);
});
