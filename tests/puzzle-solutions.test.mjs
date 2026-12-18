import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boardView, matchHalfLength, matchStyle } from "../src/integration/boardGeometry.ts";
import { readCatalog } from "../src/game/catalog.ts";
import { commitMove, isSolved, startAttempt } from "../src/game/engine.ts";

const raw = JSON.parse(readFileSync(new URL("../src/game/puzzles.json", import.meta.url), "utf8"));
const catalog = readCatalog(raw);
const arithmeticIds = ["numeric", "roman"].flatMap(category => [1, 2, 3, 4, 5].map(index => `${category}-${index}`));
const shapeIds = ["logic-1", "logic-2", "logic-3", "logic-4", "logic-5"];
const digitValues = new Map([
  "abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg",
].map((segments, value) => [segments, value]));
const romanLetters = new Map([["i", "I"], ["v1 v2", "V"], ["x1 x2", "X"]]);
const romanValues = new Map();
const romanUnits = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
for (let tens = 0; tens <= 3; tens++) {
  for (const [units, glyphs] of romanUnits.entries()) {
    romanValues.set("X".repeat(tens) + glyphs, tens * 10 + units);
  }
}
romanValues.delete("");

function romanOperand(ids) {
  const glyphs = new Map();
  for (const id of ids) {
    const [, index, ...segment] = id.split("-");
    if (!glyphs.has(index)) glyphs.set(index, []);
    glyphs.get(index).push(segment.join("-"));
  }
  const letters = Array.from(glyphs.keys()).sort((a, b) => Number(a) - Number(b))
    .map(index => romanLetters.get(glyphs.get(index).sort().join(" ")));
  if (letters.includes(undefined)) return undefined;
  return romanValues.get(letters.join(""));
}

function hasTrueEquation(category, occupied) {
  const isNumeric = category === "numeric";
  const equals = isNumeric ? ["3h", "3t"] : ["3-0-top", "3-0-bottom"];
  if (!equals.every(id => occupied.includes(id))) return false;

  const groups = ["0", "2", "4"].map(prefix => occupied.filter(id => id.startsWith(prefix)));
  const [left, right, result] = groups.map(ids => isNumeric
    ? digitValues.get(ids.map(id => id[1]).sort().join(""))
    : romanOperand(ids));
  if ([left, right, result].includes(undefined)) return false;

  const symbols = occupied.filter(id => id.startsWith("1") || id.startsWith("operator-")).sort().join(" ");
  const [minus, plus] = isNumeric ? ["1h", "1h 1v"] : ["1-0-bar", "1-0-bar 1-0-stem"];
  if (symbols === minus) return left - right === result;
  if (symbols === plus) return left + right === result;
  return symbols === "operator-135 operator-45" && left * right === result;
}

function* combinations(items, count, start = 0) {
  if (count === 0) {
    yield [];
    return;
  }
  for (let i = start; i <= items.length - count; i++) {
    for (const rest of combinations(items, count - 1, i + 1)) yield [items[i], ...rest];
  }
}

function isSquare(slots) {
  const endpoints = slots.flatMap(({ x, y, angle }) => {
    const radians = angle * Math.PI / 180;
    return [-1, 1].map(sign => [
      Number((x + sign * matchHalfLength * Math.cos(radians)).toFixed(6)),
      Number((y + sign * matchHalfLength * Math.sin(radians)).toFixed(6)),
    ]);
  });
  const corners = new Map();
  for (const endpoint of endpoints) corners.set(String(endpoint), endpoint);
  if (corners.size !== 4) return false;
  if (Array.from(corners.keys()).some(key => endpoints.filter(point => String(point) === key).length !== 2)) return false;

  const squaredSide = (matchHalfLength * 2) ** 2;
  const distances = Array.from(combinations(Array.from(corners.values()), 2), ([[ax, ay], [bx, by]]) =>
    Number(((ax - bx) ** 2 + (ay - by) ** 2).toFixed(4))).sort((a, b) => a - b);
  return distances.every((distance, index) => distance === (index < 4 ? squaredSide : 2 * squaredSide));
}

