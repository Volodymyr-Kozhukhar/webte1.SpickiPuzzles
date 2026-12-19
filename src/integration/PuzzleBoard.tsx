import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import type { GameController } from "../game/controller";
import { placementKey } from "../game/slotGeometry";
import type { Attempt, Puzzle, Slot } from "../game/types";
import { boardStyle, boardView, guideSlots, isOnBoard, matchHalfLength, matchStyle, pickMatch, snapMatch } from "./boardGeometry";
import type { MatchPose, Point } from "./boardGeometry";
import { useMatchTransfer } from "./useMatchTransfer";
import { createDragRecording } from "./dragRecording";
import { carryMatchOrigin, matchAppearance } from "./matchAppearance";

type Pick = { source: Slot; attempt: Attempt; angle: number; recording: ReturnType<typeof createDragRecording> };
type Drag = { pick: Pick; pointerId: number; start: Point; point: Point };

type BoardProps = {
  game: GameController;
  puzzle: Puzzle;
  attempt: Attempt;
  layout: readonly string[];
  disabled: boolean;
};

function pointerPosition(board: SVGSVGElement | null, event: { clientX: number; clientY: number }): Point | undefined {
  const matrix = board?.getScreenCTM();
  if (!matrix) return undefined;
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}

function dragPose({ pick, start, point }: Drag): MatchPose {
  return {
    x: pick.source.x + point.x - start.x,
    y: pick.source.y + point.y - start.y,
    angle: pick.angle,
  };
}

function matchTransform({ x, y, angle }: MatchPose): string {
  return `translate(${x} ${y}) rotate(${angle})`;
}

function availableSlots(game: GameController, puzzle: Puzzle, from: string) {
  return puzzle.slots.filter(slot => game.canPreview({ from, to: slot.id }));
}

function drawStroke({ from, to, y, width, color }: typeof matchStyle.gleam) {
  return <line key={from + ":" + y} x1={from} x2={to} y1={y} y2={y} stroke={color} strokeWidth={width} />;
}

function Match({ pose, origin, className }: { pose: MatchPose; origin: string; className?: string }) {
  const { shaft, head, gleam } = matchStyle;
  const { wood, path, fill, specks } = useMemo(() => matchAppearance(origin), [origin]);
  return (
    <g className={className} transform={matchTransform(pose)} strokeLinecap="round">
      {[...shaft, ...wood].map(drawStroke)}
      <path d={path} fill={fill} stroke={head.outline} strokeWidth={head.outlineWidth} />
      {[gleam, ...specks].map(drawStroke)}
    </g>
  );
}

