import type { TextStyle } from "react-native";

export const responsiveLoadingTitleStyle = {
  alignSelf: "stretch",
  flexShrink: 1,
  textAlign: "center",
} as const satisfies Pick<TextStyle, "alignSelf" | "flexShrink" | "textAlign">;
