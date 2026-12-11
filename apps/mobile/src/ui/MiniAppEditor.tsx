import { useCallback, useEffect, useRef, useState, type ElementRef } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

import { assertFirstRenderAgainstRetainedState } from "../installer/first-render";
import { NEW_MINI_APP_TEMPLATE } from "../installer/template";
import {
  assertCandidateIdentity,
  createPreviewStorageId,
  isCurrentSourceApproved,
} from "../installer/workflow";
import type { MiniAppInspection } from "../model";
import { formatMiniAppError, inspectMiniApp } from "../runtime/quickjs";
import {
  clearAppData,
  installMiniApp,
  preparePreviewStorage,
  updateInstalledMiniApp,
  type InstalledMiniApp,
} from "../storage/database";
import { ErrorNotice } from "./ErrorNotice";
import { MiniAppRuntimePanel } from "./MiniAppRuntimePanel";
import { miniAppSourceLine, sourceLineStart, tokenizeSourceLine } from "./source-highlighting";
import { useTheme, useThemeStyles } from "./ThemeProvider";
import { radii, spacing, type ThemeColors } from "./theme";

export type MiniAppEditorMode = "create" | "duplicate" | "edit";

export interface MiniAppEditorProps {
  readonly installed: InstalledMiniApp | null;
  readonly mode: MiniAppEditorMode;
  readonly onCancel: () => void;
  readonly onSaved: (app: InstalledMiniApp) => void;
}

interface CandidateInspection {
  readonly inspection: MiniAppInspection;
  readonly source: string;
}

interface PreviewSession extends CandidateInspection {
  readonly storageId: string;
}

