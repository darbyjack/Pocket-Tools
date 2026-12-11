import { useEffect } from "react";
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from "react-native";

import type { MiniAppInspection, SerializableValue } from "../model";
import { useMiniApp } from "../useMiniApp";
import { ErrorNotice } from "./ErrorNotice";
import { FeedbackNotice } from "./FeedbackNotice";
import { MiniAppRenderer } from "./MiniAppRenderer";
import { useTheme, useThemeStyles } from "./ThemeProvider";
import { spacing, type ThemeColors } from "./theme";

export interface MiniAppRuntimePanelProps {
  readonly source: string | null;
  readonly storageId: string | null;
  readonly initialScreen?: string;
  readonly initialScreenInput?: SerializableValue;
  readonly onReady?: (inspection: MiniAppInspection) => void;
  readonly onError?: (message: string) => void;
  readonly onPageTitleChange?: (title: string | null) => void;
  readonly onNavigationStateChange?: (
    canGoBack: boolean,
    goBack: () => Promise<void>,
    flushPendingSettingUpdates: () => Promise<void>,
  ) => void;
  readonly onBack?: () => void;
}

export function MiniAppRuntimePanel({
  source,
  storageId,
  initialScreen = "home",
  initialScreenInput,
  onReady,
  onError,
  onPageTitleChange,
  onNavigationStateChange,
  onBack,
}: MiniAppRuntimePanelProps) {
  const styles = useThemeStyles(createStyles);
  const { colors } = useTheme();
  const {
    error,
    feedback,
    inspection,
    loading,
    page,
    snapshot,
    canGoBack,
    dismissFeedback,
    invokeAction,
    navigate,
    goBack,
    flushPendingSettingUpdates,
    updateSetting,
  } = useMiniApp(source, storageId, initialScreen, initialScreenInput);

  useEffect(() => {
    if (error !== null) {
      onError?.(error);
      return;
    }
    if (!loading && inspection !== null && page !== null && snapshot !== null) {
      onReady?.(inspection);
    }
  }, [error, inspection, loading, onError, onReady, page, snapshot]);

  useEffect(() => {
    onPageTitleChange?.(page?.title ?? null);
  }, [onPageTitleChange, page?.title]);

  useEffect(() => {
    onNavigationStateChange?.(canGoBack, goBack, flushPendingSettingUpdates);
  }, [canGoBack, flushPendingSettingUpdates, goBack, onNavigationStateChange]);

  useEffect(() => {
    if (source === null || (!canGoBack && onBack === undefined)) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack) {
        void goBack();
        return true;
      }
      if (onBack !== undefined) {
        void (async () => {
          await flushPendingSettingUpdates();
          onBack();
        })().catch(() => undefined);
      }
      return onBack !== undefined;
    });
    return () => subscription.remove();
  }, [canGoBack, flushPendingSettingUpdates, goBack, onBack, source]);

  if (source === null) return null;

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand} size="large" />
        <Text style={styles.loadingText}>Opening…</Text>
      </View>
    );
  }

  if (error !== null) {
    return (
      <ErrorNotice
        detail={error}
        message="Check the tool script in Manage, then try again."
        title="This tool couldn’t open"
      />
    );
  }

  if (page === null || snapshot === null || inspection === null) {
    return (
      <ErrorNotice
        detail="The tool completed without returning a screen."
        message="Check the tool script in Manage, then try again."
        title="This tool couldn’t open"
      />
    );
  }

  return (
    <View style={styles.runtime}>
      {feedback === null ? null : <FeedbackNotice message={feedback} onDismiss={dismissFeedback} />}
      <MiniAppRenderer
        page={page}
        settings={inspection.settings}
        settingValues={snapshot.settings}
        timers={snapshot.timers}
        onAction={invokeAction}
        onNavigate={navigate}
        onSettingChange={updateSetting}
      />
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    centered: {
      alignItems: "center",
      gap: 12,
      justifyContent: "center",
      minHeight: 240,
    },
    loadingText: {
      color: colors.textMuted,
      fontSize: 15,
    },
    runtime: {
      gap: spacing.item,
    },
  });
}
