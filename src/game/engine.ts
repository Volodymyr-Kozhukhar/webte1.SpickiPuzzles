import type { Attempt, Move, Puzzle } from "./types";

export function startAttempt(puzzle: Puzzle): Attempt {
  return {
    puzzleId: puzzle.id,
    occupied: [...puzzle.initial],
    history: [],
  };
}

export function canMove(puzzle: Puzzle, attempt: Attempt, move: Move): boolean {
  if (attempt.puzzleId !== puzzle.id || move.from === move.to) return false;

  // Occupancy uses slot IDs so two matches can cross at the same center.
  return attempt.occupied.includes(move.from)
    && !attempt.occupied.includes(move.to)
    && puzzle.slots.some((slot) => slot.id === move.to);
}

export function commitMove(puzzle: Puzzle, attempt: Attempt, move: Move): Attempt | null {
  if (!canMove(puzzle, attempt, move)) return null;

  return {
    puzzleId: attempt.puzzleId,
    occupied: attempt.occupied.map((id) => id === move.from ? move.to : id),
    history: [...attempt.history, { ...move }],
  };
}

export function isSolved(puzzle: Puzzle, attempt: Attempt): boolean {
  if (attempt.puzzleId !== puzzle.id) return false;

  const occupied = new Set(attempt.occupied);
  return puzzle.solutions.some((solution) =>
    solution.length === attempt.occupied.length
    && occupied.size === solution.length
    && solution.every((id) => occupied.has(id))
  );
}
