export type Category = "numeric" | "roman" | "logic";

export type Slot = {
  id: string;
  // Center on a 100 × 100 logical board. The visual board scales both axes together.
  x: number;
  y: number;
  // Clockwise degrees. At 0°, the head points to the right.
  angle: number;
};

export type Move = {
  from: string;
  to: string;
};

export type DragSample = readonly [milliseconds: number, x: number, y: number, angle: number];

export type RecordedMove = Move & { readonly drag?: readonly DragSample[] };

export type Puzzle = {
  id: string;
  category: Category;
  prompt: string;
  hint: string;
  slots: readonly Slot[];
  initial: readonly string[];
  solutions: readonly (readonly string[])[];
};

export type Attempt = {
  readonly puzzleId: string;
  readonly occupied: readonly string[];
  readonly history: readonly Readonly<RecordedMove>[];
};
