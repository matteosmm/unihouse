import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing } from '../../theme';

interface AdminScreenLayoutProps {
  children: React.ReactNode;
  backgroundColor: string;
}

export const AdminScreenLayout: React.FC<AdminScreenLayoutProps> = ({ children, backgroundColor }) => {
  const { width } = useWindowDimensions();
  const isCompact = width < 380;

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translateY]);

  const contentPadding = useMemo(
    () => ({
      paddingHorizontal: isCompact ? spacing.sm : 0,
    }),
    [isCompact]
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor }} edges={['top', 'bottom']}>
      <Animated.View
        style={{
          flex: 1,
          opacity,
          transform: [{ translateY }],
          ...contentPadding,
        }}
      >
        {children}
      </Animated.View>
    </SafeAreaView>
  );
};
