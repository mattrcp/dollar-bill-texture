import type { ToolcraftPanelActionHandler } from "@/toolcraft/runtime/react";

import { INK_ACTIONS } from "./ink-schema-sections";
import { INK_PRESETS, INK_TARGETS } from "./ink-values";

const presetFor: Record<string, string> = {
  [INK_ACTIONS.black]: INK_PRESETS.black,
  [INK_ACTIONS.green]: INK_PRESETS.green,
  [INK_ACTIONS.navy]: INK_PRESETS.navy,
  [INK_ACTIONS.red]: INK_PRESETS.red,
  [INK_ACTIONS.sepia]: INK_PRESETS.sepia,
};

/** Ink preset buttons write the ink color; the color picker stays the single source of truth. */
export const handleInkAction: ToolcraftPanelActionHandler = ({ action, dispatch }) => {
  const color = presetFor[action.value];
  if (color) dispatch({ label: "Ink preset", target: INK_TARGETS.ink, type: "controls.setValue", value: color });
};
