import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import type { GameController } from "../game/controller";
import { placementKey } from "../game/slotGeometry";
import type { Attempt, Move, Puzzle, RecordedMove, Slot } from "../game/types";
import { boardStyle, boardView, guideSlots, isOnBoard, matchHalfLength, matchStyle, pickMatch, snapMatch, transferDuration, transferPose } from "./boardGeometry";
import type { MatchPose, Point } from "./boardGeometry";
import { createDragRecording } from "./dragRecording";

type Pick = { source: Slot; attempt: Attempt; angle: number; recording: ReturnType<typeof createDragRecording> };
type Drag = { pick: Pick; pointerId: number; start: Point; point: Point };
type Transfer = { from: string; pose: MatchPose };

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

function Match({ pose, className }: { pose: MatchPose; className?: string }) {
  const { shaft, head, gleam } = matchStyle;
  return (
    <g className={className} transform={matchTransform(pose)} strokeLinecap="round">
      {shaft.map(({ from, to, y, width, color }) => (
        <line key={color} x1={from} x2={to} y1={y} y2={y} stroke={color} strokeWidth={width} />
      ))}
      <circle cx={head.x} r={head.radius} fill={head.fill} stroke={head.outline} strokeWidth={head.outlineWidth} />
      <line x1={gleam.from} x2={gleam.to} y1={gleam.y} y2={gleam.y} stroke={gleam.color} strokeWidth={gleam.width} />
    </g>
  );
}

function MoveControls({ puzzle, attempt, disabled, game, onMove }: Omit<BoardProps, "layout"> & {
  onMove: (move: Move) => boolean;
}) {
  const [pickedFrom, setPickedFrom] = useState("");
  const [pickedTo, setPickedTo] = useState("");
  const from = attempt.occupied.includes(pickedFrom) ? pickedFrom : "";
  const targets = useMemo(() => from && !disabled ? availableSlots(game, puzzle, from) : [],
    [attempt, disabled, from, game, puzzle]);
  const to = targets.some(slot => slot.id === pickedTo) ? pickedTo : "";
  const move = { from, to };

  function place() {
    if (!onMove(move)) return;
    setPickedFrom("");
    setPickedTo("");
  }

  return (
    <details className="slot-controls">
      <summary>Presun pomocou zoznamu</summary>
      <fieldset disabled={disabled}>
        <legend>Presun zápalky</legend>
        <label>Zdrojový slot
          <select value={from} onChange={event => setPickedFrom(event.target.value)}>
            <option value="">Vyber zápalku</option>
            {attempt.occupied.map(id => <option key={id}>{id}</option>)}
          </select>
        </label>
        <label>Cieľový slot
          <select value={to} disabled={!from} onChange={event => setPickedTo(event.target.value)}>
            <option value="">Vyber voľný slot</option>
            {targets.map(slot => <option key={slot.id} value={slot.id}>{slot.id} ({slot.angle}°)</option>)}
          </select>
        </label>
        <button type="button" disabled={!game.canPreview(move)} onClick={place}>Presunúť</button>
      </fieldset>
    </details>
  );
}

export function PuzzleBoard({ game, puzzle, attempt, layout, disabled }: BoardProps) {
  const tilesId = useId();
  const { x, y, size } = boardView;
  const svg = useRef<SVGSVGElement>(null);
  const activeDrag = useRef<Drag | null>(null);
  const cancelTransfer = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [transfer, setTransfer] = useState<Transfer | null>(null);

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
  const preview = snap ?? pose ?? (selected && selected.angle !== selected.source.angle
    ? { ...selected.source, angle: selected.angle }
    : null);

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

  const animateMove = useCallback((move: RecordedMove): boolean => {
    const { from, to } = move;
    const source = puzzle.slots.find(slot => slot.id === from);
    const target = puzzle.slots.find(slot => slot.id === to);
    if (!source || !target) return false;
    const placement = game.beginMove(move);
    if (!placement) return false;
    setPicked(null);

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
      return true;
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

    return true;
  }, [game, puzzle]);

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
    if (!tapped || angle !== source.angle) {
      const target = isOnBoard(destination) ? snapMatch(availableSlots(game, puzzle, source.id), destination) : undefined;
      if (target) {
        const drag = current.pick.recording.finish(target, performance.now());
        if (animateMove({ from: source.id, to: target.id, drag })) return;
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
      cancelTransfer.current?.();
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
      <svg ref={svg} className="board" viewBox={`${x} ${y} ${size} ${size}`} role="group"
        aria-label="Hracia plocha" aria-disabled={disabled} tabIndex={0}
        onPointerDown={startDrag} onKeyDown={handleKeys}>
        <defs>
          <pattern id={tilesId} patternUnits="userSpaceOnUse" patternTransform={`translate(${x} ${y})`}
            width={2 * boardStyle.tileSize} height={2 * boardStyle.tileSize}>
            <rect width={2 * boardStyle.tileSize} height={2 * boardStyle.tileSize} fill={boardStyle.background} />
            <rect x={boardStyle.tileSize} width={boardStyle.tileSize} height={boardStyle.tileSize} fill={boardStyle.tile} />
            <rect y={boardStyle.tileSize} width={boardStyle.tileSize} height={boardStyle.tileSize} fill={boardStyle.tile} />
          </pattern>
        </defs>
        <rect x={x} y={y} width={size} height={size} fill={`url(#${tilesId})`} />
        {guides.map(slot => (
          <line key={placementKey(slot)} className="board-slot" stroke={boardStyle.guide} transform={matchTransform({ ...slot, angle: slot.angle % 180 })}
            x1={-matchHalfLength} x2={matchHalfLength} strokeWidth={boardStyle.guideWidth} strokeDasharray={boardStyle.guideDash.join(" ")} />
        ))}
        {visibleMatches.map(slot => slot.id !== transfer?.from && (
          <Match key={slot.id} pose={slot} className={slot.id === selected?.source.id ? "board-picked" : undefined} />
        ))}
        {transfer && <Match pose={transfer.pose} />}
        {preview && <Match pose={preview} className={snap ? "board-preview board-snapped" : "board-preview"} />}
      </svg>
      <div className="actions board-rotation">
        <button type="button" disabled={!selected} onClick={() => rotate(-45)}><span aria-hidden="true">↶</span> Otočiť doľava</button>
        <button type="button" disabled={!selected} onClick={() => rotate(45)}><span aria-hidden="true">↷</span> Otočiť doprava</button>
      </div>
      <MoveControls puzzle={puzzle} attempt={attempt} disabled={disabled || Boolean(currentDrag)}
        game={game} onMove={animateMove} />
    </>
  );
}
