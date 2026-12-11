import type { ReactElement, ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type ScrollViewProps,
} from "react-native";

export interface ScreenScrollViewProps extends ScrollViewProps {
  readonly keyboardAware?: boolean;
  /**
   * Rendered after the scroll view, inside the KeyboardAvoidingView when
   * keyboardAware, so it stays docked directly above the soft keyboard
   * instead of scrolling away with the content. Accessibility traversal
   * follows tree order, so the footer is reached after all scroll content.
   */
  readonly footer?: ReactNode;
}

export function ScreenScrollView({
  footer,
  keyboardAware = false,
  style,
  ...props
}: ScreenScrollViewProps): ReactElement {
  const scrollView = (
    <ScrollView
      {...props}
      keyboardDismissMode={props.keyboardDismissMode ?? "on-drag"}
      style={[styles.screen, style]}
    />
  );

  if (!keyboardAware) {
    return footer === undefined ? (
      scrollView
    ) : (
      <>
        {scrollView}
        {footer}
      </>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.screen}
    >
      {scrollView}
      {footer}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
});
