// Restrained motion tokens and pure helpers for host transitions.
//
// This module is intentionally free of react-native/react runtime imports so
// the pure logic stays testable under plain Node (see motion.test.ts), the
// same pattern as library-search.ts. React Native touchpoints live in
// use-reduce-motion.ts (AccessibilityInfo hook) while components own their
// Animated.Value instances and pass these durations/easings to
// Animated.timing with useNativeDriver.

export const MOTION_DURATIONS = {
  press: 120,
  standard: 160,
  expansion: 180,
  entrance: 200,
} as const;

export type MotionDurationToken = keyof typeof MOTION_DURATIONS;

/** Longest transition the host allows; motionDuration clamps to this. */
export const MOTION_MAX_DURATION_MS = 200;

/**
 * Resolves a transition duration honouring reduced-motion settings.
 * Reduced motion always resolves to 0 (no transform/opacity movement);
 * otherwise the base duration is clamped to the restrained 0-200ms range.
 * Non-finite or non-positive bases resolve to 0.
 */
export function motionDuration(baseMs: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  if (!Number.isFinite(baseMs) || baseMs <= 0) return 0;
  return Math.min(baseMs, MOTION_MAX_DURATION_MS);
}

/**
 * Starting progress for an entrance transition. Callers initialise their
 * Animated.Value with this so reduced-motion users never see the hidden
 * start state before the animation effect runs.
 */
export function entranceStartProgress(reduceMotion: boolean): number {
  return reduceMotion ? 1 : 0;
}

function clampProgress(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.min(1, Math.max(0, t));
}

export function easeOutCubic(t: number): number {
  const progress = clampProgress(t);
  return 1 - (1 - progress) ** 3;
}

export function easeInOutCubic(t: number): number {
  const progress = clampProgress(t);
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

export const MOTION_EASINGS = {
  out: easeOutCubic,
  inOut: easeInOutCubic,
} as const;
