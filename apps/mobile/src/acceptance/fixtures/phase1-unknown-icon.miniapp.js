// @ts-check

import { defineMiniApp, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase1-unknown-icon",
    name: "Legacy Icon Fixture",
    description: "Temporary unknown manifest icon fixture for Home acceptance.",
    icon: "legacy-unmapped-glyph",
    sdkVersion: "1.2",
  },

  screens: {
    home() {
      return ui.page({
        title: "Legacy Icon Fixture",
        children: [ui.text({ text: "Unrecognized manifest icons use the generic fallback." })],
      });
    },
  },
});
