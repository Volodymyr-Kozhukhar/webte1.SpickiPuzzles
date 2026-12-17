import { useEffect, useState } from "react";
import type { GameController } from "../game/controller";
import { requestGesturePermission } from "../game/gestures";
import type { GesturePermission } from "../game/gestures";
import { subscribeToGameGestures } from "../game/gameGestures";

export function GestureControl({ game }: { game: GameController }) {
  const [permission, setPermission] = useState<GesturePermission | null>(null);
  const [requesting, setRequesting] = useState(false);
  const enabled = permission?.orientation || permission?.motion;

  useEffect(() => {
    if (!permission) return;
    return subscribeToGameGestures(game, permission);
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
    <>
      <button type="button" className="icon-button gesture-button" disabled={requesting} onClick={enabled ? () => setPermission(null) : enable}>
        <span className="phone-symbol" aria-hidden="true" />
        {enabled ? "Vypnúť gestá" : "Zapnúť gestá"}
      </button>
      {permission && <p className="gesture-status" role="status">
        {permission.orientation && "Naklonenie doľava ukáže riešenie. "}
        {permission.motion && "Dve krátke zatrasenia obnovia úlohu."}
        {!enabled && "Snímače nie sú dostupné alebo povolené."}
      </p>}
    </>
  );
}
