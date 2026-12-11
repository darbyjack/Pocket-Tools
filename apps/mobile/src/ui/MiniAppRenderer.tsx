import { useCallback, useEffect, useRef, useState, type ElementRef, type RefObject } from "react";
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import type {
  ActionControl,
  PageNode,
  SerializableValue,
  SettingDefinition,
  TimerSnapshot,
} from "../model.ts";
import { formatDisplayValue, formatDuration } from "../runtime/display-format.ts";
import { collectLiveMetrics } from "../runtime/keyboard-results.ts";
import type { SettingChangeOptions } from "../runtime/setting-update-queue.ts";
import { metricValue, settingIsVisible, timerElapsedSeconds } from "../runtime/protocol.ts";
import {
  badgeAccessibilityLabel,
  badgeTone,
  type BadgeTone,
  type DormantRenderableNode,
} from "../runtime/sdk12-badge.ts";
import type { DormantIconActionControl } from "../runtime/sdk12-icons.ts";
import type { DormantNumberInputNode } from "../runtime/sdk12-number-input-model.ts";
import {
  progressAccessibilityText,
  progressClampedValue,
  progressFraction,
  progressMaximum,
  progressMinimum,
  progressVisualText,
} from "../runtime/sdk12-progress.ts";
import { HostIcon } from "./HostIcon.tsx";
import type { InlineResultsLayout, KeyboardResultItem } from "./keyboard-results-visibility.ts";
import { ListItemControl } from "./ListItemControl.tsx";
import { layoutTitleLines } from "./responsive-loading-title.ts";
import { SettingControl } from "./SettingControl.tsx";
import { summaryEntryFlexBasis } from "./summary-layout.ts";
import { useThemeStyles } from "./ThemeProvider.tsx";
import { typography, type ThemeColors } from "./theme.ts";

interface MiniAppRendererProps {
  readonly page: PageNode;
  readonly settings: Readonly<Record<string, SettingDefinition>>;
  readonly settingValues: Readonly<Record<string, SerializableValue>>;
  readonly timers: Readonly<Record<string, TimerSnapshot>>;
  /** Suppresses the inline results strip; the host docks it above the keyboard instead. */
  readonly hideKeyboardResultsStrip?: boolean;
  /**
   * Reports the layout of the container holding the first live metric so
   * the host can dock results only while that container is off-screen.
   * `null` means the page has no live metric. Omit to disable reporting.
   */
  readonly onInlineResultsLayout?: (layout: InlineResultsLayout | null) => void;
  readonly onAction: (action: string, input?: SerializableValue) => Promise<void>;
  readonly onNavigate: (screen: string, input?: SerializableValue) => Promise<void>;
  readonly onSettingChange: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
}

