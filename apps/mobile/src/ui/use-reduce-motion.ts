import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * Live reduced-motion preference from the OS accessibility settings.
 *
 * Reads the initial value with AccessibilityInfo.isReduceMotionEnabled()
 * and subscribes to "reduceMotionChanged" so changes while the app is
 * running take effect immediately. Kept separate from motion.ts because it
 * needs react/react-native runtime imports, which would otherwise make the
 * pure motion helpers untestable under plain Node.
 */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!cancelled) setReduceMotion(enabled);
      })
      .catch(() => {
        if (!cancelled) setReduceMotion(false);
      });

    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      if (!cancelled) setReduceMotion(enabled === true);
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
