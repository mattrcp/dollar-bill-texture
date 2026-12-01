import * as React from "react";

import {
  useToolcraftDispatch,
  useToolcraftMediaPresentationUrls,
  useToolcraftPipeline,
  useToolcraftProductSceneFrame,
  useToolcraftSelector,
} from "@/toolcraft/runtime/react";

import styles from "./ink-canvas.module.css";
import { buildEngraving, buildToneField } from "./ink-geometry";
import { paintEngraving, toneSamplers } from "./ink-paint";
import { inkPasses } from "./ink-pipeline";
import { cachedSourcePixels, findSourceAsset, loadSourcePixels, sourceKey, type SourcePixels } from "./ink-source";
import {
  INK_TARGETS as T,
  readEngraveParams,
  readImageFrame,
  readToneAdjust,
  type EngraveParams,
  type ImageFrame,
  type ToneAdjust,
} from "./ink-values";

const HIT_RADIUS_SCREEN_PX = 14;
const ACCENT = "#FF3B6B";
let gestureCounter = 0;

type HandleId = "center" | "vignette";
type Drag = { group: string; kind: HandleId | "photo"; start: { a: number; b: number; x: number; y: number } };

function sizeBacking(canvas: HTMLCanvasElement, width: number, height: number): number {
  const ratio = globalThis.devicePixelRatio || 1;
  const bw = Math.round(width * ratio);
  const bh = Math.round(height * ratio);
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  return ratio;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** The engraved photo. Empty (neutral) until a photo is uploaded. Drag to frame the photo. */
export function InkCanvas(): React.JSX.Element | null {
  const frame = useToolcraftProductSceneFrame();
  const pipeline = useToolcraftPipeline();
  const dispatch = useToolcraftDispatch();
  const values = useToolcraftSelector((state) => state.values);
  const mediaAssets = useToolcraftSelector((state) => state.mediaAssets);
  const urls = useToolcraftMediaPresentationUrls(mediaAssets);
  const outputRef = React.useRef<HTMLCanvasElement>(null);
  const overlayRef = React.useRef<HTMLCanvasElement>(null);
  const dragRef = React.useRef<Drag | null>(null);
  const [hover, setHover] = React.useState<HandleId | null>(null);
  const [dragging, setDragging] = React.useState<Drag["kind"] | null>(null);

  const asset = findSourceAsset(mediaAssets);
  const key = asset ? sourceKey(asset) : null;
  const url = asset ? urls.get(asset.id) : undefined;
  const [pixels, setPixels] = React.useState<SourcePixels | null>(null);
  React.useEffect(() => {
    if (!asset || !key) return setPixels(null);
    const hit = cachedSourcePixels(key);
    if (hit) return setPixels(hit);
    if (!url) return;
    const abort = new AbortController();
    loadSourcePixels(url, asset, abort.signal).then(
      (next) => !abort.signal.aborted && setPixels(next),
      () => !abort.signal.aborted && setPixels(null),
    );
    return () => abort.abort();
  }, [asset, key, url]);

  const width = frame.kind === "ready" ? frame.rect.width : 0;
  const height = frame.kind === "ready" ? frame.rect.height : 0;
  // String keys so color-only edits repaint without rebuilding the tone field or the lines.
  const adjustKey = JSON.stringify(readToneAdjust(values));
  const frameKey = JSON.stringify(readImageFrame(values));
  const paramsKey = JSON.stringify(readEngraveParams(values));
  const adjust = React.useMemo(() => JSON.parse(adjustKey) as ToneAdjust, [adjustKey]);
  const imageFrame = React.useMemo(() => JSON.parse(frameKey) as ImageFrame, [frameKey]);
  const params = React.useMemo(() => JSON.parse(paramsKey) as EngraveParams, [paramsKey]);
  const field = React.useMemo(() => (pixels ? buildToneField(pixels, adjust) : null), [adjust, pixels]);
  const samplers = React.useMemo(
    () => (field && width > 0 && height > 0 ? toneSamplers(field, imageFrame, width, height) : null),
    [field, height, imageFrame, width],
  );
  const engraving = React.useMemo(
    () => (samplers ? buildEngraving(samplers.tone, params, width, height, samplers.form) : null),
    [height, params, samplers, width],
  );
  const live = React.useRef({ imageFrame, params });
  React.useLayoutEffect(() => {
    live.current = { imageFrame, params };
  }, [imageFrame, params]);

  // Product output.
  React.useLayoutEffect(() => {
    const canvas = outputRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || width <= 0 || height <= 0) return;
    const draw = () => {
      const ratio = sizeBacking(canvas, width, height);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      if (engraving) paintEngraving(context, engraving, values);
    };
    if (pipeline) void pipeline.runPass(inkPasses.raster, undefined, draw);
    else draw();
  }, [engraving, height, pipeline, values, width]);

  const hasPhoto = pixels !== null;
  const grips = React.useMemo(() => {
    const list: { kind: HandleId; x: number; y: number }[] = [];
    if (!hasPhoto) return list;
    if (params.pattern === "rings" || params.pattern === "rays") list.push({ kind: "center", x: params.centerX * width, y: params.centerY * height });
    if (params.vignette.shape !== "off") list.push({ kind: "vignette", x: params.vignette.x * width, y: params.vignette.y * height });
    return list;
  }, [hasPhoto, height, params, width]);

  // Editor-only overlay: vignette outline and handles. Never exported.
  React.useLayoutEffect(() => {
    const canvas = overlayRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || width <= 0 || height <= 0) return;
    const ratio = sizeBacking(canvas, width, height);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const px = width / (canvas.getBoundingClientRect().width || width);
    const v = params.vignette;
    if (hasPhoto && v.shape !== "off") {
      context.strokeStyle = ACCENT;
      context.globalAlpha = 0.6;
      context.lineWidth = 1.5 * px;
      context.setLineDash([6 * px, 5 * px]);
      context.beginPath();
      const rx = (v.width * width) / 2;
      const ry = (v.height * height) / 2;
      if (v.shape === "oval") context.ellipse(v.x * width, v.y * height, rx, ry, 0, 0, Math.PI * 2);
      else context.rect(v.x * width - rx, v.y * height - ry, rx * 2, ry * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
    for (const h of grips) {
      const active = hover === h.kind || dragging === h.kind;
      const r = (active ? 8 : 6.5) * px;
      context.lineWidth = 2 * px;
      context.fillStyle = h.kind === "center" ? ACCENT : "#FFFFFF";
      context.strokeStyle = h.kind === "center" ? "#FFFFFF" : ACCENT;
      context.beginPath();
      if (h.kind === "center") context.arc(h.x, h.y, r, 0, Math.PI * 2);
      else context.rect(h.x - r, h.y - r, r * 2, r * 2);
      context.fill();
      context.stroke();
    }
  }, [dragging, grips, hasPhoto, height, hover, params.vignette, width]);

  const toScene = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      radius: HIT_RADIUS_SCREEN_PX * (width / (bounds.width || width)),
      x: ((event.clientX - bounds.left) / bounds.width) * width,
      y: ((event.clientY - bounds.top) / bounds.height) * height,
    };
  };
  const hitHandle = (x: number, y: number, radius: number): HandleId | null =>
    [...grips].reverse().find((h) => Math.hypot(h.x - x, h.y - y) <= radius)?.kind ?? null;

  const set = (target: string, value: number, label: string, group: string) =>
    dispatch({ history: "merge", historyGroup: group, label, target, type: "controls.setValue", value: round3(value) });

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pixels || event.button !== 0 || event.ctrlKey || event.metaKey) return;
    const at = toScene(event);
    const kind = hitHandle(at.x, at.y, at.radius) ?? "photo";
    const { imageFrame: f, params: p } = live.current;
    const start =
      kind === "photo"
        ? { a: f.x, b: f.y, x: at.x, y: at.y }
        : kind === "center"
          ? { a: p.centerX, b: p.centerY, x: at.x, y: at.y }
          : { a: p.vignette.x, b: p.vignette.y, x: at.x, y: at.y };
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { group: `ink-drag-${Date.now()}-${gestureCounter++}`, kind, start };
    setDragging(kind);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pixels) return;
    const at = toScene(event);
    const drag = dragRef.current;
    if (!drag) {
      const hit = hitHandle(at.x, at.y, at.radius);
      if (hit !== hover) setHover(hit);
      return;
    }
    const dx = (at.x - drag.start.x) / width;
    const dy = (at.y - drag.start.y) / height;
    const { a, b } = drag.start;
    if (drag.kind === "photo") {
      set(T.imageX, clamp(a + dx, -1, 1), "Move photo", drag.group);
      set(T.imageY, clamp(b + dy, -1, 1), "Move photo", drag.group);
    } else if (drag.kind === "center") {
      set(T.centerX, clamp(a + dx, 0, 1), "Move pattern center", drag.group);
      set(T.centerY, clamp(b + dy, 0, 1), "Move pattern center", drag.group);
    } else {
      set(T.vignetteX, clamp(a + dx, 0, 1), "Move vignette", drag.group);
      set(T.vignetteY, clamp(b + dy, 0, 1), "Move vignette", drag.group);
    }
  };

  const endDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
    setDragging(null);
  };

  if (frame.kind !== "ready") return null;
  const cursor = !pixels ? "" : dragging ? styles.grabbing : styles.grab;
  return (
    <div className={styles.stage}>
      <canvas
        aria-label="Engraved photo"
        className={`${styles.output} ${cursor}`}
        data-toolcraft-canvas-handle="ink-framing"
        data-toolcraft-product-output=""
        onLostPointerCapture={endDrag}
        onPointerCancel={endDrag}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        ref={outputRef}
      />
      <canvas aria-hidden="true" className={styles.overlay} ref={overlayRef} />
    </div>
  );
}
