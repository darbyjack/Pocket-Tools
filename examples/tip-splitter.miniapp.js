// @ts-check

import { defineMiniApp, setting, ui } from "@pocket-tools/sdk";

/** @param {unknown} value */
function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export default defineMiniApp({
  manifest: {
    id: "tip-splitter",
    name: "Tip Splitter",
    description: "Calculate a tip and split the total across a party.",
    icon: "calculator",
    sdkVersion: "1.2",
  },

  settings: {
    billAmount: setting.money({
      label: "Bill amount",
      default: 80,
      min: 0,
      max: 1_000_000,
    }),
    tipPercent: setting.number({
      label: "Tip percentage",
      default: 20,
      min: 0,
      max: 100,
    }),
    partySize: setting.number({
      label: "Party size",
      default: 2,
      min: 1,
      max: 100,
    }),
  },

  screens: {
    home(context) {
      const billAmount = Math.max(0, finiteNumber(context.settings.get("billAmount")));
      const tipPercent = Math.max(0, finiteNumber(context.settings.get("tipPercent")));
      const partySize = Math.max(1, Math.round(finiteNumber(context.settings.get("partySize"))));
      const tipAmount = billAmount * (tipPercent / 100);
      const totalAmount = billAmount + tipAmount;
      const perPerson = totalAmount / partySize;

      return ui.page({
        title: "Tip Splitter",
        children: [
          ui.section({
            title: "Inputs",
            children: [
              ui.numberInput({ setting: "billAmount" }),
              ui.row({
                children: [
                  ui.numberInput({ setting: "tipPercent", step: 1 }),
                  ui.numberInput({ setting: "partySize", step: 1 }),
                ],
              }),
            ],
          }),
          ui.section({
            title: "Result",
            children: [
              ui.row({
                children: [
                  ui.metric({
                    label: "Bill plus tip",
                    value: totalAmount,
                    format: "money",
                  }),
                  ui.metric({
                    label: "Per person",
                    value: perPerson,
                    format: "money",
                    emphasis: "prominent",
                  }),
                ],
              }),
              ui.summary({
                title: "Breakdown",
                values: [
                  { label: "Bill", value: billAmount, format: "money" },
                  { label: "Tip", value: tipAmount, format: "money" },
                  {
                    label: "Tip rate",
                    value: `${tipPercent}%`,
                    format: "plain",
                  },
                  { label: "People", value: partySize, format: "number" },
                ],
              }),
            ],
          }),
          ui.button({ label: "Reset inputs", action: "resetInputs", tone: "secondary" }),
        ],
      });
    },
  },

  actions: {
    resetInputs(context) {
      context.settings.set("billAmount", 80);
      context.settings.set("tipPercent", 20);
      context.settings.set("partySize", 2);
    },
  },
});
