export function libraryItemAccessibilityLabel(
  name: string,
  description: string | undefined,
  hasActiveTimer: boolean,
): string {
  const descriptionText = description?.trim();
  const parts = [name.trim()];
  if (descriptionText !== undefined && descriptionText.length > 0) parts.push(descriptionText);
  if (hasActiveTimer) parts.push("timer running");
  return `${parts.join(", ")}. Open tool.`;
}
