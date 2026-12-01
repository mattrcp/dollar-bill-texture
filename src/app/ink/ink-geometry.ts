// Pure engraving geometry: photo pixels -> tone field -> tone-weighted line outlines + stipple
// dots. Shared by the live canvas, PNG export and SVG export, so all three always match.
import type { EngraveParams, ImageFrame, ToneAdjust } from "./ink-values";

export type ToneField = Readonly<{ data: Float32Array; height: number; width: number }>;
/** Tone at a scene point: 0 = black ink, 1 = paper. */
export type ToneSampler = (x: number, y: number) => number;
/** One filled outline. `points` is a flat [x, y, ...] polygon: one side forward, the other back. */
export type InkShape = Readonly<{ layer: number; points: number[] }>;
export type InkDot = Readonly<{ r: number; x: number; y: number }>;
export type Engraving = Readonly<{ dots: InkDot[]; shapes: InkShape[] }>;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function adjustTone(v: number, a: ToneAdjust): number {
  let t = a.invert ? 1 - v : v;
  t = clamp01((t - 0.5) * a.contrast + 0.5 + a.brightness);
  return a.gamma === 1 ? t : Math.pow(t, a.gamma);
}

/** Luminance of RGBA pixels; transparent pixels count as paper. */
export function buildToneField(
  image: Readonly<{ data: ArrayLike<number>; height: number; width: number }>,
  adjust: ToneAdjust,
): ToneField {
  const data = new Float32Array(image.width * image.height);
  for (let i = 0; i < data.length; i++) {
    const o = i * 4;
    const alpha = image.data[o + 3] / 255;
    const lum = (0.2126 * image.data[o] + 0.7152 * image.data[o + 1] + 0.0722 * image.data[o + 2]) / 255;
    data[i] = adjustTone(lum * alpha + (1 - alpha), adjust);
  }
  return { data, height: image.height, width: image.width };
}

const CENTERED: ImageFrame = { x: 0, y: 0, zoom: 1 };

/**
 * Bilinear sampler that draws the field as cover/crop inside a width x height canvas, then zooms
 * and shifts it (x/y in canvas fractions). Canvas outside the photo reads as paper.
 */
