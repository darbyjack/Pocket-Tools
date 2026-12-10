export function shouldShowRunnerTitle(appName: string, pageTitle: string | null): boolean {
  return pageTitle === null || pageTitle.trim() !== appName.trim();
}
