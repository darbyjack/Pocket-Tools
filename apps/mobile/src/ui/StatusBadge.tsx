import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "./ThemeProvider.tsx";
import { statusBadgePalette, type NotificationStatusTone } from "./status-badge.ts";

export function StatusBadge({
  label,
  tone,
}: {
  readonly label: string;
  readonly tone: NotificationStatusTone;
}) {
  const { colors } = useTheme();
  const palette = statusBadgePalette(colors)[tone];
  return (
    <View
      accessible
      accessibilityLabel={`Status: ${label}`}
      accessibilityRole="text"
      style={[styles.badge, { backgroundColor: palette.background }]}
    >
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
  },
});
