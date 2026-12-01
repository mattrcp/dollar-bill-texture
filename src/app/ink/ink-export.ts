import type { ToolcraftProductExportRenderer, ToolcraftProductSvgExportRenderer } from "@/toolcraft/runtime";

type ReadonlyToolcraftState = Parameters<ToolcraftProductExportRenderer["renderFrame"]>[0]["state"];

import type { Engraving } from "./ink-geometry";
import { engraveFrame, inkGroups, paintEngraving } from "./ink-paint";
import { inkPasses } from "./ink-pipeline";
import { buildSvgGroups } from "./ink-svg";
import { cachedSourcePixels, findSourceAsset, sourceKey } from "./ink-source";
import { readInkColors } from "./ink-values";

const BASE_NAME = "dollar-bill-texture";

function engravingFor(state: ReadonlyToolcraftState, width: number, height: number): Engraving | null {
  const asset = findSourceAsset(state.mediaAssets);
  const pixels = asset ? cachedSourcePixels(sourceKey(asset)) : null;
  return pixels ? engraveFrame(pixels, state.values, width, height) : null;
}

/** PNG/JPG: same engraving and painter as the live canvas, shifted into the export frame. */
export const inkRasterFrameRenderer: ToolcraftProductExportRenderer = {
  baseFileName: BASE_NAME,
  renderFrame: ({ context, frame, rendererPipeline, state }) => {
    const draw = () => {
      const engraving = engravingFor(state, frame.width, frame.height);
      if (engraving) paintEngraving(context, engraving, state.values, frame.x, frame.y);
    };
    return rendererPipeline ? rendererPipeline.runPass(inkPasses.export, undefined, draw) : draw();
  },
};

const SVG_NS = "http://www.w3.org/2000/svg";

/** SVG: one filled <path> per ink group. Path data is built as plain strings in ink-svg.ts. */
export const inkVectorFrameRenderer: ToolcraftProductSvgExportRenderer = {
  baseFileName: BASE_NAME,
  renderFrame: ({ container, frame, state }) => {
    const engraving = engravingFor(state, frame.width, frame.height);
    if (!engraving) return;
    for (const group of buildSvgGroups(inkGroups(engraving, readInkColors(state.values)), frame.x, frame.y)) {
      const path = container.ownerDocument.createElementNS(SVG_NS, "path");
      for (const [name, value] of Object.entries(group)) path.setAttribute(name, value);
      container.append(path);
    }
  },
};
