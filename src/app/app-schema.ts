import { defineToolcraft, imageExportModule, mediaSourceModule, svgExportModule } from "@/toolcraft/runtime";

import appDefaults from "./app-defaults.json" with { type: "json" };
import { appIdentity } from "./app-identity";
import { inkControlSections } from "./ink/ink-schema-sections";
import { INK_CANVAS } from "./ink/ink-values";

export const appSchema = defineToolcraft({
  defaults: appDefaults,
  base: {
    canvas: {
      enabled: true,
      size: { ...INK_CANVAS, unit: "px" },
      sizing: { mode: "editable-output" },
      upload: true,
    },
    identity: appIdentity,
    panels: {
      controls: {
        sections: inkControlSections,
        title: "Dollar Bill Texture",
      },
    },
    persistence: { storage: "localStorage" },
    toolbar: {
      history: true,
      radar: true,
      zoom: true,
    },
  },
  modules: [mediaSourceModule(), imageExportModule(), svgExportModule()],
});
