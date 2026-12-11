import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { InstalledMiniApp } from "../storage/database";
import { triggerHaptic } from "../runtime/haptics.ts";
import { MiniAppIcon } from "./HostIcon";
import { libraryItemAccessibilityLabel } from "./library-item-accessibility.ts";
import { MOTION_DURATIONS, easeOutCubic, entranceStartProgress, motionDuration } from "./motion.ts";
import { StatusBadge } from "./StatusBadge";
import { ProductHeader } from "./ProductHeader";
import { ScreenScrollView } from "./ScreenScrollView";
import { filterLibraryApps, partitionLibraryApps } from "./library-search.ts";
import { useThemeStyles } from "./ThemeProvider";
import { useReduceMotion } from "./use-reduce-motion.ts";
import { radii, spacing, type ThemeColors } from "./theme";

export interface MiniAppLibraryProps {
  readonly apps: readonly InstalledMiniApp[];
  readonly activeTimerAppIds: ReadonlySet<string>;
  readonly onCreate: () => void;
  readonly onOpen: (app: InstalledMiniApp) => void;
  readonly onTogglePinned: (app: InstalledMiniApp, isPinned: boolean) => void;
  readonly onSettings: () => void;
}

export function MiniAppLibrary({
  apps,
  activeTimerAppIds,
  onCreate,
  onOpen,
  onTogglePinned,
  onSettings,
}: MiniAppLibraryProps) {
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const [query, setQuery] = useState("");
  const filteredApps = useMemo(() => filterLibraryApps(apps, query), [apps, query]);
  const groups = useMemo(() => partitionLibraryApps(filteredApps), [filteredApps]);

  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      <ProductHeader onSettings={onSettings} />

      <Pressable
        accessibilityRole="button"
        onPress={onCreate}
        style={({ pressed }) => [styles.addButton, pressed ? styles.addButtonPressed : null]}
      >
        <Text style={styles.addButtonText}>Add tool</Text>
      </Pressable>

      {apps.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No tools yet</Text>
          <Text style={styles.emptyText}>Add a tool or restore one from Settings.</Text>
        </View>
      ) : (
        <>
          <View style={styles.searchBox}>
            <TextInput
              accessibilityLabel="Search tools by name or description"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder="Search tools"
              placeholderTextColor={styles.searchPlaceholder.color}
              returnKeyType="search"
              style={styles.searchInput}
              value={query}
            />
            {query.length === 0 ? null : (
              <Pressable
                accessibilityLabel="Clear tool search"
                accessibilityRole="button"
                onPress={() => setQuery("")}
                style={styles.clearSearch}
              >
                <Text style={styles.clearSearchText}>Clear</Text>
              </Pressable>
            )}
          </View>
          {filteredApps.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No matching tools</Text>
              <Text style={styles.emptyText}>Try another name or description.</Text>
            </View>
          ) : (
            <View style={styles.sections}>
              {groups.pinned.length === 0 ? null : (
                <LibrarySection
                  activeTimerAppIds={activeTimerAppIds}
                  apps={groups.pinned}
                  onOpen={onOpen}
                  onTogglePinned={onTogglePinned}
                  reduceMotion={reduceMotion}
                  title="Pinned"
                />
              )}
              {groups.other.length === 0 ? null : (
                <LibrarySection
                  activeTimerAppIds={activeTimerAppIds}
                  apps={groups.other}
                  onOpen={onOpen}
                  onTogglePinned={onTogglePinned}
                  reduceMotion={reduceMotion}
                  title={groups.pinned.length > 0 ? "All tools" : undefined}
                />
              )}
            </View>
          )}
        </>
      )}
    </ScreenScrollView>
  );
}

function LibrarySection({
  activeTimerAppIds,
  apps,
  onOpen,
  onTogglePinned,
  reduceMotion,
  title,
}: {
  readonly activeTimerAppIds: ReadonlySet<string>;
  readonly apps: readonly InstalledMiniApp[];
  readonly onOpen: (app: InstalledMiniApp) => void;
  readonly onTogglePinned: (app: InstalledMiniApp, isPinned: boolean) => void;
  readonly reduceMotion: boolean;
  readonly title?: string | undefined;
}) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.section}>
      {title === undefined ? null : <Text style={styles.sectionTitle}>{title}</Text>}
      <View style={styles.list}>
        {apps.map((app) => (
          <LibraryCard
            app={app}
            hasActiveTimer={activeTimerAppIds.has(app.id)}
            key={app.id}
            onOpen={onOpen}
            onTogglePinned={onTogglePinned}
            reduceMotion={reduceMotion}
          />
        ))}
      </View>
    </View>
  );
}

