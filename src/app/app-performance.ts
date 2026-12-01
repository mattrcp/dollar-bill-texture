import {
  defineToolcraftPerformance,
  type ToolcraftEnvelopePerformanceConfig,
} from "@/toolcraft/runtime";

import { INK_SAMPLES_DIMENSION, inkPipelineRegistration } from "./ink/ink-pipeline";

export const appPerformance: ToolcraftEnvelopePerformanceConfig =
  defineToolcraftPerformance({
    rendererPipeline: inkPipelineRegistration,
    rendererStrategy: "canvas-2d",
    rendererTechnique: {
      exportRenderer: "canvas-2d",
      fidelityRisks: [],
      intentionalRasterizationReason:
        "Filled line outlines are cheapest as Canvas 2D paths for preview and PNG; the same outlines are written as vector paths for SVG.",
      performanceRisks: [
        "Tight spacing with three crosshatch layers on a large canvas builds up to the 2M sample budget per rebuild.",
      ],
      previewRenderer: "canvas-2d",
      productRepresentation: "pixel",
      rendererStrategy: "canvas-2d",
      sourceRepresentation: "image-media",
      whyNotAlternativeStrategies: [
        "A GPU shader cannot produce real vector geometry for the requested SVG export.",
        "SVG/DOM preview would create very large path strings on every slider change.",
      ],
    },
    scenarios: [],
    usesCustomRenderer: true,
    workloadEnvelope: {
      dimensions: [
        {
          batchMax: 2_000_000,
          defaultValue: 180_000,
          id: INK_SAMPLES_DIMENSION,
          interactiveMax: 2_000_000,
          mapping: "direct",
          source: { kind: "runtime-state", path: "canvas area × hatch.layers ÷ (lines.spacing × sample step)" },
          unit: "line samples",
        },
      ],
    },
  });
