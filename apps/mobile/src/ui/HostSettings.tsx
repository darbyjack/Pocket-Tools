import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { OpenSourceLicenses } from "./OpenSourceLicenses";
import { ScreenScrollView } from "./ScreenScrollView";
import { useTheme, useThemeStyles } from "./ThemeProvider";
import { radii, spacing, typography, type ThemeColors } from "./theme";

export interface HostSettingsProps {
  readonly onBack: () => void;
  readonly onBackupAll: () => void;
  readonly onDiagnostics: () => void;
  readonly onNotifications: () => void;
  readonly onRestoreAll: () => void;
  readonly onRestoreOne: () => void;
}

export function HostSettings({
  onBack,
  onBackupAll,
  onDiagnostics,
  onNotifications,
  onRestoreAll,
  onRestoreOne,
}: HostSettingsProps) {
  const [showOpenSourceLicenses, setShowOpenSourceLicenses] = useState(false);
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);

  if (showOpenSourceLicenses) {
    return <OpenSourceLicenses onBack={() => setShowOpenSourceLicenses(false)} />;
  }

  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
      </View>

      <SettingsSection title="Notifications">
        <SettingsRow label="Notification settings" onPress={onNotifications} />
      </SettingsSection>

      <SettingsSection title="Data">
        <SettingsRow label="Back up everything" onPress={onBackupAll} />
        <SettingsRow label="Restore a tool" onPress={onRestoreOne} />
        <SettingsRow label="Restore everything" onPress={onRestoreAll} />
      </SettingsSection>

      <SettingsSection title="Advanced">
        <SettingsRow label="Diagnostics" onPress={onDiagnostics} />
      </SettingsSection>

      <SettingsSection title="About">
        <SettingsRow label="Open-source licenses" onPress={() => setShowOpenSourceLicenses(true)} />
      </SettingsSection>

      <SettingsSection title="Appearance">
        <Text style={styles.appearanceDescription}>
          Choose how Pocket Tools looks on this device.
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Appearance mode"
          style={styles.modeRow}
        >
          {(["system", "light", "dark"] as const).map((nextMode) => (
            <Pressable
              key={nextMode}
              accessibilityRole="radio"
              accessibilityState={{ selected: theme.mode === nextMode }}
              onPress={() => void theme.setMode(nextMode)}
              style={({ pressed }) => [
                styles.modeOption,
                theme.mode === nextMode ? styles.modeOptionSelected : null,
                pressed ? styles.pressed : null,
              ]}
            >
              <Text
                style={[
                  styles.modeLabel,
                  theme.mode === nextMode ? styles.modeLabelSelected : null,
                ]}
              >
                {appearanceLabel(nextMode)}
              </Text>
            </Pressable>
          ))}
        </View>
        {theme.error === null ? null : (
          <Text accessibilityRole="alert" style={styles.preferenceError}>
            Appearance could not be saved: {theme.error}
          </Text>
        )}
      </SettingsSection>
    </ScreenScrollView>
  );
}

function SettingsSection({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

function SettingsRow({ label, onPress }: { readonly label: string; readonly onPress: () => void }) {
  const styles = useThemeStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.chevron}>
        ›
      </Text>
    </Pressable>
  );
}

function appearanceLabel(mode: "system" | "light" | "dark"): string {
  return mode === "system" ? "System" : mode === "light" ? "Light" : "Dark";
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      gap: spacing.section,
      padding: spacing.screen,
      paddingBottom: 48,
    },
    toolbar: {
      alignItems: "center",
      flexDirection: "row",
      gap: 14,
    },
    backButton: {
      minWidth: 48,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      minHeight: 48,
      paddingHorizontal: 13,
      paddingVertical: 9,
    },
    backButtonText: {
      color: colors.brand,
      fontSize: typography.label,
      fontWeight: "700",
    },
    title: {
      color: colors.text,
      flex: 1,
      fontSize: typography.title,
      fontWeight: "800",
    },
    section: {
      gap: 8,
    },
    sectionTitle: {
      color: colors.textMuted,
      fontSize: typography.caption,
      fontWeight: "700",
      letterSpacing: 0.4,
      textTransform: "uppercase",
    },
    sectionCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      overflow: "hidden",
    },
    row: {
      minWidth: 48,
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: 12,
      minHeight: 54,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    rowLabel: {
      color: colors.text,
      flex: 1,
      fontSize: typography.body,
      fontWeight: "600",
    },
    chevron: {
      color: colors.textMuted,
      fontSize: 24,
    },
    pressed: {
      backgroundColor: colors.surfaceMuted,
    },
    appearanceDescription: {
      color: colors.textMuted,
      fontSize: typography.label,
      lineHeight: 20,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    modeRow: {
      flexDirection: "row",
      gap: spacing.compact,
      padding: spacing.control,
    },
    modeOption: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      flex: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: spacing.compact,
      paddingVertical: spacing.compact,
    },
    modeOptionSelected: {
      backgroundColor: colors.brandTint,
      borderColor: colors.brand,
    },
    modeLabel: {
      color: colors.textMuted,
      fontSize: typography.label,
      fontWeight: "600",
    },
    modeLabelSelected: {
      color: colors.brand,
      fontWeight: "700",
    },
    preferenceError: {
      color: colors.danger,
      fontSize: typography.caption,
      padding: spacing.control,
    },
  });
}
