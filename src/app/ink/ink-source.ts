// Decoded, downsampled pixels of the uploaded photo, shared by the preview and the exports.
import type { ToolcraftProductExportRenderer } from "@/toolcraft/runtime";

type ReadonlyToolcraftState = Parameters<ToolcraftProductExportRenderer["renderFrame"]>[0]["state"];

import { INK_TARGETS } from "./ink-values";

export type SourcePixels = Readonly<{ data: Uint8ClampedArray; height: number; width: number }>;
type ImageAssetLike = Readonly<{
  assetKind: string;
  id: string;
  resourceRef?: string;
  sourceTarget?: string;
  transform?: Readonly<{ flipHorizontal?: boolean; flipVertical?: boolean; rotationDeg?: number }>;
}>;

/** Long edge of the tone field. More is wasted: lines only sample tone every few pixels. */
const MAX_EDGE = 900;

// ponytail: module cache keyed by resource + transform. The preview fills it; PNG/SVG export
// reads the same entry (export only receives state, not decoded media). One photo at a time.
const cache = new Map<string, SourcePixels>();

export function findSourceAsset(mediaAssets: ReadonlyToolcraftState["mediaAssets"]): ImageAssetLike | null {
  const assets = mediaAssets as readonly ImageAssetLike[];
  return assets.find((a) => a.assetKind === "image" && (a.sourceTarget ?? INK_TARGETS.source) === INK_TARGETS.source) ?? null;
}

export function sourceKey(asset: ImageAssetLike): string {
  const t = asset.transform ?? {};
  return `${asset.resourceRef ?? asset.id}|${t.rotationDeg ?? 0}|${t.flipHorizontal ? 1 : 0}|${t.flipVertical ? 1 : 0}`;
}

export function cachedSourcePixels(key: string): SourcePixels | null {
  return cache.get(key) ?? null;
}

export async function loadSourcePixels(url: string, asset: ImageAssetLike, signal?: AbortSignal): Promise<SourcePixels> {
  const key = sourceKey(asset);
  const hit = cache.get(key);
  if (hit) return hit;
  const blob = await (await fetch(url, { signal })).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const rotation = asset.transform?.rotationDeg ?? 0;
    const quarter = rotation === 90 || rotation === 270;
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const bw = Math.max(1, Math.round(bitmap.width * scale));
    const bh = Math.max(1, Math.round(bitmap.height * scale));
    const width = quarter ? bh : bw;
    const height = quarter ? bw : bh;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D context unavailable");
    context.translate(width / 2, height / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.scale(asset.transform?.flipHorizontal ? -1 : 1, asset.transform?.flipVertical ? -1 : 1);
    context.drawImage(bitmap, -bw / 2, -bh / 2, bw, bh);
    const pixels = { data: context.getImageData(0, 0, width, height).data, height, width };
    cache.clear();
    cache.set(key, pixels);
    return pixels;
  } finally {
    bitmap.close();
  }
}
