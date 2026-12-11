import { useEffect, useState } from "react";
import type { GameController } from "../game/controller";
import { requestGesturePermission, subscribeToGestures } from "../game/gestures";
import type { GesturePermission } from "../game/gestures";

export function GestureControl({ game }: { game: GameController }) {
  const [permission, setPermission] = useState<GesturePermission | null>(null);
  const [requesting, setRequesting] = useState(false);
  const enabled = permission?.orientation || permission?.motion;

  useEffect(() => {
    if (!permission) return;
    return subscribeToGestures(permission, {
      onShowSolution: game.showSolution,
      onReset: game.reset,
      isEnabled: () => {
        const state = game.getSnapshot();
        return Boolean(state.puzzle && !state.locked);
      },
    });
  }, [game, permission]);

  async function enable() {
    setRequesting(true);
    try {
      setPermission(await requestGesturePermission());
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={requesting} onClick={enabled ? () => setPermission(null) : enable}>
        {enabled ? "Vypnúť gestá" : "Zapnúť gestá"}
      </button>
      {permission && <p role="status">
        {permission.orientation && "Naklonenie doľava ukáže riešenie. "}
        {permission.motion && "Dve krátke zatrasenia obnovia úlohu."}
        {!enabled && "Snímače nie sú dostupné alebo povolené."}
      </p>}
    </div>
  );
}
