import type { Attempt, Move, Puzzle, RecordedMove } from "./types";
import { placementKey } from "./slotGeometry.ts";

export function startAttempt(puzzle: Puzzle): Attempt {
  return {
    puzzleId: puzzle.id,
    occupied: [...puzzle.initial],
    history: [],
  };
}

export function canMove(puzzle: Puzzle, attempt: Attempt, move: Move): boolean {
  if (attempt.puzzleId !== puzzle.id || move.from === move.to || !attempt.occupied.includes(move.from)) return false;

  const target = puzzle.slots.find(slot => slot.id === move.to);
  if (!target) return false;
  const position = placementKey(target);

  // Opposite heads share a position, while intersecting matches use different axes.
  for (const slot of puzzle.slots) {
    if (slot.id === move.from || !attempt.occupied.includes(slot.id)) continue;
    if (placementKey(slot) === position) return false;
  }
  return true;
}

export function commitMove(puzzle: Puzzle, attempt: Attempt, move: RecordedMove): Attempt | null {
  if (!canMove(puzzle, attempt, move)) return null;

  return {
    puzzleId: attempt.puzzleId,
    occupied: attempt.occupied.map((id) => id === move.from ? move.to : id),
    history: [...attempt.history, { ...move }],
  };
}

export function isSolved(puzzle: Puzzle, attempt: Attempt): boolean {
  if (attempt.puzzleId !== puzzle.id) return false;

  const positions = new Map(puzzle.slots.map(slot => [slot.id, placementKey(slot)]));
  const occupied = new Set(attempt.occupied.map(id => positions.get(id)));
  if (occupied.has(undefined) || occupied.size !== attempt.occupied.length) return false;

  return puzzle.solutions.some((solution) =>
    solution.length === attempt.occupied.length
    && solution.every(id => occupied.has(positions.get(id)))
  );
}