function LibraryCard({
  app,
  hasActiveTimer,
  onOpen,
  onTogglePinned,
  reduceMotion,
}: {
  readonly app: InstalledMiniApp;
  readonly hasActiveTimer: boolean;
  readonly onOpen: (app: InstalledMiniApp) => void;
  readonly onTogglePinned: (app: InstalledMiniApp, isPinned: boolean) => void;
  readonly reduceMotion: boolean;
}) {
  const styles = useThemeStyles(createStyles);
  const progress = useRef(new Animated.Value(entranceStartProgress(reduceMotion))).current;

  // Cards fade/scale in on mount. This covers search filtering (newly
  // matching cards animate in while survivors stay put) and pin toggles
  // (the card remounts in its new section). Reduced motion rests at 1.
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      duration: motionDuration(MOTION_DURATIONS.press, reduceMotion),
      easing: easeOutCubic,
      toValue: 1,
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [progress, reduceMotion]);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          opacity: progress,
          transform: [
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.98, 1],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => onOpen(app)}
        accessibilityLabel={libraryItemAccessibilityLabel(
          app.name,
          app.description,
          hasActiveTimer,
        )}
        accessibilityHint="Opens this tool"
        style={({ pressed }) => [styles.cardMain, pressed ? styles.cardPressed : null]}
      >
        <MiniAppIcon icon={app.icon} />
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>{app.name}</Text>
          {app.description === undefined ? null : (
            <Text style={styles.cardDescription}>{app.description}</Text>
          )}
          {hasActiveTimer ? <StatusBadge label="Timer running" tone="positive" /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={app.isPinned ? `Unpin ${app.name}` : `Pin ${app.name}`}
        accessibilityState={{ selected: app.isPinned }}
        onPress={() => {
          triggerHaptic("pin");
          onTogglePinned(app, !app.isPinned);
        }}
        style={({ pressed }) => [styles.pinButton, pressed ? styles.cardPressed : null]}
      >
        <Text style={[styles.pinText, app.isPinned ? styles.pinTextActive : null]}>
          {app.isPinned ? "Pinned" : "Pin"}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      gap: spacing.compact,
      padding: spacing.screen,
      paddingBottom: 48,
    },
    addButton: {
      alignSelf: "stretch",
      alignItems: "center",
      backgroundColor: colors.brand,
      borderRadius: radii.button,
      justifyContent: "center",
      minHeight: 52,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    addButtonPressed: {
      backgroundColor: colors.brandPressed,
    },
    addButtonText: {
      color: colors.onBrand,
      fontSize: 16,
      fontWeight: "800",
    },
    emptyCard: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      gap: 6,
      padding: 28,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "800",
    },
    emptyText: {
      color: colors.textMuted,
      fontSize: 14,
      textAlign: "center",
    },
    list: {
      gap: spacing.compact,
    },
    card: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.compact,
      minHeight: 64,
      padding: 10,
    },
    cardMain: {
      alignItems: "center",
      borderRadius: radii.card,
      flex: 1,
      flexDirection: "row",
      gap: spacing.compact,
      minHeight: 48,
      minWidth: 0,
    },
    cardPressed: {
      backgroundColor: colors.surfaceMuted,
    },
    cardCopy: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "800",
    },
    cardDescription: {
      color: colors.textMuted,
      fontSize: 13,
      lineHeight: 18,
    },
    searchBox: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      flexDirection: "row",
      minHeight: 52,
      paddingHorizontal: spacing.control,
    },
    searchInput: {
      color: colors.text,
      flex: 1,
      fontSize: 16,
      minHeight: 48,
      minWidth: 0,
      paddingVertical: 8,
    },
    searchPlaceholder: {
      color: colors.textMuted,
    },
    clearSearch: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 8,
    },
    clearSearchText: {
      color: colors.brand,
      fontSize: 14,
      fontWeight: "700",
    },
    pinButton: {
      alignItems: "center",
      borderRadius: radii.pill,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 8,
    },
    pinText: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: "700",
    },
    pinTextActive: {
      color: colors.brand,
    },
    sections: {
      gap: spacing.section,
    },
    section: {
      gap: spacing.compact,
    },
    sectionTitle: {
      color: colors.textMuted,
      fontSize: 14,
      fontWeight: "800",
    },
  });
}
