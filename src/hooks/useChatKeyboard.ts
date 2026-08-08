import { useEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the custom header the chat screens draw above the message list. */
const DEFAULT_HEADER_HEIGHT = 56;

/**
 * Keyboard + safe-area handling for chat input bars.
 *
 * WHY THIS DOES NOT JUST USE KeyboardAvoidingView ON ANDROID
 *
 * The app sets softwareKeyboardLayoutMode "resize" (adjustResize), and for
 * years that was enough on Android: the OS shrank the window, the flex column
 * shrank with it, and the input bar rode up on its own.
 *
 * Android 15 forces edge-to-edge, and Expo SDK 54 removed the opt-out. Under
 * edge-to-edge the window no longer resizes for the keyboard - the keyboard is
 * an inset drawn OVER the window instead. So adjustResize silently stops
 * working and the input bar sits underneath the keyboard, which is exactly the
 * symptom. Adding a `behavior` to KeyboardAvoidingView is not a fix either: on
 * devices where the OS does still resize, it double-adjusts and pushes the bar
 * up into the middle of the screen.
 *
 * So Android is handled by measurement rather than by guessing:
 *
 *   1. Read the real keyboard height from the keyboard event.
 *   2. Watch whether the window ALSO shrank. If it did, the OS resized and
 *      nothing more is needed. If it did not, add the difference ourselves.
 *
 * That is self-correcting: it is right on old devices that resize, on new
 * devices that do not, and on anything in between. iOS is left on
 * KeyboardAvoidingView with behavior "padding", which has always been correct
 * there, and gets a keyboardOffset of 0 so the two cannot both apply.
 *
 * USAGE
 *
 *   const { behavior, keyboardVerticalOffset, keyboardOffset, inputBottomPadding }
 *     = useChatKeyboard();
 *
 *   <KeyboardAvoidingView
 *     style={{ flex: 1, paddingBottom: keyboardOffset }}
 *     behavior={behavior}
 *     keyboardVerticalOffset={keyboardVerticalOffset}
 *   >
 *     ...list...
 *     <View style={{ paddingBottom: BASE + inputBottomPadding }}>...input...</View>
 *   </KeyboardAvoidingView>
 *
 * `keyboardOffset` goes on the SCREEN container, not the input bar, so the
 * message list shrinks with it and the last message stays visible.
 */
interface ChatKeyboardOptions {
  /**
   * Set when an ancestor already reserves the bottom safe-area inset - the
   * agent and admin screen layouts wrap everything in
   * `SafeAreaView edges={['top','bottom']}`.
   *
   * Two things change. The input bar must not add the inset itself, or the gap
   * above the gesture bar is drawn twice. And the keyboard offset must have the
   * inset taken off, because the container the padding lands in is already that
   * much shorter than the window the keyboard height was measured against.
   */
  insetHandledByParent?: boolean;
}

export const useChatKeyboard = (
  headerHeight: number = DEFAULT_HEADER_HEIGHT,
  options: ChatKeyboardOptions = {}
) => {
  const { insetHandledByParent = false } = options;
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  // The window height with the keyboard down. Captured before each open, so a
  // rotation between opens cannot leave a stale baseline behind.
  const restHeight = useRef(Dimensions.get('window').height);
  // Read inside the listeners. A ref rather than a dependency, so the
  // subscriptions are set up once instead of being torn down and rebuilt on
  // every show and hide.
  const visibleRef = useRef(false);

  useEffect(() => {
    // iOS gets the "will" events so the bar moves in step with the keyboard;
    // Android only reliably fires the "did" events.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (event: any) => {
      visibleRef.current = true;
      setKeyboardVisible(true);

      if (Platform.OS === 'ios') return; // KeyboardAvoidingView handles iOS.

      const keyboardHeight = event?.endCoordinates?.height ?? 0;
      const currentHeight = Dimensions.get('window').height;
      const shrunkBy = Math.max(0, restHeight.current - currentHeight);

      // If the OS already gave back most of the keyboard's height by resizing,
      // adding our own padding would push the bar up twice. Only make up the
      // shortfall.
      //
      // The full shortfall, with nothing subtracted for the gesture bar. The
      // keyboard is drawn OVER the gesture bar, so endCoordinates.height
      // already spans it - taking insets.bottom off again left the input bar
      // short by the height of the navigation bar, which is precisely the
      // "still covered by the keyboard" symptom. The bar's own bottom padding
      // collapses to zero at the same moment (see inputBottomPadding), so the
      // gesture inset is never counted twice.
      setKeyboardOffset(Math.max(0, keyboardHeight - shrunkBy));
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      visibleRef.current = false;
      setKeyboardVisible(false);
      setKeyboardOffset(0);
      // Re-baseline while the keyboard is definitely down.
      restHeight.current = Dimensions.get('window').height;
    });

    const dimSub = Dimensions.addEventListener('change', ({ window }) => {
      // Rotation or a split-screen resize. Only trust it as a new baseline
      // while the keyboard is down.
      if (!visibleRef.current) restHeight.current = window.height;
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      dimSub.remove();
    };
  }, []);

  return {
    /** Pass straight to KeyboardAvoidingView. */
    behavior: (Platform.OS === 'ios' ? 'padding' : undefined) as 'padding' | undefined,
    keyboardVerticalOffset: Platform.OS === 'ios' ? insets.top + headerHeight : 0,
    /**
     * Extra bottom padding for the SCREEN container on Android, covering
     * whatever the OS did not resize away. Always 0 on iOS.
     */
    keyboardOffset: insetHandledByParent
      ? Math.max(0, keyboardOffset - insets.bottom)
      : keyboardOffset,
    /** Add to the input bar's own bottom padding. Collapses when the keyboard is up. */
    inputBottomPadding: insetHandledByParent || keyboardVisible ? 0 : insets.bottom,
    keyboardVisible,
    insets,
  };
};
