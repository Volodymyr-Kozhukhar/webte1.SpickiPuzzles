import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { encodeReplay } from "../src/integration/encodeReplay.ts";
import { buildReplay } from "../src/integration/replayTimeline.ts";

const timeline = { length: 800, steps: [], final: [] };

function overrideGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

function fakeBrowser(t, {
  supported = ["video/mp4", "video/webm;codecs=vp8"], failStart = [], chunks = ["frame"], hasCanvas = true,
  reportedType,
} = {}) {
  const captures = [];
  const attempts = [];
  const frames = new Map();
  const drawings = [];
  const opacityStack = [];
  const context = {
    globalAlpha: 1,
    scale() {},
    fillRect() { drawings.push({ guides: 0, matchOpacities: [] }); },
    save() { opacityStack.push(this.globalAlpha); },
    restore() { this.globalAlpha = opacityStack.pop(); },
    translate() {},
    rotate() {},
    setLineDash() { drawings.at(-1).guides++; },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    stroke() {},
    quadraticCurveTo() {},
    closePath() { drawings.at(-1).matchOpacities.push(this.globalAlpha); },
    fill() {},
  };
  const document = new EventTarget();
  document.hidden = false;
  class Recorder {
    static isTypeSupported(type) { return supported.includes(type); }

    constructor(stream, { mimeType }) {
      this.track = stream.getTracks()[0];
      this.requestedType = mimeType;
      this.mimeType = reportedType ?? (mimeType || "video/webm");
      this.state = "inactive";
      attempts.push(this);
    }

    start() {
      if (failStart.includes(this.requestedType)) throw new Error("Encoder refused to start");
      this.state = "recording";
    }

    pause() { this.state = "paused"; }
    resume() { this.state = "recording"; }

    stop() {
      assert.notEqual(this.state, "inactive");
      this.state = "inactive";
      queueMicrotask(() => {
        for (const chunk of chunks) {
          this.ondataavailable?.({ data: new Blob([chunk], { type: this.mimeType || "video/webm" }) });
        }
        this.onstop?.();
      });
    }
  }

  document.createElement = tag => {
    assert.equal(tag, "canvas");
    const canvas = { getContext: () => hasCanvas ? context : null };
    canvas.captureStream = frameRate => {
      const track = { readyState: "live", stop() { this.readyState = "ended"; } };
      captures.push({ width: canvas.width, height: canvas.height, frameRate, track });
      return { getTracks: () => [track] };
    };
    return canvas;
  };

  let nextFrame = 0;
  let time = 0;
  overrideGlobal(t, "document", document);
  overrideGlobal(t, "MediaRecorder", Recorder);
  overrideGlobal(t, "performance", { now: () => time });
  overrideGlobal(t, "requestAnimationFrame", callback => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  overrideGlobal(t, "cancelAnimationFrame", id => frames.delete(id));

  function advance(milliseconds) {
    assert.equal(frames.size, 1);
    const pending = [...frames.values()];
    frames.clear();
    time += milliseconds;
    for (const callback of pending) callback(time);
  }

  return {
    attempts, captures, frames, drawings, advance,
    visibility(hidden) {
      document.hidden = hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    finishFrames: () => advance(timeline.length + 1),
  };
}

test("the encoder prefers MP4, combines nonempty chunks, and releases its track", async t => {
  const browser = fakeBrowser(t, { chunks: ["first", "", "second"] });
  const pending = encodeReplay(timeline, new AbortController().signal);
  assert.deepEqual(browser.attempts.map(recorder => recorder.requestedType), ["video/mp4"]);
  const [capture] = browser.captures;
  assert.deepEqual([capture.width, capture.height, capture.frameRate], [640, 406, 30]);

  browser.finishFrames();
  const video = await pending;
  assert.equal(video.type, "video/mp4");
  assert.equal(await video.text(), "firstsecond");
  assert.equal(capture.track.readyState, "ended");
  assert.equal(browser.frames.size, 0);
});

test("the encoder draws guides and a translucent preview before the opaque transfer", async t => {
  const puzzle = JSON.parse(readFileSync(new URL("./fixtures/cross.json", import.meta.url), "utf8"));
  const replay = buildReplay(puzzle, [{ from: "spare", to: "cross-vertical", drag: [
    [0, 75, 75, 0], [300, 50, 50, 90],
  ] }]);
  const [step] = replay.steps;
  const browser = fakeBrowser(t);
  const pending = encodeReplay(replay, new AbortController().signal);
  assert.deepEqual(browser.drawings.at(-1), { guides: 0, matchOpacities: [1, 1] });
  browser.advance(step.start);
  assert.deepEqual(browser.drawings.at(-1), { guides: 2, matchOpacities: [1, 0.65, 0.55] });
  browser.advance(step.placeAt - step.start);
  assert.deepEqual(browser.drawings.at(-1), { guides: 0, matchOpacities: [1, 1] });
  browser.advance(replay.length - step.placeAt);
  await pending;
});

test("the encoder tries the next format when a supported encoder fails to start", async t => {
  const browser = fakeBrowser(t, { failStart: ["video/mp4"], reportedType: "" });
  const pending = encodeReplay(timeline, new AbortController().signal);
  assert.deepEqual(browser.attempts.map(recorder => recorder.requestedType), ["video/mp4", "video/webm;codecs=vp8"]);
  browser.finishFrames();
  assert.equal((await pending).type, "video/webm");
});

test("the encoder reports missing recording support and releases tracks when every format fails", async t => {
  await t.test("without a canvas context", async subtest => {
    const browser = fakeBrowser(subtest, { hasCanvas: false });
    await assert.rejects(encodeReplay(timeline, new AbortController().signal), /recording is unavailable/);
    assert.deepEqual(browser.captures, []);
  });

  await t.test("with no usable encoder", async subtest => {
    const browser = fakeBrowser(subtest, { supported: ["video/mp4"], failStart: ["video/mp4", ""] });
    await assert.rejects(encodeReplay(timeline, new AbortController().signal), /No available video encoder/);
    assert.deepEqual(browser.attempts.map(recorder => recorder.requestedType), ["video/mp4", ""]);
    assert.equal(browser.captures[0].track.readyState, "ended");
    assert.equal(browser.frames.size, 0);
  });
});

test("the encoder rejects an empty recording and a recorder error", async t => {
  await t.test("empty data", async subtest => {
    const browser = fakeBrowser(subtest, { chunks: [""] });
    const pending = encodeReplay(timeline, new AbortController().signal);
    browser.finishFrames();
    await assert.rejects(pending, /contains no frames/);
    assert.equal(browser.captures[0].track.readyState, "ended");
  });

  await t.test("error during capture", async subtest => {
    const browser = fakeBrowser(subtest);
    const pending = encodeReplay(timeline, new AbortController().signal);
    browser.attempts[0].onerror(new Event("error"));
    await assert.rejects(pending, /Video recording failed/);
    assert.equal(browser.captures[0].track.readyState, "ended");
    assert.equal(browser.frames.size, 0);
  });
});

test("the encoder pauses while the page is hidden and resumes without queuing an extra frame", async t => {
  const browser = fakeBrowser(t);
  const pending = encodeReplay(timeline, new AbortController().signal);
  const [recorder] = browser.attempts;
  browser.visibility(true);
  browser.visibility(true);
  assert.equal(recorder.state, "paused");
  assert.equal(browser.frames.size, 0);

  browser.visibility(false);
  browser.visibility(false);
  assert.equal(recorder.state, "recording");
  browser.finishFrames();
  await pending;
  assert.equal(recorder.track.readyState, "ended");
});

test("aborting before or during encoding produces no video and leaves no running capture", async t => {
  const browser = fakeBrowser(t);
  const discarded = new AbortController();
  discarded.abort();
  await assert.rejects(encodeReplay(timeline, discarded.signal), { name: "AbortError" });
  assert.deepEqual(browser.captures, []);

  const active = new AbortController();
  const pending = encodeReplay(timeline, active.signal);
  browser.visibility(true);
  active.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(browser.captures[0].track.readyState, "ended");
  assert.equal(browser.frames.size, 0);
});
