// Targets, defaults and the typed reader for every engraving control.

export const INK_TARGETS = {
  angle: "lines.angle",
  background: "appearance.background",
  bend: "lines.bend",
  centerX: "pattern.centerX",
  centerY: "pattern.centerY",
  follow: "lines.follow",
  imageX: "image.x",
  imageY: "image.y",
  imageZoom: "image.zoom",
  pattern: "pattern.kind",
  vignetteHeight: "vignette.height",
  vignetteShape: "vignette.shape",
  vignetteSoftness: "vignette.softness",
  vignetteWidth: "vignette.width",
  vignetteX: "vignette.x",
  vignetteY: "vignette.y",
  waveHeight: "pattern.waveHeight",
  waveLength: "pattern.waveLength",
  brightness: "image.brightness",
  contrast: "image.contrast",
  curve: "lines.curve",
  dotDensity: "stipple.density",
  dotSize: "stipple.size",
  gamma: "image.gamma",
  hatch2Angle: "hatch.angle2",
  hatch2Threshold: "hatch.threshold2",
  hatch3Angle: "hatch.angle3",
  hatch3Threshold: "hatch.threshold3",
  hatchLayers: "hatch.layers",
  includeBackground: "export.includeBackground",
  ink: "ink.color",
  inkPresets: "ink.presets",
  invert: "image.invert",
  maxWidth: "lines.maxWidth",
  minWidth: "lines.minWidth",
  roughness: "lines.roughness",
  shadowColor: "ink.shadowColor",
  shadowEnabled: "ink.twoTone",
  smoothing: "lines.smoothing",
  source: "source.image",
  spacing: "lines.spacing",
  stipple: "stipple.enabled",
} as const;

export const INK_PRESETS = {
  black: "#141414",
  green: "#1E5631",
  navy: "#1B2A55",
  red: "#9B1C1C",
  sepia: "#5A3A1E",
} as const;

export const INK_CANVAS = { height: 1350, width: 1080 } as const;

export const INK_DEFAULTS = {
  angle: 15,
  background: "#F3EFE2",
  bend: 1,
  brightness: 0,
  centerX: 0.5,
  centerY: 0.42,
  follow: 0,
  imageX: 0,
  imageY: 0,
  imageZoom: 1,
  pattern: "straight" as PatternKind,
  vignetteHeight: 0.8,
  vignetteShape: "off" as VignetteShape,
  vignetteSoftness: 0.25,
  vignetteWidth: 0.75,
  vignetteX: 0.5,
  vignetteY: 0.5,
  waveHeight: 1.5,
  waveLength: 240,
  contrast: 1.2,
  curve: 1,
  dotDensity: 0.6,
  dotSize: 1.6,
  gamma: 1,
  hatch2Angle: 75,
  hatch2Threshold: 0.55,
  hatch3Angle: -40,
  hatch3Threshold: 0.78,
  hatchLayers: "2",
  includeBackground: true,
  ink: INK_PRESETS.green,
  invert: false,
  maxWidth: 0.85,
  minWidth: 0,
  roughness: 0.1,
  shadowColor: "#0E2A18",
  shadowEnabled: false,
  smoothing: 0.5,
  spacing: 7,
  stipple: false,
} as const;

export type PatternKind = "straight" | "wave" | "rings" | "rays";
export type VignetteShape = "off" | "oval" | "box";
export type ImageFrame = Readonly<{ x: number; y: number; zoom: number }>;

export type ToneAdjust = Readonly<{ brightness: number; contrast: number; gamma: number; invert: boolean }>;

export type EngraveParams = Readonly<{
  angle: number; // degrees
  bend: number;
  centerX: number; // 0..1 of canvas width (rings / rays)
  centerY: number;
  curve: number;
  dotDensity: number;
  dotSize: number;
  follow: number;
  hatch: ReadonlyArray<Readonly<{ angle: number; threshold: number }>>; // extra layers only
  maxWidth: number; // share of spacing
  minWidth: number; // share of spacing
  pattern: PatternKind;
  roughness: number;
  smoothing: number;
  spacing: number; // px
  stipple: boolean;
  vignette: Readonly<{ height: number; shape: VignetteShape; softness: number; width: number; x: number; y: number }>;
  waveHeight: number; // in spacings
  waveLength: number; // px
}>;

