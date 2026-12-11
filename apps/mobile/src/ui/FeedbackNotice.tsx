import { Pressable, StyleSheet, Text, View } from "react-native";

import { useThemeStyles } from "./ThemeProvider";
import { radii, spacing, typography, type ThemeColors } from "./theme";

export interface FeedbackNoticeProps {
  readonly message: string;
  readonly onDismiss: () => void;
}

export function FeedbackNotice({ message, onDismiss }: FeedbackNoticeProps) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.notice}>
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message}
      </Text>
      <Pressable
        accessibilityLabel="Dismiss message"
        accessibilityRole="button"
        onPress={onDismiss}
        style={({ pressed }) => [styles.dismiss, pressed ? styles.dismissPressed : null]}
      >
        <Text style={styles.dismissText}>Dismiss</Text>
      </Pressable>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    notice: {
      alignItems: "center",
      backgroundColor: colors.successBackground,
      borderColor: colors.successBorder,
      borderRadius: radii.button,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.item,
      padding: spacing.item,
    },
    message: {
      color: colors.success,
      flex: 1,
      fontSize: typography.label,
      fontWeight: "700",
    },
    dismiss: {
      minWidth: 48,
      minHeight: 48,
      borderColor: colors.successBorder,
      borderRadius: radii.button,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    dismissPressed: {
      backgroundColor: colors.surface,
    },
    dismissText: {
      color: colors.success,
      fontSize: typography.badge,
      fontWeight: "700",
    },
  });
}
