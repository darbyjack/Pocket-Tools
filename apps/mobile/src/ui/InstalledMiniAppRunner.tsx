import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { SerializableValue } from "../model";
import type { InstalledMiniApp } from "../storage/database";
import type { DockedKeyboardResults } from "./keyboard-results-visibility.ts";
import { KeyboardResultsStrip } from "./MiniAppRenderer";
import { MiniAppRuntimePanel } from "./MiniAppRuntimePanel";
import { ScreenScrollView } from "./ScreenScrollView";
import { useThemeStyles } from "./ThemeProvider";
import { runnerBackButtonLabels } from "./runner-navigation.ts";
import { shouldShowRunnerTitle } from "./runner-title.ts";
import { radii, spacing, type ThemeColors } from "./theme";

export interface InstalledMiniAppRunnerProps {
  readonly app: InstalledMiniApp;
  readonly initialScreen?: string | undefined;
  readonly initialScreenInput?: SerializableValue | undefined;
  readonly onBack: () => void;
  readonly onManage: () => void;
}

export function InstalledMiniAppRunner({
  app,
  initialScreen = "home",
  initialScreenInput,
  onBack,
  onManage,
}: InstalledMiniAppRunnerProps) {
  const styles = useThemeStyles(createStyles);
  const [pageTitle, setPageTitle] = useState<string | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const backLabels = runnerBackButtonLabels(canGoBack);
  const backInTool = useRef<() => Promise<void>>(async () => undefined);
  const flushPendingSettingUpdates = useRef<() => Promise<void>>(async () => undefined);
  const onNavigationStateChange = useCallback(
    (canReturn: boolean, goBack: () => Promise<void>, flush: () => Promise<void>) => {
      setCanGoBack(canReturn);
      backInTool.current = goBack;
      flushPendingSettingUpdates.current = flush;
    },
    [],
  );

  const [scrollOffsetY, setScrollOffsetY] = useState(0);
  const [viewportHeightDp, setViewportHeightDp] = useState<number | undefined>(undefined);
  const [dockHeightDp, setDockHeightDp] = useState(0);

  const [dockedResults, setDockedResults] = useState<DockedKeyboardResults | null>(null);
  const handleDockedKeyboardResultsChange = useCallback((dock: DockedKeyboardResults | null) => {
    setDockedResults(dock);
  }, []);

  const leaveTool = useCallback((action: () => void) => {
    void (async () => {
      await flushPendingSettingUpdates.current();
      action();
    })().catch(() => undefined);
  }, []);

  return (
    <ScreenScrollView
      contentContainerStyle={styles.content}
      footer={
        dockedResults === null ? undefined : (
          <View
            onLayout={(event) => setDockHeightDp(event.nativeEvent.layout.height)}
            style={styles.keyboardResultsDock}
          >
            <KeyboardResultsStrip
              items={dockedResults.items}
              {...(dockedResults.maxHeightDp === undefined
                ? {}
                : { maxHeightDp: dockedResults.maxHeightDp })}
            />
          </View>
        )
      }
      keyboardAware
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      onLayout={(event) => setViewportHeightDp(event.nativeEvent.layout.height)}
      onScroll={(event) => setScrollOffsetY(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
    >
      <View style={styles.toolbar}>
        <Pressable
          accessibilityLabel={backLabels.accessibility}
          accessibilityRole="button"
          onPress={() => {
            if (canGoBack) void backInTool.current();
            else leaveTool(onBack);
          }}
          style={styles.toolbarButton}
        >
          <Text style={styles.toolbarButtonText}>{backLabels.visible}</Text>
        </Pressable>
        {shouldShowRunnerTitle(app.name, pageTitle) ? (
          <Text style={styles.title}>{app.name}</Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => leaveTool(onManage)}
          style={styles.toolbarButton}
        >
          <Text style={styles.toolbarButtonText}>Manage</Text>
        </Pressable>
      </View>

      <MiniAppRuntimePanel
        dockKeyboardResults
        keyboardResultsScrollOffsetY={scrollOffsetY}
        keyboardResultsViewportHeightDp={
          // The docked footer shrinks the ScrollView viewport that
          // onLayout reports; add its height back while it is mounted so
          // inline visibility is judged against the keyboard-only
          // viewport, not a dock-deflated one.
          viewportHeightDp === undefined
            ? undefined
            : viewportHeightDp + (dockedResults === null ? 0 : dockHeightDp)
        }
        initialScreen={initialScreen}
        {...(initialScreenInput === undefined ? {} : { initialScreenInput })}
        onBack={onBack}
        onDockedKeyboardResultsChange={handleDockedKeyboardResultsChange}
        onNavigationStateChange={onNavigationStateChange}
        onPageTitleChange={setPageTitle}
        source={app.activeSource}
        storageId={app.id}
      />
    </ScreenScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      gap: spacing.item,
      padding: spacing.screen,
      paddingBottom: 48,
    },
    keyboardResultsDock: {
      paddingBottom: 10,
      paddingHorizontal: spacing.screen,
      paddingTop: 8,
    },
    toolbar: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    title: {
      color: colors.text,
      flexBasis: 120,
      flexGrow: 1,
      flexShrink: 1,
      minHeight: 48,
      fontSize: 20,
      fontWeight: "800",
      textAlign: "center",
    },
    toolbarButton: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 74,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    toolbarButtonText: {
      color: colors.brand,
      fontSize: 14,
      fontWeight: "700",
      textAlign: "center",
    },
  });
}