export function coverToneSampler(field: ToneField, width: number, height: number, frame: ImageFrame = CENTERED): ToneSampler {
  const { data, height: fh, width: fw } = field;
  const scale = Math.max(width / fw, height / fh) * Math.max(0.05, frame.zoom);
  const ox = (width - fw * scale) / 2 + frame.x * width;
  const oy = (height - fh * scale) / 2 + frame.y * height;
  return (x, y) => {
    const ix = (x - ox) / scale;
    const iy = (y - oy) / scale;
    if (ix < 0 || iy < 0 || ix > fw || iy > fh) return 1;
    const u = Math.min(fw - 1, Math.max(0, ix - 0.5));
    const v = Math.min(fh - 1, Math.max(0, iy - 0.5));
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(fw - 1, x0 + 1);
    const y1 = Math.min(fh - 1, y0 + 1);
    const fx = u - x0;
    const fy = v - y0;
    const top = data[y0 * fw + x0] * (1 - fx) + data[y0 * fw + x1] * fx;
    const bottom = data[y1 * fw + x0] * (1 - fx) + data[y1 * fw + x1] * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

/** Separable box blur (two passes ~ soft gaussian): the large forms that "Follow form" wraps around. */
export function blurField(field: ToneField, radius: number): ToneField {
  const { height, width } = field;
  const r = Math.max(1, Math.round(radius));
  let src = field.data;
  for (let pass = 0; pass < 2; pass++) {
    const tmp = new Float32Array(src.length);
    const out = new Float32Array(src.length);
    for (let y = 0; y < height; y++) boxLine(src, tmp, y * width, 1, width, r);
    for (let x = 0; x < width; x++) boxLine(tmp, out, x, width, height, r);
    src = out;
  }
  return { data: src, height, width };
}

function boxLine(src: Float32Array, dst: Float32Array, offset: number, stride: number, n: number, r: number): void {
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += src[offset + Math.min(n - 1, Math.max(0, i)) * stride];
  for (let i = 0; i < n; i++) {
    dst[offset + i * stride] = sum / (2 * r + 1);
    sum += src[offset + Math.min(n - 1, i + r + 1) * stride] - src[offset + Math.max(0, i - r) * stride];
  }
}

function hash(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 1D value noise in -0.5..0.5, for ragged line edges. */
function edgeNoise(line: number, layer: number, t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * (3 - 2 * f);
  return hash(line, i, layer) * (1 - s) + hash(line, i + 1, layer) * s - 0.5;
}

/** 1 inside the vignette, 0 outside, soft edge in between. */
export function vignetteMask(v: EngraveParams["vignette"], width: number, height: number): (x: number, y: number) => number {
  if (v.shape === "off") return () => 1;
  const cx = v.x * width;
  const cy = v.y * height;
  const rx = Math.max(1, (v.width * width) / 2);
  const ry = Math.max(1, (v.height * height) / 2);
  const inner = 1 - Math.max(0.001, v.softness);
  return (x, y) => {
    const dx = Math.abs(x - cx) / rx;
    const dy = Math.abs(y - cy) / ry;
    const d = v.shape === "oval" ? Math.hypot(dx, dy) : Math.max(dx, dy);
    return 1 - smoothstep(inner, 1, d);
  };
}

// ponytail: fixed sample budget; past it the step along each line grows (coarser, never hangs).
const SAMPLE_BUDGET = 2_000_000;
const MIN_VISIBLE_WIDTH = 0.15; // px; thinner than this breaks the line

/** One line before tone is applied: base points, the side to push them toward, local spacing. */
type Track = { bx: number[]; by: number[]; line: number; ls: number[]; nx: number[]; ny: number[]; t: number[] };
const newTrack = (line: number): Track => ({ bx: [], by: [], line, ls: [], nx: [], ny: [], t: [] });

export function buildEngraving(
  tone: ToneSampler,
  params: EngraveParams,
  width: number,
  height: number,
  form: ToneSampler = tone,
): Engraving {
  const layers = [{ angle: params.angle, threshold: -1 }, ...params.hatch];
  const spacing = Math.max(1, params.spacing);
  let step = Math.min(4, Math.max(1, spacing / 3));
  step = Math.max(step, (layers.length * width * height) / (spacing * SAMPLE_BUDGET));
  const smoothRadius = Math.round((params.smoothing * spacing * 2) / step);
  const mask = vignetteMask(params.vignette, width, height);
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x <= width && y <= height;
  const shapes: InkShape[] = [];

  const engraveTrack = (track: Track, li: number, threshold: number) => {
    // Split at the canvas edge so a line that leaves and re-enters never bridges the gap.
    let from = 0;
    for (let i = 0; i <= track.bx.length; i++) {
      if (i < track.bx.length && inside(track.bx[i], track.by[i])) continue;
      if (i - from >= 2) engraveSegment(track, from, i, li, threshold);
      from = i + 1;
    }
  };

  const engraveSegment = (track: Track, from: number, to: number, li: number, threshold: number) => {
    const n = to - from;
    const tones = new Array<number>(n);
    const raw = new Array<number>(n);
    for (let j = 0; j < n; j++) {
      const i = from + j;
      tones[j] = tone(track.bx[i], track.by[i]);
      raw[j] =
        params.bend * (0.5 - tones[j]) * Math.min(track.ls[i], spacing) +
        (params.follow > 0 ? params.follow * (0.5 - form(track.bx[i], track.by[i])) * spacing * 3 : 0);
    }
    const off = smoothRadius > 0 ? movingAverage(raw, smoothRadius) : raw;
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 6) shapes.push({ layer: li, points: outline(run) });
      run = [];
    };
    for (let j = 0; j < n; j++) {
      const i = from + j;
      const x = track.bx[i];
      const y = track.by[i];
      const dark = 1 - tones[j];
      const gate = threshold < 0 ? 1 : smoothstep(threshold, threshold + 0.08, dark);
      let w = track.ls[i] * (params.minWidth + (params.maxWidth - params.minWidth) * Math.pow(dark, params.curve)) * gate * mask(x, y);
      if (params.roughness > 0) w *= 1 + params.roughness * 1.6 * edgeNoise(track.line, li, track.t[i] / spacing);
      if (w < MIN_VISIBLE_WIDTH) {
        flush();
        continue;
      }
      run.push(x + track.nx[i] * off[j], y + track.ny[i] * off[j], w / 2);
    }
    flush();
  };

  const cx = params.centerX * width;
  const cy = params.centerY * height;
  const farthest = Math.max(Math.hypot(cx, cy), Math.hypot(width - cx, cy), Math.hypot(cx, height - cy), Math.hypot(width - cx, height - cy));

  layers.forEach((layer, li) => {
    const pattern = li === 0 ? params.pattern : "straight"; // crosshatch is always straight
    if (pattern === "rings") {
      for (let r = spacing / 2, line = 0; r < farthest; r += spacing, line++) {
        const track = newTrack(line);
        const count = Math.max(8, Math.ceil((2 * Math.PI * r) / step));
        for (let j = 0; j <= count; j++) {
          const a = (2 * Math.PI * j) / count;
          const c = Math.cos(a);
          const s = Math.sin(a);
          track.bx.push(cx + c * r);
          track.by.push(cy + s * r);
          track.nx.push(c);
          track.ny.push(s);
          track.ls.push(spacing);
          track.t.push(a * r);
        }
        engraveTrack(track, li, layer.threshold);
      }
      return;
    }
    if (pattern === "rays") {
      const count = Math.max(8, Math.round((Math.PI * farthest) / spacing));
      const da = (2 * Math.PI) / count;
      for (let line = 0; line < count; line++) {
        const a = line * da + (params.angle * Math.PI) / 180;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const track = newTrack(line);
        for (let r = step; r <= farthest; r += step) {
          track.bx.push(cx + c * r);
          track.by.push(cy + s * r);
          track.nx.push(-s);
          track.ny.push(c);
          track.ls.push(r * da);
          track.t.push(r);
        }
        engraveTrack(track, li, layer.threshold);
      }
      return;
    }
    const a = (layer.angle * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const nx = -dy;
    const ny = dx;
    const radius = Math.hypot(width, height) / 2;
    const reach = Math.ceil(radius / spacing) * spacing;
    const wave = pattern === "wave" ? params.waveHeight * spacing : 0;
    const k2 = (2 * Math.PI) / Math.max(1, params.waveLength);
    for (let k = -reach + spacing / 2, line = 0; k < reach; k += spacing, line++) {
      const track = newTrack(line);
      for (let t = -radius; t <= radius; t += step) {
        const shift = k + (wave ? wave * Math.sin(t * k2) : 0);
        track.bx.push(width / 2 + nx * shift + dx * t);
        track.by.push(height / 2 + ny * shift + dy * t);
        track.nx.push(nx);
        track.ny.push(ny);
        track.ls.push(spacing);
        track.t.push(t);
      }
      engraveTrack(track, li, layer.threshold);
    }
  });

  return { dots: params.stipple ? buildStipple(tone, params, width, height, mask) : [], shapes };
}

function movingAverage(values: readonly number[], r: number): number[] {
  const out = new Array<number>(values.length);
  const prefix = [0];
  for (const v of values) prefix.push(prefix[prefix.length - 1] + v);
  for (let i = 0; i < values.length; i++) {
    const lo = Math.max(0, i - r);
    const hi = Math.min(values.length, i + r + 1);
    out[i] = (prefix[hi] - prefix[lo]) / (hi - lo);
  }
  return out;
}

/** Run of [x, y, halfWidth] samples -> polygon: left side forward, right side back. */
function outline(run: readonly number[]): number[] {
  const n = run.length / 3;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3;
    const b = Math.min(n - 1, i + 1) * 3;
    const tx = run[b] - run[a];
    const ty = run[b + 1] - run[a + 1];
    const len = Math.hypot(tx, ty) || 1;
    const hw = run[i * 3 + 2];
    const ox = (-ty / len) * hw;
    const oy = (tx / len) * hw;
    left.push(run[i * 3] + ox, run[i * 3 + 1] + oy);
    right.push(run[i * 3] - ox, run[i * 3 + 1] - oy);
  }
  for (let i = right.length - 2; i >= 0; i -= 2) left.push(right[i], right[i + 1]);
  return left;
}

/** Jittered dots in the midtones, where single lines read too coarse. */
function buildStipple(
  tone: ToneSampler,
  params: EngraveParams,
  width: number,
  height: number,
  mask: (x: number, y: number) => number,
): InkDot[] {
  const size = Math.max(0.3, params.dotSize);
  const density = Math.max(0.05, params.dotDensity);
  const grid = Math.max(1.5, (size * 2.5) / Math.sqrt(density), Math.sqrt((width * height) / 400_000));
  const dots: InkDot[] = [];
  for (let gy = 0, j = 0; gy < height; gy += grid, j++) {
    for (let gx = 0, i = 0; gx < width; gx += grid, i++) {
      const x = gx + hash(i, j, 7) * grid;
      const y = gy + hash(i, j, 11) * grid;
      if (x > width || y > height) continue;
      const dark = 1 - tone(x, y);
      const weight = smoothstep(0.1, 0.3, dark) * (1 - smoothstep(0.65, 0.85, dark)) * mask(x, y);
      if (weight <= 0 || hash(i, j, 13) > weight * density) continue;
      dots.push({ r: (size / 2) * (0.5 + 0.5 * dark), x, y });
    }
  }
  return dots;
}

const f = (v: number) => String(Math.round(v * 100) / 100);

/** SVG path data for a set of outlines and dots (one fill color). */
export function pathData(shapes: readonly InkShape[], dots: readonly InkDot[]): string {
  const parts: string[] = [];
  for (const { points } of shapes) {
    let d = `M${f(points[0])} ${f(points[1])}`;
    for (let i = 2; i < points.length; i += 2) d += `L${f(points[i])} ${f(points[i + 1])}`;
    parts.push(`${d}Z`);
  }
  for (const { r, x, y } of dots) {
    parts.push(`M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`);
  }
  return parts.join("");
}
