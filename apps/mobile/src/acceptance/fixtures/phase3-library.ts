export interface LibraryScalabilityFixture {
  readonly id: string;
  readonly hasMissingIcon: boolean;
  readonly hasUnknownIcon: boolean;
  readonly hasLongName: boolean;
  readonly source: string;
  readonly activeTimer: boolean;
}

const definitions = [
  {
    id: "p3-library-01",
    name: "Pocket Stopwatch",
    description: "Track focused sessions",
    icon: "clock",
  },
  {
    id: "p3-library-02",
    name: "Travel Converter",
    description: "Convert distances and temperatures",
    icon: "refresh",
  },
  {
    id: "p3-library-03",
    name: "Pantry Notes",
    description: "Quick notes for groceries",
    icon: "list",
  },
  {
    id: "p3-library-04",
    name: "Long Utility Name For Narrow Home Layouts",
    description: "Checks long labels and wrapping",
    icon: "money",
  },
  {
    id: "p3-library-05",
    name: "Timer Without Icon",
    description: "Checks generic icon fallback with a running timer",
    icon: undefined,
  },
  {
    id: "p3-library-06",
    name: "Unknown Icon Fallback",
    description: "Checks an unrecognized manifest icon",
    icon: "p3-unmapped-icon",
  },
  {
    id: "p3-library-07",
    name: "Reading Counter",
    description: "Count pages read this week",
    icon: "list",
  },
  {
    id: "p3-library-08",
    name: "Garden Watering",
    description: "Track watering intervals",
    icon: "clock",
  },
  {
    id: "p3-library-09",
    name: "Package Reminder",
    description: "Remember upcoming deliveries",
    icon: "calendar",
  },
  {
    id: "p3-library-10",
    name: "Kitchen Timer",
    description: "A second active timer sample",
    icon: "clock",
  },
] as const;

export const PHASE3_LIBRARY_FIXTURES: readonly LibraryScalabilityFixture[] = definitions.map(
  (definition, index) => {
    const activeTimer = index === 4 || index === 9;
    const icon = definition.icon === undefined ? "" : `icon: ${JSON.stringify(definition.icon)},`;
    const timer = activeTimer
      ? `actions: { start(context) { context.timers.start("fixture"); } },`
      : "";
    const timerUi = activeTimer ? `ui.timer({ timerId: "fixture", emptyValue: "Ready" }),` : "";
    const source = `// @ts-check\nimport { defineMiniApp, ui } from "@pocket-tools/sdk";\nexport default defineMiniApp({\nmanifest: { id: ${JSON.stringify(definition.id)}, name: ${JSON.stringify(definition.name)}, description: ${JSON.stringify(definition.description)}, ${icon} sdkVersion: "1.2" },\n${timer}\nscreens: { home() { return ui.page({ title: ${JSON.stringify(definition.name)}, children: [${timerUi}ui.text({ text: "Temporary library acceptance fixture" })] }); } }\n});\n`;
    return {
      id: definition.id,
      hasMissingIcon: definition.icon === undefined,
      hasUnknownIcon: definition.icon === "p3-unmapped-icon",
      hasLongName: index === 3,
      source,
      activeTimer,
    };
  },
);
