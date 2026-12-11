import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { buildWorker } from "../src/pwa/build-worker.mjs";

test("the built worker precaches the nested deployment and serves it offline", async (t) => {
  const dist = await mkdtemp(join(tmpdir(), "spickipuzzles-pwa-"));
  t.after(() => rm(dist, { recursive: true, force: true }));
  await mkdir(join(dist, "assets"));
  await writeFile(join(dist, "assets", "app.test.js"), "export const test = true;");
  await writeFile(join(dist, "index.html"), "<h1>SpickiPuzzles</h1>");
  await writeFile(join(dist, "manifest.webmanifest"), "{}");
  await buildWorker(dist);
  const source = await readFile(join(dist, "sw.js"), "utf8");

  const scope = "https://school.example/course/spickipuzzles/";
  const listeners = new Map();
  const installed = new Map();
  const removed = [];
  let versionedCache;
  let claimed = false;
  const caches = {
    async open(key) {
      versionedCache = key;
      return {
        async addAll(requests) {
          for (const request of requests) installed.set(request.url, new Response(request.url));
        },
        async match(url) { return installed.get(url)?.clone(); },
      };
    },
    async keys() {
      const old = versionedCache.replace(/:[^:]+$/, ":old");
      return [versionedCache, old, "different-project"];
    },
    async delete(key) { removed.push(key); },
  };
  runInNewContext(source, {
    self: {
      registration: { scope },
      clients: { async claim() { claimed = true; } },
      addEventListener(type, listener) { listeners.set(type, listener); },
    },
    caches,
    Request,
    URL,
    fetch() { throw new Error("Offline"); },
  });
  const waitFor = (type) => {
    let task;
    listeners.get(type)({ waitUntil(promise) { task = promise; } });
    return task;
  };
  await waitFor("install");
  await waitFor("activate");
  assert.equal(claimed, true);
  assert.deepEqual(removed, [versionedCache.replace(/:[^:]+$/, ":old")]);
  assert.deepEqual([...installed.keys()].sort(), [
    scope + "assets/app.test.js", scope + "index.html", scope + "manifest.webmanifest",
  ]);

  function fetchFromWorker(url, mode = "same-origin", method = "GET") {
    let response;
    listeners.get("fetch")({ request: { url, mode, method }, respondWith(value) { response = value; } });
    return response;
  }
  assert.equal(await (await fetchFromWorker(scope, "navigate")).text(), scope + "index.html");
  assert.equal(await (await fetchFromWorker(scope + "assets/app.test.js")).text(), scope + "assets/app.test.js");
  assert.equal(fetchFromWorker("https://example.net/video.mp4"), undefined);
  assert.equal(fetchFromWorker("https://school.example/course/other/", "navigate"), undefined);
  assert.equal(fetchFromWorker(scope + "api", "same-origin", "POST"), undefined);
  assert.equal(fetchFromWorker(scope + "missing.css"), undefined);

  await buildWorker(dist);
  assert.equal(await readFile(join(dist, "sw.js"), "utf8"), source);
  await writeFile(join(dist, "assets", "app.test.js"), "export const test = false;");
  await buildWorker(dist);
  assert.notEqual(await readFile(join(dist, "sw.js"), "utf8"), source);
});
