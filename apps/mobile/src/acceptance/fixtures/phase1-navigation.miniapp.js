// @ts-check

import { defineMiniApp, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase1-navigation-fixture",
    name: "Navigation Fixture",
    description: "Temporary root-title and sub-screen navigation fixture.",
    icon: "calendar",
    sdkVersion: "1.2",
  },

  screens: {
    home() {
      return ui.page({
        title: "Navigation Fixture",
        children: [ui.navigation({ label: "Open details", screen: "details" })],
      });
    },
    details() {
      return ui.page({
        title: "Details",
        children: [
          ui.text({ text: "Use system Back or Previous to return to the root screen." }),
          ui.navigation({ label: "Return home", screen: "home" }),
        ],
      });
    },
  },
});