export function MiniAppRenderer({
  page,
  settings,
  settingValues,
  timers,
  hideKeyboardResultsStrip,
  onInlineResultsLayout,
  onAction,
  onNavigate,
  onSettingChange,
}: MiniAppRendererProps) {
  const styles = useThemeStyles(createStyles);
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const nowMilliseconds = useClock(Object.keys(timers).length > 0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Plan word-boundary breaks for the (30dp) page title so long titles wrap
  // whole-word at large font scales instead of being crushed by their flex
  // parent. The screen contributes 18dp padding per side in the runner
  // shell; if a future host is narrower the platform still re-wraps the
  // planned lines at word boundaries, and if it is wider the extra breaks
  // are merely conservative, never mid-word.
  const pageTitleLines = layoutTitleLines(page.title, {
    availableWidthDp: Math.max(windowWidth - 36, 120),
    fontSizeDp: 30,
    fontScale,
  }).join("\n");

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

  const liveMetrics = keyboardVisible ? collectLiveMetrics(page.children) : [];

  const inlineLayoutReporting = onInlineResultsLayout !== undefined;
  const allLiveMetrics = inlineLayoutReporting ? collectLiveMetrics(page.children) : [];
  const firstLiveMetric = allLiveMetrics[0];
  const lastLiveMetric = allLiveMetrics.at(-1);
  const pageRef = useRef<ElementRef<typeof View>>(null);
  const pageTopRef = useRef<number | undefined>(undefined);
  const firstMetricRef = useRef<ElementRef<typeof Text> | null>(null);
  const lastMetricRef = useRef<ElementRef<typeof Text> | null>(null);
  const measureInlineResults = useCallback(() => {
    if (onInlineResultsLayout === undefined) return;
    const pageNode = pageRef.current;
    const firstNode = firstMetricRef.current;
    if (pageNode === null || firstNode === null) return;
    firstNode.measureLayout(
      pageNode,
      (_x, y, _width, height) => {
        const finish = (bottomDp: number) => {
          const pageTop = pageTopRef.current;
          if (pageTop === undefined) return;
          onInlineResultsLayout({ topDp: pageTop + y, heightDp: Math.max(bottomDp - y, 0) });
        };
        const lastNode = lastMetricRef.current;
        if (lastNode === null || lastNode === firstNode) {
          finish(y + height);
          return;
        }
        lastNode.measureLayout(
          pageNode,
          (_lx, ly, _lw, lh) => finish(ly + lh),
          () => undefined,
        );
      },
      () => undefined,
    );
  }, [onInlineResultsLayout]);

  useEffect(() => {
    if (!inlineLayoutReporting) return;
    if (firstLiveMetric === undefined) {
      onInlineResultsLayout?.(null);
      return;
    }
    measureInlineResults();
  }, [
    firstLiveMetric,
    inlineLayoutReporting,
    keyboardVisible,
    lastLiveMetric,
    measureInlineResults,
    onInlineResultsLayout,
    page,
  ]);

  const probeRefs = inlineLayoutReporting
    ? {
        firstRef: firstMetricRef,
        lastRef: lastMetricRef,
        firstNode: firstLiveMetric,
        lastNode: lastLiveMetric,
      }
    : undefined;

  return (
    <View
      onLayout={(event) => {
        pageTopRef.current = event.nativeEvent.layout.y;
        measureInlineResults();
      }}
      ref={pageRef}
      style={[styles.page, keyboardVisible ? styles.pageKeyboardVisible : null]}
    >
      {liveMetrics.length === 0 || hideKeyboardResultsStrip === true ? null : (
        <KeyboardResultsStrip
          items={liveMetrics.map((metric) => ({
            formattedValue: formatDisplayValue(
              metricValue(metric, timers, nowMilliseconds),
              metric.format,
            ),
            label: metric.label,
          }))}
        />
      )}
      <Text accessibilityLabel={page.title} accessibilityRole="header" style={styles.pageTitle}>
        {pageTitleLines}
      </Text>
      {page.children.map((node, index) => (
        <NodeView
          key={`${node.type}-${index}`}
          node={node as DormantRenderableNode}
          settings={settings}
          settingValues={settingValues}
          timers={timers}
          nowMilliseconds={nowMilliseconds}
          onAction={onAction}
          onNavigate={onNavigate}
          onSettingChange={onSettingChange}
          compactFields={keyboardVisible}
          probeRefs={probeRefs}
        />
      ))}
    </View>
  );
}

export interface KeyboardResultsStripProps {
  readonly items: readonly KeyboardResultItem[];
  /** Caps the strip height; tiles scroll within the strip instead of covering the screen. */
  readonly maxHeightDp?: number;
}

export function KeyboardResultsStrip({ items, maxHeightDp }: KeyboardResultsStripProps) {
  const styles = useThemeStyles(createStyles);
  const tiles = items.map((item, index) => (
    <View
      key={`${item.label}-${index}`}
      accessibilityLabel={`${item.label}: ${item.formattedValue}`}
      accessibilityRole="text"
      style={styles.keyboardResult}
    >
      <Text style={styles.keyboardResultLabel}>{item.label}</Text>
      {/* Single-token values (money, counts) cannot wrap at word
          boundaries; cap font scaling so a large-scale value fits
          its tile instead of overflowing and clipping. */}
      <Text maxFontSizeMultiplier={1.6} style={[styles.keyboardResultValue, styles.tabularNumbers]}>
        {item.formattedValue}
      </Text>
    </View>
  ));

  if (maxHeightDp === undefined) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.keyboardResults}>
        {tiles}
      </View>
    );
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.keyboardResults, styles.keyboardResultsCapped]}
    >
      <ScrollView
        contentContainerStyle={styles.keyboardResultsScrollContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        style={{ maxHeight: maxHeightDp }}
      >
        {tiles}
      </ScrollView>
    </View>
  );
}

