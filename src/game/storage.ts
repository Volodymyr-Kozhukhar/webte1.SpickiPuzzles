import { categories } from "./catalog.ts";
import { commitMove, isSolved, startAttempt } from "./engine.ts";
import { createSession } from "./session.ts";
import type { CategoryProgress, GameSession } from "./session.ts";
import type { Category, Puzzle } from "./types";

const storageKey = "spickipuzzles.progress";
const version = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function saveSession(storage: Pick<Storage, "setItem">, session: GameSession): boolean {
  const progress = Object.fromEntries(categories.flatMap(category => {
    const state = session.progress[category];
    return state ? [[category, {
      puzzleId: state.attempt.puzzleId,
      remaining: state.remaining,
      history: state.attempt.history,
    }]] : [];
  }));
  try {
    storage.setItem(storageKey, JSON.stringify({ version, category: session.category, progress }));
    return true;
  } catch {
    return false;
  }
}

function restoreCategory(puzzles: readonly Puzzle[], category: Category, value: unknown): CategoryProgress | undefined {
  if (!isRecord(value) || !Array.isArray(value.remaining) || !Array.isArray(value.history)) return;
  const puzzle = puzzles.find(item => item.category === category && item.id === value.puzzleId);
  if (!puzzle) return;

  const remaining = new Set<string>();
  for (const id of value.remaining) {
    if (typeof id !== "string" || id === puzzle.id || remaining.has(id)
      || !puzzles.some(item => item.category === category && item.id === id)) return;
    remaining.add(id);
  }

  // Replay only accepted moves to reconstruct the board.
  let attempt = startAttempt(puzzle);
  for (const move of value.history) {
    if (!isRecord(move) || typeof move.from !== "string" || typeof move.to !== "string"
      || isSolved(puzzle, attempt)) return;
    const next = commitMove(puzzle, attempt, { from: move.from, to: move.to });
    if (!next) return;
    attempt = next;
  }
  return { attempt, remaining: [...remaining] };
}

export function loadSession(
  storage: Pick<Storage, "getItem">, puzzles: readonly Puzzle[], fallback = createSession(),
): GameSession {
  try {
    const raw = storage.getItem(storageKey);
    if (raw === null) return createSession();
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved) || saved.version !== version || !isRecord(saved.progress)) return createSession();

    const progress: GameSession["progress"] = {};
    for (const category of categories) {
      const restored = restoreCategory(puzzles, category, saved.progress[category]);
      if (restored) progress[category] = restored;
    }
    const category = categories.find(item => item === saved.category && progress[item]) ?? null;
    return { category, progress };
  } catch {
    return fallback;
  }
}
