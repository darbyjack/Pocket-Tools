import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";

import {
  getHostNotificationStatus,
  openHostExactAlarmSettings,
  openHostNotificationSettings,
  reconcileHostNotifications,
  requestHostNotificationPermission,
  type HostNotificationStatus,
} from "../notifications/host-notifications.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { ScreenScrollView } from "./ScreenScrollView.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { useTheme, useThemeStyles } from "./ThemeProvider.tsx";
import { radii, spacing, typography, type ThemeColors } from "./theme.ts";

export interface NotificationSettingsProps {
  readonly onBack: () => void;
}

export function NotificationSettings({ onBack }: NotificationSettingsProps) {
  const styles = useThemeStyles(createStyles);
  const { colors } = useTheme();
  const [status, setStatus] = useState<HostNotificationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setStatus(await getHostNotificationStatus());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void reconcileHostNotifications()
        .then(refresh)
        .catch((caught: unknown) => setError(errorMessage(caught)));
    });
    return () => subscription.remove();
  }, [refresh]);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reconcileHostNotifications();
      setStatus(await getHostNotificationStatus());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Notifications</Text>
      </View>

      {status === null && busy ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.brand} />
          <Text style={styles.muted}>Checking Android notification settings…</Text>
        </View>
      ) : null}

      {status === null ? null : (
        <>
          <View style={styles.card}>
            <StatusRow
              label="Permission"
              value={permissionLabel(status)}
              tone={status.permission === "granted" ? "positive" : "negative"}
            />
            <StatusRow
              label="Reminders channel"
              value={status.notificationsEnabled ? "Enabled" : "Blocked"}
              tone={status.notificationsEnabled ? "positive" : "negative"}
            />
            <StatusRow
              label="Exact reminders"
              value={status.exactAlarmAccess ? "Allowed" : "Access needed"}
              tone={status.exactAlarmAccess ? "positive" : "warning"}
            />
          </View>

          <View style={styles.card}>
            <StatusRow label="Desired reminders" value={String(status.desired)} />
            <StatusRow label="Scheduled" value={String(status.scheduled)} />
            <StatusRow label="Blocked" value={String(status.blocked)} />
            <StatusRow label="Failed" value={String(status.failed)} />
          </View>

          <View style={styles.actions}>
            {status.permission !== "granted" ? (
              <ActionButton
                disabled={busy}
                label="Allow notifications"
                onPress={() => void run(requestHostNotificationPermission)}
                primary
              />
            ) : null}
            <ActionButton
              disabled={busy}
              label="Android notification settings"
              onPress={() => void run(openHostNotificationSettings)}
            />
            {!status.exactAlarmAccess ? (
              <ActionButton
                disabled={busy}
                label="Allow exact reminders"
                onPress={() => void run(openHostExactAlarmSettings)}
              />
            ) : null}
            <ActionButton
              disabled={busy}
              label="Retry reminders"
              onPress={() => void run(reconcileHostNotifications)}
            />
          </View>
        </>
      )}

      {error === null ? null : (
        <ErrorNotice
          detail={error}
          message="Review Android notification settings, then try again."
          title="Notification settings could not be updated"
        />
      )}

      <Text style={styles.muted}>
        Pocket Tools owns one reminders channel. Individual tools cannot choose channels, sounds,
        vibration patterns, or watch delivery.
      </Text>
    </ScreenScrollView>
  );
}

function StatusRow({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string;
  readonly tone?: "positive" | "warning" | "negative";
}) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.statusRow}>
      <Text style={styles.statusLabel}>{label}</Text>
      {tone === undefined ? (
        <Text style={styles.statusValue}>{value}</Text>
      ) : (
        <StatusBadge label={value} tone={tone} />
      )}
    </View>
  );
}

function ActionButton({
  disabled,
  label,
  onPress,
  primary = false,
}: {
  readonly disabled: boolean;
  readonly label: string;
  readonly onPress: () => void;
  readonly primary?: boolean;
}) {
  const styles = useThemeStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        primary ? styles.primaryButton : null,
        disabled ? styles.disabled : null,
        pressed && !disabled ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.actionText, primary ? styles.primaryText : null]}>{label}</Text>
    </Pressable>
  );
}

function permissionLabel(status: HostNotificationStatus): string {
  return status.permission === "granted" ? "Granted" : "Not allowed";
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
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
    loading: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      overflow: "hidden",
    },
    statusRow: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: 12,
      minHeight: 50,
      paddingHorizontal: 16,
      paddingVertical: 11,
    },
    statusLabel: {
      color: colors.text,
      flex: 1,
      fontSize: typography.body,
      fontWeight: "600",
    },
    statusValue: {
      color: colors.textMuted,
      fontSize: typography.label,
      fontWeight: "600",
    },
    actions: {
      alignItems: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
    },
    actionButton: {
      minWidth: 48,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    primaryButton: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
    },
    actionText: {
      color: colors.brand,
      fontSize: typography.label,
      fontWeight: "700",
    },
    primaryText: {
      color: colors.onBrand,
    },
    disabled: {
      opacity: 0.45,
    },
    pressed: {
      opacity: 0.72,
    },
    muted: {
      color: colors.textMuted,
      fontSize: typography.caption,
      lineHeight: 19,
    },
  });
}
