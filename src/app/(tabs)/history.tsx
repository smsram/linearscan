import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, withTiming, useSharedValue, withDelay, interpolate } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../../components/TouchableScale';

// Mock logs representing real background scanning/syncing lifecycle events
const MOCK_HISTORY = [
  { id: '1', title: 'Tax Invoice.pdf', action: 'Scanned locally', time: 'Just now', icon: 'document-scanner', colorType: 'primary' },
  { id: '2', title: 'Project Notes.txt', action: 'Synced to Cloud', time: '2 hours ago', icon: 'cloud-done', colorType: 'success' },
  { id: '3', title: 'NDA_AcmeCorp.pdf', action: 'Downloaded', time: 'Yesterday', icon: 'file-download', colorType: 'variant' },
  { id: '4', title: 'Dinner_Receipt.jpg', action: 'Scanned locally', time: 'Oct 10, 2023', icon: 'document-scanner', colorType: 'primary' },
  { id: '5', title: 'Q3_Report_Final.pdf', action: 'Cloud backup failed', time: 'Oct 02, 2023', icon: 'cloud-off', colorType: 'error' },
];

// The Custom Slide-Left Engine mapped to match the app layout direction flow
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

export default function HistoryScreen() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();

  const isTablet = width > 768;
  const exactItemWidth = isTablet ? (width - 32 - 12) / 2 : width - 32;

  const animatedContainerStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(theme.background, { duration: 300 })
  }));

  const animatedCardStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(theme.surface, { duration: 300 }),
    borderColor: withTiming(theme.border, { duration: 300 })
  }));

  return (
    <Animated.View style={[styles.container, animatedContainerStyle]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Summary Mini Bento Card */}
        <SlideTransition delay={50}>
          <Animated.View style={[styles.summaryCard, animatedCardStyle]}>
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryNumber, { color: theme.primary }]}>24</Text>
              <Text style={[styles.summaryLabel, { color: theme.textVariant }]}>This Week</Text>
            </View>
            <View style={[styles.summaryDivider, { backgroundColor: theme.border }]} />
            <View style={styles.summaryItem}>
              <Text style={[styles.summaryNumber, { color: theme.success }]}>100%</Text>
              <Text style={[styles.summaryLabel, { color: theme.textVariant }]}>Cloud Sync</Text>
            </View>
          </Animated.View>
        </SlideTransition>

        <SlideTransition delay={100}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Activity Log</Text>
        </SlideTransition>

        {/* Audit Log Timeline Chain List */}
        <View style={styles.listContainer}>
          {MOCK_HISTORY.map((item, index) => {
            // Contextual icon color assignment based on system status
            const iconColor = 
              item.colorType === 'success' ? theme.success :
              item.colorType === 'error' ? theme.error :
              item.colorType === 'primary' ? theme.primary : theme.textVariant;

            return (
              <SlideTransition key={item.id} delay={150 + (index * 60)}>
                <TouchableScale 
                  style={[styles.historyRow, { width: exactItemWidth, backgroundColor: theme.surface, borderColor: theme.border }]}
                  scaleTo={0.98}
                >
                  <View style={[styles.iconWrapper, { backgroundColor: theme.background }]}>
                    <MaterialIcons name={item.icon as any} size={22} color={iconColor} />
                  </View>

                  <View style={styles.logMeta}>
                    <Text style={[styles.docTitle, { color: theme.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.actionText, { color: theme.textVariant }]}>
                      {item.action}
                    </Text>
                  </View>

                  <Text style={[styles.timeText, { color: theme.textVariant }]}>
                    {item.time}
                  </Text>
                </TouchableScale>
              </SlideTransition>
            );
          })}
        </View>

      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: 'transparent' 
  },
  scrollContent: { 
    padding: 16, 
    paddingBottom: 40 
  },
  summaryCard: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 24,
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryNumber: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  listContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logMeta: {
    flex: 1,
    justifyContent: 'center',
    gap: 1,
    paddingRight: 8,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '400',
  },
  timeText: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'right',
  },
});