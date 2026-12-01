import {
  registerToolcraftRendererPipeline,
  type ToolcraftRendererPipelinePassContract,
} from "@/toolcraft/runtime";

import { INK_TARGETS } from "./ink-values";

export const INK_SAMPLES_DIMENSION = "line-samples";

type InkPassContracts = {
  "ink-raster": ToolcraftRendererPipelinePassContract<void>;
  "ink-export": ToolcraftRendererPipelinePassContract<void>;
};

const notInputs = new Set<string>([INK_TARGETS.background, INK_TARGETS.includeBackground, INK_TARGETS.inkPresets, INK_TARGETS.source]);
const inputs = Object.values(INK_TARGETS).filter((target) => !notInputs.has(target));

export const inkPipelineRegistration = registerToolcraftRendererPipeline<InkPassContracts>()({
  interactionInvalidation: [
    { interaction: "initial-render", invalidates: ["ink-raster"], targets: [] },
    { interaction: "control-drag", invalidates: ["ink-raster"], targets: [INK_TARGETS.spacing, INK_TARGETS.bend] },
    { interaction: "control-change", invalidates: ["ink-raster"], targets: [INK_TARGETS.hatchLayers] },
    { interaction: "viewport-drag", invalidates: [], mustNotInvalidate: ["ink-raster"], targets: [] },
    { interaction: "viewport-zoom", invalidates: [], mustNotInvalidate: ["ink-raster"], targets: [] },
    { interaction: "export", invalidates: ["ink-export"], targets: [] },
  ],
  passes: [
    {
      cost: { dimensions: [INK_SAMPLES_DIMENSION], frequency: "interaction", relationship: "linear" },
      id: "ink-raster",
      inputs,
      invalidatedBy: inputs,
      kind: "rasterize",
      lifecycle: { cache: "none", resourceScope: "call" },
      output: "preview",
      quality: "full",
      runsOn: "main",
      sceneBounds: {
        kind: "intrinsic",
        reason: "The engraving covers the fixed canvas artboard; the photo is cover-cropped into it.",
      },
    },
    {
      cost: { dimensions: [INK_SAMPLES_DIMENSION], frequency: "batch", relationship: "linear" },
      id: "ink-export",
      inputs,
      invalidatedBy: [],
      kind: "export",
      lifecycle: { cache: "none", resourceScope: "call" },
      output: "export",
      quality: "export",
      runsOn: "export-only",
    },
  ],
  runtimeId: "dollar-bill-texture",
});

export const inkPasses = {
  export: inkPipelineRegistration.getPass("ink-export"),
  raster: inkPipelineRegistration.getPass("ink-raster"),
};
