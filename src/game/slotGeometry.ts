import type { Slot } from "./types.ts";

const anglePrecision = 1_000_000;

function angleKey(angle: number, period: number): number {
  return Math.round(angle * anglePrecision) % (period * anglePrecision);
}

export function placementKey({ x, y, angle }: Slot): string {
  return `${x}:${y}:${angleKey(angle, 180)}`;
}

export function orientationKey({ x, y, angle }: Slot): string {
  return `${x}:${y}:${angleKey(angle, 360)}`;
}
