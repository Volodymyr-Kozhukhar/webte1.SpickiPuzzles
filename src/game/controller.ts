import { categories } from "./catalog.ts";
import { canMove, isSolved } from "./engine.ts";
import { canGoNext, canGoPrevious, createSession, currentAttempt, currentPuzzle, nextPuzzle, playMove, previousPuzzle,
  resetCurrent, selectCategory } from "./session.ts";
import type { GameSession } from "./session.ts";
import { loadSession, saveSession } from "./storage.ts";
import { readDragSamples } from "./replayData.ts";
import type { Attempt, Category, Move, Puzzle, RecordedMove } from "./types.ts";

type Panel = "hint" | "solution" | null;

export type GameSnapshot = {
  category: Category | null;
  puzzle: Puzzle | undefined;
  attempt: Attempt | undefined;
  solved: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  locked: boolean;
  view: Panel;
  storageAvailable: boolean;
};

export type Placement = {
  place: () => boolean;
  finish: () => void;
};

export function createGame(
  puzzles: readonly Puzzle[],
  storage?: Pick<Storage, "getItem" | "setItem">,
) {
  let session = storage ? loadSession(storage, puzzles) : createSession();
  let savedSession = session;
  let storageAvailable = Boolean(storage);
  let view: Panel = null;
  let pending: { move: RecordedMove; placed: boolean } | null = null;
  const listeners = new Set<() => void>();

  function readSnapshot(): GameSnapshot {
    const attempt = currentAttempt(session);
    const puzzle = currentPuzzle(puzzles, session);
    return {
      category: session.category,
      puzzle,
      attempt,
      solved: Boolean(puzzle && attempt && isSolved(puzzle, attempt)),
      canGoPrevious: canGoPrevious(session),
      canGoNext: canGoNext(puzzles, session),
      locked: pending !== null,
      view,
      storageAvailable,
    };
  }

  let snapshot = readSnapshot();

  function publish() {
    snapshot = readSnapshot();
    listeners.forEach(listener => listener());
  }

  function refreshProgress(): Category[] {
    if (!storage) return [];
    const saved = loadSession(storage, puzzles, savedSession);
    const updated = categories.filter(category =>
      JSON.stringify(saved.progress[category]) !== JSON.stringify(savedSession.progress[category])
    );
    if (updated.length) {
      const progress = { ...session.progress };
      for (const category of updated) {
        const latest = saved.progress[category];
        if (latest) progress[category] = latest;
        else delete progress[category];
      }
      session = { ...session, progress };
    }
    savedSession = saved;
    return updated;
  }

  function commitSession(next: GameSession): boolean {
    if (session === next) return false;
    session = next;
    view = null;
    if (storage) {
      storageAvailable = saveSession(storage, session);
      if (storageAvailable) savedSession = session;
    }
    publish();
    return true;
  }

  function updateSession(next: GameSession): boolean {
    const category = next.category;
    if (!category || session === next) return false;
    // A move based on stale progress must not replace a newer attempt.
    if (refreshProgress().includes(category)) {
      view = null;
      publish();
      return false;
    }
    return commitSession({
      category,
      progress: { ...session.progress, [category]: next.progress[category] },
    });
  }

  function setView(next: Panel): boolean {
    if (pending || !snapshot.puzzle || next === view) return false;
    view = next;
    publish();
    return true;
  }

  function canPreview(move: Move): boolean {
    const { puzzle, attempt, solved } = snapshot;
    return Boolean(!pending && !solved && view !== "solution" && puzzle && attempt && canMove(puzzle, attempt, move));
  }

  function beginMove(move: RecordedMove): Placement | null {
    if (!canPreview(move)) return null;
    const drag = readDragSamples(move.drag);
    const transfer = { move: { from: move.from, to: move.to, ...(drag && { drag }) }, placed: false };
    pending = transfer;
    publish();

    return {
      place() {
        if (pending !== transfer || transfer.placed) return false;
        // Only the active animation may place its match, once.
        transfer.placed = true;
        return updateSession(playMove(puzzles, session, transfer.move));
      },
      finish() {
        if (pending !== transfer) return;
        pending = null;
        publish();
      },
    };
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    select(category: Category) {
      if (pending || category === session.category) return false;
      const origin = session.category;
      const updated = refreshProgress();
      const next = selectCategory(puzzles, session, category);
      if (next === session) return false;
      if (origin && updated.includes(origin)) {
        // A category change in this tab must not discard newer work in another tab.
        return commitSession({ ...next, progress: { ...next.progress, [origin]: session.progress[origin] } });
      }
      return commitSession(next);
    },
    previous: () => !pending && updateSession(previousPuzzle(session)),
    next: () => !pending && updateSession(nextPuzzle(puzzles, session)),
    reset: () => !pending && updateSession(resetCurrent(puzzles, session)),
    showHint: () => setView("hint"),
    showSolution: () => setView("solution"),
    closeView: () => setView(null),
    canPreview,
    beginMove,
  };
}

export type GameController = ReturnType<typeof createGame>;
