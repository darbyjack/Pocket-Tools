// Tactile feedback mapping built on the react-native Vibration API.
//
// The pattern mapping is pure and testable without a React Native runtime
// (see haptics.test.ts). triggerHaptic resolves react-native's Vibration
// lazily inside a try/catch so importing this module never crashes outside
// the app shell and a missing/throwing Vibration implementation degrades
// to a silent no-op returning false.
//
// Wiring status: "pin" and "destructiveConfirm" are wired in the host UI.
// "stepper", "selection", and timer events are exported here for the
// integration step to call from SettingControl.tsx steppers/selectors and
// the timer lifecycle (storage/database.ts timer-start/timer-stop).

export type HapticEvent =
  | "stepper"
  | "timerStart"
  | "timerComplete"
  | "timerCancel"
  | "pin"
  | "destructiveConfirm"
  | "selection";

/**
 * Vibration patterns in react-native's [delay, on, off, on, ...] form.
 * Every pulse and every total pattern stays at or under 100ms so feedback
 * remains a short, restrained tick rather than a sustained buzz.
 */
const HAPTIC_PATTERNS: Readonly<Record<HapticEvent, readonly number[]>> = {
  stepper: [0, 12],
  selection: [0, 10],
  pin: [0, 18],
  timerStart: [0, 25],
  timerCancel: [0, 20, 30, 20],
  timerComplete: [0, 35, 25, 35],
  destructiveConfirm: [0, 60],
} as const;

export function hapticPatternFor(event: HapticEvent): readonly number[] {
  return HAPTIC_PATTERNS[event] ?? [];
}

export type HapticVibrate = (pattern: readonly number[]) => void;

interface VibrationLike {
  readonly vibrate: (pattern: number | number[]) => void;
}

let cachedVibrate: HapticVibrate | null | undefined;

function defaultVibrate(pattern: readonly number[]): void {
  if (cachedVibrate === undefined) {
    try {
      const reactNative = require("react-native") as {
        readonly Vibration?: VibrationLike;
      };
      const vibration = reactNative.Vibration;
      cachedVibrate =
        vibration === undefined
          ? null
          : (nextPattern) => {
              vibration.vibrate([...nextPattern]);
            };
    } catch {
      cachedVibrate = null;
    }
  }
  if (cachedVibrate === null) {
    throw new Error("Vibration unavailable");
  }
  cachedVibrate(pattern);
}

/**
 * Plays the pattern mapped to `event`. Returns true when a vibrate call
 * completed without throwing; returns false for empty patterns and when
 * Vibration is unavailable or throws. `vibrate` is injectable for tests;
 * production callers use the default react-native Vibration binding.
 */
export function triggerHaptic(
  event: HapticEvent,
  vibrate: HapticVibrate = defaultVibrate,
): boolean {
  const pattern = hapticPatternFor(event);
  if (pattern.length === 0) return false;
  try {
    vibrate(pattern);
    return true;
  } catch {
    return false;
  }
}
