import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createGame } from "../src/game/controller.ts";
import { subscribeToGameGestures } from "../src/game/gameGestures.ts";
import { requestGesturePermission, subscribeToGestures } from "../src/game/gestures.ts";

function createHost() {
  const host = Object.assign(new EventTarget(), {
    isSecureContext: true,
    screen: { orientation: { angle: 0 } },
    document: new EventTarget(),
  });
  host.document.hidden = false;
  return host;
}

function sample(host, type, timeStamp, values) {
  const event = Object.assign(new Event(type), values);
  Object.defineProperty(event, "timeStamp", { value: timeStamp });
  host.dispatchEvent(event);
}

function monitor(host, permission = { orientation: true, motion: true }) {
  const actions = [];
  let enabled = true;
  const unsubscribe = subscribeToGestures(permission, {
    onShowSolution: () => actions.push("solution"),
    onReset: () => actions.push("reset"),
    isEnabled: () => enabled,
  }, host);
  return { actions, unsubscribe, setEnabled: (value) => { enabled = value; } };
}

test("a sustained left tilt fires once and must return to neutral to rearm", () => {
  const host = createHost();
  const { actions } = monitor(host);
  const tilt = (time, gamma) => sample(host, "deviceorientation", time, { beta: 0, gamma });

  tilt(0, -40); // Already tilted when enabled.
  tilt(200, -40);
  tilt(300, 0);
  tilt(400, 40);
  tilt(600, 40);
  assert.deepEqual(actions, []);
  tilt(700, -40);
  tilt(800, -40);
  assert.deepEqual(actions, []);
  tilt(900, -40);
  tilt(2500, -40);
  assert.deepEqual(actions, ["solution"]);
  tilt(2600, 0);
  tilt(2700, -40);
  tilt(2900, -40);
  assert.deepEqual(actions, ["solution", "solution"]);
});

test("a landscape screen uses its own left side and listens only to enabled sensors", () => {
  const host = createHost();
  host.screen.orientation.angle = 90;
  const { actions, unsubscribe } = monitor(host, { orientation: true, motion: false });
  const tilt = (time, beta) => sample(host, "deviceorientation", time, { beta, gamma: null });
  const motion = (time, x) => sample(host, "devicemotion", time, { acceleration: { x, y: 0, z: 0 } });

  tilt(0, 0);
  tilt(100, 40);
  tilt(300, 40);
  motion(1200, 20);
  motion(1300, 0);
  motion(1400, 20);
  assert.deepEqual(actions, ["solution"]);
  unsubscribe();
  tilt(2000, 0);
  tilt(2100, 40);
  tilt(2300, 40);
  assert.deepEqual(actions, ["solution"]);
});

test("two distinct short shakes reset once and repeated peaks during cooldown do not", () => {
  const host = createHost();
  const { actions } = monitor(host);
  const motion = (time, x) => sample(host, "devicemotion", time, { acceleration: { x, y: 0, z: 0 } });

  motion(0, 20);
  motion(50, 25);
  motion(200, 21);
  assert.deepEqual(actions, []);
  motion(230, 0);
  motion(270, -20);
  motion(320, 0);
  motion(520, 20);
  assert.deepEqual(actions, ["reset"]);
  motion(600, 0);
  motion(1600, 20);
  motion(1670, 0);
  motion(2500, 20); // Too late to complete that pair.
  motion(2560, 0);
  motion(2800, 20);
  assert.deepEqual(actions, ["reset", "reset"]);
});

test("the gravity fallback ignores rest and detects a pair of shocks", () => {
  const host = createHost();
  const { actions } = monitor(host);
  const motion = (time, x) => sample(host, "devicemotion", time, {
    acceleration: { x: null, y: null, z: null },
    accelerationIncludingGravity: { x, y: 0, z: 9.8 },
  });
  motion(0, 0);
  motion(200, 0);
  motion(400, 20);
  motion(450, 0);
  motion(650, -20);
  assert.deepEqual(actions, ["reset"]);
});

