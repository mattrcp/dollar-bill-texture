# Toolcraft App Agent Worklog

## Status

Mode: product

Active change: ink-framing-patterns

Detailed requests and results belong in `docs/agent-journal/changes`; text command attempts live in `.toolcraft/journal/runs`.

## Decision Trail

### ink-first-build

- Change ID: ink-first-build
- Request: now we are building a new tool effect. Call it banking ink effect. This is the effect that we upload the photo, we translate the photo into an dollar ink style. I have to be able to adjust the color, spacing, size of the ink and other effect adjustment. (Renamed by the user: "the effect it is call dollar bill texture"; export: "i want to be able to export as png non bg, and svg style"; color: "please i want to choose a color as well".)
- Task type: first product build (assembly, schema/controls, Canvas 2D renderer, media upload, PNG + SVG export).
- User-visible result: upload a photo; it is rebuilt as evenly spaced engraving lines whose thickness follows darkness, rippling with the image (Bend), with up to two crosshatch layers in the shadows, optional midtone stipple, any ink color (presets Green/Black/Sepia/Navy/Red, optional two-tone shadow ink) on a paper Background; PNG/JPG (transparent with Background off) and SVG export.
- Source/reference checked: none supplied; the classic banknote line engraving was described back to the user and approved in docs/specs/2026-12-01-dollar-bill-texture-design.md (workspace root).
- Reference inputs: None.
- Docs/contracts read: AGENTS.md, workflow.md, core/media-upload.md, core/setup-export.md (image, SVG, background, export job lifetime), schema-reference.md (applicability, inventory).
- Contract rules applied: product output only in canvasContent; `fileDrop` for the photo, neutral canvas before upload, cover/crop inside the canvas; runtime Background pair; one pipeline registration; SVG via `svgExportModule` + `scene.vectorFrameRenderer` with vector paths only.
- View interaction intent: non-spatial — a flat 2D engraving.
- Interaction ownership: panel = every global setting and the ink preset commands; no canvas gestures.
- Decision: pure geometry (`ink-geometry.ts`) builds filled line outlines and dots from a tone field; Canvas 2D paints them for preview/PNG and the same outlines become SVG `<path>` data.
- Alternatives rejected: GPU shader (no real vectors for SVG); shader preview + separate vector export (two renderers drift apart).
- State/output mapping: image.* → tone field (brightness/contrast/gamma/invert); lines.* → spacing, thickness range and curve, angle, bend ripple, smoothing, edge roughness; hatch.* → extra layers gated by darkness thresholds; stipple.* → midtone dots; ink.* → fill colors (two-tone recolors crosshatch only); export.includeBackground/appearance.background → paper.
- Verification: vitest src/app/ink (13 geometry tests); tsc; ai:check; vite build; in-app browser: photo upload, preview, reload restore, SVG export (2 paths, matches canvas), 4K PNG export with transparent gaps when Background is off, stipple/3 layers/two-tone.
- Risks: see Risks.

### ink-framing-patterns

- Entry type: focused
- Change ID: ink-framing-patterns
- Request: lets do from 1-3, and i want to adjust the position of the image, like i can select the part of the image that i want to display (1 = oval portrait vignette, 2 = line patterns beyond straight, 3 = lines that follow the image's forms).
- Changed owner: ink-geometry.ts (track-based lines: straight/wave/rings/rays, edge splitting, vignette mask, blurred form field, framed sampler), ink-values.ts, ink-schema-sections.ts (Image zoom/position, Pattern, Follow form, Vignette), ink-canvas.tsx (editor-only overlay; drag photo / pattern center / vignette), ink-paint.ts, app-acceptance-data.ts (inventory).
- User-visible result: drag the canvas to pick which part of the photo shows (Zoom slider crops in; uncovered canvas stays paper); Pattern Straight/Wave/Rings/Rays with a draggable center for rings/rays; Follow form bends lines around the photo's large shapes; Vignette Off/Oval/Box with size, softness and a draggable center. All apply to preview, PNG and SVG.
- Verification: vitest src/app/ink 21/21 (framing zoom/offset, wave, rings radius, rays direction, no bridging across the canvas edge, follow form, vignette); tsc; build; in-app browser: drag photo + single undo, drag rings center, rays, wave + follow form, oval vignette, SVG export decodes (3 paths).
- Risks: Follow form is a displacement of the lines by a blurred tone field, an approximation of true contour tracing; very high values can make neighbouring lines touch. Crosshatch layers stay straight in every pattern.

## Decisions

### Renderer

- Decision: Canvas 2D path fills of line outlines, one fill per ink group.
- Reason: tens of thousands of outlines redraw fast; the same geometry serializes to SVG.
- Evidence: ink-geometry.test.ts; ink-paint.ts.

### View Interaction

- Decision: non-spatial.
- Reason: 2D image effect.
- Evidence: appProductReadiness.viewInteraction.

### Interaction Ownership

- Decision: canvas = drag the photo framing, the rings/rays center and the vignette center; panel = every setting (including numeric framing and centers) and ink presets.
- Reason: the user asked to select the part of the image to display directly; positions are spatial.
- Evidence: appProductReadiness.interactionOwnership.

### Timeline

- Decision: none.
- Reason: still-image tool; no animation or video requested.
- Evidence: appTransferMode.animationIntent.

### Layers

- Decision: none.
- Reason: one source photo.
- Evidence: app-schema.ts modules.

### Controls

- Decision: Photo/Image, Lines, Crosshatch, Stipple, Ink (+ runtime Background as paper).
- Reason: grouped by what each setting changes in the engraving.
- Evidence: appControlSectionInventory.

### Export

- Decision: PNG (default), JPG and SVG (user-requested, quoted).
- Reason: the user asked for PNG without background and SVG.
- Evidence: exportIntent.

### Performance

- Decision: one workload dimension, line samples, capped at 2M per rebuild (the sample step grows past it).
- Reason: samples drive rebuild cost when sliders change.
- Evidence: app-performance.ts; no measured performance run.

## Evidence

- Source reviewed: product modules under src/app/ink.
- Contract applied: see Decision Trail.

## Verification

Functional checks only (see Decision Trail). Measured performance was not run.

## Risks

- Risk: `ai:check` flags the two `createElementNS`/`setAttribute` lines in ink-export.ts, although core/setup-export.md prescribes exactly that SVG pattern (same conflict as Aurora and graph-stacked).
- Risk: export reads the decoded photo from a module cache filled by the preview; an export started before the preview has decoded the photo renders ink-free output.
- Risk: no Playwright acceptance rows beyond the starter persistence row; full Toolcraft certification is pending (same as the other workspace apps).
