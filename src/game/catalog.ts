import type { Category, Puzzle, Slot } from "./types";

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

function isLayout(value: unknown, slots: ReadonlySet<string>): value is string[] {
  return Array.isArray(value) && value.length > 0 && new Set(value).size === value.length
    && value.every(id => typeof id === "string" && slots.has(id));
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

    const slotIds = new Set(slots.map(slot => slot.id));
    if (slotIds.size !== slots.length || !isLayout(initial, slotIds)
      || !Array.isArray(solutions) || !solutions.length
      || !solutions.every(solution => isLayout(solution, slotIds) && solution.length === initial.length)) {
      throw new Error(`Invalid layout: ${label}`);
    }
    ids.add(id);
    return { id, category, prompt, hint, slots, initial, solutions };
  });
}

export function puzzlesInCategory(puzzles: readonly Puzzle[], category: Category): Puzzle[] {
  return puzzles.filter(puzzle => puzzle.category === category);
}
