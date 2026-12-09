import { useState, useSyncExternalStore } from "react";
import { createGame } from "./controller.ts";
import type { Puzzle } from "./types.ts";

function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function useGame(puzzles: readonly Puzzle[]) {
  const [game] = useState(() => createGame(puzzles, browserStorage()));
  const state = useSyncExternalStore(game.subscribe, game.getSnapshot);
  return { game, state };
}
