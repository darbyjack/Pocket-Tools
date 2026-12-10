export function visibleActiveTimerAppIds(
  timerAppIds: readonly string[],
  installedAppIds: readonly string[],
): ReadonlySet<string> {
  const installed = new Set(installedAppIds);
  return new Set(timerAppIds.filter((appId) => installed.has(appId)));
}
