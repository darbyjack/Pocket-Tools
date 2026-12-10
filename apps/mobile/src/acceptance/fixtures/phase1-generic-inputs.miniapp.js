// @ts-check

import { defineMiniApp, setting, ui } from "@pocket-tools/sdk";

export default defineMiniApp({
  manifest: {
    id: "phase1-generic-inputs",
    name: "Generic Inputs",
    description: "A temporary renderer fixture for text, quantity, and money inputs.",
    icon: "money",
    sdkVersion: "1.0",
  },

  settings: {
    itemName: setting.text({
      label: "Item name",
      default: "Apples",
      minLength: 1,
      maxLength: 60,
    }),
    quantity: setting.number({
      label: "Quantity",
      default: 2,
      min: 1,
      max: 100,
    }),
    unitPrice: setting.money({
      label: "Price per item",
      default: 1.25,
      min: 0,
      max: 1_000_000,
    }),
  },

  screens: {
    home(context) {
      const itemName = String(context.settings.get("itemName"));
      const quantity = Number(context.settings.get("quantity"));
      const unitPrice = Number(context.settings.get("unitPrice"));

      return ui.page({
        title: "Generic Inputs",
        children: [
          ui.textInput({ setting: "itemName" }),
          ui.numberInput({ setting: "quantity" }),
          ui.numberInput({ setting: "unitPrice" }),
          ui.metric({
            label: `Total for ${itemName}`,
            value: quantity * unitPrice,
            format: "money",
          }),
        ],
      });
    },
  },
});
