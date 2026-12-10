export type NotificationStatusTone = "positive" | "warning" | "negative" | "neutral";

export const NOTIFICATION_STATUS_PALETTE = {
  positive: { background: "#e8f5ec", text: "#116329" },
  warning: { background: "#fff4cc", text: "#794d00" },
  negative: { background: "#fde9e7", text: "#8a1c13" },
  neutral: { background: "#eaecf0", text: "#344054" },
} as const satisfies Record<NotificationStatusTone, { background: string; text: string }>;

export function statusBadgePalette(colors: {
  readonly successBackground: string;
  readonly success: string;
  readonly warningBackground: string;
  readonly warning: string;
  readonly dangerBackground: string;
  readonly danger: string;
  readonly surfaceMuted: string;
  readonly textMuted: string;
}) {
  return {
    positive: { background: colors.successBackground, text: colors.success },
    warning: { background: colors.warningBackground, text: colors.warning },
    negative: { background: colors.dangerBackground, text: colors.danger },
    neutral: { background: colors.surfaceMuted, text: colors.textMuted },
  } as const satisfies Record<NotificationStatusTone, { background: string; text: string }>;
}

export function contrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function relativeLuminance(color: string): number {
  const match = /^#([\da-f]{6})$/iu.exec(color);
  if (match === null) throw new Error(`Expected a six-digit hex color: ${color}`);
  const channels = [0, 2, 4].map((offset) =>
    Number.parseInt(match[1]!.slice(offset, offset + 2), 16),
  );
  const linear = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}
