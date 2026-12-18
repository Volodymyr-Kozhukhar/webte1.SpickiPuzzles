import type { Move } from "../game/types.ts";
import { matchStyle } from "./boardGeometry.ts";

type Stroke = (typeof matchStyle.shaft)[number];
type Pair = readonly [number, number];

export function carryMatchOrigin(origins: Map<string, string>, { from, to }: Move) {
  const origin = origins.get(from) ?? from;
  origins.delete(from);
  origins.set(to, origin);
}

export function matchAppearance(origin: string) {
  let seed = 2166136261;
  for (const character of origin) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  }
  const sample = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
  const { head } = matchStyle;
  const fills = ["#954939", "#873b31", "#9d5143", "#8d413b"];
  const fill = fills[Math.floor(sample() * fills.length)];
  const point = (x: number, y: number, tipVariation = 0): Pair => [
    head.x + (x + (sample() - 0.5) * tipVariation) * head.radiusX,
    (y + (sample() - 0.5) * (0.07 + tipVariation * 0.35)) * head.radiusY,
  ];
  const start = point(-0.96, -0.55);
  const curves = [
    [point(-0.88, -0.9), point(-0.57, -0.91)],
    [point(0, -0.99), point(0.57, -0.92)],
    [point(0.83, -0.91, 0.08), point(0.91, -0.58, 0.12)],
    [point(1, -0.4, 0.1), point(0.95, -0.15, 0.12)],
    [point(1, 0.03, 0.1), point(0.95, 0.31, 0.12)],
    [point(0.93, 0.65, 0.1), point(0.74, 0.85, 0.08)],
    [point(0.62, 0.98), point(0.34, 0.94)],
    [point(-0.18, 0.98), point(-0.66, 0.87)],
    [point(-0.94, 0.83), point(-0.96, 0.49)],
    [point(-1, 0), start],
  ] as const;
  const path = `M ${start.join(" ")} ${curves.map(([control, end]) =>
    `Q ${control.join(" ")} ${end.join(" ")}`).join(" ")} Z`;
  const grainColors = ["#6e462e", "#c18a56", "#825636", "#d0a275"];
  const wood = Array.from({ length: 9 }, (_, index): Stroke => {
    const from = -5.25 + sample() * 7;
    return {
      from,
      to: Math.min(3.55, from + 0.7 + sample() * 3.5),
      y: -0.37 + index * 0.082 + (sample() - 0.5) * 0.05,
      width: 0.08 + sample() * 0.08,
      color: grainColors[index % grainColors.length],
    };
  });
  const specks = Array.from({ length: 8 }, (_, index): Stroke => {
    const from = head.x - 0.95 + sample() * 2.05;
    return {
      from,
      to: from + 0.04 + sample() * 0.12,
      y: (sample() - 0.5) * 0.72,
      width: 0.09 + sample() * 0.1,
      color: index % 2 ? "#6d342e" : "#c58a72",
    };
  });
  return { start, curves, path, fill, wood, specks };
}
