import { categories } from "./catalog.ts";
import { commitMove, isSolved, startAttempt } from "./engine.ts";
import { recordedMove } from "./replayData.ts";
import { createSession } from "./session.ts";
import type { CategoryProgress, GameSession } from "./session.ts";
import type { Attempt, Category, Puzzle } from "./types";

const storageKey = "spickipuzzles.progress";
const version = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function saveAttempt({ puzzleId, history }: Attempt) {
  return { puzzleId, history };
}

type SavedCategory = ReturnType<typeof saveCategory>;

function saveCategory(state: CategoryProgress) {
  return {
    ...saveAttempt(state.attempt),
    remaining: state.remaining,
    previous: state.previous.map(saveAttempt),
    forward: state.forward.map(saveAttempt),
    solvedPuzzleIds: state.solvedPuzzleIds,
  };
}

export function saveSession(storage: Pick<Storage, "setItem">, session: GameSession): boolean {
  const progress: Partial<Record<Category, SavedCategory>> = {};
  for (const category of categories) {
    const state = session.progress[category];
    if (state) progress[category] = saveCategory(state);
  }
  try {
    storage.setItem(storageKey, JSON.stringify({ version, category: session.category, progress }));
    return true;
  } catch {
    return false;
  }
}

function restoreAttempt(puzzles: ReadonlyMap<string, Puzzle>, value: unknown): Attempt | undefined {
  if (!isRecord(value) || typeof value.puzzleId !== "string" || !Array.isArray(value.history)) return;
  const puzzle = puzzles.get(value.puzzleId);
  if (!puzzle) return;

  // A new solution may match an intermediate layout in an older attempt.
  let attempt = startAttempt(puzzle);
  for (const move of value.history) {
    if (!isRecord(move) || typeof move.from !== "string" || typeof move.to !== "string") return;
    const next = commitMove(puzzle, attempt, recordedMove(move.from, move.to, move.drag));
    if (!next) return;
    attempt = next;
  }
  return attempt;
}

function restoreCategory(puzzles: readonly Puzzle[], category: Category, value: unknown): CategoryProgress | undefined {
  if (!isRecord(value) || !Array.isArray(value.remaining)) return;
  const available = new Map(puzzles.filter(puzzle => puzzle.category === category).map(puzzle => [puzzle.id, puzzle]));
  const attempt = restoreAttempt(available, value);
  if (!attempt) return;

  const visited = new Set([attempt.puzzleId]);
  function restoreTrail(entries: unknown): Attempt[] {
    if (!Array.isArray(entries)) return [];
    const trail: Attempt[] = [];
    for (const entry of entries) {
      const restored = restoreAttempt(available, entry);
      if (!restored || visited.has(restored.puzzleId)) continue;
      visited.add(restored.puzzleId);
      trail.push(restored);
    }
    return trail;
  }
  const previous = restoreTrail(value.previous);
  const forward = restoreTrail(value.forward);
  const latest = forward.at(-1)?.puzzleId ?? attempt.puzzleId;
  const remaining = new Set<string>();
  for (const id of value.remaining) {
    if (typeof id !== "string" || remaining.has(id) || !available.has(id)) return;
    remaining.add(id);
  }
  remaining.delete(latest);

  const solved = new Set<string>();
  if (Array.isArray(value.solvedPuzzleIds)) {
    for (const id of value.solvedPuzzleIds) if (typeof id === "string" && available.has(id)) solved.add(id);
  }
  for (const savedAttempt of [attempt, ...previous, ...forward]) {
    const puzzle = available.get(savedAttempt.puzzleId);
    if (puzzle && isSolved(puzzle, savedAttempt)) solved.add(puzzle.id);
  }
  return { attempt, remaining: [...remaining], previous, forward, solvedPuzzleIds: [...solved] };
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
