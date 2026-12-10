import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { SerializableValue } from "../model";
import type { InstalledMiniApp } from "../storage/database";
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

  const leaveTool = useCallback((action: () => void) => {
    void (async () => {
      await flushPendingSettingUpdates.current();
      action();
    })().catch(() => undefined);
  }, []);

  return (
    <ScreenScrollView
      contentContainerStyle={styles.content}
      keyboardAware
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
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
        initialScreen={initialScreen}
        {...(initialScreenInput === undefined ? {} : { initialScreenInput })}
        onBack={onBack}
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
