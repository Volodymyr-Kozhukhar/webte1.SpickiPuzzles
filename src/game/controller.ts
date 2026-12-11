import { canMove, isSolved } from "./engine.ts";
import { createSession, currentAttempt, currentPuzzle, nextPuzzle, playMove, resetCurrent, selectCategory } from "./session.ts";
import type { GameSession } from "./session.ts";
import { loadSession, saveSession } from "./storage.ts";
import type { Attempt, Category, Move, Puzzle } from "./types.ts";

type Panel = "hint" | "solution" | null;

export type GameSnapshot = {
  category: Category | null;
  puzzle: Puzzle | undefined;
  attempt: Attempt | undefined;
  solved: boolean;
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
  let storageAvailable = Boolean(storage);
  let view: Panel = null;
  let pending: { move: Move; placed: boolean } | null = null;
  const listeners = new Set<() => void>();

  function readSnapshot(): GameSnapshot {
    const attempt = currentAttempt(session);
    const puzzle = currentPuzzle(puzzles, session);
    return {
      category: session.category,
      puzzle,
      attempt,
      solved: Boolean(puzzle && attempt && isSolved(puzzle, attempt)),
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

  function updateSession(next: GameSession): boolean {
    if (session === next) return false;
    session = next;
    view = null;
    if (storage) storageAvailable = saveSession(storage, session);
    publish();
    return true;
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

  function beginMove(move: Move): Placement | null {
    if (!canPreview(move)) return null;
    const transfer = { move: { ...move }, placed: false };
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
    select: (category: Category) => !pending && category !== session.category
      && updateSession(selectCategory(puzzles, session, category)),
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
