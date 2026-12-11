import { getDatabase } from "../storage/database-connection.ts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Appearance, useColorScheme } from "react-native";

import {
  readAppearanceMode,
  writeAppearanceMode,
  type AppearanceMode,
} from "./appearance-preference.ts";
import { palettes, type ColorScheme, type ThemeColors } from "./theme.ts";

export interface ThemeContextValue {
  readonly mode: AppearanceMode;
  readonly colorScheme: ColorScheme;
  readonly colors: ThemeColors;
  readonly ready: boolean;
  readonly error: string | null;
  readonly setMode: (mode: AppearanceMode) => Promise<boolean>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const systemScheme = useColorScheme() ?? "light";
  const [mode, setModeState] = useState<AppearanceMode>("system");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getDatabase()
      .then(readAppearanceMode)
      .then((savedMode) => {
        if (!cancelled) setModeState(savedMode);
      })
      .catch((caught: unknown) => {
        console.warn("Appearance preference could not be read.", caught);
        if (!cancelled) setError(errorMessage(caught));
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    Appearance.setColorScheme(mode === "system" ? "unspecified" : mode);
  }, [mode]);

  const setMode = useCallback(async (nextMode: AppearanceMode) => {
    setError(null);
    try {
      await writeAppearanceMode(await getDatabase(), nextMode);
      setModeState(nextMode);
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    }
  }, []);

  const colorScheme = mode === "system" ? systemScheme : mode;
  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colorScheme,
      colors: palettes[colorScheme],
      ready,
      error,
      setMode,
    }),
    [colorScheme, error, mode, ready, setMode],
  );

  // Until the persisted mode settles, the resolved palette is the system
  // scheme; rendering children now would flash the wrong palette on
  // cold start when the persisted preference differs from the system.
  if (!ready) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (value === null) {
    throw new Error("THEME_PROVIDER_MISSING: Wrap the host UI in <ThemeProvider>.");
  }
  return value;
}

export function useThemeStyles<T>(createStyles: (colors: ThemeColors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => createStyles(colors), [colors, createStyles]);
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
}
