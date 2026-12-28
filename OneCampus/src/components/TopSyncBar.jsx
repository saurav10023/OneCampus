import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSyncActivity } from '@/lib/syncActivity';
import { useThemeTokens } from '@/styles/darkTheme';

export default function TopSyncBar() {
  const { syncing } = useSyncActivity();
  const { colors } = useThemeTokens();
  const [visible, setVisible] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const loopRef = useRef(null);
  const wasSyncingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loopRef.current?.stop();
      opacity.stopAnimation();
    };
  }, [opacity]);

  useEffect(() => {
    if (syncing) {
      wasSyncingRef.current = true;
      const delayId = setTimeout(() => {
        if (!mountedRef.current) return;
        setVisible(true);
        opacity.setValue(1);
        anim.setValue(0);
        loopRef.current?.stop();
        loopRef.current = Animated.loop(
          Animated.timing(anim, {
            toValue: 1,
            duration: 1150,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          })
        );
        loopRef.current.start();
      }, 100);
      return () => {
        clearTimeout(delayId);
        loopRef.current?.stop();
      };
    }

    if (wasSyncingRef.current) {
      wasSyncingRef.current = false;
      loopRef.current?.stop();
      Animated.timing(opacity, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && mountedRef.current) setVisible(false);
      });
    }
    return undefined;
  }, [syncing, anim, opacity]);

  if (!visible) return null;

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-180, 360],
  });

  return (
    <View pointerEvents="none" style={styles.track}>
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: colors.accent,
            opacity,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 2.5,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  bar: {
    height: 2.5,
    width: '45%',
    borderRadius: 999,
  },
});
