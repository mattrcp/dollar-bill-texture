import { blurField, buildEngraving, buildToneField, coverToneSampler, type Engraving, type InkShape, type ToneField } from "./ink-geometry";
import type { SourcePixels } from "./ink-source";
import { readEngraveParams, readImageFrame, readInkColors, readToneAdjust, type ImageFrame, type InkColors } from "./ink-values";

type Values = Readonly<Record<string, unknown>>;

/** Detail and large-form samplers for one framed photo in a width x height scene. */
export function toneSamplers(field: ToneField, frame: ImageFrame, width: number, height: number) {
  const form = blurField(field, Math.max(field.width, field.height) * 0.04);
  return { form: coverToneSampler(form, width, height, frame), tone: coverToneSampler(field, width, height, frame) };
}

/** Full chain for one frame: pixels + settings -> engraving in a width x height scene. */
export function engraveFrame(pixels: SourcePixels, values: Values, width: number, height: number): Engraving {
  const { form, tone } = toneSamplers(buildToneField(pixels, readToneAdjust(values)), readImageFrame(values), width, height);
  return buildEngraving(tone, readEngraveParams(values), width, height, form);
}

/**
 * Fill groups in paint order. Base lines and hatch layers are separate fills so the shadow ink sits
 * on top; dots are their own fill so their winding can never cancel a line (nonzero rule).
 */
export function inkGroups(engraving: Engraving, colors: InkColors) {
  const base: InkShape[] = [];
  const hatch: InkShape[] = [];
  for (const s of engraving.shapes) (s.layer === 0 ? base : hatch).push(s);
  return [
    { color: colors.ink, dots: [], id: "lines", shapes: base },
    { color: colors.shadow, dots: [], id: "crosshatch", shapes: hatch },
    { color: colors.ink, dots: engraving.dots, id: "stipple", shapes: [] as InkShape[] },
  ].filter((g) => g.shapes.length > 0 || g.dots.length > 0);
}

/** Product output only: no paper (the runtime background owns it). `ox`/`oy` shift into an export frame. */
export function paintEngraving(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  engraving: Engraving,
  values: Values,
  ox = 0,
  oy = 0,
): void {
  for (const group of inkGroups(engraving, readInkColors(values))) {
    context.beginPath();
    for (const { points } of group.shapes) {
      context.moveTo(points[0] + ox, points[1] + oy);
      for (let i = 2; i < points.length; i += 2) context.lineTo(points[i] + ox, points[i + 1] + oy);
      context.closePath();
    }
    for (const d of group.dots) {
      context.moveTo(d.x + d.r + ox, d.y + oy);
      context.arc(d.x + ox, d.y + oy, d.r, 0, Math.PI * 2);
    }
    context.fillStyle = group.color;
    context.fill();
  }
}
