import { describe, expect, it } from "vitest";

import { adjustTone, buildEngraving, buildToneField, coverToneSampler, pathData } from "./ink-geometry";
import { INK_DEFAULTS, readEngraveParams } from "./ink-values";

const base = { ...readEngraveParams({}), bend: 0, roughness: 0, hatch: [], stipple: false, spacing: 10 };
const flat = (v: number) => () => v;

describe("adjustTone", () => {
  it("is identity at neutral settings", () => {
    expect(adjustTone(0.3, { brightness: 0, contrast: 1, gamma: 1, invert: false })).toBeCloseTo(0.3);
  });
  it("inverts and clamps", () => {
    expect(adjustTone(0.2, { brightness: 0, contrast: 1, gamma: 1, invert: true })).toBeCloseTo(0.8);
    expect(adjustTone(0.9, { brightness: 0.5, contrast: 1, gamma: 1, invert: false })).toBe(1);
  });
});

describe("buildToneField", () => {
  it("reads luminance from RGBA and treats transparent pixels as paper", () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0]);
    const field = buildToneField({ data, height: 1, width: 3 }, { brightness: 0, contrast: 1, gamma: 1, invert: false });
    expect(Array.from(field.data).map((v) => Math.round(v * 100) / 100)).toEqual([0, 1, 1]);
  });
});

describe("coverToneSampler", () => {
  it("covers a wide image into a tall canvas without distortion (crops the sides)", () => {
    // 4x1 image: dark, light, dark, light. Canvas 100x100 shows the middle two pixels.
    const field = { data: new Float32Array([0, 1, 0, 1]), height: 1, width: 4 };
    const sample = coverToneSampler(field, 100, 100);
    expect(sample(10, 50)).toBeGreaterThan(0.6); // left half of canvas -> pixel 1 (light)
    expect(sample(90, 50)).toBeLessThan(0.4); // right half -> pixel 2 (dark)
  });
});

describe("buildEngraving", () => {
  it("draws nothing on white paper when min width is 0", () => {
    const e = buildEngraving(flat(1), { ...base, minWidth: 0 }, 200, 100);
    expect(e.shapes).toHaveLength(0);
  });

  it("draws one continuous run per line across a dark image, at the spacing", () => {
    const e = buildEngraving(flat(0), { ...base, angle: 0 }, 200, 100);
    expect(e.shapes.length).toBe(10); // 100px tall / 10px spacing
    for (const s of e.shapes) expect(s.layer).toBe(0);
  });

  it("makes lines thicker where the image is darker", () => {
    const thickness = (tone: number) => {
      const e = buildEngraving(flat(tone), { ...base, angle: 0, minWidth: 0.05 }, 200, 100);
      const pts = e.shapes[0].points; // [left side..., right side reversed...]
      const n = pts.length / 2;
      return Math.abs(pts[1] - pts[(n - 1) * 2 + 1]); // first left y vs first right y (reversed end)
    };
    expect(thickness(0)).toBeGreaterThan(thickness(0.5));
    expect(thickness(0.5)).toBeGreaterThan(thickness(0.95));
    expect(thickness(0)).toBeCloseTo(10 * INK_DEFAULTS.maxWidth, 1);
  });

  it("breaks a line where a highlight thins it to nothing", () => {
    const tone = (x: number) => (x > 80 && x < 120 ? 1 : 0);
    const e = buildEngraving(tone, { ...base, angle: 0 }, 200, 100);
    expect(e.shapes.length).toBe(20); // each line split in two
  });

  it("adds crosshatch layers only where darkness passes their threshold", () => {
    const params = { ...base, hatch: [{ angle: 90, threshold: 0.5 }] };
    expect(buildEngraving(flat(0.7), params, 200, 100).shapes.some((s) => s.layer === 1)).toBe(false); // darkness 0.3
    expect(buildEngraving(flat(0.1), params, 200, 100).shapes.some((s) => s.layer === 1)).toBe(true); // darkness 0.9
  });

  it("bend moves lines off their straight track by tone", () => {
    const tone = (x: number) => (x < 100 ? 0 : 1);
    const straight = buildEngraving(tone, { ...base, angle: 0, minWidth: 0.2 }, 200, 100);
    const bent = buildEngraving(tone, { ...base, angle: 0, minWidth: 0.2, bend: 1, smoothing: 0 }, 200, 100);
    const ys = (pts: readonly number[]) => pts.filter((_, i) => i % 2 === 1);
    const spread = (pts: readonly number[]) => Math.max(...ys(pts)) - Math.min(...ys(pts));
    expect(spread(bent.shapes[3].points)).toBeGreaterThan(spread(straight.shapes[3].points) + 2);
  });

  it("is deterministic and keeps every point finite", () => {
    const tone = (x: number, y: number) => (Math.sin(x / 13) + Math.cos(y / 7) + 2) / 4;
    const p = { ...base, roughness: 0.5, bend: 2, hatch: [{ angle: 60, threshold: 0.4 }], stipple: true };
    const a = buildEngraving(tone, p, 300, 200);
    const b = buildEngraving(tone, p, 300, 200);
    expect(a).toEqual(b);
    expect(a.shapes.every((s) => s.points.every(Number.isFinite))).toBe(true);
    expect(a.dots.length).toBeGreaterThan(0);
  });

  it("caps work on huge canvases with tiny spacing", () => {
    const e = buildEngraving(flat(0), { ...base, spacing: 1, hatch: [{ angle: 90, threshold: 0 }, { angle: 45, threshold: 0 }] }, 8192, 8192);
    const samples = e.shapes.reduce((n, s) => n + s.points.length / 4, 0);
    expect(samples).toBeLessThanOrEqual(2_500_000);
  });
});

