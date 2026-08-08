import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, withTiming, useSharedValue, withDelay, interpolate } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../../components/TouchableScale';

// The Custom Slide-Left Engine for Settings
const SlideTransition = ({ children, delay }: { children: React.ReactNode, delay: number }) => {
  const isFocused = useIsFocused();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (isFocused) {
      progress.value = 0;
      progress.value = withDelay(delay, withTiming(1, { duration: 350 }));
    } else {
      progress.value = withTiming(2, { duration: 250 });
    }
  }, [isFocused]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1, 2], [0, 1, 0]),
    transform: [{ translateX: interpolate(progress.value, [0, 1, 2], [50, 0, -50]) }]
  }));

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
};

export default function SettingsScreen() {
  const { theme, mode, setMode } = useTheme();
  
  const [quality, setQuality] = useState('Medium');
  const [wifiSync, setWifiSync] = useState(true);
  const [autoSync, setAutoSync] = useState(false);

  const animatedContainerStyle = useAnimatedStyle(() => ({ backgroundColor: withTiming(theme.background, { duration: 300 }) }));
  const animatedCardStyle = useAnimatedStyle(() => ({ backgroundColor: withTiming(theme.surface, { duration: 300 }), borderColor: withTiming(theme.border, { duration: 300 }) }));

  const QualityChip = ({ label }: { label: string }) => (
    <TouchableScale 
      style={[styles.chip, { backgroundColor: quality === label ? theme.primaryContainer : theme.surface, borderColor: quality === label ? theme.primaryContainer : theme.border }]}
      onPress={() => setQuality(label)}
      scaleTo={0.92}
    >
      <Text style={{ color: quality === label ? theme.onPrimaryContainer : theme.textVariant, fontWeight: '500' }}>{label}</Text>
    </TouchableScale>
  );

  const ThemeChip = ({ label, value }: { label: string, value: 'system' | 'light' | 'dark' }) => (
    <TouchableScale 
      style={[styles.chip, { backgroundColor: mode === value ? theme.primaryContainer : 'transparent', borderColor: mode === value ? theme.primaryContainer : theme.border }]}
      onPress={() => setMode(value)}
      scaleTo={0.92}
    >
      <Text style={{ color: mode === value ? theme.onPrimaryContainer : theme.textVariant, fontWeight: '600' }}>{label}</Text>
    </TouchableScale>
  );

  return (
    <Animated.View style={[styles.container, animatedContainerStyle]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <SlideTransition delay={50}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Appearance</Text>
          <Animated.View style={[styles.card, animatedCardStyle]}>
            <Text style={[styles.cardDescription, { color: theme.textVariant }]}>Switch smoothly between Light and Dark modes.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <ThemeChip label="System" value="system" />
              <ThemeChip label="Light" value="light" />
              <ThemeChip label="Dark" value="dark" />
            </View>
          </Animated.View>
        </SlideTransition>

        <SlideTransition delay={120}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 16 }]}>Storage Quality</Text>
          <Animated.View style={[styles.card, animatedCardStyle]}>
            <Text style={[styles.cardDescription, { color: theme.textVariant }]}>Select the default quality for saving scanned documents.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
              <QualityChip label="Low (Draft)" />
              <QualityChip label="Medium" />
              <QualityChip label="High (Print)" />
            </ScrollView>
          </Animated.View>
        </SlideTransition>

        <SlideTransition delay={190}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 16 }]}>Cloud Sync</Text>
          <Animated.View style={[styles.card, animatedCardStyle]}>
            <View style={styles.syncHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>Google Drive Integration</Text>
                <Text style={[styles.cardDescription, { color: theme.textVariant, marginTop: 2 }]}>Automatically back up documents securely.</Text>
              </View>
              <View style={[styles.iconCircle, { backgroundColor: theme.surfaceVariant }]}><MaterialIcons name="cloud-sync" size={24} color={theme.primary} /></View>
            </View>
            
            <View style={styles.statusRow}>
              <View style={[styles.dot, { backgroundColor: theme.success }]} />
              <Text style={[styles.statusText, { color: theme.textVariant }]}>CONNECTED AS USER@EXAMPLE.COM</Text>
            </View>

            <Animated.View style={[styles.divider, { backgroundColor: withTiming(theme.border, {duration: 300}) }]} />

            <View style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: theme.text }]}>Sync over Wi-Fi only</Text>
              <Switch value={wifiSync} onValueChange={setWifiSync} trackColor={{ true: theme.primary }} />
            </View>
            <View style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: theme.text }]}>Auto-sync on app open</Text>
              <Switch value={autoSync} onValueChange={setAutoSync} trackColor={{ true: theme.primary }} />
            </View>

            <TouchableOpacity style={[styles.disconnectButton, { borderColor: theme.border }]} activeOpacity={0.7}>
              <MaterialIcons name="logout" size={20} color={theme.error} />
              <Text style={[styles.disconnectText, { color: theme.error }]}>Disconnect Drive</Text>
            </TouchableOpacity>

          </Animated.View>
        </SlideTransition>

        <SlideTransition delay={260}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 16 }]}>App Preferences</Text>
          <Animated.View style={[styles.listCard, animatedCardStyle]}>
            <TouchableScale style={[styles.listItem, { borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
              <View style={styles.listItemLeft}>
                <MaterialIcons name="notifications" size={24} color={theme.textVariant} />
                <Text style={[styles.listItemText, { color: theme.text }]}>Notifications</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color={theme.textVariant} />
            </TouchableScale>
            <TouchableScale style={styles.listItem}>
              <View style={styles.listItemLeft}>
                <MaterialIcons name="help-outline" size={24} color={theme.textVariant} />
                <Text style={[styles.listItemText, { color: theme.text }]}>Help & Support</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color={theme.textVariant} />
            </TouchableScale>
          </Animated.View>
        </SlideTransition>

      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' }, scrollContent: { padding: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8, marginLeft: 4 },
  card: { padding: 16, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '600' }, cardDescription: { fontSize: 14, marginBottom: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  syncHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  iconCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 16 },
  dot: { width: 8, height: 8, borderRadius: 4 }, statusText: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  divider: { height: StyleSheet.hairlineWidth, width: '100%', marginBottom: 8 },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 }, toggleLabel: { fontSize: 16 },
  disconnectButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, marginTop: 16 },
  disconnectText: { fontSize: 16, fontWeight: '600' },
  listCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  listItemLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 }, listItemText: { fontSize: 16 }
});