function isShape(puzzleId, slots) {
  if (puzzleId === "logic-4") return isSquare(slots);
  const [a, b] = [...slots].sort((a, b) => (a.angle % 180) - (b.angle % 180));
  const sameCenter = a.x === b.x && a.y === b.y;
  const axes = `${a.angle % 180},${b.angle % 180}`;

  if (puzzleId === "logic-1") return sameCenter && axes === "0,90";
  if (puzzleId === "logic-2") return sameCenter && axes === "45,135";
  if (puzzleId === "logic-3") return axes === "0,90" && a.x === b.x && b.y - a.y === matchHalfLength;
  assert.equal(puzzleId, "logic-5", "Provide a geometry check for the new puzzle");
  const gap = Math.abs(b.y - a.y);
  return axes === "0,0" && a.x === b.x && gap > 0 && gap <= matchHalfLength;
}

test("all one-transfer Arabic and Roman layouts are checked against their actual equation", () => {
  for (const id of arithmeticIds) {
    const entry = raw.find(puzzle => puzzle.id === id);
    const puzzle = catalog.find(puzzle => puzzle.id === id);
    const attempt = startAttempt(puzzle);
    assert.equal(hasTrueEquation(entry.category, attempt.occupied), false, entry.id);
    for (const from of entry.initial) {
      for (const to of entry.slots.filter(slot => !entry.initial.includes(slot.id))) {
        const moved = commitMove(puzzle, attempt, { from, to: to.id });
        assert.ok(moved, `${entry.id}: ${from} → ${to.id}`);
        assert.equal(isSolved(puzzle, moved), hasTrueEquation(entry.category, moved.occupied),
          `${entry.id}: ${from} → ${to.id}`);
      }
    }
  }
});

test("Roman equations leave space between symbols and keep every slot inside the board", () => {
  const { shaft, head } = matchStyle;
  const reach = slot => {
    const horizontal = Math.abs(Math.cos(slot.angle * Math.PI / 180));
    const headReach = Math.hypot(head.radiusX * horizontal, head.radiusY * Math.sin(slot.angle * Math.PI / 180));
    return Math.max(head.x * horizontal + headReach + head.outlineWidth / 2,
      ...shaft.map(line => Math.max(Math.abs(line.from), Math.abs(line.to)) * horizontal + line.width / 2));
  };
  const groupOf = slot => slot.id.startsWith("operator-") ? 1 : Number(slot.id[0]);

  for (const puzzle of catalog.filter(entry => entry.category === "roman")) {
    for (const slot of puzzle.slots) {
      assert.ok(slot.x - reach(slot) >= boardView.x && slot.x + reach(slot) <= boardView.x + boardView.width,
        `${puzzle.id}: ${slot.id} fits on the board`);
    }

    for (const layout of [puzzle.initial, ...puzzle.solutions]) {
      const groups = Array.from({ length: 5 }, (_, group) =>
        puzzle.slots.filter(slot => groupOf(slot) === group && layout.includes(slot.id)));
      for (let group = 1; group < groups.length; group++) {
        const previousRight = Math.max(...groups[group - 1].map(slot => slot.x + reach(slot)));
        const nextLeft = Math.min(...groups[group].map(slot => slot.x - reach(slot)));
        assert.ok(nextLeft - previousRight >= 0.5, `${puzzle.id}: groups ${group - 1} and ${group} have a visible gap`);
      }
    }
  }
});

test("each logical puzzle accepts every correct shape and rejects the other slot combinations", () => {
  for (const id of shapeIds) {
    const entry = raw.find(puzzle => puzzle.id === id);
    const puzzle = catalog.find(puzzle => puzzle.id === id);
    for (const slots of combinations(entry.slots, entry.initial.length)) {
      const occupied = slots.map(slot => slot.id);
      assert.equal(isSolved(puzzle, { puzzleId: entry.id, occupied, history: [] }), isShape(entry.id, slots),
        `${entry.id}: ${occupied.join(", ")}`);
    }
  }
});