test("pausing controls or hiding the page clears a partial shake", () => {
  const host = createHost();
  const { actions, setEnabled } = monitor(host);
  const motion = (time, x) => sample(host, "devicemotion", time, { acceleration: { x, y: 0, z: 0 } });
  motion(0, 20);
  setEnabled(false);
  motion(50, 0);
  motion(70, 20);
  setEnabled(true);
  motion(100, 0);
  motion(200, 20);
  assert.deepEqual(actions, []);
  host.document.hidden = true;
  host.document.dispatchEvent(new Event("visibilitychange"));
  host.document.hidden = false;
  motion(250, 0);
  motion(400, 20);
  assert.deepEqual(actions, []);
  motion(450, 0);
  motion(650, 20);
  assert.deepEqual(actions, ["reset"]);
});

const puzzle = JSON.parse(readFileSync(new URL("./fixtures/cross.json", import.meta.url), "utf8"));
const move = { from: "spare", to: "cross-vertical" };

function placeMatch(game) {
  const placement = game.beginMove(move);
  assert.ok(placement);
  assert.equal(placement.place(), true);
  placement.finish();
}

function monitorGame(t, game) {
  const host = createHost();
  t.after(subscribeToGameGestures(game, { orientation: false, motion: true }, host));
  return (time, x) => sample(host, "devicemotion", time, { acceleration: { x, y: 0, z: 0 } });
}

test("shakes on opposite sides of a category change do not reset another attempt", (t) => {
  const game = createGame([puzzle, { ...puzzle, id: "roman-cross", category: "roman" }]);
  game.select("logic");
  placeMatch(game);
  game.select("roman");
  const shake = monitorGame(t, game);
  shake(0, 20);
  game.select("logic");
  shake(100, 0);
  shake(250, 20);
  assert.deepEqual(game.getSnapshot().attempt.history, [move]);

  shake(350, 0);
  shake(500, 20);
  assert.deepEqual(game.getSnapshot().attempt.history, []);
});

test("shakes do not span a placement even when the sensors are silent during it", (t) => {
  const game = createGame([puzzle]);
  game.select("logic");
  const shake = monitorGame(t, game);
  shake(0, 20);
  placeMatch(game);
  shake(100, 0);
  shake(250, 20);
  assert.deepEqual(game.getSnapshot().attempt.history, [move]);
});

test("a continued shake peak is ignored after switching categories", (t) => {
  const game = createGame([puzzle, { ...puzzle, id: "roman-cross", category: "roman" }]);
  game.select("logic");
  placeMatch(game);
  game.select("roman");
  const shake = monitorGame(t, game);
  shake(0, 20);
  game.select("logic");
  shake(25, 20);
  shake(55, 0);
  shake(250, 20);
  assert.deepEqual(game.getSnapshot().attempt.history, [move]);
  shake(325, 0);
  shake(500, 20);
  assert.deepEqual(game.getSnapshot().attempt.history, []);
});

test("permissions handle ordinary support, denial, rejection and insecure origins", async () => {
  const host = createHost();
  const requested = [];
  const orientationEvent = {
    requestPermission() {
      assert.equal(this, orientationEvent);
      requested.push("orientation");
      return Promise.resolve("granted");
    },
  };
  host.DeviceOrientationEvent = orientationEvent;
  host.DeviceMotionEvent = {
    requestPermission() {
      requested.push("motion");
      return Promise.reject(new Error("Access denied"));
    },
  };
  const pending = requestGesturePermission(host);
  assert.deepEqual(requested, ["orientation", "motion"]);
  assert.deepEqual(await pending, { orientation: true, motion: false });
  host.DeviceMotionEvent = { requestPermission: async () => "denied" };
  assert.deepEqual(await requestGesturePermission(host), { orientation: true, motion: false });
  host.DeviceMotionEvent = class {};
  delete host.DeviceOrientationEvent;
  assert.deepEqual(await requestGesturePermission(host), { orientation: false, motion: true });
  host.isSecureContext = false;
  assert.deepEqual(await requestGesturePermission(host), { orientation: false, motion: false });
});
