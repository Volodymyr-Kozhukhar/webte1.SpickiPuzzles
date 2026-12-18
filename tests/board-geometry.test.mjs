import assert from "node:assert/strict";
import { test } from "node:test";
import { boardView, fitBoardView, matchStyle, pickMatch, snapMatch, isOnBoard, transferPose } from "../src/integration/boardGeometry.ts";
import { orientationKey, placementKey } from "../src/game/slotGeometry.ts";

const horizontal = { id: "horizontal", x: 50, y: 50, angle: 0 };
const vertical = { ...horizontal, id: "vertical", angle: 90 };
const reversed = { ...horizontal, id: "reversed", angle: 180 };

test("board coordinates include the edges and reject points outside them", () => {
  const { x, y, width, height } = boardView;
  for (const point of [{ x, y }, { x: x + width, y: y + height }, horizontal]) {
    assert.ok(isOnBoard(point));
  }
  for (const point of [{ x: x - 0.01, y: 50 }, { x: 50, y: y + height + 0.01 }]) {
    assert.equal(isOnBoard(point), false);
  }
});

test("the board expands for new slots near the top and bottom", () => {
  const { x, radiusX, outlineWidth } = matchStyle.head;
  const reach = x + radiusX + outlineWidth / 2;
  const view = fitBoardView([{ x: 0, y: 0 }, { x: 100, y: 100 }]);
  assert.ok(view.x <= -reach && view.y <= -reach);
  assert.ok(view.x + view.width >= 100 + reach && view.y + view.height >= 100 + reach);
});

test("picking uses the nearest shaft and the visible top match at a crossing", () => {
  const slots = [horizontal, vertical];
  assert.equal(pickMatch(slots, { x: 55, y: 50 }, 2), horizontal);
  assert.equal(pickMatch(slots, { x: 50, y: 45 }, 2), vertical);
  assert.equal(pickMatch(slots, { x: 50, y: 50 }, 2), vertical);
  assert.equal(pickMatch(slots, { x: 57, y: 50 }, 2), horizontal);
  assert.equal(pickMatch(slots, { x: 58, y: 50 }, 2), horizontal);
  assert.equal(pickMatch(slots, { x: 58.5, y: 50 }, 2), undefined);
  assert.equal(pickMatch([reversed], { x: 42, y: 50 }, 2), reversed);
  assert.equal(pickMatch(slots, { x: 59, y: 50 }, 5), horizontal);
});

test("snap uses the closest suitable guide with angle breaking a distance tie", () => {
  const diagonal = { ...horizontal, id: "diagonal", angle: 45 };
  const nearbyDiagonal = { ...diagonal, x: 51 };
  const nearbyVertical = { ...nearbyDiagonal, id: "nearby-vertical", angle: 90 };
  assert.equal(snapMatch([nearbyVertical, horizontal], { x: 51, y: 50, angle: 0 }), horizontal);
  assert.equal(snapMatch([horizontal, nearbyDiagonal], { x: 51, y: 50, angle: 20 }), nearbyDiagonal);
  assert.equal(snapMatch([horizontal, diagonal], { x: 50, y: 50, angle: 25 }), diagonal);
});

test("snap preserves the head direction and enforces the distance and angle limits", () => {
  const slots = [horizontal, reversed];
  assert.equal(snapMatch(slots, { x: 53, y: 54, angle: 335 }), horizontal);
  assert.equal(snapMatch(slots, { x: 50, y: 50, angle: 155 }), reversed);
  assert.equal(snapMatch(slots, { x: 55.01, y: 50, angle: 0 }), undefined);
  assert.equal(snapMatch(slots, { x: 50, y: 50, angle: 25.01 }), undefined);
  assert.equal(snapMatch([], horizontal), undefined);
});

test("transfers reach the destination and rotate along the shortest arc", () => {
  const from = { x: 0, y: 0, angle: 350 };
  const to = { x: 16, y: 8, angle: 10 };
  assert.deepEqual(transferPose(from, to, 0), from);
  assert.deepEqual(transferPose(from, to, 0.5), { x: 14, y: 7, angle: 367.5 });
  const arrived = transferPose(from, to, 1);
  assert.deepEqual({ ...arrived, angle: arrived.angle % 360 }, to);
  assert.equal(transferPose(to, from, 0.5).angle, -7.5);
  assert.ok(transferPose(horizontal, reversed, 0.5).angle > 0);
});

test("opposite heads share a placement even when the axis has a fractional angle", () => {
  const first = { ...horizontal, angle: 22.1 };
  const otherHead = { ...first, angle: 202.1 };
  assert.equal(placementKey(first), placementKey(otherHead));
  assert.notEqual(orientationKey(first), orientationKey(otherHead));
  assert.notEqual(placementKey(horizontal), placementKey(vertical));
  assert.notEqual(placementKey(horizontal), placementKey({ ...horizontal, y: 51 }));
});
