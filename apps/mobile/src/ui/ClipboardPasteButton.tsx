import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import * as Clipboard from "expo-clipboard";

import { useThemeStyles } from "./ThemeProvider.tsx";
import { radii, type ThemeColors } from "./theme.ts";

export function ClipboardPasteButton({
  onPaste,
  onError,
}: {
  readonly onPaste: (text: string) => void;
  readonly onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const styles = useThemeStyles(createStyles);

  const paste = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const text = await Clipboard.getStringAsync();
      if (text.trim().length === 0) {
        onError("Clipboard is empty. Copy a backup before pasting.");
      } else {
        onPaste(text);
      }
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Paste backup from clipboard"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={() => void paste()}
      style={({ pressed }) => [styles.button, pressed && !busy ? styles.pressed : null]}
    >
      <Text style={styles.text}>{busy ? "Reading clipboard…" : "Paste from clipboard"}</Text>
    </Pressable>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    button: {
      minWidth: 48,
      alignSelf: "flex-start",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.button,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    text: {
      color: colors.brand,
      fontSize: 14,
      fontWeight: "700",
    },
    pressed: {
      opacity: 0.72,
    },
  });
}
