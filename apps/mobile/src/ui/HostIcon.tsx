import { Lucide } from "@react-native-vector-icons/lucide";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";

import type { UiIconName } from "../runtime/sdk12-icons.ts";
import { manifestIconName } from "./manifest-icons.ts";
import { useTheme, useThemeStyles } from "./ThemeProvider";
import { type ThemeColors } from "./theme";

type LucideName = ComponentProps<typeof Lucide>["name"];

const ICON_NAMES: Readonly<Record<UiIconName, LucideName>> = {
  add: "plus",
  edit: "pencil",
  delete: "trash-2",
  check: "check",
  calendar: "calendar",
  clock: "clock",
  copy: "copy",
  share: "share-2",
  search: "search",
  settings: "settings",
  warning: "triangle-alert",
  info: "info",
  money: "dollar-sign",
  list: "list",
  refresh: "refresh-cw",
};

export type HostIconTone = "default" | "inverse" | "danger" | "muted";

interface HostIconProps {
  readonly name: UiIconName;
  readonly size?: "small" | "medium";
  readonly tone?: HostIconTone;
}

export function HostIcon({ name, size = "medium", tone = "default" }: HostIconProps) {
  const dimension = size === "small" ? 18 : 22;
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  return (
    <View
      accessibilityElementsHidden
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.icon, { height: dimension, width: dimension }]}
    >
      <Lucide color={iconColor(tone, colors)} name={ICON_NAMES[name]} size={dimension} />
    </View>
  );
}

export function MiniAppIcon({ icon }: { readonly icon?: string | undefined }) {
  const dimension = 46;
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.toolIcon, { height: dimension, width: dimension }]}
    >
      <Lucide color={colors.brand} name={manifestIconName(icon)} size={23} />
    </View>
  );
}

function iconColor(tone: HostIconTone, colors: ThemeColors): string {
  switch (tone) {
    case "inverse":
      return colors.onBrand;
    case "danger":
      return colors.danger;
    case "muted":
      return colors.textSubtle;
    case "default":
      return colors.textMuted;
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    icon: {
      alignItems: "center",
      flexShrink: 0,
      justifyContent: "center",
    },
    toolIcon: {
      alignItems: "center",
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      flexShrink: 0,
      justifyContent: "center",
    },
  });
}
