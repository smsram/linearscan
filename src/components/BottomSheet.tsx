import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, Dimensions } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, interpolate } from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

const { height } = Dimensions.get('window');

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeText?: string;
  children: React.ReactNode;
}

export const BottomSheet = ({ visible, onClose, title, subtitle, badgeText, children }: BottomSheetProps) => {
  const { theme } = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, { 
      duration: 300, 
      easing: Easing.out(Easing.cubic) 
    });
  }, [visible]);

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress.value, [0, 1], [height, 0]) }]
  }));

  const animatedOverlayStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    pointerEvents: visible ? 'auto' : 'none'
  }));

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, styles.overlay, animatedOverlayStyle]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View style={[styles.bottomSheet, { backgroundColor: theme.surface }, animatedSheetStyle]}>
        <View style={styles.sheetHandleWrapper}>
          <View style={[styles.sheetHandle, { backgroundColor: theme.border }]} />
        </View>

        <View style={styles.sheetHeader}>
          <View>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>{title}</Text>
            {subtitle && <Text style={[styles.sheetSubline, { color: theme.textVariant }]}>{subtitle}</Text>}
          </View>
          {badgeText && (
            <View style={[styles.sizeBadge, { backgroundColor: theme.primaryContainer }]}>
              <Text style={[styles.sizeText, { color: theme.primary }]}>{badgeText}</Text>
            </View>
          )}
        </View>

        {/* Dynamic Content Injected Here */}
        {children}
      </Animated.View>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100 },
  bottomSheet: { position: 'absolute', bottom: 0, width: '100%', borderTopLeftRadius: 24, borderTopRightRadius: 24, zIndex: 101, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 32 },
  sheetHandleWrapper: { alignItems: 'center', paddingBottom: 16 },
  sheetHandle: { width: 40, height: 5, borderRadius: 3 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 24 },
  sheetTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  sheetSubline: { fontSize: 14, fontWeight: '500', marginTop: 2 },
  sizeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  sizeText: { fontSize: 14, fontWeight: '700' },
});