import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { HostIcon } from "./HostIcon";
import { useThemeStyles } from "./ThemeProvider";
import type { ThemeColors } from "./theme";

export function ProductHeader({ onSettings }: { readonly onSettings: () => void }) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.container}>
      <Image
        accessibilityIgnoresInvertColors
        accessible={false}
        resizeMode="contain"
        source={require("../../assets/icon.png")}
        style={styles.logo}
      />
      <Text accessibilityRole="header" style={styles.title}>
        Pocket Tools
      </Text>
      <Pressable
        accessibilityLabel="Settings"
        accessibilityRole="button"
        hitSlop={8}
        onPress={onSettings}
        style={({ pressed }) => [styles.settingsButton, pressed ? styles.settingsPressed : null]}
      >
        <HostIcon name="settings" />
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    logo: {
      borderRadius: 12,
      height: 48,
      width: 48,
    },
    title: {
      color: colors.text,
      flex: 1,
      flexShrink: 1,
      fontSize: 28,
      fontWeight: "800",
      // No minWidth floor: at maximum font scaling the title must be free to
      // shrink below 160dp and wrap "Pocket" / "Tools" at the word boundary
      // (the container already wraps) instead of overflowing mid-word.
      minWidth: 0,
    },
    settingsButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
    },
    settingsPressed: {
      backgroundColor: colors.surfaceMuted,
    },
  });
}
