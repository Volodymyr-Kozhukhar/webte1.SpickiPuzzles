import type { DragSample, RecordedMove } from "./types.ts";

export const maxDragSamples = 180;

// Keep the move even if its optional pointer path is invalid.
export function recordedMove(from: string, to: string, path: unknown): RecordedMove {
  const drag = readDragSamples(path);
  return drag ? { from, to, drag } : { from, to };
}

export function readDragSamples(value: unknown): DragSample[] | undefined {
  if (!Array.isArray(value) || value.length < 2 || value.length > maxDragSamples) return undefined;

  const samples: DragSample[] = [];
  let previousTime = -1;
  for (const sample of value) {
    if (!Array.isArray(sample) || sample.length !== 4) return undefined;
    const [time, x, y, angle] = sample;
    if (![time, x, y, angle].every(Number.isFinite) || !Number.isSafeInteger(time)
      || time <= previousTime || (samples.length === 0 && time !== 0)
      || x < -10 || x > 110 || y < -10 || y > 110 || angle < 0 || angle >= 360) return undefined;
    samples.push([time, x, y, angle]);
    previousTime = time;
  }
  return samples;
}
