import type { Slot } from "../game/types";
import { placementKey } from "../game/slotGeometry.ts";

export type Point = { x: number; y: number };
export type MatchPose = Point & { angle: number };

export const boardSize = 100;
export const matchHalfLength = 5;
export const transferDuration = 200;
export const boardStyle = { background: "#f5ebd9", shaft: "#794d2c", head: "#922e23", guide: "#685842" };
export const matchStyle = { shaftWidth: 1.25, headX: 4.3, headRadius: 1.2 };

const snapDistance = 5;
const snapAngle = 25;

export function angularDifference(from: number, to: number): number {
  return 180 - ((from - to + 180) % 360 + 360) % 360;
}

export function isOnBoard({ x, y }: Point): boolean {
  return x >= 0 && x <= boardSize && y >= 0 && y <= boardSize;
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
