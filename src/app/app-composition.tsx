import { composeToolcraftApp } from "@/toolcraft/runtime/react";

import { appSchema } from "./app-schema";
import { handleInkAction } from "./ink/ink-actions";
import { InkCanvas } from "./ink/ink-canvas";
import { inkRasterFrameRenderer, inkVectorFrameRenderer } from "./ink/ink-export";
import { inkPipelineRegistration } from "./ink/ink-pipeline";

export const appComposition = composeToolcraftApp(appSchema, {
  actions: { onPanelAction: handleInkAction },
  renderer: { pipelineRegistration: inkPipelineRegistration },
  scene: {
    canvasContent: <InkCanvas />,
    rasterFrameRenderer: inkRasterFrameRenderer,
    renderDefaultCanvasMedia: false,
    vectorFrameRenderer: inkVectorFrameRenderer,
    sceneBoundsProvider: ({ state }) => [
      { height: state.canvas.size.height, width: state.canvas.size.width, x: -state.canvas.size.width / 2, y: -state.canvas.size.height / 2 },
    ],
  },
});
