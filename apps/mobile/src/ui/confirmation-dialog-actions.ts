export type ConfirmationDialogIntent = "cancel" | "primary" | "destructive";

export interface ConfirmationDialogAction {
  readonly label: string;
  readonly intent: ConfirmationDialogIntent;
  readonly onPress: () => void;
}

export interface ConfirmationDialogConfig {
  readonly title: string;
  readonly message: string;
  readonly actions: readonly ConfirmationDialogAction[];
}

export function removeToolConfirmation(
  name: string,
  onKeepData: () => void,
  onRemoveDataToo: () => void,
): ConfirmationDialogConfig {
  return {
    title: `Remove ${name}?`,
    message: "Keep its saved data for a later reinstall?",
    actions: [
      { label: "Cancel", intent: "cancel", onPress: () => {} },
      { label: "Keep data", intent: "primary", onPress: onKeepData },
      { label: "Remove data too", intent: "destructive", onPress: onRemoveDataToo },
    ],
  };
}

export function rollbackToolConfirmation(
  name: string,
  onRollback: () => void,
): ConfirmationDialogConfig {
  return {
    title: `Roll back ${name}?`,
    message: "This restores the previous script version.",
    actions: [
      { label: "Cancel", intent: "cancel", onPress: () => {} },
      { label: "Roll back", intent: "primary", onPress: onRollback },
    ],
  };
}
