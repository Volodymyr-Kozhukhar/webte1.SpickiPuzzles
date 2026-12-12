import type { Category, Puzzle, Slot } from "./types";
import { orientationKey, placementKey } from "./slotGeometry.ts";

export const categories: readonly Category[] = ["numeric", "roman", "logic"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

function isSlot(value: unknown): value is Slot {
  return isRecord(value) && isText(value.id)
    && inRange(value.x, 0, 100) && inRange(value.y, 0, 100)
    && inRange(value.angle, 0, 359.999999);
}

function isLayout(value: unknown, slots: ReadonlyMap<string, Slot>): value is string[] {
  if (!Array.isArray(value) || !value.length) return false;
  const positions = new Set<string>();
  for (const id of value) {
    const slot = typeof id === "string" ? slots.get(id) : undefined;
    if (!slot) return false;
    positions.add(placementKey(slot));
  }
  return positions.size === value.length;
}

function withReversedSlots(slots: readonly Slot[], slotIds: ReadonlyMap<string, Slot>): Slot[] {
  const expanded = [...slots];
  const ids = new Set(slotIds.keys());
  const poses = new Set(slots.map(orientationKey));
  for (const slot of slots) {
    const reversed = { ...slot, id: `${slot.id}:reverse`, angle: (slot.angle + 180) % 360 };
    const pose = orientationKey(reversed);
    if (poses.has(pose)) continue;
    while (ids.has(reversed.id)) reversed.id += ":reverse";
    ids.add(reversed.id);
    poses.add(pose);
    expanded.push(reversed);
  }
  return expanded;
}

export function readCatalog(data: unknown): Puzzle[] {
  if (!Array.isArray(data)) throw new Error("Expected an array of puzzles.");

  const ids = new Set<string>();
  return data.map((entry: unknown, index) => {
    const label = isRecord(entry) && isText(entry.id) ? entry.id : String(index + 1);
    if (!isRecord(entry)) throw new Error(`Invalid puzzle: ${label}`);
    const { id, category, prompt, hint, slots, initial, solutions } = entry;
    if (!isText(id) || ids.has(id) || !isText(prompt) || !isText(hint)
      || (category !== "numeric" && category !== "roman" && category !== "logic")
      || !Array.isArray(slots) || !slots.every(isSlot)) {
      throw new Error(`Invalid puzzle: ${label}`);
    }

    const slotsById = new Map(slots.map(slot => [slot.id, slot]));
    if (slotsById.size !== slots.length || !isLayout(initial, slotsById)
      || !Array.isArray(solutions) || !solutions.length
      || !solutions.every(solution => isLayout(solution, slotsById) && solution.length === initial.length)) {
      throw new Error(`Invalid layout: ${label}`);
    }
    ids.add(id);
    return { id, category, prompt, hint, slots: withReversedSlots(slots, slotsById), initial, solutions };
  });
}

export function puzzlesInCategory(puzzles: readonly Puzzle[], category: Category): Puzzle[] {
  return puzzles.filter(puzzle => puzzle.category === category);
}