function useClock(active: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [active]);
  return now;
}

interface MetricProbeRefs {
  readonly firstRef: RefObject<ElementRef<typeof Text> | null>;
  readonly lastRef: RefObject<ElementRef<typeof Text> | null>;
  readonly firstNode: unknown;
  readonly lastNode: unknown;
}

interface NodeViewProps {
  readonly node: DormantRenderableNode;
  readonly probeRefs?: MetricProbeRefs | undefined;
  readonly settings: Readonly<Record<string, SettingDefinition>>;
  readonly settingValues: Readonly<Record<string, SerializableValue>>;
  readonly timers: Readonly<Record<string, TimerSnapshot>>;
  readonly nowMilliseconds: number;
  readonly onAction: (action: string, input?: SerializableValue) => Promise<void>;
  readonly onNavigate: (screen: string, input?: SerializableValue) => Promise<void>;
  readonly onSettingChange: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
  readonly compactFields: boolean;
}

function NodeView(props: NodeViewProps) {
  const styles = useThemeStyles(createStyles);
  const {
    node,
    settings,
    settingValues,
    timers,
    nowMilliseconds,
    onAction,
    onNavigate,
    onSettingChange,
    compactFields,
    probeRefs,
  } = props;

  const renderChildren = (
    children: readonly DormantRenderableNode[],
    childCompactFields = compactFields,
  ) =>
    children.map((child, index) => (
      <NodeView
        key={`${child.type}-${index}`}
        node={child}
        settings={settings}
        settingValues={settingValues}
        timers={timers}
        nowMilliseconds={nowMilliseconds}
        onAction={onAction}
        onNavigate={onNavigate}
        onSettingChange={onSettingChange}
        compactFields={childCompactFields}
        probeRefs={probeRefs}
      />
    ));

  const invokeAction = (control: ActionControl) => {
    if (control.disabled === true) return;
    const run = () => void onAction(control.action, control.input);
    if (control.confirmation === undefined) {
      run();
      return;
    }

    Alert.alert(
      control.confirmation.title,
      control.confirmation.message,
      [
        {
          text: control.confirmation.cancelLabel ?? "Cancel",
          style: "cancel",
        },
        {
          text: control.confirmation.confirmLabel ?? "Confirm",
          style: control.intent === "destructive" ? "destructive" : "default",
          onPress: run,
        },
      ],
      { cancelable: true },
    );
  };

  switch (node.type) {
    case "section":
      return (
        <View style={styles.card}>
          {node.title === undefined ? null : <Text style={styles.cardTitle}>{node.title}</Text>}
          {renderChildren(node.children)}
        </View>
      );
    case "row":
      return <View style={styles.row}>{renderChildren(node.children, true)}</View>;
    case "column":
      return <View style={styles.column}>{renderChildren(node.children)}</View>;
    case "heading":
      return (
        <Text
          accessibilityRole="header"
          style={
            node.level === 1
              ? styles.headingOne
              : node.level === 3
                ? styles.headingThree
                : styles.headingTwo
          }
        >
          {node.text}
        </Text>
      );
    case "text":
      return <Text style={styles.bodyText}>{node.text}</Text>;
    case "badge": {
      const tone = badgeTone(node);
      return (
        <View
          accessible
          accessibilityLabel={badgeAccessibilityLabel(node)}
          accessibilityRole="text"
          style={[styles.badge, badgeContainerStyle(tone, styles)]}
        >
          <Text style={[styles.badgeText, badgeTextStyle(tone, styles)]}>{node.text}</Text>
        </View>
      );
    }
    case "progress": {
      const minimum = progressMinimum(node);
      const maximum = progressMaximum(node);
      const current = progressClampedValue(node);
      const width = `${progressFraction(node) * 100}%` as `${number}%`;
      return (
        <View
          accessible
          accessibilityLabel={node.label ?? "Progress"}
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: minimum,
            max: maximum,
            now: current,
            text: progressAccessibilityText(node),
          }}
          style={styles.progress}
        >
          <View style={styles.progressHeader}>
            {node.label === undefined ? null : (
              <Text style={styles.progressLabel}>{node.label}</Text>
            )}
            <Text style={styles.progressValue}>{progressVisualText(node)}</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width }]} />
          </View>
        </View>
      );
    }
    case "metric": {
      const value = metricValue(node, timers, nowMilliseconds);
      const formattedValue = formatDisplayValue(value, node.format);
      return (
        <View
          accessible
          accessibilityLabel={`${node.label}: ${formattedValue}`}
          accessibilityRole="text"
          style={[styles.metric, node.emphasis === "prominent" ? styles.metricProminent : null]}
        >
          <Text style={styles.metricLabel}>{node.label}</Text>
          <Text
            maxFontSizeMultiplier={1.6}
            ref={
              probeRefs !== undefined && node === probeRefs.firstNode
                ? probeRefs.firstRef
                : probeRefs !== undefined && node === probeRefs.lastNode
                  ? probeRefs.lastRef
                  : undefined
            }
            style={[
              styles.metricValue,
              styles.tabularNumbers,
              node.emphasis === "prominent" ? styles.metricValueProminent : null,
            ]}
          >
            {formattedValue}
          </Text>
        </View>
      );
    }
    case "timer": {
      const timer = timers[node.timerId];
      const elapsed = timerElapsedSeconds(timer, nowMilliseconds);
      const timerText =
        timer === undefined ? (node.emptyValue ?? formatDuration(0)) : formatDuration(elapsed);
      return (
        <View
          accessible
          accessibilityLabel={timerText}
          accessibilityRole="text"
          style={styles.timerContainer}
        >
          <Text maxFontSizeMultiplier={1.3} style={styles.timer}>
            {timerText}
          </Text>
        </View>
      );
    }
    case "text-input":
    case "number-input":
    case "toggle":
    case "select":
    case "date-input":
    case "datetime-input":
    case "multi-select": {
      const definition = settings[node.setting];
      if (definition === undefined || !settingIsVisible(definition, settingValues)) {
        return null;
      }
      const numericNode =
        node.type === "number-input" ? (node as DormantNumberInputNode) : undefined;
      return (
        <SettingControl
          name={node.setting}
          definition={definition}
          value={settingValues[node.setting] ?? definition.default}
          {...(node.label === undefined ? {} : { label: node.label })}
          {...(node.type !== "text-input" || node.placeholder === undefined
            ? {}
            : { placeholder: node.placeholder })}
          {...(node.type !== "text-input" || node.multiline === undefined
            ? {}
            : { multiline: node.multiline })}
          {...(node.type !== "text-input" || node.minLines === undefined
            ? {}
            : { minLines: node.minLines })}
          {...(numericNode?.step === undefined ? {} : { step: numericNode.step })}
          {...(numericNode?.decimalPlaces === undefined
            ? {}
            : { decimalPlaces: numericNode.decimalPlaces })}
          compact={compactFields}
          onChange={onSettingChange}
        />
      );
    }
    case "button": {
      const iconButton = node as DormantIconActionControl;
      const tone =
        iconButton.tone ?? (iconButton.intent === "destructive" ? "destructive" : "primary");
      const destructive = tone === "destructive" || iconButton.intent === "destructive";
      const secondary = !destructive && tone === "secondary";
      const tertiary = !destructive && tone === "tertiary";
      const buttonLabel =
        iconButton.label.trim().length > 0 ? iconButton.label : (iconButton.icon ?? "Button");
      return (
        <Pressable
          accessibilityLabel={buttonLabel}
          accessibilityRole="button"
          accessibilityState={{
            disabled: iconButton.disabled === true,
            ...(iconButton.active === undefined ? {} : { selected: iconButton.active }),
          }}
          disabled={iconButton.disabled === true}
          onPress={() => invokeAction(iconButton)}
          style={[
            styles.primaryButton,
            secondary ? styles.secondaryActionButton : null,
            tertiary ? styles.tertiaryActionButton : null,
            destructive ? styles.destructiveButton : null,
            iconButton.active === true ? styles.activeAction : null,
            iconButton.disabled === true ? styles.disabledAction : null,
          ]}
        >
          <View style={styles.primaryButtonContent}>
            {iconButton.icon === undefined ? null : (
              <HostIcon
                name={iconButton.icon}
                tone={secondary || tertiary ? "default" : "inverse"}
              />
            )}
            <Text
              style={[
                styles.primaryButtonText,
                secondary ? styles.secondaryActionButtonText : null,
                tertiary ? styles.tertiaryActionButtonText : null,
              ]}
            >
              {iconButton.label}
            </Text>
          </View>
        </Pressable>
      );
    }
    case "navigation":
      return (
        <Pressable
          accessibilityLabel={node.label}
          accessibilityRole="button"
          onPress={() => void onNavigate(node.screen, node.input)}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>{node.label}</Text>
        </Pressable>
      );
    case "summary":
      return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{node.title}</Text>
          <View style={styles.summaryRow}>
            {node.values.map((entry) => {
              const formattedValue = formatDisplayValue(entry.value, entry.format);
              return (
                <View
                  accessible
                  accessibilityLabel={`${entry.label}: ${formattedValue}`}
                  accessibilityRole="text"
                  key={entry.label}
                  style={[
                    styles.summaryEntry,
                    { flexBasis: summaryEntryFlexBasis(node.values.length) },
                  ]}
                >
                  <Text style={styles.summaryLabel}>{entry.label}</Text>
                  <Text
                    maxFontSizeMultiplier={1.6}
                    style={[styles.summaryValue, styles.tabularNumbers]}
                  >
                    {formattedValue}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      );
    case "list":
      return (
        <View style={styles.card}>
          {node.title === undefined ? null : <Text style={styles.cardTitle}>{node.title}</Text>}
          {node.items.length === 0 && node.emptyState !== undefined ? (
            <NodeView {...props} node={node.emptyState} />
          ) : (
            node.items.map((item, index) => (
              <NodeView {...props} key={`${item.title}-${index}`} node={item} />
            ))
          )}
        </View>
      );
    case "list-item":
      return <ListItemControl node={node} onInvokeAction={invokeAction} />;
    case "empty-state":
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>{node.title}</Text>
          {node.description === undefined ? null : (
            <Text style={styles.emptyDescription}>{node.description}</Text>
          )}
        </View>
      );
    case "page":
      return null;
  }
}

