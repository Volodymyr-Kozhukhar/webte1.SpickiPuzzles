import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readCatalog } from "../src/game/catalog.ts";
import { createGame } from "../src/game/controller.ts";
import { maxDragSamples, readDragSamples } from "../src/game/replayData.ts";
import { transferPose } from "../src/integration/boardGeometry.ts";
import { createDragRecording } from "../src/integration/dragRecording.ts";
import { buildReplay, frameAt } from "../src/integration/replayTimeline.ts";

const puzzle = JSON.parse(readFileSync(new URL("./fixtures/cross.json", import.meta.url), "utf8"));
const from = puzzle.slots.find(slot => slot.id === "spare");
const to = puzzle.slots.find(slot => slot.id === "cross-vertical");
const drag = [[0, 75, 75, 0], [100, 65, 60, 0], [200, 65, 60, 90], [300, 50, 50, 90]];
const move = { from: from.id, to: to.id, drag };

test("drag samples retain turns and the endpoints within the storage limit", () => {
  const recording = createDragRecording(from, 1000);
  recording.sample({ x: 70, y: 70, angle: 0 }, 1006);
  recording.sample({ x: 70, y: 70, angle: 45 }, 1007, true);
  assert.deepEqual(recording.finish(to, 1010), [[0, 75, 75, 0], [7, 70, 70, 45], [10, 50, 50, 90]]);

  const long = createDragRecording(from, 0);
  for (let time = 40; time < 12_000; time += 40) long.sample({ x: -40, y: 80, angle: 45 }, time);
  const samples = long.finish(to, 12_000);
  assert.ok(samples.length <= maxDragSamples);
  assert.deepEqual(samples[0], [0, 75, 75, 0]);
  assert.deepEqual(samples.at(-1), [12_000, 50, 50, 90]);
  assert.equal(samples[1][1], -10);
  assert.deepEqual(readDragSamples(samples), samples);
  assert.equal(readDragSamples([[0, 75, 75, 0], [0, 50, 50, 90]]), undefined);
  assert.equal(readDragSamples([[0, 75, 75, 0], [1, 50, 50, 360]]), undefined);
});

test("persisted drag samples are copied and invalid coordinates or timings are rejected", () => {
  const valid = [[0, -10, 110, 0], [1, 110, -10, 359.999]];
  const restored = readDragSamples(valid);
  assert.deepEqual(restored, valid);
  valid[1][1] = -20;
  assert.equal(restored[1][1], 110);

  for (const invalid of [
    null, [], [[0, 0, 0, 0]], Array.from({ length: maxDragSamples + 1 }, (_, index) => [index, 0, 0, 0]),
    [[0, 0, 0, 0], "bad sample"], [[0, 0, 0, 0], [1, 2, 3]], [[0, 0, 0, 0], [1, 1, NaN, 0]],
    [[0, 0, 0, 0], [0.5, 0, 0, 0]], [[0, 0, 0, 0], [-1, 0, 0, 0]], [[1, 0, 0, 0], [3, 0, 0, 0]],
    [[0, 0, 0, 0], [1, 111, 0, 0]], [[0, 0, 0, 0], [1, 0, -11, 0]], [[0, 0, 0, 0], [1, 0, 0, -1]],
  ]) {
    assert.equal(readDragSamples(invalid), undefined);
  }
});

test("drag metadata is saved at placement, survives reload, and clears on reset", () => {
  let saved = null;
  const storage = { getItem: () => saved, setItem: (key, value) => { saved = value; } };
  const game = createGame([puzzle], storage);
  game.select("logic");
  const cancelled = game.beginMove(move);
  cancelled.finish();
  assert.deepEqual(createGame([puzzle], storage).getSnapshot().attempt.history, []);
  const placement = game.beginMove(move);
  assert.deepEqual(createGame([puzzle], storage).getSnapshot().attempt.history, []);
  assert.equal(placement.place(), true);
  placement.finish();

  const restored = createGame([puzzle], storage);
  assert.deepEqual(restored.getSnapshot().attempt.history, [move]);
  restored.showSolution();
  assert.deepEqual(restored.getSnapshot().attempt.history, [move]);
  const state = JSON.parse(saved);
  state.progress.logic.history[0].drag = [[0, 75, 75, 0], [1, null, 50, 90]];
  const recovered = createGame([puzzle], { getItem: () => JSON.stringify(state), setItem() {} });
  assert.equal(recovered.getSnapshot().solved, true);
  assert.deepEqual(recovered.getSnapshot().attempt.history, [{ from: from.id, to: to.id }]);
  assert.equal(restored.reset(), true);
  assert.deepEqual(createGame([puzzle], storage).getSnapshot().attempt.history, []);
});