describe("pathData", () => {
  it("writes one closed subpath per shape, filtered by color group", () => {
    const d = pathData([{ layer: 0, points: [0, 0, 10, 0, 10, 5, 0, 5] }], [{ r: 2, x: 5, y: 5 }]);
    expect(d).toMatch(/^M0 0L10 0L10 5L0 5Z/);
    expect(d).toContain("a2 2 0 1 0 4 0"); // dot as two arcs
  });
});

describe("photo framing", () => {
  // 2x2 image: top-left dark, others light.
  const field = { data: new Float32Array([0, 1, 1, 1]), height: 2, width: 2 };
  it("zoom 2 centered shows only the middle of the photo", () => {
    expect(coverToneSampler(field, 100, 100, { x: 0, y: 0, zoom: 1 })(25, 25)).toBeLessThan(0.05);
    const sample = coverToneSampler(field, 100, 100, { x: 0, y: 0, zoom: 2 });
    expect(sample(25, 25)).toBeGreaterThan(0.3); // closer to the photo's middle
    expect(sample(50, 50)).toBeCloseTo(0.75, 1);
  });
  it("offset moves the photo and empty canvas reads as paper", () => {
    const sample = coverToneSampler(field, 100, 100, { x: 0.5, y: 0.5, zoom: 1 }); // photo shifted right/down by half
    expect(sample(10, 10)).toBe(1); // nothing there -> paper
    expect(sample(60, 60)).toBeLessThan(0.3); // dark pixel now starts at canvas center
  });
});

describe("line patterns", () => {
  const dark = flat(0);
  const ys = (pts: readonly number[]) => pts.filter((_, i) => i % 2 === 1);
  const spreadY = (pts: readonly number[]) => Math.max(...ys(pts)) - Math.min(...ys(pts));

  it("wave makes straight lines undulate", () => {
    const straight = buildEngraving(dark, { ...base, angle: 0 }, 400, 100);
    const wave = buildEngraving(dark, { ...base, angle: 0, pattern: "wave", waveHeight: 2, waveLength: 100 }, 400, 100);
    const widest = (e: { shapes: { points: number[] }[] }) => Math.max(...e.shapes.map((sh) => spreadY(sh.points)));
    expect(widest(wave)).toBeGreaterThan(widest(straight) + 20);
  });

  it("rings are circles around the center at the spacing", () => {
    const e = buildEngraving(dark, { ...base, pattern: "rings", centerX: 0.5, centerY: 0.5 }, 200, 200);
    const ring = e.shapes[1]; // second ring: radius 15
    const radii = [];
    for (let i = 0; i < ring.points.length; i += 2) radii.push(Math.hypot(ring.points[i] - 100, ring.points[i + 1] - 100));
    expect(Math.min(...radii)).toBeGreaterThan(15 - 5);
    expect(Math.max(...radii)).toBeLessThan(15 + 5);
  });

  it("rays point away from the center", () => {
    const e = buildEngraving(dark, { ...base, pattern: "rays", centerX: 0.5, centerY: 0.5 }, 200, 200);
    expect(e.shapes.length).toBeGreaterThan(20);
    const s = e.shapes[3].points;
    const n = s.length / 2;
    const a0 = Math.atan2(s[1] - 100, s[0] - 100);
    const a1 = Math.atan2(s[(n / 2 - 1) * 2 + 1] - 100, s[(n / 2 - 1) * 2] - 100);
    expect(Math.abs(Math.sin(a1 - a0))).toBeLessThan(0.15);
  });

  it("never bridges across the canvas edge (rings centered off-canvas corner)", () => {
    const e = buildEngraving(dark, { ...base, pattern: "rings", centerX: 0, centerY: 0 }, 200, 200);
    for (const { points } of e.shapes) {
      const half = points.length / 2;
      for (let i = 2; i < half; i += 2) {
        expect(Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1])).toBeLessThan(10);
      }
    }
  });
});

describe("follow form", () => {
  it("bends lines around large shapes using the blurred tone", () => {
    const form = (x: number) => (x < 100 ? 0 : 1);
    const p = { ...base, angle: 0, minWidth: 0.2 };
    const plain = buildEngraving(flat(0.5), p, 200, 100);
    const following = buildEngraving(flat(0.5), { ...p, follow: 1 }, 200, 100, form);
    const ys = (pts: readonly number[]) => pts.filter((_, i) => i % 2 === 1);
    const spread = (pts: readonly number[]) => Math.max(...ys(pts)) - Math.min(...ys(pts));
    expect(spread(following.shapes[4].points)).toBeGreaterThan(spread(plain.shapes[4].points) + 5);
  });
});

describe("vignette", () => {
  it("leaves paper outside the oval", () => {
    const vignette = { height: 0.5, shape: "oval" as const, softness: 0, width: 0.5, x: 0.5, y: 0.5 };
    const e = buildEngraving(flat(0), { ...base, angle: 0, vignette }, 200, 200);
    expect(e.shapes.length).toBeGreaterThan(0);
    for (const { points } of e.shapes) {
      for (let i = 0; i < points.length; i += 2) {
        expect(Math.hypot((points[i] - 100) / 50, (points[i + 1] - 100) / 50)).toBeLessThan(1.15);
      }
    }
  });
});
