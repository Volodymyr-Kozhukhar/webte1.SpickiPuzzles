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

test("declared answers are reachable and arithmetic answers use one transfer", () => {
  for (const puzzle of readCatalog(raw)) {
    for (const solution of puzzle.solutions) {
      let attempt = startAttempt(puzzle);
      const from = puzzle.initial.filter(id => !solution.includes(id));
      const to = solution.filter(id => !puzzle.initial.includes(id));
      assert.equal(from.length, to.length, puzzle.id);
      if (puzzle.category !== "logic") assert.equal(from.length, 1, puzzle.id);
      for (let i = 0; i < from.length; i++) {
        assert.equal(isSolved(puzzle, attempt), false, puzzle.id);
        attempt = commitMove(puzzle, attempt, { from: from[i], to: to[i] });
        assert.ok(attempt, puzzle.id);
      }
      assert.equal(isSolved(puzzle, attempt), true, puzzle.id);
    }
  }
  assert.ok(raw.some(puzzle => puzzle.solutions.length > 1));
  const cross = raw.find(puzzle => puzzle.id === "logic-1");
  const [horizontal, spare, vertical] = cross.slots;
  assert.equal(horizontal.x, vertical.x);
  assert.equal(horizontal.y, vertical.y);
  assert.notEqual(spare.angle, vertical.angle);
});

test("shapes can be formed near the spare match and Roman units are interchangeable", () => {
  const catalog = readCatalog(raw);
  const paths = {
    "logic-1": [{ from: "fixed-0", to: "spare-90" }],
    "logic-2": [{ from: "spare", to: "spare-135" }, { from: "fixed-0", to: "spare-45" }],
    "logic-3": [{ from: "fixed-0", to: "spare-stem" }],
    "logic-5": [{ from: "fixed-0", to: "spare-top" }],
    "roman-3": [{ from: "4-1-i", to: "2-2-i" }],
    "roman-4": [{ from: "0-1-i", to: "4-2-i" }],
  };

  for (const [id, moves] of Object.entries(paths)) {
    const puzzle = catalog.find(entry => entry.id === id);
    let attempt = startAttempt(puzzle);
    for (const move of moves) {
      assert.equal(isSolved(puzzle, attempt), false, id);
      attempt = commitMove(puzzle, attempt, move);
      assert.ok(attempt, id);
    }
    assert.equal(isSolved(puzzle, attempt), true, id);
  }
});

test("catalog rejects bad references and duplicate puzzle IDs", () => {
  const invalid = structuredClone(raw[0]);
  invalid.solutions[0][0] = "unknown";
  assert.throws(() => readCatalog([invalid]), /numeric-1/);
  assert.throws(() => readCatalog([raw[0], raw[0]]), /numeric-1/);
});

test("the catalog keeps explicit head directions and generates unique IDs for the others", () => {
  const entry = raw.find(puzzle => puzzle.id === "logic-1");
  const authoredReverse = { ...entry.slots[0], id: "fixed-west", angle: 180 };
  const collidingId = { id: "spare:reverse", x: 85, y: 85, angle: 45 };
  const [puzzle] = readCatalog([{ ...entry, slots: [...entry.slots, authoredReverse, collidingId] }]);
  assert.deepEqual(puzzle.slots.filter(slot => slot.x === 50 && slot.y === 50 && slot.angle === 180), [authoredReverse]);
  assert.deepEqual(puzzle.slots.find(slot => slot.id === collidingId.id), collidingId);
  assert.deepEqual(puzzle.slots.find(slot => slot.x === 70 && slot.y === 63 && slot.angle === 180), {
    id: "spare:reverse:reverse", x: 70, y: 63, angle: 180,
  });
  assert.equal(new Set(puzzle.slots.map(slot => slot.id)).size, puzzle.slots.length);
});

test("initial and solved layouts cannot occupy both head directions at the same position", () => {
  const entry = raw.find(puzzle => puzzle.id === "logic-1");
  const reverse = { ...entry.slots[0], id: "fixed-west", angle: 180 };
  const layout = ["fixed-0", reverse.id];
  const slots = [...entry.slots, reverse];
  assert.throws(() => readCatalog([{ ...entry, slots, initial: layout }]), /Invalid layout: logic-1/);
  assert.throws(() => readCatalog([{ ...entry, slots, solutions: [layout] }]), /Invalid layout: logic-1/);
});

test("the catalog has full digit guides, Roman alternatives, and logic stars", () => {
  for (const puzzle of puzzlesInCategory(raw, "numeric")) {
    for (const digit of ["0", "2", "4"]) {
      assert.deepEqual(puzzle.slots.filter(slot => slot.id.startsWith(digit))
        .map(slot => slot.id.slice(1)).sort(), ["a", "b", "c", "d", "e", "f", "g"], puzzle.id);
    }
  }

  for (const puzzle of puzzlesInCategory(raw, "roman")) {
    const glyphs = new Map();
    for (const slot of puzzle.slots) {
      const glyph = slot.id.match(/^[024]-\d+-/)?.[0];
      if (glyph) glyphs.set(glyph, (glyphs.get(glyph) ?? 0) + 1);
    }
    assert.ok(glyphs.size > 0);
    for (const count of glyphs.values()) assert.equal(count, 8, puzzle.id);
  }

  for (const puzzle of puzzlesInCategory(raw, "logic")) {
    const center = puzzle.slots.filter(({ x, y }) => x === 50 && y === 50);
    assert.deepEqual(center.map(slot => slot.angle).sort((a, b) => a - b), [0, 45, 90, 135], puzzle.id);
  }
});
