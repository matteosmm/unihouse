import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the custom header the chat screens draw above the message list. */
const DEFAULT_HEADER_HEIGHT = 56;

/**
 * Keyboard + safe-area handling for chat input bars.
 *
 * Two things were wrong everywhere this replaces:
 *
 *  1. `behavior="height"` on Android. Expo's default
 *     softwareKeyboardLayoutMode is "resize" (adjustResize), so Android
 *     already shrinks the window when the keyboard opens. Asking
 *     KeyboardAvoidingView to shrink it again double-adjusts and leaves the
 *     input bar sitting behind or above the keyboard. The correct Android
 *     value is `undefined` — let the OS resize do the work.
 *
 *  2. A hardcoded iOS offset of 90. iOS needs the distance from the top of
 *     the screen to the top of the avoiding view, which is the status bar
 *     inset plus the custom header — not a magic number that is wrong on
 *     every device with a different notch.
 *
 * It also returns the bottom padding the input bar should use. The
 * gesture-bar / navigation-bar inset must only be reserved while the
 * keyboard is DOWN; keeping it while the keyboard is up leaves a visible
 * gap between the keyboard and the input bar.
 */
export const useChatKeyboard = (headerHeight: number = DEFAULT_HEADER_HEIGHT) => {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    // iOS gets the "will" events so the bar moves in step with the keyboard;
    // Android only reliably fires the "did" events.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return {
    /** Pass straight to KeyboardAvoidingView. */
    behavior: (Platform.OS === 'ios' ? 'padding' : undefined) as 'padding' | undefined,
    keyboardVerticalOffset: Platform.OS === 'ios' ? insets.top + headerHeight : 0,
    /** Add to the input bar's bottom padding. Collapses when the keyboard is up. */
    inputBottomPadding: keyboardVisible ? 0 : insets.bottom,
    keyboardVisible,
    insets,
  };
};