test("replay shows the captured rotation followed by the same transfer as live play", () => {
  const timeline = buildReplay(puzzle, [move]);
  const [step] = timeline.steps;
  assert.deepEqual(frameAt(timeline, 0).matches.map(slot => slot.id), ["cross-horizontal", "spare"]);
  const pickup = frameAt(timeline, step.start);
  assert.equal(pickup.picked, "spare");
  assert.equal(pickup.movingOrigin, `${puzzle.id}:spare`);
  assert.deepEqual(pickup.preview, { x: 75, y: 75, angle: 0 });
  assert.ok(pickup.guides.some(slot => slot.id === "cross-vertical"));
  const turned = frameAt(timeline, step.start + 150);
  assert.deepEqual(turned.preview, { x: 65, y: 60, angle: 45 });

  const transfer = frameAt(timeline, (step.placeAt + step.end) / 2);
  assert.deepEqual(transfer.matches.map(slot => slot.id), ["cross-horizontal"]);
  assert.deepEqual(transfer.moving, transferPose(from, to, 0.5));
  assert.equal(transfer.movingOrigin, pickup.movingOrigin);
  assert.deepEqual(frameAt(timeline, timeline.length).matches.map(slot => slot.id), ["cross-horizontal", "cross-vertical"]);
  assert.equal(timeline.final.find(slot => slot.id === to.id).origin, pickup.movingOrigin);
});

test("older histories replay transfers from the initial layout in move order", () => {
  const moves = [{ from: "cross-horizontal", to: "cross-diagonal" }, { from: "spare", to: "cross-horizontal" }];
  const timeline = buildReplay(puzzle, moves);
  const [first, second] = timeline.steps;
  assert.equal(first.start, first.placeAt);
  assert.deepEqual(frameAt(timeline, first.end).matches.map(slot => slot.id), ["cross-diagonal", "spare"]);
  assert.equal(second.start, second.placeAt);
  assert.deepEqual(frameAt(timeline, timeline.length).matches.map(slot => slot.id), ["cross-horizontal", "cross-diagonal"]);
});

test("saved drag paths stay aligned when their catalog slots move", () => {
  const updated = {
    ...puzzle,
    slots: puzzle.slots.map(slot => slot.id === from.id ? { ...slot, x: from.x + 5 }
      : slot.id === to.id ? { ...slot, x: to.x - 3 } : slot),
  };
  const [step] = buildReplay(updated, [move]).steps;
  assert.equal(step.drag[0].pose.x, from.x + 5);
  assert.ok(Math.abs(step.drag[1].pose.x - (65 + 7 / 3)) < 0.000001);
  assert.equal(step.drag.at(-1).pose.x, to.x - 3);
});

test("replay shortens long drags and interpolates a turn through zero degrees", () => {
  const samples = Array.from({ length: 60 }, (_, index) => [index * 1_000, index === 0 ? 75 : 65, 75, index === 0 ? 350 : 10]);
  samples.push([60_000, 50, 50, 90]);
  const timeline = buildReplay(puzzle, [{ ...move, drag: samples }]);
  const [step] = timeline.steps;
  assert.equal(step.placeAt - step.start, 8_000);

  const frame = frameAt(timeline, step.start + step.drag[1].time / 2);
  assert.ok(Math.abs(frame.preview.x - 70) < 0.001);
  assert.ok(Math.abs(frame.preview.angle - 360) < 0.001);

  assert.throws(() => buildReplay(puzzle, [{ from: "spare", to: "missing" }]), /Invalid move/);
  assert.throws(() => buildReplay(puzzle, [{ from: "spare", to: "cross-horizontal" }]), /Invalid move/);
});

test("going back restores a solved replay and leaving the category clears an unfinished replay", () => {
  const next = { ...puzzle, id: "second-cross" };
  const roman = { ...puzzle, id: "roman-cross", category: "roman" };
  const puzzles = readCatalog([puzzle, next, roman]);
  let saved = JSON.stringify({ version: 1, category: "logic", progress: { logic: {
    puzzleId: puzzle.id, remaining: [next.id], history: [],
  } } });
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const game = createGame(puzzles, storage);
  const completed = game.beginMove(move);
  assert.equal(completed.place(), true);
  completed.finish();
  assert.equal(game.next(), true);

  const unfinished = game.beginMove({ from: "cross-horizontal", to: "cross-diagonal", drag: [
    [0, 50, 50, 0], [250, 50, 50, 45],
  ] });
  assert.equal(unfinished.place(), true);
  unfinished.finish();
  assert.equal(game.getSnapshot().solved, false);
  assert.equal(game.previous(), true);
  assert.deepEqual(game.getSnapshot().attempt.history, [move]);
  assert.equal(game.select("roman"), true);

  const restored = createGame(puzzles, storage);
  assert.equal(restored.select("logic"), true);
  assert.deepEqual(restored.getSnapshot().attempt.history, [move]);
  assert.equal(restored.next(), true);
  assert.equal(restored.getSnapshot().attempt.puzzleId, next.id);
  assert.deepEqual(restored.getSnapshot().attempt.history, []);
});