export type InkColors = Readonly<{ ink: string; shadow: string }>;

const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;
const color = (v: unknown, fallback: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);

type Values = Readonly<Record<string, unknown>>;

export function readToneAdjust(values: Values): ToneAdjust {
  const T = INK_TARGETS;
  const D = INK_DEFAULTS;
  return {
    brightness: num(values[T.brightness], D.brightness),
    contrast: num(values[T.contrast], D.contrast),
    gamma: num(values[T.gamma], D.gamma),
    invert: bool(values[T.invert], D.invert),
  };
}

export function readEngraveParams(values: Values): EngraveParams {
  const T = INK_TARGETS;
  const D = INK_DEFAULTS;
  const layers = Number(values[T.hatchLayers] ?? D.hatchLayers);
  const extra = [
    { angle: num(values[T.hatch2Angle], D.hatch2Angle), threshold: num(values[T.hatch2Threshold], D.hatch2Threshold) },
    { angle: num(values[T.hatch3Angle], D.hatch3Angle), threshold: num(values[T.hatch3Threshold], D.hatch3Threshold) },
  ].slice(0, Math.max(0, Math.min(2, (Number.isFinite(layers) ? layers : 1) - 1)));
  return {
    angle: num(values[T.angle], D.angle),
    bend: num(values[T.bend], D.bend),
    centerX: num(values[T.centerX], D.centerX),
    centerY: num(values[T.centerY], D.centerY),
    curve: num(values[T.curve], D.curve),
    dotDensity: num(values[T.dotDensity], D.dotDensity),
    dotSize: num(values[T.dotSize], D.dotSize),
    follow: num(values[T.follow], D.follow),
    hatch: extra,
    maxWidth: num(values[T.maxWidth], D.maxWidth),
    minWidth: num(values[T.minWidth], D.minWidth),
    pattern: oneOf(values[T.pattern], ["straight", "wave", "rings", "rays"], D.pattern),
    roughness: num(values[T.roughness], D.roughness),
    smoothing: num(values[T.smoothing], D.smoothing),
    spacing: Math.max(1, num(values[T.spacing], D.spacing)),
    stipple: bool(values[T.stipple], D.stipple),
    vignette: {
      height: num(values[T.vignetteHeight], D.vignetteHeight),
      shape: oneOf(values[T.vignetteShape], ["off", "oval", "box"], D.vignetteShape),
      softness: num(values[T.vignetteSoftness], D.vignetteSoftness),
      width: num(values[T.vignetteWidth], D.vignetteWidth),
      x: num(values[T.vignetteX], D.vignetteX),
      y: num(values[T.vignetteY], D.vignetteY),
    },
    waveHeight: num(values[T.waveHeight], D.waveHeight),
    waveLength: num(values[T.waveLength], D.waveLength),
  };
}

export function readImageFrame(values: Values): ImageFrame {
  return {
    x: num(values[INK_TARGETS.imageX], INK_DEFAULTS.imageX),
    y: num(values[INK_TARGETS.imageY], INK_DEFAULTS.imageY),
    zoom: num(values[INK_TARGETS.imageZoom], INK_DEFAULTS.imageZoom),
  };
}

export function readInkColors(values: Values): InkColors {
  const ink = color(values[INK_TARGETS.ink], INK_DEFAULTS.ink).toUpperCase();
  const twoTone = bool(values[INK_TARGETS.shadowEnabled], INK_DEFAULTS.shadowEnabled);
  const shadow = twoTone ? color(values[INK_TARGETS.shadowColor], INK_DEFAULTS.shadowColor).toUpperCase() : ink;
  return { ink, shadow };
}
