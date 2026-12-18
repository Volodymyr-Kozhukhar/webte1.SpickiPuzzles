import type { Slot } from "../game/types";
import { placementKey } from "../game/slotGeometry.ts";
import catalog from "../game/puzzles.json" with { type: "json" };

export type Point = { x: number; y: number };
export type MatchPose = Point & { angle: number };

const edgePadding = 7;
export function fitBoardView(slots: readonly Point[]) {
  let top = 14;
  let bottom = 86;
  for (const slot of slots) {
    top = Math.min(top, Math.floor(slot.y - edgePadding));
    bottom = Math.max(bottom, Math.ceil(slot.y + edgePadding));
  }
  return { x: -edgePadding, y: top, width: 100 + 2 * edgePadding, height: bottom - top };
}

export const boardView = fitBoardView(catalog.flatMap(puzzle => puzzle.slots));
export const matchHalfLength = 5;
export const transferDuration = 200;
export const boardStyle = {
  background: "#ede0c6",
  guide: "#785038",
  guideWidth: 0.6,
  guideDash: [0.65, 1.25],
};
export const matchStyle = {
  shaft: [
    { from: -5.5, to: 4.45, y: 0, width: 1.44, color: "#583825" },
    { from: -5.5, to: 4.45, y: -0.08, width: 1.04, color: "#9b6941" },
    { from: -5.55, to: 3.95, y: -0.38, width: 0.23, color: "#c79665" },
    { from: -4.9, to: 2.75, y: 0.27, width: 0.16, color: "#72482f" },
  ],
  head: { x: 4.57, radiusX: 1.55, radiusY: 0.69, outline: "#633129", outlineWidth: 0.22 },
  gleam: { from: 4.7, to: 5.55, y: -0.37, width: 0.16, color: "#ba7461" },
};

const gripStart = Math.min(...matchStyle.shaft.map(line => line.from - line.width / 2));
const gripEnd = matchStyle.head.x + matchStyle.head.radiusX + matchStyle.head.outlineWidth / 2;
const snapDistance = 5;
const snapAngle = 25;

export function angularDifference(from: number, to: number): number {
  return 180 - ((from - to + 180) % 360 + 360) % 360;
}

export function isOnBoard({ x, y }: Point): boolean {
  const { x: left, y: top, width, height } = boardView;
  return x >= left && x <= left + width && y >= top && y <= top + height;
}

export function pickMatch(slots: readonly Slot[], point: Point, radius: number): Slot | undefined {
  let closest: Slot | undefined;
  let closestDistance = radius;

  for (const slot of slots) {
    const radians = slot.angle * Math.PI / 180;
    const dx = point.x - slot.x;
    const dy = point.y - slot.y;
    const along = dx * Math.cos(radians) + dy * Math.sin(radians);
    const across = -dx * Math.sin(radians) + dy * Math.cos(radians);
    const distance = Math.hypot(Math.max(0, gripStart - along, along - gripEnd), across);
    if (distance <= closestDistance) {
      closest = slot;
      closestDistance = distance;
    }
  }

  return closest;
}

export function snapMatch(slots: readonly Slot[], pose: MatchPose): Slot | undefined {
  let closest: Slot | undefined;
  let closestDistance = Infinity;
  let closestAngle = Infinity;

  for (const slot of slots) {
    const distance = Math.hypot(pose.x - slot.x, pose.y - slot.y);
    const angle = Math.abs(angularDifference(pose.angle, slot.angle));
    if (distance > snapDistance || angle > snapAngle) continue;
    if (distance < closestDistance || (distance === closestDistance && angle < closestAngle)) {
      closest = slot;
      closestDistance = distance;
      closestAngle = angle;
    }
  }

  return closest;
}

export function guideSlots(slots: readonly Slot[]): Slot[] {
  return Array.from(new Map(slots.map(slot => [placementKey(slot), slot])).values());
}

export function transferPose(from: MatchPose, to: MatchPose, progress: number): MatchPose {
  const eased = 1 - (1 - progress) ** 3;
  return {
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased,
    angle: from.angle + angularDifference(from.angle, to.angle) * eased,
  };
}
