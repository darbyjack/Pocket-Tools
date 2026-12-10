// @ts-check

import { defineMiniApp, setting, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase2-generic-output",
    name: "Output Hierarchy Fixture",
    description: "A generic SDK 1.2 fixture for metric emphasis and action states.",
    icon: "list",
    sdkVersion: "1.2",
  },

  settings: {
    selected: setting.boolean({ label: "Selected", default: true }),
    total: setting.money({ label: "Total", default: 42.5, min: 0 }),
  },

  screens: {
    home(context) {
      return ui.page({
        title: "Output Hierarchy Fixture",
        children: [
          ui.metric({
            label: "Current total",
            value: Number(context.settings.get("total")),
            format: "money",
            emphasis: "prominent",
          }),
          ui.metric({
            label: "Reference value",
            value: 12,
            format: "money",
            emphasis: "normal",
          }),
          ui.button({
            label: "Selected state",
            action: "toggleSelected",
            tone: "secondary",
            active: context.settings.get("selected") === true,
          }),
          ui.button({
            label: "Remove example record",
            action: "removeExample",
            intent: "destructive",
            tone: "destructive",
            confirmation: {
              title: "Remove the example record?",
              message: "This confirms destructive presentation in a generic fixture.",
            },
          }),
        ],
      });
    },
  },

  actions: {
    toggleSelected(context) {
      context.settings.set("selected", context.settings.get("selected") !== true);
    },

    removeExample(context) {
      context.feedback.show(`Example total: ${Number(context.settings.get("total"))}`);
    },
  },
});
