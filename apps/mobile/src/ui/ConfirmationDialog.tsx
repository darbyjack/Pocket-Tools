import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { triggerHaptic } from "../runtime/haptics.ts";
import type { ConfirmationDialogConfig } from "./confirmation-dialog-actions";
import { MOTION_DURATIONS, easeOutCubic, entranceStartProgress, motionDuration } from "./motion.ts";
import { useThemeStyles } from "./ThemeProvider";
import { useReduceMotion } from "./use-reduce-motion.ts";
import { radii, spacing, type ThemeColors } from "./theme";

export interface ConfirmationDialogProps {
  readonly confirmation: ConfirmationDialogConfig | null;
  readonly onDismiss: () => void;
}

export function ConfirmationDialog({ confirmation, onDismiss }: ConfirmationDialogProps) {
  const { height } = useWindowDimensions();
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const entrance = useRef(new Animated.Value(entranceStartProgress(reduceMotion))).current;
  const isVisible = confirmation !== null;

  // Card entrance sits on top of the Modal fade: a restrained scale/opacity
  // settle. Reduced motion rests at progress 1 (Modal fade still applies
  // at the platform level, independent of this value).
  useEffect(() => {
    if (!isVisible) return;
    if (reduceMotion) {
      entrance.setValue(1);
      return;
    }
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      duration: motionDuration(MOTION_DURATIONS.entrance, reduceMotion),
      easing: easeOutCubic,
      toValue: 1,
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [entrance, isVisible, reduceMotion]);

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
          <Animated.View
            accessibilityViewIsModal
            importantForAccessibility="yes"
            style={[
              styles.dialog,
              {
                maxHeight: height * 0.9,
                opacity: entrance,
                transform: [
                  {
                    scale: entrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                ],
              },
            ]}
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
                      if (action.intent === "destructive") {
                        triggerHaptic("destructiveConfirm");
                      }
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
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      alignItems: "center",
      backgroundColor: colors.overlay,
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
      color: colors.onBrand,
    },
    destructiveActionText: {
      color: colors.onBrand,
    },
    pressed: {
      opacity: 0.82,
    },
  });
}
