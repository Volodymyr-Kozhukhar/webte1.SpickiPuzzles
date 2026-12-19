import { puzzlesInCategory } from "./catalog.ts";
import { commitMove, isSolved, startAttempt } from "./engine.ts";
import type { Attempt, Category, Puzzle, RecordedMove } from "./types";

export type CategoryProgress = {
  attempt: Attempt;
  remaining: readonly string[];
  previous: readonly Attempt[];
  forward: readonly Attempt[];
  solvedPuzzleIds: readonly string[];
};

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

function clearUnfinished(puzzles: readonly Puzzle[], progress: CategoryProgress): CategoryProgress {
  function clear(attempt: Attempt): Attempt {
    const puzzle = puzzles.find(item => item.id === attempt.puzzleId);
    if (!attempt.history.length || !puzzle || isSolved(puzzle, attempt)) return attempt;
    return startAttempt(puzzle);
  }

  return {
    ...progress,
    attempt: clear(progress.attempt),
    previous: progress.previous.map(clear),
    forward: progress.forward.map(clear),
  };
}

export function selectCategory(
  puzzles: readonly Puzzle[], session: GameSession, category: Category, random = Math.random,
): GameSession {
  if (session.category === category) return session;

  let destination = session.progress[category];
  if (!destination) {
    const available = puzzlesInCategory(puzzles, category);
    const order = randomOrder(available, random);
    const puzzle = available.find(item => item.id === order[0]);
    if (!puzzle) return session;
    destination = { attempt: startAttempt(puzzle), remaining: order.slice(1), previous: [], forward: [], solvedPuzzleIds: [] };
  }

  const origin = activeProgress(session);
  const progress = { ...session.progress, [category]: destination };
  if (session.category && origin) progress[session.category] = clearUnfinished(puzzles, origin);
  return { category, progress };
}

export function canGoPrevious(session: GameSession): boolean {
  return Boolean(activeProgress(session)?.previous.length);
}

export function canGoNext(puzzles: readonly Puzzle[], session: GameSession): boolean {
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  if (!progress || !puzzle) return false;
  return progress.solvedPuzzleIds.includes(puzzle.id) || isSolved(puzzle, progress.attempt);
}

export function previousPuzzle(session: GameSession): GameSession {
  const category = session.category;
  const progress = activeProgress(session);
  const previous = progress?.previous.at(-1);
  if (!category || !progress || !previous) return session;

  return withProgress(session, category, {
    ...progress,
    attempt: previous,
    previous: progress.previous.slice(0, -1),
    forward: [progress.attempt, ...progress.forward],
  });
}

export function nextPuzzle(puzzles: readonly Puzzle[], session: GameSession, random = Math.random): GameSession {
  const category = session.category;
  const progress = activeProgress(session);
  if (!category || !progress || !canGoNext(puzzles, session)) return session;

  const previous = [...progress.previous, progress.attempt];
  const forward = progress.forward[0];
  if (forward) {
    return withProgress(session, category, { ...progress, attempt: forward, previous, forward: progress.forward.slice(1) });
  }

  const available = puzzlesInCategory(puzzles, category);
  const order = progress.remaining.length ? progress.remaining : randomOrder(available, random);
  // Avoid repeating the last puzzle at the boundary between two cycles.
  const nextOrder = order[0] === progress.attempt.puzzleId && order.length > 1
    ? [...order.slice(1), order[0]]
    : order;
  const next = available.find(item => item.id === nextOrder[0]);
  if (!next) return session;

  return withProgress(session, category, {
    ...progress,
    attempt: startAttempt(next),
    remaining: nextOrder.slice(1),
    previous: previous.filter(attempt => attempt.puzzleId !== next.id),
  });
}

export function playMove(puzzles: readonly Puzzle[], session: GameSession, move: RecordedMove): GameSession {
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  if (!progress || !puzzle || isSolved(puzzle, progress.attempt)) return session;

  const attempt = commitMove(puzzle, progress.attempt, move);
  if (!attempt) return session;
  let solvedPuzzleIds = progress.solvedPuzzleIds;
  if (!solvedPuzzleIds.includes(puzzle.id) && isSolved(puzzle, attempt)) {
    solvedPuzzleIds = [...solvedPuzzleIds, puzzle.id];
  }
  return withProgress(session, puzzle.category, { ...progress, attempt, solvedPuzzleIds });
}

export function resetCurrent(puzzles: readonly Puzzle[], session: GameSession): GameSession {
  const progress = activeProgress(session);
  const puzzle = currentPuzzle(puzzles, session);
  if (!progress || !puzzle) return session;
  return withProgress(session, puzzle.category, { ...progress, attempt: startAttempt(puzzle) });
}
