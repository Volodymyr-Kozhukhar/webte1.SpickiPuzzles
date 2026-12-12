import { maxDragSamples } from "../game/replayData.ts";
import type { DragSample } from "../game/types.ts";
import type { MatchPose } from "./boardGeometry.ts";

const sampleInterval = 33;

function coordinate(value: number): number {
  return Math.round(Math.max(-10, Math.min(110, value)) * 10) / 10;
}

export function createDragRecording(source: MatchPose, start: number) {
  let samples: DragSample[] = [[0, source.x, source.y, source.angle]];

  function sample(pose: MatchPose, now: number, force = false) {
    const previous = samples[samples.length - 1];
    const time = Math.max(previous[0] + 1, Math.round(now - start));
    if (!force && time - previous[0] < sampleInterval) return;

    if (samples.length >= maxDragSamples) {
      samples = samples.filter((_, index) => index % 2 === 0 || index === samples.length - 1);
    }
    samples.push([time, coordinate(pose.x), coordinate(pose.y), pose.angle]);
  }

  return {
    sample,
    finish(target: MatchPose, now: number): readonly DragSample[] {
      sample(target, now, true);
      return samples;
    },
  };
}
