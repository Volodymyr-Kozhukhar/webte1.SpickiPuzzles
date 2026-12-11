import type { GameController } from "./controller.ts";
import { subscribeToGestures } from "./gestures.ts";
import type { GesturePermission } from "./gestures.ts";

export function subscribeToGameGestures(
  game: GameController,
  permission: GesturePermission,
  target: Window & typeof globalThis = window,
): () => void {
  if (!permission.orientation && !permission.motion) return () => {};

  return subscribeToGestures(permission, {
    onShowSolution: game.showSolution,
    onReset: game.reset,
    isEnabled: () => {
      const state = game.getSnapshot();
      return Boolean(state.puzzle && !state.locked);
    },
    subscribeToContextChange(clear) {
      let previous = game.getSnapshot();
      return game.subscribe(() => {
        const current = game.getSnapshot();
        // Clear immediately, even if the sensors send no events during the transition.
        if (current.attempt !== previous.attempt || current.locked !== previous.locked) {
          clear();
        }
        previous = current;
      });
    },
  }, target);
}
