import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

export async function buildWorker(outDir) {
  const entries = await readdir(outDir, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter(entry => entry.isFile())
    .map(entry => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter(path => path !== "sw.js")
    .sort();
  if (!paths.includes("index.html")) throw new Error("Missing index.html in the production build.");

  const worker = await readFile(new URL("./service-worker.js", import.meta.url), "utf8");
  const hash = createHash("sha256").update(worker);
  for (const path of paths) {
    const bytes = await readFile(join(outDir, path));
    hash.update(JSON.stringify([path, bytes.length])).update(bytes);
  }
  const version = hash.digest("hex").slice(0, 20);
  const urls = paths.map(path => path.split("/").map(encodeURIComponent).join("/"));
  const config = `const version = ${JSON.stringify(version)};\nconst precache = ${JSON.stringify(urls)};\n`;
  await writeFile(join(outDir, "sw.js"), config + worker, "utf8");
}

if (import.meta.main) await buildWorker("dist");