export function PuzzleBoard({ game, puzzle, attempt, layout, disabled }: BoardProps) {
  const { x, y, width, height } = boardView;
  const svg = useRef<SVGSVGElement>(null);
  const activeDrag = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [picked, setPicked] = useState<Pick | null>(null);
  const { transfer, animateMove } = useMatchTransfer();

  const origins = useMemo(() => {
    const result = new Map<string, string>();
    for (const move of attempt.history) carryMatchOrigin(result, move);
    return result;
  }, [attempt.history]);
  const originFor = (id: string) => `${puzzle.id}:${origins.get(id) ?? id}`;
  const visibleMatches = puzzle.slots.filter(slot => layout.includes(slot.id));
  const currentDrag = !disabled && drag?.pick.attempt === attempt ? drag : null;
  const selected = currentDrag?.pick ?? (!disabled && picked?.attempt === attempt ? picked : null);

  const dragSource = currentDrag?.pick.source.id;
  const targets = useMemo(() => dragSource ? availableSlots(game, puzzle, dragSource) : [],
    [attempt, dragSource, game, puzzle]);
  const guides = useMemo(() => guideSlots(targets), [targets]);
  const pose = currentDrag ? dragPose(currentDrag) : undefined;
  const snap = currentDrag && pose && isOnBoard(currentDrag.point) && isOnBoard(pose)
    ? snapMatch(targets, pose)
    : undefined;
  const rotated = selected && selected.angle !== selected.source.angle;
  const preview = snap ?? pose ?? (rotated ? { ...selected.source, angle: selected.angle } : null);

  const updateDrag = useCallback((next: Drag, forceSample = false) => {
    next.pick.recording.sample(dragPose(next), performance.now(), forceSample);
    activeDrag.current = next;
    setDrag(next);
  }, []);

  const releaseDrag = useCallback(() => {
    const current = activeDrag.current;
    if (!current) return;
    activeDrag.current = null;
    setDrag(null);
    if (svg.current?.hasPointerCapture(current.pointerId)) {
      svg.current.releasePointerCapture(current.pointerId);
    }
  }, []);

  useEffect(() => {
    const current = activeDrag.current;
    if (current && (disabled || current.pick.attempt !== attempt)) releaseDrag();
    setPicked(selection => !disabled && selection?.attempt === attempt ? selection : null);
  }, [attempt, disabled, releaseDrag]);

  function startDrag(event: ReactPointerEvent<SVGSVGElement>) {
    if (disabled || activeDrag.current || event.button !== 0 || !event.isPrimary) return;
    const point = pointerPosition(event.currentTarget, event);
    if (!point || !isOnBoard(point)) return;
    const source = pickMatch(visibleMatches, point, event.pointerType === "touch" ? 5 : 2);
    if (!source) return;

    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const pick = selected?.source.id === source.id
      ? selected
      : { source, attempt, angle: source.angle, recording: createDragRecording(source, performance.now()) };
    setPicked(null);
    updateDrag({ pick, pointerId: event.pointerId, start: point, point });
  }

  const dropMatch = useCallback((event: PointerEvent) => {
    const current = activeDrag.current;
    if (current?.pointerId !== event.pointerId) return;
    releaseDrag();
    const point = pointerPosition(svg.current, event);
    if (!point || !isOnBoard(point) || game.getSnapshot().attempt !== current.pick.attempt) return;

    const { source, angle } = current.pick;
    const destination = dragPose({ ...current, point });
    const tapped = Math.hypot(point.x - current.start.x, point.y - current.start.y) < 2;
    const movedOrRotated = !tapped || angle !== source.angle;
    const target = movedOrRotated && isOnBoard(destination)
      ? snapMatch(availableSlots(game, puzzle, source.id), destination)
      : undefined;

    if (target) {
      const drag = current.pick.recording.finish(target, performance.now());
      const placement = game.beginMove({ from: source.id, to: target.id, drag });
      if (placement) {
        setPicked(null);
        animateMove(source, target, placement);
        return;
      }
    }
    if (tapped) setPicked(current.pick);
  }, [animateMove, game, puzzle, releaseDrag]);

  useEffect(() => {
    function moveDrag(event: PointerEvent) {
      const current = activeDrag.current;
      if (current?.pointerId !== event.pointerId) return;
      if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
        releaseDrag();
        return;
      }
      const point = pointerPosition(svg.current, event);
      if (point) updateDrag({ ...current, point });
    }

    function cancelDrag(event: PointerEvent) {
      if (activeDrag.current?.pointerId === event.pointerId) releaseDrag();
    }

    function cancelSelection() {
      releaseDrag();
      setPicked(null);
    }

    window.addEventListener("pointermove", moveDrag);
    window.addEventListener("pointerup", dropMatch);
    window.addEventListener("pointercancel", cancelDrag);
    window.addEventListener("blur", cancelSelection);
    return () => {
      window.removeEventListener("pointermove", moveDrag);
      window.removeEventListener("pointerup", dropMatch);
      window.removeEventListener("pointercancel", cancelDrag);
      window.removeEventListener("blur", cancelSelection);
    };
  }, [dropMatch, releaseDrag, updateDrag]);

  function rotate(degrees: number) {
    const current = activeDrag.current;
    const pick = current?.pick ?? selected;
    if (!pick || disabled) return;
    const next = {
      ...pick,
      angle: (pick.angle + degrees + 360) % 360,
    };
    if (current) updateDrag({ ...current, pick: next }, true);
    else {
      next.recording.sample({ ...next.source, angle: next.angle }, performance.now(), true);
      setPicked(next);
    }
  }

  function handleKeys(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === "Escape") {
      releaseDrag();
      setPicked(null);
      return;
    }
    if (disabled || (!activeDrag.current && !selected) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Shift") {
      if (!event.repeat) rotate(90);
      return;
    }

    const key = event.key.toLowerCase();
    const left = key === "arrowleft" || key === "a" || event.code === "KeyA";
    const right = key === "arrowright" || key === "d" || event.code === "KeyD" || key === " " || event.code === "Space";
    if (!left && !right) return;
    event.preventDefault();
    rotate(left ? -45 : 45);
  }

  return (
    <>
      <svg ref={svg} className="board" viewBox={`${x} ${y} ${width} ${height}`} role="group"
        aria-label="Hracia plocha" aria-disabled={disabled} tabIndex={0}
        onPointerDown={startDrag} onKeyDown={handleKeys}>
        <rect x={x} y={y} width={width} height={height} fill={boardStyle.background} />
        {guides.map(slot => (
          <line key={placementKey(slot)} className="board-slot" stroke={boardStyle.guide} transform={matchTransform({ ...slot, angle: slot.angle % 180 })}
            x1={-matchHalfLength} x2={matchHalfLength} strokeWidth={boardStyle.guideWidth} strokeDasharray={boardStyle.guideDash.join(" ")} />
        ))}
        {visibleMatches.map(slot => slot.id !== transfer?.from && (
          <Match key={slot.id} pose={slot} origin={originFor(slot.id)}
            className={slot.id === selected?.source.id ? "board-picked" : undefined} />
        ))}
        {transfer && <Match pose={transfer.pose} origin={originFor(transfer.from)} />}
        {selected && preview && <Match pose={preview} origin={originFor(selected.source.id)}
          className={snap ? "board-preview board-snapped" : "board-preview"} />}
      </svg>
      <div className="actions board-rotation">
        <button type="button" className="icon-button" disabled={!selected} onClick={() => rotate(-45)}>
          <span className="action-symbol" aria-hidden="true">↶</span> Otočiť doľava
        </button>
        <button type="button" className="icon-button" disabled={!selected} onClick={() => rotate(45)}>
          <span className="action-symbol" aria-hidden="true">↷</span> Otočiť doprava
        </button>
      </div>
    </>
  );
}
