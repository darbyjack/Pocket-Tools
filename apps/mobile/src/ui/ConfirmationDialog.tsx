import {
  AccessibilityInfo,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import type { ConfirmationDialogConfig } from "./confirmation-dialog-actions";
import { colors, radii, spacing } from "./theme";

export interface ConfirmationDialogProps {
  readonly confirmation: ConfirmationDialogConfig | null;
  readonly onDismiss: () => void;
}

export function ConfirmationDialog({ confirmation, onDismiss }: ConfirmationDialogProps) {
  const { height } = useWindowDimensions();

  const announceDialogTitle = () => {
    if (confirmation !== null) AccessibilityInfo.announceForAccessibility(confirmation.title);
  };

  return (
    <Modal
      animationType="fade"
      onShow={announceDialogTitle}
      onRequestClose={onDismiss}
      transparent
      visible={confirmation !== null}
    >
      <View style={styles.backdrop}>
        {confirmation === null ? null : (
          <View
            accessibilityViewIsModal
            importantForAccessibility="yes"
            style={[styles.dialog, { maxHeight: height * 0.9 }]}
          >
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text accessible accessibilityRole="header" style={styles.title}>
                {confirmation.title}
              </Text>
              <Text style={styles.message}>{confirmation.message}</Text>
              <View style={styles.actions}>
                {confirmation.actions.map((action) => (
                  <Pressable
                    accessibilityLabel={action.label}
                    accessibilityRole="button"
                    key={action.label}
                    onPress={() => {
                      onDismiss();
                      action.onPress();
                    }}
                    style={({ pressed }) => [
                      styles.action,
                      action.intent === "primary" ? styles.primaryAction : null,
                      action.intent === "destructive" ? styles.destructiveAction : null,
                      action.intent === "cancel" ? styles.cancelAction : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.actionText,
                        action.intent === "primary" ? styles.primaryActionText : null,
                        action.intent === "destructive" ? styles.destructiveActionText : null,
                      ]}
                    >
                      {action.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    alignItems: "center",
    backgroundColor: "rgba(16, 24, 40, 0.48)",
    flex: 1,
    justifyContent: "center",
    padding: spacing.screen,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.card,
    borderWidth: 1,
    maxWidth: 520,
    width: "100%",
  },
  content: {
    gap: 14,
    padding: 20,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
  },
  message: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "flex-end",
    marginTop: 4,
  },
  action: {
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderRadius: radii.button,
    borderWidth: 1,
    flexBasis: 110,
    flexGrow: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  primaryAction: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  destructiveAction: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  cancelAction: {
    backgroundColor: colors.surface,
  },
  actionText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  primaryActionText: {
    color: colors.surface,
  },
  destructiveActionText: {
    color: colors.surface,
  },
  pressed: {
    opacity: 0.82,
  },
});
