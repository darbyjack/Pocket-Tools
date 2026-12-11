import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import legalNotices from "../generated/legal-notices.json";
import { useTheme, useThemeStyles } from "./ThemeProvider";
import { matchesLicenseSearch, parseLicenseNoticeSections } from "./license-notice-sections";
import { MOTION_DURATIONS, easeOutCubic, entranceStartProgress, motionDuration } from "./motion.ts";
import { useReduceMotion } from "./use-reduce-motion.ts";
import { radii, spacing, typography, type ThemeColors } from "./theme";

export interface OpenSourceLicensesProps {
  readonly onBack: () => void;
}

interface LicenseListEntry {
  readonly key: string;
  readonly title: string;
  readonly text: string;
}

export function OpenSourceLicenses({ onBack }: OpenSourceLicensesProps) {
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const reduceMotion = useReduceMotion();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const entries = useMemo<readonly LicenseListEntry[]>(
    () => [
      {
        key: "project-license",
        title: "Pocket Tools — Apache License 2.0",
        text: legalNotices.projectLicenseText,
      },
      ...legalNotices.dependencyPackages.map((item, index) => ({
        key: `package-${index}-${item.name}-${item.version}`,
        title: `${item.name} ${item.version}`,
        text: `License: ${item.license}\n\nFull license text and required attribution notices appear in the notice entries below.`,
      })),
      ...parseLicenseNoticeSections(legalNotices.thirdPartyNoticesText).map((section, index) => ({
        key: `notice-${index}-${section.title}`,
        title: section.title,
        text: section.text,
      })),
    ],
    [],
  );
  const filteredEntries = useMemo(
    () => entries.filter((entry) => matchesLicenseSearch(entry, query)),
    [entries, query],
  );

  const toggleEntry = (key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>
          Open-source licenses
        </Text>
      </View>

      <Text style={styles.introduction}>
        Pocket Tools is licensed under Apache License 2.0 and includes third-party software and
        visual assets under their respective licenses. Search package names, versions, license
        identifiers, or notice text.
      </Text>

      <TextInput
        accessibilityLabel="Search open-source licenses"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setQuery}
        placeholder="Search packages and notices"
        placeholderTextColor={theme.colors.textSubtle}
        returnKeyType="search"
        style={styles.searchInput}
        value={query}
      />

      <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
        {filteredEntries.length === 0
          ? "No matching licenses"
          : `${filteredEntries.length} license ${filteredEntries.length === 1 ? "entry" : "entries"}`}
      </Text>
    </View>
  );

  return (
    <FlatList
      data={filteredEntries}
      keyExtractor={(item) => item.key}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Pressable
          accessibilityRole="button"
          onPress={() => setQuery("")}
          style={styles.emptyState}
        >
          <Text style={styles.emptyStateText}>Clear search and show all licenses</Text>
        </Pressable>
      }
      renderItem={({ item }) => (
        <LicenseEntry
          isExpanded={expanded.has(item.key)}
          item={item}
          onToggle={() => toggleEntry(item.key)}
          reduceMotion={reduceMotion}
          styles={styles}
        />
      )}
    />
  );
}

function LicenseEntry({
  isExpanded,
  item,
  onToggle,
  reduceMotion,
  styles,
}: {
  readonly isExpanded: boolean;
  readonly item: LicenseListEntry;
  readonly onToggle: () => void;
  readonly reduceMotion: boolean;
  readonly styles: ReturnType<typeof createStyles>;
}) {
  const progress = useRef(new Animated.Value(entranceStartProgress(reduceMotion))).current;

  // Expansion fades/slides the license card in; collapsing unmounts it
  // immediately (no exit animation). Reduced motion rests at progress 1.
  useEffect(() => {
    if (!isExpanded) return;
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      duration: motionDuration(MOTION_DURATIONS.expansion, reduceMotion),
      easing: easeOutCubic,
      toValue: 1,
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [isExpanded, progress, reduceMotion]);

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        onPress={onToggle}
        style={styles.sectionToggle}
      >
        <View style={styles.sectionTitleGroup}>
          <Text style={styles.sectionTitle}>{item.title}</Text>
          <Text style={styles.sectionHint}>
            {isExpanded ? "Hide license text" : "View license text and attribution"}
          </Text>
        </View>
        <Text accessibilityLabel={isExpanded ? "Expanded" : "Collapsed"} style={styles.chevron}>
          {isExpanded ? "−" : "+"}
        </Text>
      </Pressable>
      {isExpanded ? (
        <Animated.View
          style={[
            styles.licenseCard,
            {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [6, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Text selectable style={styles.licenseText}>
            {item.text}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      gap: spacing.section,
      padding: spacing.screen,
      paddingBottom: 48,
    },
    header: {
      gap: spacing.section,
    },
    toolbar: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    backButton: {
      minWidth: 48,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      minHeight: 48,
      justifyContent: "center",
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
      minWidth: 170,
    },
    introduction: {
      color: colors.textMuted,
      fontSize: typography.body,
      lineHeight: 22,
    },
    searchInput: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.body,
      minHeight: 52,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    resultCount: {
      color: colors.textMuted,
      fontSize: typography.label,
      fontWeight: "600",
    },
    section: {
      gap: 8,
    },
    sectionToggle: {
      minWidth: 48,
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between",
      minHeight: 64,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    sectionTitleGroup: {
      flex: 1,
      gap: 4,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: typography.heading,
      fontWeight: "800",
    },
    sectionHint: {
      color: colors.textMuted,
      fontSize: typography.label,
    },
    chevron: {
      color: colors.brand,
      fontSize: 24,
      fontWeight: "700",
    },
    licenseCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      padding: 16,
    },
    licenseText: {
      color: colors.text,
      fontFamily: "monospace",
      fontSize: 12,
      lineHeight: 18,
    },
    emptyState: {
      minWidth: 48,
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 64,
      padding: 16,
    },
    emptyStateText: {
      color: colors.brand,
      fontSize: typography.label,
      fontWeight: "700",
    },
  });
}
