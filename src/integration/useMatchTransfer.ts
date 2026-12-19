import { useCallback, useEffect, useRef, useState } from "react";
import type { Placement } from "../game/controller";
import type { Slot } from "../game/types";
import { transferDuration, transferPose } from "./boardGeometry";
import type { MatchPose } from "./boardGeometry";

type Transfer = { from: string; pose: MatchPose };

export function useMatchTransfer() {
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const cancelTransfer = useRef<(() => void) | null>(null);

  // An interrupted animation releases the board without committing the move.
  useEffect(() => () => cancelTransfer.current?.(), []);

  const animateMove = useCallback((source: Slot, target: Slot, placement: Placement) => {
    const from = source.id;
    const finish = () => {
      cancelTransfer.current = null;
      try {
        placement.place();
      } finally {
        setTransfer(null);
        placement.finish();
      }
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }

    const start = performance.now();
    let frame: number;
    const advance = (now: number) => {
      const progress = Math.max(0, (now - start) / transferDuration);
      if (progress >= 1) {
        finish();
        return;
      }
      setTransfer({ from, pose: transferPose(source, target, progress) });
      frame = requestAnimationFrame(advance);
    };
    cancelTransfer.current = () => {
      cancelAnimationFrame(frame);
      cancelTransfer.current = null;
      placement.finish();
    };
    setTransfer({ from, pose: source });
    frame = requestAnimationFrame(advance);
  }, []);

  return { transfer, animateMove };
}
