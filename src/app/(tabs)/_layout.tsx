import React, { useEffect, useRef } from 'react';
import { Tabs } from 'expo-router';
import { Text, StyleSheet, ColorValue } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withSpring, 
  withTiming,
  withSequence
} from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../../components/TouchableScale';

const AnimatedMaterialIcon = Animated.createAnimatedComponent(MaterialIcons);

interface AnimatedTabIconProps {
  name: string;
  color: ColorValue | string; 
  focused: boolean;
  size: number;
  triggerRef: React.MutableRefObject<(() => void) | null>;
}

const AnimatedTabIcon = ({ name, color, focused, size, triggerRef }: AnimatedTabIconProps) => {
  const scale = useSharedValue(1);
  const rotation = useSharedValue(0);

  // Deeply tuned, fluid sequence physics
  const playAnimation = () => {
    // Reset spatial vectors instantly to guarantee seamless overlapping inputs
    rotation.value = 0;
    scale.value = 1;

    if (name === 'settings') {
      // Smooth mechanical 90-degree gear roll with settling damping bounds
      rotation.value = withSpring(90, { damping: 12, stiffness: 120 });
      scale.value = withSequence(
        withTiming(0.85, { duration: 90 }), 
        withSpring(1.12, { damping: 10, stiffness: 200 }), 
        withSpring(1)
      );
    } 
    else if (name === 'history') {
      // Fluid clock winding effect swinging counter-clockwise then locking forward
      rotation.value = withSequence(
        withTiming(-50, { duration: 110 }), 
        withSpring(0, { damping: 9, stiffness: 280 })
      );
      scale.value = withSequence(
        withTiming(0.85, { duration: 90 }), 
        withSpring(1.1, { damping: 10, stiffness: 200 }), 
        withSpring(1)
      );
    } 
    else {
      // Space-dashboard: Rigid tactile grid alignment snap
      rotation.value = withSequence(
        withTiming(-10, { duration: 90 }), 
        withSpring(0, { damping: 10, stiffness: 250 })
      );
      scale.value = withSequence(
        withTiming(0.8, { duration: 90 }), 
        withSpring(1.15, { damping: 11, stiffness: 220 }), 
        withSpring(1)
      );
    }
  };

  // Expose pointer to native tab bar event decks
  triggerRef.current = playAnimation;

  useEffect(() => {
    if (focused) {
      playAnimation();
    }
    // Note: Empty else block means unselected elements undergo zero transformations
  }, [focused]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value }, 
      { rotate: `${rotation.value}deg` }
    ],
  }));

  return <AnimatedMaterialIcon name={name as any} size={size} color={color as string} style={animatedStyle} />;
};

const GlobalHeader = ({ title }: { title: string }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  
  const animatedHeaderStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(theme.surface, { duration: 300 }),
    borderBottomColor: withTiming(theme.border, { duration: 300 }),
  }));

  return (
    <Animated.View style={[styles.header, animatedHeaderStyle, { paddingTop: insets.top }]}>
      <Text style={[styles.headerTitle, { color: theme.text }]}>
        {title === 'index' ? <>Linear<Text style={{ color: theme.primary }}>Scan</Text></> : title.charAt(0).toUpperCase() + title.slice(1)}
      </Text>
      <TouchableScale style={styles.iconButton}>
        <MaterialIcons name={title === 'index' ? "search" : "more-vert"} size={24} color={theme.textVariant} />
      </TouchableScale>
    </Animated.View>
  );
};

export default function TabLayout() {
  const { theme } = useTheme();

  // Create isolated reference frames
  const libraryTriggerRef = useRef<(() => void) | null>(null);
  const historyTriggerRef = useRef<(() => void) | null>(null);
  const settingsTriggerRef = useRef<(() => void) | null>(null);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(theme.background, { duration: 300 })
  }));

  return (
    <Animated.View style={[{ flex: 1 }, animatedContainerStyle]}>
      <Tabs
        screenOptions={{
          animation: 'fade', 
          sceneStyle: { backgroundColor: 'transparent' }, 
          header: ({ route }) => <GlobalHeader title={route.name} />,
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.textVariant,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            backgroundColor: theme.surface, borderTopColor: theme.border, elevation: 0, height: 64,
            paddingBottom: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth,
          }
        }}>
        <Tabs.Screen 
          name="index" 
          options={{ 
            title: 'Library', 
            tabBarIcon: ({ color, focused }) => <AnimatedTabIcon name="space-dashboard" color={color} focused={focused} size={26} triggerRef={libraryTriggerRef} /> 
          }} 
          listeners={{
            tabPress: () => { if (libraryTriggerRef.current) libraryTriggerRef.current(); },
          }}
        />
        <Tabs.Screen 
          name="history" 
          options={{ 
            title: 'History', 
            tabBarIcon: ({ color, focused }) => <AnimatedTabIcon name="history" color={color} focused={focused} size={26} triggerRef={historyTriggerRef} /> 
          }} 
          listeners={{
            tabPress: () => { if (historyTriggerRef.current) historyTriggerRef.current(); },
          }}
        />
        <Tabs.Screen 
          name="settings" 
          options={{ 
            title: 'Settings', 
            tabBarIcon: ({ color, focused }) => <AnimatedTabIcon name="settings" color={color} focused={focused} size={26} triggerRef={settingsTriggerRef} /> 
          }} 
          listeners={{
            tabPress: () => { if (settingsTriggerRef.current) settingsTriggerRef.current(); },
          }}
        />
      </Tabs>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 }, iconButton: { padding: 8, marginRight: -8 },
});