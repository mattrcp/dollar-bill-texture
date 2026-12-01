import type { ToolcraftControlSchema } from "@/toolcraft/runtime";

import { INK_DEFAULTS as D, INK_TARGETS as T } from "./ink-values";

export const INK_ACTIONS = {
  black: "ink.black",
  green: "ink.green",
  navy: "ink.navy",
  red: "ink.red",
  sepia: "ink.sepia",
} as const;

type Section = Readonly<{
  controls: Readonly<Record<string, ToolcraftControlSchema>>;
  description?: string;
  id: string;
  title: string;
}>;

const always = { mode: "always" } as const;
const retone = "Rebuilds the line outlines from the photo.";

const slider = (
  target: string,
  label: string,
  defaultValue: number,
  min: number,
  max: number,
  step: number,
  description?: string,
  discrete = false,
): ToolcraftControlSchema => ({
  applicability: always,
  defaultValue,
  ...(description ? { description } : {}),
  label,
  max,
  min,
  performanceReason: retone,
  performanceRole: "responsiveness",
  sliderValueKind: discrete ? "discrete" : "continuous",
  step,
  target,
  type: "slider",
});

const hatchOn = (layers: number) =>
  ({ all: [{ oneOf: layers === 3 ? ["3"] : ["2", "3"], target: T.hatchLayers }], mode: "conditional" }) as const;

const patternIs = (kinds: string[]) => ({ all: [{ oneOf: kinds, target: T.pattern }], mode: "conditional" }) as const;
const vignetteOn = { all: [{ notEquals: "off", target: T.vignetteShape }], mode: "conditional" } as const;