function badgeContainerStyle(tone: BadgeTone, styles: ReturnType<typeof createStyles>) {
  switch (tone) {
    case "info":
      return styles.badgeInfo;
    case "success":
      return styles.badgeSuccess;
    case "warning":
      return styles.badgeWarning;
    case "danger":
      return styles.badgeDanger;
    case "neutral":
      return styles.badgeNeutral;
  }
}

function badgeTextStyle(tone: BadgeTone, styles: ReturnType<typeof createStyles>) {
  switch (tone) {
    case "info":
      return styles.badgeTextInfo;
    case "success":
      return styles.badgeTextSuccess;
    case "warning":
      return styles.badgeTextWarning;
    case "danger":
      return styles.badgeTextDanger;
    case "neutral":
      return styles.badgeTextNeutral;
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    page: {
      gap: 16,
    },
    pageKeyboardVisible: {
      gap: 10,
    },
    keyboardResults: {
      backgroundColor: colors.brandTint,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    keyboardResultsCapped: {
      flexDirection: "column",
    },
    keyboardResultsScrollContent: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    keyboardResult: {
      flexBasis: "42%",
      flexGrow: 1,
      gap: 2,
      minWidth: 96,
    },
    keyboardResultLabel: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: "600",
    },
    keyboardResultValue: {
      color: colors.brand,
      fontSize: 20,
      fontWeight: "800",
    },
    pageTitle: {
      color: colors.text,
      flexShrink: 1,
      fontSize: 30,
      fontWeight: "800",
      minWidth: 0,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      gap: 14,
      padding: 18,
    },
    cardTitle: {
      color: colors.text,
      flexShrink: 1,
      fontSize: 18,
      fontWeight: "700",
      minWidth: 0,
    },
    row: {
      alignItems: "stretch",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    column: {
      gap: 12,
    },
    headingOne: {
      color: colors.text,
      flexShrink: 1,
      fontSize: 28,
      fontWeight: "800",
      minWidth: 0,
    },
    headingTwo: {
      color: colors.text,
      flexShrink: 1,
      fontSize: 20,
      fontWeight: "700",
      minWidth: 0,
    },
    headingThree: {
      color: colors.textMuted,
      flexShrink: 1,
      fontSize: 17,
      fontWeight: "700",
      minWidth: 0,
    },
    bodyText: {
      color: colors.textMuted,
      fontSize: 16,
    },
    badge: {
      alignSelf: "flex-start",
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    badgeNeutral: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    badgeInfo: {
      backgroundColor: colors.infoBackground,
      borderColor: colors.infoBorder,
    },
    badgeSuccess: {
      backgroundColor: colors.successBackground,
      borderColor: colors.successBorder,
    },
    badgeWarning: {
      backgroundColor: colors.warningBackground,
      borderColor: colors.warningBorder,
    },
    badgeDanger: {
      backgroundColor: colors.dangerBackground,
      borderColor: colors.dangerBorder,
    },
    badgeText: {
      fontSize: 13,
      fontWeight: "700",
    },
    badgeTextNeutral: {
      color: colors.textMuted,
    },
    badgeTextInfo: {
      color: colors.info,
    },
    badgeTextSuccess: {
      color: colors.success,
    },
    badgeTextWarning: {
      color: colors.warning,
    },
    badgeTextDanger: {
      color: colors.danger,
    },
    progress: {
      gap: 7,
      minWidth: 160,
    },
    progressHeader: {
      alignItems: "baseline",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      justifyContent: "space-between",
    },
    progressLabel: {
      color: colors.textMuted,
      flexShrink: 1,
      fontSize: 14,
      fontWeight: "700",
      minWidth: 0,
    },
    progressValue: {
      color: colors.textSubtle,
      fontSize: 13,
      fontVariant: ["tabular-nums"],
      fontWeight: "700",
      marginLeft: "auto",
    },
    progressTrack: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 999,
      height: 10,
      overflow: "hidden",
    },
    progressFill: {
      backgroundColor: colors.info,
      borderRadius: 999,
      height: "100%",
    },
    timerContainer: {
      minWidth: 0,
    },
    timer: {
      color: colors.text,
      fontSize: typography.timer,
      fontVariant: ["tabular-nums"],
      fontWeight: "800",
      letterSpacing: 1,
      textAlign: "center",
    },
    metric: {
      alignItems: "center",
      flexGrow: 1,
      gap: 4,
    },
    metricProminent: {
      flexBasis: "100%",
      paddingVertical: 6,
    },
    metricLabel: {
      color: colors.textSubtle,
      fontSize: 14,
      fontWeight: "600",
    },
    metricValue: {
      color: colors.text,
      fontSize: typography.metric,
      fontWeight: "800",
    },
    metricValueProminent: {
      fontSize: typography.metricProminent,
    },
    tabularNumbers: {
      fontVariant: ["tabular-nums"],
    },
    primaryButton: {
      alignItems: "center",
      backgroundColor: colors.brand,
      borderRadius: 14,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    primaryButtonContent: {
      alignItems: "center",
      flexDirection: "row",
      gap: 7,
      justifyContent: "center",
      width: "100%",
    },
    destructiveButton: {
      backgroundColor: colors.danger,
    },
    secondaryActionButton: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
    },
    tertiaryActionButton: {
      backgroundColor: "transparent",
      borderColor: "transparent",
      borderWidth: 1,
    },
    secondaryActionButtonText: {
      color: colors.text,
    },
    tertiaryActionButtonText: {
      color: colors.brand,
    },
    activeAction: {
      borderColor: colors.accent,
      borderWidth: 2,
    },
    disabledAction: {
      opacity: 0.45,
    },
    primaryButtonText: {
      color: colors.onBrand,
      flex: 1,
      fontSize: 17,
      fontWeight: "700",
      minWidth: 0,
      textAlign: "center",
    },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: 14,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 48,
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    secondaryButtonText: {
      color: colors.text,
      fontSize: 17,
      fontWeight: "700",
    },
    summaryRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    summaryEntry: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: 12,
      flexGrow: 1,
      gap: 4,
      minWidth: 96,
      padding: 12,
    },
    summaryLabel: {
      color: colors.textSubtle,
      fontSize: 12,
      fontWeight: "600",
    },
    summaryValue: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "700",
    },
    emptyState: {
      alignItems: "center",
      gap: 5,
      paddingVertical: 16,
    },
    emptyTitle: {
      color: colors.textMuted,
      fontSize: 16,
      fontWeight: "700",
    },
    emptyDescription: {
      color: colors.textSubtle,
      fontSize: 14,
      textAlign: "center",
    },
  });
}
