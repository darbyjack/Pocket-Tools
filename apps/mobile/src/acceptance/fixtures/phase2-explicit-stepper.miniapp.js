// @ts-check

import { defineMiniApp, setting, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase2-explicit-stepper",
    name: "Stepper Fixture",
    description: "Temporary SDK 1.2 fixture for schema-driven integer steppers.",
    sdkVersion: "1.2",
  },

  settings: {
    count: setting.number({ label: "Count", default: 2, min: 0, max: 6 }),
  },

  screens: {
    home(context) {
      const count = Number(context.settings.get("count"));
      return ui.page({
        title: "Stepper Fixture",
        children: [
          ui.numberInput({ setting: "count", step: 1, decimalPlaces: 0 }),
          ui.metric({ label: "Remaining", value: 6 - count, emphasis: "prominent" }),
        ],
      });
    },
  },
});
