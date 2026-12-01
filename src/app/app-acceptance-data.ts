import type {
  ToolcraftComponentAcceptance,
  ToolcraftControlSectionInventoryEntry,
  ToolcraftProductReadiness,
  ToolcraftTransferMode,
} from "./acceptance/types";
import { appSchema } from "./app-schema";

const starterPersistenceSlices =
  appSchema.persistence.storage === "localStorage"
    ? appSchema.persistence.include
    : [];

export const appTransferMode: ToolcraftTransferMode = {
  animationIntent: { mode: "none" },
  mode: "new-toolcraft-app",
  referenceInputs: [],
};

export const appProductReadiness: ToolcraftProductReadiness = {
  exportIntent: {
    image: { mode: "toolcraft-default" },
    svg: {
      evidence: {
        messageRef: "chat:2026-12-01:dollar-bill-texture-export",
        messageText: "i want to be able to export as png non bg, and svg style.",
        quote: "export as png non bg, and svg style",
        source: "user-message",
      },
      mode: "user-requested",
    },
    video: { mode: "not-requested" },
  },
  interactionOwnership: [
    {
      alternative: { reason: "Position sliders alone cannot show which part of the photo lands where.", surface: "panel" },
      capability: "direct-spatial-edit",
      evidence: { detail: "The user asked to adjust the position of the image and select the part to display.", source: "user-request" },
      id: "ink-frame-photo",
      reason: "Drag the canvas to move the photo; round and square handles move the pattern center and the vignette.",
      surface: "canvas",
      target: "image.x",
    },
    {
      alternative: { reason: "Dozens of global numeric engraving settings would clutter the artwork.", surface: "canvas" },
      capability: "property-edit",
      evidence: { detail: "The user asked to adjust the color, spacing, size of the ink and other effect adjustments.", source: "user-request" },
      id: "ink-properties",
      reason: "The panel edits every global image, line, crosshatch, stipple and ink setting.",
      selectionScope: { mode: "global" },
      surface: "panel",
      target: "lines.spacing",
    },
    {
      alternative: { reason: "Ink presets are discrete commands, not spatial gestures on the photo.", surface: "canvas" },
      capability: "command",
      evidence: { detail: "The user asked to choose the ink color; presets set common banknote inks in one click.", source: "user-request" },
      id: "ink-presets",
      reason: "Preset buttons write the Ink color; the color picker stays the single owner of the value.",
      surface: "panel",
      target: "ink.presets",
    },
  ],
  mode: "product",
  productName: "Dollar Bill Texture",
  productSummary:
    "Turns an uploaded photo into a banknote-style engraving: evenly spaced ink lines that swell where the photo is dark, ripple along its forms and crosshatch in the shadows.",
  requestedBehavior:
    "Upload a photo and translate it into a dollar-bill ink engraving style; adjust the ink color, line spacing, ink size and other effect settings; export PNG without background and SVG.",
  viewInteraction: {
    mode: "non-spatial",
    reason: "A flat 2D engraving of a photo; there is no three-dimensional scene to orbit.",
  },
};

export const appAcceptance: readonly ToolcraftComponentAcceptance[] = [
  {
    automated: true,
    automatedTestName:
      "declares production reload coverage for the starter schema",
    browser: {
      budget: "extended-io",
      file: "e2e/app-persistence.spec.ts",
      testName: "browser: app restores exact canvas, values, and panel workspace slices after reload",
    },
    componentType: "persistence",
    evidence: "persistence-state",
    expectedObservable:
      "Canvas size and zoom, their runtime values, and the moved and collapsed Controls workspace remain visibly restored after a real browser reload.",
    fixture: "starter runtime persisted workspace",
    id: "persistence.reload",
    kind: "runtime",
    persistenceCoverage: "reload",
    persistenceSlices: starterPersistenceSlices,
    target: "canvas.size.width",
    userAction: "Edit Canvas width and zoom, move and collapse Controls, wait for persistence, and reload the page.",
  },
];

// Product entries use the same explicit stable section IDs as appSchema.
const section = (
  id: string,
  title: string,
  targets: string[],
  groupingReason: string,
  finiteSelectors: ToolcraftControlSectionInventoryEntry["finiteSelectors"] = [],
): ToolcraftControlSectionInventoryEntry => ({
  entity: title,
  entityId: `ink-${id}`,
  finiteSelectors,
  groupingReason,
  id,
  targets,
  title,
});

export const appControlSectionInventory: readonly ToolcraftControlSectionInventoryEntry[] = [
  section("image", "Image", ["source.image", "image.zoom", "image.x", "image.y", "image.brightness", "image.contrast", "image.gamma", "image.invert"], "The source photo and how its tones are read before engraving."),
  section(
    "pattern",
    "Pattern",
    ["pattern.kind", "pattern.waveHeight", "pattern.waveLength", "pattern.centerX", "pattern.centerY"],
    "The path the engraving lines follow and its shape settings.",
    [{ affectedTargets: [], reason: "Pattern shows wave or center settings for the selected line path.", role: "branch", target: "pattern.kind" }],
  ),
  section(
    "lines",
    "Lines",
    ["lines.spacing", "lines.maxWidth", "lines.minWidth", "lines.curve", "lines.angle", "lines.bend", "lines.follow", "lines.smoothing", "lines.roughness"],
    "The main engraving lines: spacing, thickness, direction and how they follow the image.",
  ),
  section(
    "hatching",
    "Crosshatch",
    ["hatch.layers", "hatch.angle2", "hatch.threshold2", "hatch.angle3", "hatch.threshold3"],
    "Extra crossing line sets that only appear in the shadows.",
    [{ affectedTargets: [], reason: "Layer count shows the angle and threshold of each added layer.", role: "branch", target: "hatch.layers" }],
  ),
  section(
    "vignette",
    "Vignette",
    ["vignette.shape", "vignette.width", "vignette.height", "vignette.softness", "vignette.x", "vignette.y"],
    "The frame the engraving fades out of.",
    [{ affectedTargets: [], reason: "Off hides the vignette size, softness and position.", role: "branch", target: "vignette.shape" }],
  ),
  section("stipple", "Stipple", ["stipple.enabled", "stipple.size", "stipple.density"], "Midtone dots and their size and density.", [
    { affectedTargets: [], reason: "Stipple on shows the dot size and density.", role: "branch", target: "stipple.enabled" },
  ]),
  section("ink", "Ink", ["ink.color", "ink.presets", "ink.twoTone", "ink.shadowColor"], "The ink colors of the engraving.", [
    { affectedTargets: [], reason: "Two-tone shows the separate shadow ink color.", role: "branch", target: "ink.twoTone" },
  ]),
  section("background", "Background", ["export.includeBackground", "appearance.background"], "The paper behind the ink; off exports transparent PNGs."),
];
