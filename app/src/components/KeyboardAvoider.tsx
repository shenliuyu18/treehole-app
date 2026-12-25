import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeKeyboardPadding } from '../utils/keyboard';

interface KeyboardAvoiderProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** iOS only: height of headers above this view (native stack header etc.). */
  iosOffset?: number;
  /** Android only: height of bars below this view (e.g. tab bar) already keeping content off the screen bottom. */
  androidBottomOffset?: number;
}

/**
 * Keeps bottom content (reply bar, form fields) above the software keyboard.
 *
 * iOS uses KeyboardAvoidingView padding. Android cannot rely on
 * adjustResize: with edge-to-edge enabled the window no longer shrinks, so
 * the keyboard covered bottom inputs. Here we listen for the keyboard and
 * pad by whatever part of its height the window did not already absorb.
 */
export function KeyboardAvoider({ children, style, iosOffset = 0, androidBottomOffset = 0 }: KeyboardAvoiderProps) {
  const insets = useSafeAreaInsets();
  const padding = useRef(new Animated.Value(0)).current;
  const fullHeight = useRef(Dimensions.get('window').height);
  const keyboardUp = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const animateTo = (value: number) => {
      Animated.timing(padding, {
        toValue: value,
        duration: 180,
        useNativeDriver: false,
      }).start();
    };
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      keyboardUp.current = true;
      animateTo(
        computeKeyboardPadding({
          keyboardHeight: e.endCoordinates.height,
          fullWindowHeight: fullHeight.current,
          windowHeight: Dimensions.get('window').height,
          bottomInset: insets.bottom + androidBottomOffset,
        }),
      );
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardUp.current = false;
      fullHeight.current = Dimensions.get('window').height;
      animateTo(0);
    });
    const dimSub = Dimensions.addEventListener('change', ({ window }) => {
      if (!keyboardUp.current) fullHeight.current = window.height;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      dimSub.remove();
    };
  }, [insets.bottom, androidBottomOffset, padding]);

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView style={style} behavior="padding" keyboardVerticalOffset={iosOffset}>
        {children}
      </KeyboardAvoidingView>
    );
  }
  return <Animated.View style={[style, { paddingBottom: padding }]}>{children}</Animated.View>;
}
