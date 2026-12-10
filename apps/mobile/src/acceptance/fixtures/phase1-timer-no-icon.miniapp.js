// @ts-check

import { defineMiniApp, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase1-timer-no-icon",
    name: "Timer Fixture",
    description: "Temporary timer state fixture for Home acceptance.",
    sdkVersion: "1.2",
  },

  actions: {
    startTimer(context) {
      context.timers.start("work");
    },
    stopTimer(context) {
      context.timers.stop("work");
    },
  },

  screens: {
    home(context) {
      const running = context.timers.get("work") !== null;
      return ui.page({
        title: "Timer Fixture",
        children: [
          ui.section({
            title: "Timer state",
            children: [
              ui.timer({ timerId: "work", emptyValue: "Not started" }),
              ui.button({
                label: running ? "Stop timer" : "Start timer",
                action: running ? "stopTimer" : "startTimer",
                icon: running ? "warning" : "clock",
              }),
            ],
          }),
        ],
      });
    },
  },
});
