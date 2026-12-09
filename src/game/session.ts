import { puzzlesInCategory } from "./catalog.ts";
import { commitMove, isSolved, startAttempt } from "./engine.ts";
import type { Attempt, Category, Move, Puzzle } from "./types";

export type CategoryProgress = { attempt: Attempt; remaining: readonly string[] };

export type GameSession = {
  category: Category | null;
  progress: Partial<Record<Category, CategoryProgress>>;
};

export function createSession(): GameSession {
  return { category: null, progress: {} };
}

function activeProgress(session: GameSession): CategoryProgress | undefined {
  return session.category ? session.progress[session.category] : undefined;
}

export function currentAttempt(session: GameSession): Attempt | undefined {
  return activeProgress(session)?.attempt;
}

export function currentPuzzle(puzzles: readonly Puzzle[], session: GameSession): Puzzle | undefined {
  const attempt = currentAttempt(session);
  return attempt && puzzles.find(puzzle => puzzle.id === attempt.puzzleId);
}

function randomOrder(puzzles: readonly Puzzle[], random: () => number): string[] {
  const ids = puzzles.map(puzzle => puzzle.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function withProgress(session: GameSession, category: Category, progress: CategoryProgress): GameSession {
  return { category, progress: { ...session.progress, [category]: progress } };
}

function openFirst(session: GameSession, category: Category, available: readonly Puzzle[], order: readonly string[]): GameSession {
  const puzzle = available.find(item => item.id === order[0]);
  return puzzle
    ? withProgress(session, category, { attempt: startAttempt(puzzle), remaining: order.slice(1) })
    : session;
}

export function selectCategory(
  puzzles: readonly Puzzle[], session: GameSession, category: Category, random = Math.random,
): GameSession {
  if (session.progress[category]) return { ...session, category };

  const available = puzzlesInCategory(puzzles, category);
  return openFirst(session, category, available, randomOrder(available, random));
}

export function nextPuzzle(puzzles: readonly Puzzle[], session: GameSession, random = Math.random): GameSession {
  const category = session.category;
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  if (!category || !progress || !puzzle || !isSolved(puzzle, progress.attempt)) return session;

  const available = puzzlesInCategory(puzzles, category);
  const order = progress.remaining.length ? progress.remaining : randomOrder(available, random);
  // Avoid repeating the last puzzle at the boundary between two cycles.
  const nextOrder = order[0] === puzzle.id && order.length > 1
    ? [...order.slice(1), order[0]]
    : order;
  return openFirst(session, category, available, nextOrder);
}

export function playMove(puzzles: readonly Puzzle[], session: GameSession, move: Move): GameSession {
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  if (!progress || !puzzle || isSolved(puzzle, progress.attempt)) return session;

  const attempt = commitMove(puzzle, progress.attempt, move);
  return attempt ? withProgress(session, puzzle.category, { ...progress, attempt }) : session;
}

export function resetCurrent(puzzles: readonly Puzzle[], session: GameSession): GameSession {
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  return progress && puzzle
    ? withProgress(session, puzzle.category, { ...progress, attempt: startAttempt(puzzle) })
    : session;
}
