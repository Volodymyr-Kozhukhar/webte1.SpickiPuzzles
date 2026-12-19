import { canMove, commitMove, startAttempt } from "../game/engine.ts";
import type { DragSample, Puzzle, RecordedMove, Slot } from "../game/types.ts";
import { angularDifference, guideSlots, transferDuration, transferPose } from "./boardGeometry.ts";
import type { MatchPose } from "./boardGeometry.ts";
import { carryMatchOrigin } from "./matchAppearance.ts";

type TimedPose = { time: number; pose: MatchPose };
type ReplayMatch = Slot & { origin: string };

type ReplayStep = {
  start: number;
  placeAt: number;
  end: number;
  from: ReplayMatch;
  to: Slot;
  before: readonly ReplayMatch[];
  guides: readonly Slot[];
  drag: readonly TimedPose[];
};

export type ReplayTimeline = { length: number; steps: readonly ReplayStep[]; final: readonly ReplayMatch[] };

export type ReplayFrame = {
  matches: readonly ReplayMatch[];
  guides?: readonly Slot[];
  picked?: string;
  preview?: MatchPose;
  moving?: MatchPose;
  movingOrigin?: string;
};

function prepareDrag(samples: readonly DragSample[], from: Slot, to: Slot): TimedPose[] {
  if (samples.length < 2) return [];

  let time = 0;
  const frames = samples.map(([at, x, y, angle], index) => {
    if (index > 0) {
      const previous = samples[index - 1];
      const minimum = previous[3] === angle ? 1 : 16;
      time += Math.max(minimum, Math.min(350, at - previous[0]));
    }
    return { time, pose: { x, y, angle } };
  });
  const scale = Math.min(8_000, Math.max(300, time)) / time;
  const first = frames[0].pose;
  const last = frames[frames.length - 1].pose;
  return frames.map(frame => {
    // Keep saved paths aligned when a catalog update moves their slots.
    const progress = frame.time / time;
    return {
      time: frame.time * scale,
      pose: {
        ...frame.pose,
        x: frame.pose.x + (from.x - first.x) * (1 - progress) + (to.x - last.x) * progress,
        y: frame.pose.y + (from.y - first.y) * (1 - progress) + (to.y - last.y) * progress,
      },
    };
  });
}

export function buildReplay(puzzle: Puzzle, history: readonly Readonly<RecordedMove>[]): ReplayTimeline {
  let attempt = startAttempt(puzzle);
  const slots = new Map(puzzle.slots.map(slot => [slot.id, slot]));
  const origins = new Map<string, string>();
  const withOrigin = (slot: Slot): ReplayMatch => ({ ...slot, origin: `${puzzle.id}:${origins.get(slot.id) ?? slot.id}` });
  const matches = () => puzzle.slots.filter(slot => attempt.occupied.includes(slot.id)).map(withOrigin);
  const steps: ReplayStep[] = [];
  let time = 180;

  for (const move of history) {
    const from = slots.get(move.from);
    const to = slots.get(move.to);
    const next = commitMove(puzzle, attempt, move);
    if (!from || !to || !next) throw new Error("Invalid move in attempt replay.");

    const drag = prepareDrag(move.drag ?? [], from, to);
    const placeAt = time + (drag.at(-1)?.time ?? 0);
    const end = placeAt + transferDuration;
    const guides = drag.length
      ? guideSlots(puzzle.slots.filter(slot => canMove(puzzle, attempt, { from: from.id, to: slot.id })))
      : [];
    steps.push({
      start: time, placeAt, end,
      from: withOrigin(from), to,
      before: matches(), drag, guides,
    });
    time = end + 180;
    carryMatchOrigin(origins, move);
    attempt = next;
  }

  return { length: time + 220, steps, final: matches() };
}

function previewAt(drag: readonly TimedPose[], time: number): MatchPose {
  const index = drag.findIndex(frame => frame.time > time);
  if (index < 0) return drag[drag.length - 1].pose;
  const from = drag[index - 1];
  const to = drag[index];
  const progress = (time - from.time) / (to.time - from.time);
  return {
    x: from.pose.x + (to.pose.x - from.pose.x) * progress,
    y: from.pose.y + (to.pose.y - from.pose.y) * progress,
    angle: from.pose.angle + angularDifference(from.pose.angle, to.pose.angle) * progress,
  };
}

export function frameAt(timeline: ReplayTimeline, time: number): ReplayFrame {
  const step = timeline.steps.find(item => time < item.end);
  if (!step) return { matches: timeline.final };
  if (time < step.start) return { matches: step.before };
  if (time < step.placeAt) {
    return {
      matches: step.before,
      guides: step.guides,
      picked: step.from.id,
      preview: previewAt(step.drag, time - step.start),
      movingOrigin: step.from.origin,
    };
  }
  return {
    matches: step.before.filter(slot => slot.id !== step.from.id),
    moving: transferPose(step.from, step.to, (time - step.placeAt) / transferDuration),
    movingOrigin: step.from.origin,
  };
}
