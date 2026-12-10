import { runSerializedWrite } from "../storage/database-transaction-queue.ts";

export type AppearanceMode = "system" | "light" | "dark";

export interface AppearancePreferenceDatabase {
  getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null>;
  runAsync(sql: string, ...params: unknown[]): Promise<unknown>;
}

const APPEARANCE_KEY = "host.appearance-mode.v1";

export function parseAppearanceMode(value: unknown): AppearanceMode {
  return value === "light" || value === "dark" ? value : "system";
}

export async function readAppearanceMode(
  database: AppearancePreferenceDatabase,
): Promise<AppearanceMode> {
  const row = await database.getFirstAsync<{ readonly value: string }>(
    "SELECT value FROM app_metadata WHERE key = ?",
    APPEARANCE_KEY,
  );
  return parseAppearanceMode(row?.value);
}

export async function writeAppearanceMode(
  database: AppearancePreferenceDatabase,
  mode: AppearanceMode,
): Promise<void> {
  await runSerializedWrite(() =>
    database.runAsync(
      `INSERT INTO app_metadata (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      APPEARANCE_KEY,
      mode,
    ),
  );
}
