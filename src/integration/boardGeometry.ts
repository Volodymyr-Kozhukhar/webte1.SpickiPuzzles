import type { Slot } from "../game/types";
import { placementKey } from "../game/slotGeometry.ts";

export type Point = { x: number; y: number };
export type MatchPose = Point & { angle: number };

const edgePadding = 6;
const tilesPerSide = 8;

export const boardView = { x: -edgePadding, y: -edgePadding, size: 100 + 2 * edgePadding };
export const matchHalfLength = 5;
export const transferDuration = 200;
export const boardStyle = {
  background: "#efd8b5",
  tile: "#e7c9a4",
  tileSize: boardView.size / tilesPerSide,
  guide: "#785038",
  guideWidth: 0.6,
  guideDash: [0.65, 1.25],
};
export const matchStyle = {
  shaft: [
    { from: -4.55, to: 4.25, y: 0, width: 1.9, color: "#49271e" },
    { from: -4.55, to: 4.25, y: -0.07, width: 1.2, color: "#cc8748" },
    { from: -4.55, to: 3.5, y: -0.35, width: 0.35, color: "#f9ce92" },
  ],
  head: { x: 4.15, radius: 1.45, fill: "#aa3b33", outline: "#49271e", outlineWidth: 0.48 },
  gleam: { from: 3.65, to: 4.35, y: -0.52, width: 0.4, color: "#f39470" },
};

const snapDistance = 5;
const snapAngle = 25;

export function angularDifference(from: number, to: number): number {
  return 180 - ((from - to + 180) % 360 + 360) % 360;
}

export function isOnBoard({ x, y }: Point): boolean {
  const { x: left, y: top, size } = boardView;
  return x >= left && x <= left + size && y >= top && y <= top + size;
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
    const distance = Math.hypot(Math.max(0, Math.abs(along) - matchHalfLength), across);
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
