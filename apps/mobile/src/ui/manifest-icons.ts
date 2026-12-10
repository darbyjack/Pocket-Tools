export const MANIFEST_ICON_NAMES = [
  "calculator",
  "timer",
  "clock",
  "calendar",
  "dollar-sign",
  "wallet",
  "list",
  "list-check",
  "settings",
  "book-open",
  "grid",
] as const;

export type ManifestIconName = (typeof MANIFEST_ICON_NAMES)[number];

const MANIFEST_ICON_MAP: Readonly<Record<string, ManifestIconName>> = {
  calculator: "calculator",
  timer: "timer",
  clock: "clock",
  calendar: "calendar",
  money: "dollar-sign",
  currency: "dollar-sign",
  wallet: "wallet",
  list: "list",
  "shopping-list": "list-check",
  settings: "settings",
  book: "book-open",
};

export function manifestIconName(icon: string | undefined): ManifestIconName {
  if (icon === undefined) return "grid";
  return MANIFEST_ICON_MAP[icon.trim().toLowerCase()] ?? "grid";
}
