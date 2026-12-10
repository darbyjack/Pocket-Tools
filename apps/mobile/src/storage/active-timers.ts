import { getDatabase } from "./database-connection.ts";
import { visibleActiveTimerAppIds } from "./active-timer-apps.ts";

export async function listActiveTimerAppIds(
  installedAppIds: readonly string[],
): Promise<ReadonlySet<string>> {
  const appIds = [...new Set(installedAppIds)];
  if (appIds.length === 0) return new Set();

  const database = await getDatabase();
  const placeholders = appIds.map(() => "?").join(", ");
  const rows = await database.getAllAsync<{ readonly app_id: string }>(
    `SELECT DISTINCT app_id FROM timers WHERE app_id IN (${placeholders})`,
    ...appIds,
  );
  return visibleActiveTimerAppIds(
    rows.map((row) => row.app_id),
    appIds,
  );
}
