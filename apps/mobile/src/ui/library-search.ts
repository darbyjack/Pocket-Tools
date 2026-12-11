import type { InstalledMiniApp } from "../storage/database";

export function filterLibraryApps(
  apps: readonly InstalledMiniApp[],
  query: string,
): readonly InstalledMiniApp[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (normalizedQuery.length === 0) return apps;

  return apps.filter((app) => {
    const searchable = `${app.name}\n${app.description ?? ""}`.toLocaleLowerCase();
    return searchable.includes(normalizedQuery);
  });
}

export function partitionLibraryApps(apps: readonly InstalledMiniApp[]) {
  return {
    pinned: apps.filter((app) => app.isPinned),
    other: apps.filter((app) => !app.isPinned),
  };
}
