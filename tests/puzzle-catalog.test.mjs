import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { commitMove, isSolved, startAttempt } from "../src/game/engine.ts";
import { categories, readCatalog, puzzlesInCategory } from "../src/game/catalog.ts";

const raw = JSON.parse(readFileSync(new URL("../src/game/puzzles.json", import.meta.url), "utf8"));

test("the catalog has five or more puzzles in each category", () => {
  const puzzles = readCatalog(raw);
  for (const category of categories) {
    assert.ok(puzzlesInCategory(puzzles, category).length >= 5, category);
  }
});

test("all declared answers are reachable in a single accepted transfer", () => {
  for (const puzzle of readCatalog(raw)) {
    const attempt = startAttempt(puzzle);
    assert.equal(isSolved(puzzle, attempt), false, puzzle.id);
    for (const solution of puzzle.solutions) {
      const from = puzzle.initial.filter(id => !solution.includes(id));
      const to = solution.filter(id => !puzzle.initial.includes(id));
      assert.equal(from.length, 1, puzzle.id);
      assert.equal(to.length, 1, puzzle.id);
      const next = commitMove(puzzle, attempt, { from: from[0], to: to[0] });
      assert.ok(next, puzzle.id);
      assert.equal(isSolved(puzzle, next), true, puzzle.id);
    }
  }
  assert.ok(raw.some(puzzle => puzzle.solutions.length > 1));
  const cross = raw.find(puzzle => puzzle.id === "logic-1");
  const [horizontal, spare, vertical] = cross.slots;
  assert.equal(horizontal.x, vertical.x);
  assert.equal(horizontal.y, vertical.y);
  assert.notEqual(spare.angle, vertical.angle);
});

test("catalog rejects bad references and duplicate puzzle IDs", () => {
  const invalid = structuredClone(raw[0]);
  invalid.solutions[0][0] = "unknown";
  assert.throws(() => readCatalog([invalid]), /numeric-1/);
  assert.throws(() => readCatalog([raw[0], raw[0]]), /numeric-1/);
});
