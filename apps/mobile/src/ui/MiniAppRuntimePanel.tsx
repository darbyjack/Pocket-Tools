import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import type { MiniAppInspection, SerializableValue } from "../model";
import { formatDisplayValue } from "../runtime/display-format";
import { collectLiveMetrics } from "../runtime/keyboard-results";
import { metricValue } from "../runtime/protocol";
import { useMiniApp } from "../useMiniApp";
import { ErrorNotice } from "./ErrorNotice";
import { FeedbackNotice } from "./FeedbackNotice";
import {
  decideKeyboardResultsPlacement,
  isInlineRangeVisible,
  type DockedKeyboardResults,
  type InlineResultsLayout,
} from "./keyboard-results-visibility";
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
  /**
   * Reports live keyboard results for the host to dock above the soft
   * keyboard (outside the scroll content) instead of showing them inline
   * at the top of the page, where they scroll off-screen mid-page.
   */
  readonly dockKeyboardResults?: boolean;
  readonly onDockedKeyboardResultsChange?: (dock: DockedKeyboardResults | null) => void;
  /**
   * Scroll viewport of the host ScrollView in content coordinates (dp).
   * Together with the reported inline-results layout this decides whether
   * the inline metrics are already visible, in which case nothing docks.
   * Omit (editor previews) to keep the dock-whenever-keyboard-is-up
   * behaviour.
   */
  readonly keyboardResultsScrollOffsetY?: number | undefined;
  readonly keyboardResultsViewportHeightDp?: number | undefined;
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
  dockKeyboardResults,
  onDockedKeyboardResultsChange,
  keyboardResultsScrollOffsetY,
  keyboardResultsViewportHeightDp,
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

  const { height: windowHeight } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardVisible(true),
    );
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardVisible(false),
    );
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const dockLiveMetrics = page === null ? [] : collectLiveMetrics(page.children);
  const nowMilliseconds = useDockClock(
    dockKeyboardResults === true &&
      keyboardVisible &&
      dockLiveMetrics.some((metric) => metric.liveTimer !== undefined),
  );
  const [inlineResultsLayout, setInlineResultsLayout] = useState<InlineResultsLayout | null>(null);
  const [panelTopDp, setPanelTopDp] = useState<number | null>(null);
  const handleInlineResultsLayout = useCallback((layout: InlineResultsLayout | null) => {
    setInlineResultsLayout(layout);
  }, []);
  const inlineResultsVisible =
    inlineResultsLayout === null || panelTopDp === null
      ? undefined
      : isInlineRangeVisible({
          rangeTopDp: panelTopDp + inlineResultsLayout.topDp,
          rangeHeightDp: inlineResultsLayout.heightDp,
          scrollOffsetY: keyboardResultsScrollOffsetY,
          viewportHeightDp: keyboardResultsViewportHeightDp,
        });
  const dockDecision = decideKeyboardResultsPlacement({
    keyboardVisible,
    resultCount: dockLiveMetrics.length,
    dockEnabled: dockKeyboardResults === true,
    windowHeightDp: windowHeight,
    inlineResultsVisible,
  });
  const dockPayload: DockedKeyboardResults | null =
    dockDecision.placement === "docked"
      ? {
          items: dockLiveMetrics.map((metric) => ({
            formattedValue: formatDisplayValue(
              metricValue(metric, snapshot?.timers ?? {}, nowMilliseconds),
              metric.format,
            ),
            label: metric.label,
          })),
          ...(dockDecision.maxHeightDp === undefined
            ? {}
            : { maxHeightDp: dockDecision.maxHeightDp }),
        }
      : null;
  const dockKey = dockPayload === null ? "" : JSON.stringify(dockPayload);
  const reportedDockKey = useRef("");

  // Report each distinct docked result set once; the signature guard keeps
  // re-renders (including the host echoing the payload back) from looping.
  useEffect(() => {
    if (reportedDockKey.current === dockKey) return;
    reportedDockKey.current = dockKey;
    onDockedKeyboardResultsChange?.(dockPayload);
  }, [dockKey, dockPayload, onDockedKeyboardResultsChange]);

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
    <View onLayout={(event) => setPanelTopDp(event.nativeEvent.layout.y)} style={styles.runtime}>
      {feedback === null ? null : <FeedbackNotice message={feedback} onDismiss={dismissFeedback} />}
      <MiniAppRenderer
        page={page}
        settings={inspection.settings}
        settingValues={snapshot.settings}
        timers={snapshot.timers}
        hideKeyboardResultsStrip={dockKeyboardResults === true}
        onInlineResultsLayout={handleInlineResultsLayout}
        onAction={invokeAction}
        onNavigate={navigate}
        onSettingChange={updateSetting}
      />
    </View>
  );
}

function useDockClock(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [active]);
  return now;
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