export const inkControlSections = [
  {
    controls: {
      source: {
        applicability: always,
        assetKind: "image",
        label: "Photo",
        performanceReason: "Decodes the photo once; its size limits how much detail the lines can follow.",
        performanceRole: "workload",
        target: T.source,
        type: "fileDrop",
      },
      zoom: slider(T.imageZoom, "Zoom", D.imageZoom, 1, 5, 0.01, "Crops into the photo. Drag the canvas to choose which part shows."),
      imageX: slider(T.imageX, "Position X", D.imageX, -1, 1, 0.001),
      imageY: slider(T.imageY, "Position Y", D.imageY, -1, 1, 0.001),
      brightness: slider(T.brightness, "Brightness", D.brightness, -0.5, 0.5, 0.01),
      contrast: slider(T.contrast, "Contrast", D.contrast, 0.2, 3, 0.01),
      gamma: slider(T.gamma, "Gamma", D.gamma, 0.3, 3, 0.01, "Above 1 darkens the midtones, below 1 lightens them."),
      invert: {
        applicability: always,
        defaultValue: D.invert,
        label: "Invert",
        performanceReason: retone,
        performanceRole: "responsiveness",
        target: T.invert,
        type: "switch",
      },
    },
    id: "image",
    title: "Image",
  },
  {
    controls: {
      pattern: {
        applicability: always,
        defaultValue: D.pattern,
        description: "The path the engraving lines follow. Crosshatch layers stay straight.",
        label: "Pattern",
        options: [
          { label: "Straight", value: "straight" },
          { label: "Wave", value: "wave" },
          { label: "Rings", value: "rings" },
          { label: "Rays", value: "rays" },
        ],
        performanceReason: retone,
        performanceRole: "responsiveness",
        target: T.pattern,
        type: "segmented",
      },
      waveHeight: { ...slider(T.waveHeight, "Wave height", D.waveHeight, 0, 8, 0.05, "In line spacings."), applicability: patternIs(["wave"]) },
      waveLength: { ...slider(T.waveLength, "Wave length", D.waveLength, 20, 1000, 1), applicability: patternIs(["wave"]) },
      centerX: {
        ...slider(T.centerX, "Center X", D.centerX, 0, 1, 0.001, "Drag the round handle on the canvas to move the center."),
        applicability: patternIs(["rings", "rays"]),
      },
      centerY: { ...slider(T.centerY, "Center Y", D.centerY, 0, 1, 0.001), applicability: patternIs(["rings", "rays"]) },
    },
    id: "pattern",
    title: "Pattern",
  },
  {
    controls: {
      spacing: {
        ...slider(T.spacing, "Spacing", D.spacing, 2, 40, 0.5, "Distance between engraving lines, in pixels."),
        performanceReason: "Tighter spacing means more lines to build and draw.",
        performanceRole: "workload",
      },
      maxWidth: slider(T.maxWidth, "Max thickness", D.maxWidth, 0.05, 1, 0.01, "Line thickness in the darkest areas, as a share of the spacing."),
      minWidth: slider(T.minWidth, "Min thickness", D.minWidth, 0, 0.6, 0.01, "Line thickness on white. At 0 the lines break in highlights."),
      curve: slider(T.curve, "Thickness curve", D.curve, 0.3, 3, 0.01, "Above 1 keeps midtones thin; below 1 thickens them."),
      angle: slider(T.angle, "Angle", D.angle, -90, 90, 1),
      bend: slider(T.bend, "Bend", D.bend, 0, 3, 0.01, "How much the lines ripple with the image. 0 is straight."),
      follow: slider(T.follow, "Follow form", D.follow, 0, 3, 0.01, "Bends the lines around the big shapes of the photo, like an engraver following a face."),
      smoothing: slider(T.smoothing, "Smoothing", D.smoothing, 0, 1, 0.01, "Softens the ripple so lines flow instead of jitter."),
      roughness: slider(T.roughness, "Edge roughness", D.roughness, 0, 1, 0.01, "Uneven, hand-cut line edges."),
    },
    id: "lines",
    title: "Lines",
  },
  {
    controls: {
      layers: {
        applicability: always,
        defaultValue: D.hatchLayers,
        description: "Extra sets of crossing lines that only appear in the shadows.",
        label: "Layers",
        options: [
          { label: "1", value: "1" },
          { label: "2", value: "2" },
          { label: "3", value: "3" },
        ],
        performanceReason: "Each layer adds another set of lines in the dark areas.",
        performanceRole: "workload",
        target: T.hatchLayers,
        type: "segmented",
      },
      angle2: { ...slider(T.hatch2Angle, "Layer 2 angle", D.hatch2Angle, -90, 90, 1), applicability: hatchOn(2) },
      threshold2: {
        ...slider(T.hatch2Threshold, "Layer 2 starts at", D.hatch2Threshold, 0, 1, 0.01, "Darkness where the second layer begins."),
        applicability: hatchOn(2),
      },
      angle3: { ...slider(T.hatch3Angle, "Layer 3 angle", D.hatch3Angle, -90, 90, 1), applicability: hatchOn(3) },
      threshold3: {
        ...slider(T.hatch3Threshold, "Layer 3 starts at", D.hatch3Threshold, 0, 1, 0.01, "Darkness where the third layer begins."),
        applicability: hatchOn(3),
      },
    },
    id: "hatching",
    title: "Crosshatch",
  },
  {
    controls: {
      vignetteShape: {
        applicability: always,
        defaultValue: D.vignetteShape,
        description: "Fades the engraving out into blank paper, like a banknote portrait frame.",
        label: "Shape",
        options: [
          { label: "Off", value: "off" },
          { label: "Oval", value: "oval" },
          { label: "Box", value: "box" },
        ],
        performanceReason: retone,
        performanceRole: "responsiveness",
        target: T.vignetteShape,
        type: "segmented",
      },
      vignetteWidth: { ...slider(T.vignetteWidth, "Width", D.vignetteWidth, 0.1, 1.5, 0.01), applicability: vignetteOn },
      vignetteHeight: { ...slider(T.vignetteHeight, "Height", D.vignetteHeight, 0.1, 1.5, 0.01), applicability: vignetteOn },
      vignetteSoftness: { ...slider(T.vignetteSoftness, "Softness", D.vignetteSoftness, 0, 1, 0.01), applicability: vignetteOn },
      vignetteX: {
        ...slider(T.vignetteX, "Center X", D.vignetteX, 0, 1, 0.001, "Drag the square handle on the canvas to move the vignette."),
        applicability: vignetteOn,
      },
      vignetteY: { ...slider(T.vignetteY, "Center Y", D.vignetteY, 0, 1, 0.001), applicability: vignetteOn },
    },
    id: "vignette",
    title: "Vignette",
  },
  {
    controls: {
      stipple: {
        applicability: always,
        defaultValue: D.stipple,
        description: "Fine dots in the midtones, like engraved skin.",
        label: "Stipple",
        performanceReason: "Adds dots to build and draw.",
        performanceRole: "workload",
        target: T.stipple,
        type: "switch",
      },
      dotSize: {
        ...slider(T.dotSize, "Dot size", D.dotSize, 0.4, 6, 0.1),
        applicability: { all: [{ equals: true, target: T.stipple }], mode: "conditional" },
      },
      dotDensity: {
        ...slider(T.dotDensity, "Dot density", D.dotDensity, 0.05, 1, 0.01),
        applicability: { all: [{ equals: true, target: T.stipple }], mode: "conditional" },
      },
    },
    id: "stipple",
    title: "Stipple",
  },
  {
    controls: {
      ink: {
        applicability: always,
        defaultValue: D.ink,
        label: "Ink color",
        performanceReason: "Recolors the lines; no rebuild.",
        performanceRole: "responsiveness",
        target: T.ink,
        type: "color",
      },
      presets: {
        actions: [
          { label: "Green", value: INK_ACTIONS.green },
          { label: "Black", value: INK_ACTIONS.black },
          { label: "Sepia", value: INK_ACTIONS.sepia },
          { label: "Navy", value: INK_ACTIONS.navy },
          { label: "Red", value: INK_ACTIONS.red },
        ],
        applicability: always,
        label: "Presets",
        performanceReason: "Sets the ink color; no rebuild.",
        performanceRole: "responsiveness",
        target: T.inkPresets,
        type: "actions",
      },
      twoTone: {
        applicability: always,
        defaultValue: D.shadowEnabled,
        description: "Gives the crosshatch layers their own color.",
        label: "Two-tone",
        performanceReason: "Recolors the crosshatch; no rebuild.",
        performanceRole: "responsiveness",
        target: T.shadowEnabled,
        type: "switch",
      },
      shadowColor: {
        applicability: { all: [{ equals: true, target: T.shadowEnabled }], mode: "conditional" },
        defaultValue: D.shadowColor,
        label: "Shadow ink",
        performanceReason: "Recolors the crosshatch; no rebuild.",
        performanceRole: "responsiveness",
        target: T.shadowColor,
        type: "color",
      },
    },
    id: "ink",
    title: "Ink",
  },
  {
    controls: {
      includeBackground: {
        applicability: always,
        defaultValue: D.includeBackground,
        description: "The paper behind the ink. Turn off to export ink only, on a transparent background.",
        label: "Background",
        performanceReason: "Runtime background layer only; the lines are unchanged.",
        performanceRole: "responsiveness",
        target: T.includeBackground,
        type: "switch",
      },
      background: {
        applicability: always,
        defaultValue: D.background,
        label: "Background color",
        performanceReason: "Runtime background layer only; the lines are unchanged.",
        performanceRole: "responsiveness",
        target: T.background,
        type: "color",
      },
    },
    id: "background",
    title: "Background",
  },
] as const satisfies readonly Section[];