export function MiniAppEditor({ installed, mode, onCancel, onSaved }: MiniAppEditorProps) {
  const { fontScale } = useWindowDimensions();
  const theme = useTheme();
  const styles = useThemeStyles(createStyles);
  const [source, setSource] = useState(installed?.activeSource ?? NEW_MINI_APP_TEMPLATE);
  const [wrapLines, setWrapLines] = useState(true);
  const [editorWidth, setEditorWidth] = useState(0);
  const [editorScroll, setEditorScroll] = useState({ x: 0, y: 0 });
  const [candidate, setCandidate] = useState<CandidateInspection | null>(null);
  const [preview, setPreview] = useState<PreviewSession | null>(null);
  const [previewReadySource, setPreviewReadySource] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<ElementRef<typeof TextInput>>(null);
  const [errorLine, setErrorLine] = useState<number | null>(null);

  useEffect(
    () => () => {
      if (preview !== null) void clearAppData(preview.storageId);
    },
    [preview],
  );

  const validateCandidate = useCallback(
    async (currentSource: string): Promise<MiniAppInspection> => {
      const inspection = await inspectMiniApp(currentSource);
      assertCandidateIdentity(mode, installed?.id ?? null, inspection.manifest.id);
      return inspection;
    },
    [installed, mode],
  );

  const invalidateSource = useCallback(
    (nextSource: string) => {
      const previousPreview = preview;
      setSource(nextSource);
      setCandidate(null);
      setPreview(null);
      setPreviewReadySource(null);
      setPreviewError(null);
      setMessage(null);
      setError(null);
      setErrorLine(null);
      if (previousPreview !== null) {
        void clearAppData(previousPreview.storageId);
      }
    },
    [preview],
  );

  const handleValidate = useCallback(async () => {
    setBusy(true);
    setError(null);
    setErrorLine(null);
    setMessage(null);
    try {
      const inspection = await validateCandidate(source);
      setCandidate({ inspection, source });
      setMessage("Script checked. Preview it before saving.");
    } catch (caught) {
      setCandidate(null);
      const message = formatMiniAppError(caught);
      setError(message);
      setErrorLine(miniAppSourceLine(message));
    } finally {
      setBusy(false);
    }
  }, [source, validateCandidate]);

  const handlePreview = useCallback(async () => {
    setBusy(true);
    setError(null);
    setErrorLine(null);
    setMessage(null);
    setPreviewError(null);
    setPreviewReadySource(null);

    const previousPreview = preview;
    try {
      const inspection = await validateCandidate(source);
      const storageId = createPreviewStorageId();
      await preparePreviewStorage(inspection.manifest.id, storageId);
      if (previousPreview !== null) {
        await clearAppData(previousPreview.storageId);
      }
      const nextPreview = { inspection, source, storageId };
      setCandidate({ inspection, source });
      setPreview(nextPreview);
      setMessage("Preview opened below.");
    } catch (caught) {
      setPreview(null);
      setCandidate(null);
      const message = formatMiniAppError(caught);
      setError(message);
      setErrorLine(miniAppSourceLine(message));
    } finally {
      setBusy(false);
    }
  }, [preview, source, validateCandidate]);

  const handlePreviewReady = useCallback(
    (inspection: MiniAppInspection) => {
      if (preview !== null && inspection.manifest.id === preview.inspection.manifest.id) {
        setPreviewError(null);
        setPreviewReadySource(preview.source);
      }
    },
    [preview],
  );

  const handlePreviewError = useCallback((runtimeError: string) => {
    setPreviewReadySource(null);
    setPreviewError(runtimeError);
  }, []);

  const handleSave = useCallback(async () => {
    if (
      !isCurrentSourceApproved(source, candidate?.source ?? null, previewReadySource) ||
      candidate === null
    ) {
      setError("INSTALLATION_FAILED: Preview the current script successfully before saving it.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await assertFirstRenderAgainstRetainedState(source, candidate.inspection);
      const saved =
        mode === "edit" && installed !== null
          ? await updateInstalledMiniApp(installed.id, candidate.inspection, source)
          : await installMiniApp(candidate.inspection, source);
      if (preview !== null) await clearAppData(preview.storageId);
      onSaved(saved);
    } catch (caught) {
      const message = formatMiniAppError(caught);
      setError(message);
      setErrorLine(miniAppSourceLine(message));
    } finally {
      setBusy(false);
    }
  }, [candidate, installed, mode, onSaved, preview, previewReadySource, source]);

  const saveLabel = mode === "edit" ? "Update tool" : "Install tool";
  const title =
    mode === "edit"
      ? `Edit ${installed?.name ?? "tool"}`
      : mode === "duplicate"
        ? `Duplicate ${installed?.name ?? "tool"}`
        : "Add tool";
  const canSave =
    !busy && isCurrentSourceApproved(source, candidate?.source ?? null, previewReadySource);
  const longestLine = Math.max(1, ...source.split(/\r?\n/u).map((line) => [...line].length));
  const sourceLines = source.split(/\r?\n/u);
  const lineNumberGutterWidth = Math.max(
    42,
    18 + String(sourceLines.length).length * 8 * fontScale,
  );
  const codeViewportWidth = Math.max(1, editorWidth - lineNumberGutterWidth);
  const unwrappedWidth = Math.max(
    codeViewportWidth,
    Math.ceil(longestLine * 13 * fontScale * 0.62 + 28 * fontScale),
  );

  const jumpToErrorLine = () => {
    if (errorLine === null) return;
    const offset = sourceLineStart(source, errorLine);
    if (offset === null) return;
    inputRef.current?.focus();
    requestAnimationFrame(() =>
      inputRef.current?.setNativeProps({ selection: { start: offset, end: offset } }),
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel editing"
            onPress={onCancel}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </Pressable>
          <Text style={styles.title}>{title}</Text>
        </View>

        {mode === "duplicate" ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>Change the tool ID before previewing.</Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Wrap code lines"
          accessibilityState={{ checked: wrapLines }}
          onPress={() => setWrapLines((current) => !current)}
          style={styles.wrapToggle}
        >
          <Text style={styles.wrapToggleText}>
            {wrapLines ? "Wrap lines" : "Scroll long lines"}
          </Text>
          <Text style={styles.wrapToggleHint}>
            {wrapLines ? "Turn off to scroll horizontally." : "Turn on to wrap long lines."}
          </Text>
        </Pressable>

        <View
          onLayout={(event) => setEditorWidth(event.nativeEvent.layout.width)}
          style={styles.editorViewport}
        >
          <View
            accessible={false}
            style={[styles.lineNumberGutter, { width: lineNumberGutterWidth }]}
          >
            <Text
              accessible={false}
              allowFontScaling={false}
              style={[
                styles.lineNumbers,
                { fontSize: 13 * fontScale, lineHeight: 19 * fontScale },
                { transform: [{ translateY: -editorScroll.y }] },
              ]}
            >
              {sourceLines.map((_, index) => `${index + 1}\n`).join("")}
            </Text>
          </View>
          <View style={styles.editorCodeViewport}>
            <ScrollView
              horizontal={!wrapLines}
              keyboardShouldPersistTaps="always"
              nestedScrollEnabled
              showsHorizontalScrollIndicator={!wrapLines}
            >
              <View
                style={[
                  styles.editorCodeCanvas,
                  { width: wrapLines ? codeViewportWidth : unwrappedWidth },
                ]}
              >
                <Text
                  accessible={false}
                  allowFontScaling={false}
                  pointerEvents="none"
                  style={[
                    styles.highlightedSource,
                    {
                      fontSize: 13 * fontScale,
                      lineHeight: 19 * fontScale,
                      left: 14 * fontScale,
                      right: 14 * fontScale,
                      top: 14 * fontScale,
                      transform: [{ translateY: -editorScroll.y }],
                    },
                  ]}
                >
                  {sourceLines.map((line, index) => (
                    <Text key={index}>
                      {tokenizeSourceLine(line).map((token, tokenIndex) => (
                        <Text key={tokenIndex} style={highlightStyle(token.kind, styles)}>
                          {token.text}
                        </Text>
                      ))}
                      {index < sourceLines.length - 1 ? "\n" : ""}
                    </Text>
                  ))}
                </Text>
                <TextInput
                  ref={inputRef}
                  accessibilityLabel="Mini-app JavaScript source code"
                  accessibilityHint="Edit the script. Check, preview, and save actions stay available above the keyboard."
                  allowFontScaling={false}
                  autoCapitalize="none"
                  autoCorrect={false}
                  multiline
                  onChangeText={invalidateSource}
                  onScroll={(event) => setEditorScroll(event.nativeEvent.contentOffset)}
                  placeholder="Paste a Pocket Tools script"
                  placeholderTextColor={theme.colors.textSubtle}
                  selectionColor={theme.colors.accent}
                  spellCheck={false}
                  style={[
                    styles.editor,
                    {
                      fontSize: 13 * fontScale,
                      lineHeight: 19 * fontScale,
                      opacity: 0,
                      padding: 14 * fontScale,
                      width: wrapLines ? codeViewportWidth : unwrappedWidth,
                    },
                  ]}
                  textAlignVertical="top"
                  textBreakStrategy="simple"
                  value={source}
                />
              </View>
            </ScrollView>
          </View>
        </View>

        {message === null ? null : (
          <View style={styles.successCard}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        )}

        {error === null ? null : (
          <View style={styles.errorGroup}>
            {errorLine === null ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Go to source line ${errorLine}`}
                onPress={jumpToErrorLine}
                style={styles.errorLineButton}
              >
                <Text style={styles.errorLineButtonText}>Go to line {errorLine}</Text>
              </Pressable>
            )}
            <ErrorNotice
              detail={error}
              message="Check the script and try again."
              title="This script isn’t ready"
            />
          </View>
        )}

        {preview === null ? null : (
          <View style={styles.previewCard}>
            <View style={styles.previewHeading}>
              <Text style={styles.previewTitle}>Preview</Text>
              <Text style={styles.previewStatus}>
                {previewReadySource === preview.source
                  ? "Ready"
                  : previewError === null
                    ? "Opening…"
                    : "Needs attention"}
              </Text>
            </View>
            <MiniAppRuntimePanel
              onError={handlePreviewError}
              onReady={handlePreviewReady}
              source={preview.source}
              storageId={preview.storageId}
            />
          </View>
        )}
      </ScrollView>

      <View style={styles.stickyToolbar}>
        <View style={styles.buttonRow}>
          <EditorButton
            disabled={busy}
            label={busy ? "Working…" : "Check"}
            onPress={handleValidate}
          />
          <EditorButton disabled={busy} label="Preview" onPress={handlePreview} />
          <EditorButton disabled={!canSave} label={saveLabel} onPress={handleSave} primary />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function EditorButton({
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
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.editorButton,
        primary ? styles.editorButtonPrimary : null,
        disabled ? styles.editorButtonDisabled : null,
        pressed && !disabled ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.editorButtonText, primary ? styles.editorButtonPrimaryText : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

function highlightStyle(
  kind: "plain" | "keyword" | "string" | "comment" | "number",
  styles: ReturnType<typeof createStyles>,
) {
  switch (kind) {
    case "keyword":
      return styles.highlightKeyword;
    case "string":
      return styles.highlightString;
    case "comment":
      return styles.highlightComment;
    case "number":
      return styles.highlightNumber;
    default:
      return styles.highlightPlain;
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: {
      gap: 16,
      padding: spacing.screen,
      paddingBottom: 16,
    },
    screen: {
      flex: 1,
    },
    toolbar: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    title: {
      color: colors.text,
      flex: 1,
      fontSize: 22,
      fontWeight: "800",
      minWidth: 120,
    },
    secondaryButton: {
      minWidth: 48,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 13,
      paddingVertical: 9,
    },
    secondaryButtonText: {
      color: colors.brand,
      fontSize: 14,
      fontWeight: "700",
    },
    notice: {
      backgroundColor: colors.warningBackground,
      borderColor: colors.warningBorder,
      borderRadius: radii.button,
      borderWidth: 1,
      padding: 13,
    },
    noticeText: {
      color: colors.warning,
      fontSize: 13,
    },
    editor: {
      backgroundColor: "transparent",
      borderWidth: 0,
      color: "rgba(0, 0, 0, 0)",
      fontFamily: "monospace",
      fontSize: 13,
      lineHeight: 19,
      minHeight: 420,
      padding: 14,
    },
    editorViewport: {
      alignSelf: "stretch",
      flexDirection: "row",
      minHeight: 420,
    },
    lineNumberGutter: {
      backgroundColor: colors.codeBackground,
      borderColor: colors.border,
      borderBottomLeftRadius: radii.card,
      borderTopLeftRadius: radii.card,
      borderWidth: 1,
      borderRightWidth: 0,
      minHeight: 420,
      overflow: "hidden",
      paddingTop: 14,
      width: 42,
    },
    lineNumbers: {
      color: colors.textSubtle,
      fontFamily: "monospace",
      fontSize: 13,
      lineHeight: 19,
      textAlign: "right",
    },
    editorCodeViewport: {
      flex: 1,
      minHeight: 420,
      overflow: "hidden",
    },
    editorCodeCanvas: {
      backgroundColor: colors.codeBackground,
      borderColor: colors.border,
      borderBottomRightRadius: radii.card,
      borderTopRightRadius: radii.card,
      borderWidth: 1,
      minHeight: 420,
      position: "relative",
    },
    highlightedSource: {
      color: colors.codeText,
      fontFamily: "monospace",
      fontSize: 13,
      left: 14,
      lineHeight: 19,
      position: "absolute",
      right: 14,
      top: 14,
    },
    highlightPlain: {
      color: colors.codeText,
    },
    highlightKeyword: {
      color: colors.accent,
      fontWeight: "700",
    },
    highlightString: {
      color: colors.success,
    },
    highlightComment: {
      color: colors.textSubtle,
      fontStyle: "italic",
    },
    highlightNumber: {
      color: colors.warning,
    },
    errorGroup: {
      gap: 6,
    },
    errorLineButton: {
      minWidth: 48,
      alignSelf: "flex-start",
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: 12,
    },
    errorLineButtonText: {
      color: colors.danger,
      fontSize: 14,
      fontWeight: "700",
      textDecorationLine: "underline",
    },
    wrapToggle: {
      minWidth: 48,
      alignItems: "center",
      alignSelf: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between",
      minHeight: 48,
      paddingVertical: 6,
    },
    wrapToggleText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
    },
    wrapToggleHint: {
      color: colors.textMuted,
      fontSize: 13,
    },
    stickyToolbar: {
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: spacing.screen,
      paddingTop: 10,
      paddingBottom: 8,
    },
    buttonRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
    },
    editorButton: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 92,
      paddingHorizontal: 8,
      paddingVertical: 9,
    },
    editorButtonPrimary: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
    },
    editorButtonDisabled: {
      opacity: 0.45,
    },
    editorButtonText: {
      color: colors.brand,
      fontSize: 14,
      fontWeight: "700",
    },
    editorButtonPrimaryText: {
      color: colors.onBrand,
    },
    pressed: {
      opacity: 0.72,
    },
    successCard: {
      backgroundColor: colors.successBackground,
      borderColor: colors.successBorder,
      borderRadius: radii.button,
      borderWidth: 1,
      padding: 13,
    },
    successText: {
      color: colors.success,
      fontSize: 13,
    },
    previewCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      gap: 14,
      padding: 14,
    },
    previewHeading: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
      justifyContent: "space-between",
    },
    previewTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: "800",
    },
    previewStatus: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: "700",
    },
  });
}
