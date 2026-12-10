import type { SerializableValue } from "../model.ts";

export interface ScreenLocation {
  readonly screen: string;
  readonly input: SerializableValue | undefined;
}

export interface ScreenHistoryStep {
  readonly history: readonly ScreenLocation[];
  readonly location: ScreenLocation;
}

export function appendScreenHistory(
  history: readonly ScreenLocation[],
  current: ScreenLocation,
): readonly ScreenLocation[] {
  return [...history, current];
}

export function popScreenHistory(history: readonly ScreenLocation[]): ScreenHistoryStep | null {
  if (history.length === 0) return null;
  return {
    history: history.slice(0, -1),
    location: history[history.length - 1]!,
  };
}
