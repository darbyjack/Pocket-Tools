export type ColorScheme = "light" | "dark";

export interface ThemeColors {
  readonly background: string;
  readonly surface: string;
  readonly surfaceMuted: string;
  readonly surfaceRaised: string;
  readonly text: string;
  readonly textMuted: string;
  readonly textSubtle: string;
  readonly border: string;
  readonly brand: string;
  readonly brandPressed: string;
  readonly brandTint: string;
  readonly accent: string;
  readonly danger: string;
  readonly dangerBackground: string;
  readonly dangerBorder: string;
  readonly success: string;
  readonly successBackground: string;
  readonly successBorder: string;
  readonly warning: string;
  readonly warningBackground: string;
  readonly warningBorder: string;
  readonly info: string;
  readonly infoBackground: string;
  readonly infoBorder: string;
  readonly onBrand: string;
  readonly overlay: string;
  readonly codeBackground: string;
  readonly codeText: string;
}

export const palettes: Readonly<Record<ColorScheme, ThemeColors>> = {
  light: {
    background: "#f3f6fb",
    surface: "#ffffff",
    surfaceMuted: "#e8eff6",
    surfaceRaised: "#ffffff",
    text: "#17263f",
    textMuted: "#51627b",
    // Darkened from #65758b so small text on surfaceMuted/background meets WCAG AA (>=4.5:1).
    textSubtle: "#55657d",
    border: "#c4d2e6",
    brand: "#173b78",
    brandPressed: "#102d5f",
    brandTint: "#e8effa",
    accent: "#087e9b",
    danger: "#b42318",
    dangerBackground: "#fff1f0",
    dangerBorder: "#fda29b",
    success: "#067647",
    successBackground: "#ecfdf3",
    successBorder: "#abefc6",
    warning: "#794d00",
    warningBackground: "#fff4cc",
    warningBorder: "#e8c65a",
    info: "#175cd3",
    infoBackground: "#eff8ff",
    infoBorder: "#b2ddff",
    onBrand: "#ffffff",
    overlay: "rgba(13, 25, 45, 0.54)",
    codeBackground: "#101b2b",
    codeText: "#edf4ff",
  },
  dark: {
    background: "#101722",
    surface: "#182333",
    surfaceMuted: "#202e41",
    surfaceRaised: "#223248",
    text: "#f0f5fc",
    textMuted: "#c0cde0",
    textSubtle: "#9aabc3",
    border: "#3d526c",
    brand: "#8bb8ff",
    brandPressed: "#b4d1ff",
    brandTint: "#203756",
    accent: "#62cde0",
    danger: "#ffb4ab",
    dangerBackground: "#4a211f",
    dangerBorder: "#8f3935",
    success: "#86d5a3",
    successBackground: "#17392b",
    successBorder: "#2f714d",
    warning: "#f2cf78",
    warningBackground: "#43371c",
    warningBorder: "#80652e",
    info: "#9dc5ff",
    infoBackground: "#1c3553",
    infoBorder: "#385f91",
    onBrand: "#10243d",
    overlay: "rgba(0, 0, 0, 0.68)",
    codeBackground: "#0a101a",
    codeText: "#e7effc",
  },
} as const;

// Static light palette retained for native-independent modules. Theme-aware screens
// should read `colors` from useTheme() rather than this compatibility export.
export const colors = palettes.light;

export const radii = {
  button: 12,
  card: 18,
  pill: 999,
} as const;

export const spacing = {
  screen: 18,
  section: 20,
  item: 14,
  compact: 8,
  control: 12,
  // Stacked-input layout: label/description stack gap and field-to-control gap.
  fieldLabel: 4,
  field: 8,
  // Bottom scroll padding repeated across screens so lists clear the gesture area.
  screenBottom: 48,
} as const;

export const typography = {
  display: 30,
  title: 24,
  heading: 18,
  body: 16,
  label: 14,
  caption: 12,
  // Badge/button-adjacent small emphasis (matches existing 13px badge text).
  badge: 13,
  // Text/picker input text (matches existing 17px input controls).
  input: 17,
  // Host-rendered metric values; prominent metrics and the live timer sit above display.
  metric: 26,
  metricProminent: 34,
  timer: 38,
} as const;
