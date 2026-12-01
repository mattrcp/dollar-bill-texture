import { pathData, type InkDot, type InkShape } from "./ink-geometry";

type Group = Readonly<{ color: string; dots: readonly InkDot[]; id: string; shapes: readonly InkShape[] }>;

const shift = (shapes: readonly InkShape[], ox: number, oy: number): InkShape[] =>
  ox === 0 && oy === 0
    ? [...shapes]
    : shapes.map((s) => ({ layer: s.layer, points: s.points.map((v, i) => v + (i % 2 === 0 ? ox : oy)) }));

/** Attributes for one `<path>` per ink group, in paint order. */
export function buildSvgGroups(groups: readonly Group[], ox = 0, oy = 0): Record<string, string>[] {
  return groups.map((g) => ({
    "data-ink": g.id,
    d: pathData(shift(g.shapes, ox, oy), g.dots.map((d) => ({ r: d.r, x: d.x + ox, y: d.y + oy }))),
    fill: g.color,
  }));
}
